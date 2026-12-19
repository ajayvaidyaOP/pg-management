package com.staywise.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import com.staywise.security.TenantGuard;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SubscriptionService {

  private final SubscriptionRepository subscriptions;
  private final SubscriptionInvoiceRepository invoices;
  private final PlanRepository plans;
  private final BusinessRepository businesses;
  private final PlanRequestRepository requests;
  private final SubscriptionAccessService access;
  private final RazorpayService razorpay;
  private final TenantGuard guard;
  private final PropertyRepository properties;
  private final BedRepository beds;
  private final PlanService planService;
  private final UserRepository users;
  private final PlatformActivityRepository activities;

  public SubscriptionService(
    SubscriptionRepository subscriptions,
    SubscriptionInvoiceRepository invoices,
    PlanRepository plans,
    BusinessRepository businesses,
    PlanRequestRepository requests,
    SubscriptionAccessService access,
    RazorpayService razorpay,
    TenantGuard guard,
    PropertyRepository properties,
    BedRepository beds,
    PlanService planService,
    UserRepository users,
    PlatformActivityRepository activities
  ) {
    this.subscriptions = subscriptions;
    this.invoices = invoices;
    this.plans = plans;
    this.businesses = businesses;
    this.requests = requests;
    this.access = access;
    this.razorpay = razorpay;
    this.guard = guard;
    this.properties = properties;
    this.beds = beds;
    this.planService = planService;
    this.users = users;
    this.activities = activities;
  }

  public Map<String, Object> get() {
    guard.authorize("subscription", "VIEW");
    Subscription s = access.get(guard.business());
    Plan p = plans
      .findByName(s.getPlan())
      .orElseThrow(() -> bad("Current plan is not configured."));
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("current", planDto(p));
    m.put("plans", plans.findAll().stream().map(this::planDto).toList());
    m.put("subscription", subscriptionDto(s));
    m.put("usage", usage(guard.business()));
    m.put("propertySlots", PropertySubscriptionCalculator.slots(s.getPropertySlots()));
    m.put(
      "invoices",
      invoices
        .findByBusinessIdOrderByIdDesc(guard.business())
        .stream()
        .map(this::invoiceDto)
        .toList()
    );
    m.put("provider", razorpay.enabled() ? "RAZORPAY" : "MANUAL");
    return m;
  }

  @Transactional
  public Map<String, Object> checkout(String planName, String cycle) { return checkout(planName, cycle, null); }

  @Transactional
  public Map<String, Object> checkout(String planName, String cycle, Integer additional) {
    guard.authorize("subscription", "EDIT");
    businesses.lockById(guard.business()).orElseThrow(() -> notFound("Business not found."));
    Plan p = plan(planName); String c = cycle(cycle); String provider = razorpay.enabled() ? "RAZORPAY" : "MANUAL";
    Quote q=quote(guard.business(),p,c,additional); ensureCapacity(p,guard.business(),q.targetSlots());
    Optional<SubscriptionInvoice> existing = invoices.findByBusinessIdOrderByIdDesc(guard.business()).stream().filter(i->i.getPlan().equals(p.getName())&&i.getCycle().equals(c)&&i.getQuantity()==q.quantity()&&i.getKind().equals(q.kind())&&i.getStatus().equals("PENDING")&&i.getProvider().equals(provider)&&i.getAmount().compareTo(q.amount())==0).findFirst();
    if (existing.isPresent()) { Map<String,Object> m=invoiceDto(existing.get());m.put("mode",provider);m.put("keyId",razorpay.enabled()?razorpay.key():null);return m; }
    SubscriptionInvoice i=newInvoice(guard.business(),p,c,provider,q);
    if(razorpay.enabled()){i.setProviderOrderId(razorpay.createOrder(i));invoices.save(i);}
    log(i.getBusinessId(),"INVOICE_CREATED","Invoice PG-"+i.getId()+" created for "+p.getName()+" · "+c+" · "+q.quantity()+" property subscription(s) ("+q.kind()+").");
    Map<String,Object> m=invoiceDto(i);m.put("mode",provider);m.put("keyId",razorpay.enabled()?razorpay.key():null);return m;
  }

  @Transactional
  public Map<String, Object> adminActivate(
    Long businessId,
    String planName,
    String cycleName,
    int days
  ) {
    return adminActivate(businessId, planName, cycleName, days, null, null);
  }

  @Transactional
  public Map<String, Object> suspend(Long businessId, boolean suspend) {
    return suspend(businessId, suspend, null);
  }

  @Transactional
  public Map<String, Object> verify(
    Long invoiceId,
    String order,
    String payment,
    String signature
  ) {
    guard.authorize("subscription", "EDIT");
    SubscriptionInvoice i = invoices
      .lockById(invoiceId)
      .orElseThrow(() -> notFound("Invoice not found."));
    if (!Objects.equals(i.getBusinessId(), guard.business())) throw notFound(
      "Invoice not found."
    );
    if ("PAID".equals(i.getStatus())) return invoiceDto(i);
    if (!"PENDING".equals(i.getStatus())) throw bad(
      "Only pending invoices can be paid."
    );
    if (
      !"RAZORPAY".equals(i.getProvider()) || i.getProviderOrderId() == null
    ) throw bad("Online checkout is not configured for this invoice.");
    razorpay.verifyCheckout(order, payment, signature, i);
    return activateInvoice(i, payment, "Verified by Razorpay");
  }

  @Transactional
  public Map<String, String> webhook(String body, String signature) {
    JsonNode payload = razorpay.webhook(body, signature);
    String event = payload.path("event").asText();
    if (!"payment.captured".equals(event)) return Map.of("status", "ignored");
    JsonNode payment = payload.path("payload").path("payment").path("entity");
    String order = payment.path("order_id").asText();
    String id = payment.path("id").asText();
    if (order.isBlank() || id.isBlank()) throw bad("Invalid webhook payment.");
    SubscriptionInvoice i = invoices
      .lockByOrderId(order)
      .orElseThrow(() -> notFound("Invoice not found."));
    if ("PAID".equals(i.getStatus())) return Map.of(
      "status",
      "already_processed"
    );
    if (!"PENDING".equals(i.getStatus())) throw bad(
      "Only pending invoices can be paid."
    );
    if (
      payment.path("amount").asLong() != paise(i.getAmount()) ||
      !"INR".equals(payment.path("currency").asText())
    ) throw bad("Webhook amount or currency mismatch.");
    activateInvoice(i, id, "Razorpay webhook");
    return Map.of("status", "processed");
  }

  @Transactional
  public Map<String, Object> manual(
    Long invoiceId,
    String reference,
    String notes
  ) {
    guard.superAdmin();
    SubscriptionInvoice i = invoices
      .lockById(invoiceId)
      .orElseThrow(() -> notFound("Invoice not found."));
    if ("PAID".equals(i.getStatus())) return invoiceDto(i);
    if (!"PENDING".equals(i.getStatus())) throw bad(
      "Only pending invoices can be paid."
    );
    String ref = required(
      reference,
      120,
      "A payment reference is required."
    ).toUpperCase(Locale.ROOT);
    if (
      invoices
        .findByReferenceIgnoreCase(ref)
        .filter(other -> !Objects.equals(other.getId(), i.getId()))
        .isPresent()
    ) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This payment reference is already linked to another invoice."
    );
    int existing=PropertySubscriptionCalculator.slots(access.get(i.getBusinessId()).getPropertySlots());
    ensureCapacity(plan(i.getPlan()), i.getBusinessId(), "ADDON".equals(i.getKind()) ? PropertySubscriptionCalculator.add(existing,i.getQuantity()) : "LEGACY".equals(i.getKind()) ? existing : PropertySubscriptionCalculator.slots(i.getQuantity()));
    i.setReference(ref);
    i.setNotes(clean(notes, 1000));
    return activateInvoice(
      i,
      null,
      notes == null || notes.isBlank()
        ? "Manually verified by platform admin"
        : notes.trim()
    );
  }

  @Transactional
  public Map<String, Object> adminActivate(
    Long businessId,
    String planName,
    String cycleName,
    int days,
    String reason
  ) { return adminActivate(businessId,planName,cycleName,days,reason,null); }

  @Transactional
  public Map<String,Object> adminActivate(Long businessId,String planName,String cycleName,int days,String reason,Integer propertySlots) {
    guard.superAdmin();
    Plan p = plan(planName);
    String c = cycle(cycleName);
    businesses.lockById(businessId).orElseThrow(() -> notFound("Business not found."));
    if (days < 1 || days > 3660) throw bad(
      "Activation days must be between 1 and 3660."
    );
    String note = clean(reason, 1000);
    Subscription s = access.locked(businessId);
    int slots=propertySlots==null?PropertySubscriptionCalculator.slots(s.getPropertySlots()):PropertySubscriptionCalculator.quantity(propertySlots);
    ensureCapacity(p,businessId,slots);
    if ("SUSPENDED".equals(s.getStatus())) throw bad(
      "Resume the business before granting access."
    );
    s.setPlan(p.getName());
    s.setCycle(c);
    s.setPropertySlots(slots);
    s.setStatus("ACTIVE");
    s.setBillingMode("COMP");
    s.setPreviousStatus(null);
    s.setStartsAt(Instant.now());
    s.setEndsAt(Instant.now().plus(days, ChronoUnit.DAYS));
    s.setGraceEnds(s.getEndsAt().plus(3, ChronoUnit.DAYS));
    s.setAmount(BigDecimal.ZERO);
    s.setUpdatedAt(Instant.now());
    subscriptions.save(s);
    syncBusiness(businessId, s);
    log(
      businessId,
      "ACCESS_GRANTED",
      "Complimentary access granted: " +
      p.getName() +
      " · " +
      c +
      " for " +
      days +
      " days for "+slots+" property subscription(s). No payment recorded." +
      (note.isEmpty() ? "" : " " + note)
    );
    return subscriptionDto(s);
  }

  @Transactional
  public Map<String, Object> extendTrial(
    Long businessId,
    int days,
    String reason
  ) {
    guard.superAdmin();
    business(businessId);
    if (days < 1 || days > 90) throw bad(
      "Trial extension must be between 1 and 90 days."
    );
    String note = required(
      reason,
      1000,
      "A reason is required to extend a trial."
    );
    Subscription s = access.locked(businessId);
    if ("SUSPENDED".equals(s.getStatus())) throw bad(
      "Resume the business before extending a trial."
    );
    if (paid(businessId).size() > 0) throw bad(
      "This business has paid invoices; grant access or confirm a new payment instead of extending a trial."
    );
    if (!Set.of("TRIAL", "EXPIRED").contains(access.effective(s))) throw bad(
      "Only trial or expired businesses can receive a trial extension."
    );
    Instant base = s.getTrialEnds() != null &&
      s.getTrialEnds().isAfter(Instant.now())
      ? s.getTrialEnds()
      : Instant.now();
    s.setStatus("TRIAL");
    s.setBillingMode("TRIAL");
    s.setPreviousStatus(null);
    s.setTrialEnds(base.plus(days, ChronoUnit.DAYS));
    s.setEndsAt(null);
    s.setGraceEnds(null);
    s.setAmount(BigDecimal.ZERO);
    s.setUpdatedAt(Instant.now());
    subscriptions.save(s);
    syncBusiness(businessId, s);
    log(
      businessId,
      "TRIAL_EXTENDED",
      "Free trial extended by " + days + " days. " + note
    );
    return subscriptionDto(s);
  }

  @Transactional
  public Map<String, Object> suspend(
    Long businessId,
    boolean suspend,
    String reason
  ) {
    guard.superAdmin();
    business(businessId);
    Subscription s = access.locked(businessId);
    String note = clean(reason, 1000);
    if (suspend) {
      if ("SUSPENDED".equals(s.getStatus())) return subscriptionDto(s);
      s.setPreviousStatus(access.effective(s));
      s.setStatus("SUSPENDED");
      log(
        businessId,
        "SUSPENDED",
        "Business access suspended." + (note.isEmpty() ? "" : " " + note)
      );
    } else {
      if (!"SUSPENDED".equals(s.getStatus())) return subscriptionDto(s);
      String previous = s.getPreviousStatus();
      if (previous == null) {
        boolean hasPaid = !paid(businessId).isEmpty();
        previous = s.getTrialEnds() != null && !hasPaid
          ? "TRIAL"
          : hasPaid ? "ACTIVE" : "EXPIRED";
      }
      s.setStatus(previous);
      s.setPreviousStatus(null);
      log(
        businessId,
        "RESUMED",
        "Business access resumed to " +
        access.effective(s) +
        "." +
        (note.isEmpty() ? "" : " " + note)
      );
    }
    s.setUpdatedAt(Instant.now());
    subscriptions.save(s);
    syncBusiness(businessId, s);
    return subscriptionDto(s);
  }

  @Transactional
  public Map<String,Object> createInvoice(Long businessId,String planName,String cycleName) { return createInvoice(businessId,planName,cycleName,null); }

  @Transactional
  public Map<String,Object> createInvoice(Long businessId,String planName,String cycleName,Integer additional) {
    guard.superAdmin(); businesses.lockById(businessId).orElseThrow(()->notFound("Business not found.")); Plan p=plan(planName);String c=cycle(cycleName);
    Quote q=quote(businessId,p,c,additional);ensureCapacity(p,businessId,q.targetSlots());SubscriptionInvoice i=newInvoice(businessId,p,c,"MANUAL",q);
    log(businessId,"INVOICE_CREATED","Invoice PG-"+i.getId()+" created by platform admin for "+p.getName()+" · "+i.getCycle()+" · "+q.quantity()+" property subscription(s) ("+q.kind()+").");return invoiceDto(i);
  }

  public List<Map<String, Object>> adminInvoices() {
    guard.superAdmin();
    return invoices
      .findAll()
      .stream()
      .sorted(Comparator.comparing(SubscriptionInvoice::getId).reversed())
      .map(this::invoiceDto)
      .toList();
  }

  public List<Map<String, Object>> adminRequests() {
    guard.superAdmin();
    return requests
      .findAll()
      .stream()
      .sorted(Comparator.comparing(PlanRequest::getId).reversed())
      .map(this::requestDto)
      .toList();
  }

  @Transactional
  public Map<String, String> requestStatus(Long id, String status) {
    guard.superAdmin();
    if (!Set.of("APPROVED", "REJECTED").contains(status)) throw bad(
      "Invalid request status."
    );
    PlanRequest r = requests
      .lockById(id)
      .orElseThrow(() -> notFound("Request not found."));
    if (!"REQUESTED".equals(r.getStatus())) {
      if (status.equals(r.getStatus())) return Map.of(
        "message",
        "Plan request already updated."
      );
      throw bad("This request has already been reviewed.");
    }
    r.setStatus(status);
    requests.save(r);
    log(
      r.getBusinessId(),
      "REQUEST_" + status,
      "Plan request for " +
      r.getPlan() +
      " · " +
      r.getCycle() +
      " " +
      status.toLowerCase(Locale.ROOT) +
      ". Approval does not activate access or confirm payment."
    );
    return Map.of("message", "Plan request updated.");
  }

  public List<Map<String, Object>> adminBusinesses() {
    guard.superAdmin();
    List<SubscriptionInvoice> all = invoices.findAll();
    return businesses
      .findAll()
      .stream()
      .sorted(
        Comparator.comparing(
          Business::getCreatedAt,
          Comparator.nullsLast(Comparator.reverseOrder())
        ).thenComparing(Business::getId, Comparator.reverseOrder())
      )
      .map(b -> businessDto(b, access.get(b.getId()), all, false))
      .toList();
  }

  public Map<String, Object> subscriber(Long businessId) {
    guard.superAdmin();
    Business b = business(businessId);
    Subscription s = access.get(businessId);
    List<SubscriptionInvoice> list = invoices.findByBusinessIdOrderByIdDesc(
      businessId
    );
    List<PlanRequest> rs = requests.findByBusinessIdOrderByIdDesc(businessId);
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("business", businessDto(b, s, list, true));
    m.put("subscription", subscriptionDto(s));
    m.put("invoices", list.stream().map(this::invoiceDto).toList());
    m.put("requests", rs.stream().map(this::requestDto).toList());
    m.put("activities", history(b, list, rs));
    return m;
  }

  public Map<String, Object> overview() {
    guard.superAdmin();
    List<Business> bs = businesses.findAll();
    List<Subscription> ss = bs
      .stream()
      .map(b -> access.get(b.getId()))
      .toList();
    List<SubscriptionInvoice> all = invoices.findAll();
    Set<Long> paid = new HashSet<>();
    for (SubscriptionInvoice i : all) if (
      "PAID".equals(i.getStatus()) && i.getAmount().signum() > 0
    ) paid.add(i.getBusinessId());
    BigDecimal mrr = ss
      .stream()
      .filter(
        s ->
          paid.contains(s.getBusinessId()) &&
          !"COMP".equals(s.getBillingMode()) &&
          Set.of("ACTIVE", "PAST_DUE").contains(access.effective(s))
      )
      .map(s -> monthly(s, all))
      .reduce(BigDecimal.ZERO, BigDecimal::add)
      .setScale(2, RoundingMode.HALF_UP);
    List<SubscriptionInvoice> pending = all
      .stream()
      .filter(i -> "PENDING".equals(i.getStatus()))
      .toList();
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("businesses", bs.size());
    m.put("propertySubscriptions", ss.stream().mapToLong(x -> PropertySubscriptionCalculator.slots(x.getPropertySlots())).sum());
    m.put("active", count(ss, "ACTIVE"));
    m.put("paidSubscribers", paid.size());
    m.put(
      "activePaid",
      ss
        .stream()
        .filter(
          s ->
            paid.contains(s.getBusinessId()) &&
            !"COMP".equals(s.getBillingMode()) &&
            "ACTIVE".equals(access.effective(s))
        )
        .count()
    );
    m.put("trials", count(ss, "TRIAL"));
    m.put("expired", count(ss, "EXPIRED"));
    m.put("pastDue", count(ss, "PAST_DUE"));
    m.put("suspended", count(ss, "SUSPENDED"));
    m.put("cancelled", count(ss, "CANCELLED"));
    m.put("pendingInvoices", pending.size());
    m.put(
      "pendingAmount",
      pending
        .stream()
        .map(SubscriptionInvoice::getAmount)
        .reduce(BigDecimal.ZERO, BigDecimal::add)
    );
    m.put(
      "collected",
      all
        .stream()
        .filter(i -> "PAID".equals(i.getStatus()))
        .map(SubscriptionInvoice::getAmount)
        .reduce(BigDecimal.ZERO, BigDecimal::add)
    );
    m.put("mrr", mrr);
    m.put("arr", mrr.multiply(BigDecimal.valueOf(12)));
    m.put(
      "trialsExpiring",
      ss
        .stream()
        .filter(
          s ->
            "TRIAL".equals(access.effective(s)) &&
            s.getTrialEnds() != null &&
            !s.getTrialEnds().isAfter(Instant.now().plus(7, ChronoUnit.DAYS))
        )
        .count()
    );
    m.put(
      "requests",
      requests
        .findAll()
        .stream()
        .filter(r -> "REQUESTED".equals(r.getStatus()))
        .count()
    );
    m.put(
      "newBusinesses",
      bs
        .stream()
        .filter(
          b ->
            b.getCreatedAt() != null &&
            b.getCreatedAt().isAfter(Instant.now().minus(30, ChronoUnit.DAYS))
        )
        .count()
    );
    return m;
  }

  @Transactional
  public Map<String, Object> updatePlan(String name, Map<String, Object> data) {
    guard.superAdmin();
    Plan p = plan(name);
    if (data.get("monthlyPrice") != null) p.setMonthlyPrice(
      decimal(data.get("monthlyPrice"))
    );
    if (data.get("annualPrice") != null) p.setAnnualPrice(
      decimal(data.get("annualPrice"))
    );
    if (data.get("propertyLimit") != null && integer(data.get("propertyLimit")) != 1) throw bad("Each subscription covers exactly one property. Add subscriptions for more properties.");
    p.setPropertyLimit(1);
    if (data.get("bedLimit") != null) p.setBedLimit(
      integer(data.get("bedLimit"))
    );
    if (data.get("staffLimit") != null) p.setStaffLimit(
      integer(data.get("staffLimit"))
    );
    if (data.get("storageMb") != null) p.setStorageMb(
      integer(data.get("storageMb"))
    );
    if (data.get("reporting") != null) p.setReporting(
      Boolean.parseBoolean(String.valueOf(data.get("reporting")))
    );
    if (data.get("integrations") != null) p.setIntegrations(
      Boolean.parseBoolean(String.valueOf(data.get("integrations")))
    );
    plans.save(p);
    return planDto(p);
  }

  private record Quote(int quantity,int targetSlots,String kind,BigDecimal amount) {}
  private Quote quote(Long businessId,Plan p,String cycle,Integer extra) {
    Subscription s=access.get(businessId);int current=PropertySubscriptionCalculator.slots(s.getPropertySlots());int additional=extra==null?0:extra;
    if(additional<0)throw bad("Additional subscriptions cannot be negative.");
    int target=PropertySubscriptionCalculator.add(current,additional);BigDecimal unit=price(p,cycle);
    boolean addon=additional>0&&"PAID".equals(s.getBillingMode())&&s.getEndsAt()!=null&&s.getEndsAt().isAfter(Instant.now())&&Objects.equals(p.getName(),s.getPlan())&&Objects.equals(cycle,s.getCycle())&&Set.of("ACTIVE","PAST_DUE","CANCELLED").contains(access.effective(s));
    if(addon)return new Quote(additional,target,"ADDON",PropertySubscriptionCalculator.addon(unit,additional,cycle,Instant.now(),s.getEndsAt()));
    return new Quote(target,target,"FULL",PropertySubscriptionCalculator.full(unit,target));
  }
  private SubscriptionInvoice newInvoice(Long businessId,Plan p,String cycle,String provider,Quote q) {
    SubscriptionInvoice i=new SubscriptionInvoice();i.setBusinessId(businessId);i.setPlan(p.getName());i.setCycle(cycle);i.setQuantity(q.quantity());i.setKind(q.kind());i.setAmount(q.amount());i.setProvider(provider);return invoices.save(i);
  }

  private Map<String, Object> activateInvoice(
    SubscriptionInvoice i,
    String payment,
    String notes
  ) {
    if ("PAID".equals(i.getStatus())) return invoiceDto(i);
    if (
      payment != null &&
      invoices
        .findByProviderPaymentId(payment)
        .filter(other -> !Objects.equals(other.getId(), i.getId()))
        .isPresent()
    ) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This payment is already linked to another invoice."
    );
    businesses.lockById(i.getBusinessId()).orElseThrow(() -> notFound("Business not found."));
    Subscription s = access.locked(i.getBusinessId());
    int current=PropertySubscriptionCalculator.slots(s.getPropertySlots());int quantity=PropertySubscriptionCalculator.slots(i.getQuantity());boolean addon="ADDON".equals(i.getKind());boolean legacy="LEGACY".equals(i.getKind());int slots=addon?PropertySubscriptionCalculator.add(current,quantity):legacy?current:quantity;
    if(legacy&&current>1)throw bad("This historical invoice predates per-property billing. Create a new invoice for all current property subscriptions.");
    if(!addon&&!legacy&&slots<current)throw bad("This invoice no longer covers all property subscriptions. Create a new invoice for the current quantity.");
    if(addon&&(!"PAID".equals(s.getBillingMode())||!Objects.equals(s.getPlan(),i.getPlan())||!Objects.equals(s.getCycle(),i.getCycle())||s.getEndsAt()==null||!s.getEndsAt().isAfter(Instant.now())))throw bad("This add-on invoice is no longer valid. Create a renewal invoice instead.");
    ensureCapacity(plan(i.getPlan()), i.getBusinessId(), slots);
    i.setStatus("PAID");
    i.setPaidAt(Instant.now());
    if (payment != null) i.setProviderPaymentId(payment);
    if (notes != null) i.setNotes(notes);
    invoices.save(i);
    Instant start = Instant.now();
    if (!addon && s.getEndsAt() != null && s.getEndsAt().isAfter(start) && Objects.equals(s.getPlan(), i.getPlan()) && Objects.equals(s.getCycle(), i.getCycle()) && Set.of("ACTIVE", "PAST_DUE", "CANCELLED").contains(access.effective(s))) start = s.getEndsAt();
    if ("SUSPENDED".equals(s.getStatus())) { s.setPreviousStatus("ACTIVE"); } else s.setStatus("ACTIVE");
    s.setPlan(i.getPlan());s.setCycle(i.getCycle());s.setPropertySlots(slots);s.setBillingMode("PAID");
    if(!addon){s.setStartsAt(start);s.setEndsAt("ANNUAL".equals(i.getCycle())?start.plus(365,ChronoUnit.DAYS):start.plus(30,ChronoUnit.DAYS));s.setGraceEnds(s.getEndsAt().plus(3,ChronoUnit.DAYS));}
    s.setAmount(legacy?i.getAmount():PropertySubscriptionCalculator.full(price(plan(i.getPlan()),i.getCycle()),slots));
    s.setUpdatedAt(Instant.now());
    subscriptions.save(s);
    syncBusiness(i.getBusinessId(), s);
    log(
      i.getBusinessId(),
      "INVOICE_PAID",
      "Invoice PG-" +
      i.getId() +
      " marked paid; " +
      i.getPlan() +
      " · " +
      i.getCycle() +
      " · "+i.getQuantity()+" property subscription(s) ("+i.getKind()+")." +
      (i.getReference() == null
          ? ""
          : " Reference: " + i.getReference() + ".") +
      ("SUSPENDED".equals(s.getStatus())
          ? " Access remains suspended until resumed."
          : "")
    );
    return invoiceDto(i);
  }

  private List<SubscriptionInvoice> paid(Long id) {
    return invoices
      .findByBusinessIdOrderByIdDesc(id)
      .stream()
      .filter(i -> "PAID".equals(i.getStatus()) && i.getAmount().signum() > 0)
      .toList();
  }

  private long count(List<Subscription> ss, String status) {
    return ss.stream().filter(s -> status.equals(access.effective(s))).count();
  }

  private BigDecimal monthly(Subscription s, List<SubscriptionInvoice> all) {
    BigDecimal amount = s.getAmount();
    if (
      "PAID".equals(s.getBillingMode()) &&
      amount != null &&
      amount.signum() == 0
    ) return BigDecimal.ZERO;
    if (amount == null || amount.signum() == 0) amount = all
      .stream()
      .filter(
        i ->
          Objects.equals(i.getBusinessId(), s.getBusinessId()) &&
          "PAID".equals(i.getStatus()) &&
          i.getAmount().signum() > 0 &&
          Objects.equals(i.getPlan(), s.getPlan()) &&
          Objects.equals(i.getCycle(), s.getCycle()) &&
          !"ADDON".equals(i.getKind())
      )
      .max(Comparator.comparing(SubscriptionInvoice::getId))
      .map(SubscriptionInvoice::getAmount)
      .orElseGet(() ->
        plans
          .findByName(s.getPlan())
          .map(p -> PropertySubscriptionCalculator.full(price(p, s.getCycle()), PropertySubscriptionCalculator.slots(s.getPropertySlots())))
          .orElse(BigDecimal.ZERO)
      );
    return "ANNUAL".equals(s.getCycle())
      ? amount.divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP)
      : amount;
  }

  private Map<String, Object> usage(Long id) {
    return Map.of(
      "properties",
      properties.countByBusinessIdAndStatusNot(id, "Archived"),
      "beds",
      beds.countByBusinessId(id),
      "staff",
      planService.staffCount(id)
    );
  }

  private Map<String, Object> businessDto(
    Business b,
    Subscription s,
    List<SubscriptionInvoice> all,
    boolean includeUsage
  ) {
    Map<String, Object> m = new LinkedHashMap<>();
    List<SubscriptionInvoice> own = all
      .stream()
      .filter(i -> Objects.equals(i.getBusinessId(), b.getId()))
      .toList();
    List<SubscriptionInvoice> paid = own
      .stream()
      .filter(i -> "PAID".equals(i.getStatus()) && i.getAmount().signum() > 0)
      .toList();
    m.put("id", b.getId());
    m.put("name", b.getName());
    m.put("email", b.getEmail());
    m.put("phone", b.getPhone());
    m.put("city", b.getCity());
    m.put("state", b.getState());
    m.put("createdAt", b.getCreatedAt());
    m.put("plan", s.getPlan());
    m.put("cycle", s.getCycle());
    m.put("propertySlots", PropertySubscriptionCalculator.slots(s.getPropertySlots()));
    m.put("status", access.effective(s));
    m.put("trialEnds", s.getTrialEnds());
    m.put("startsAt", s.getStartsAt());
    m.put("endsAt", s.getEndsAt());
    m.put("graceEnds", s.getGraceEnds());
    m.put("amount", s.getAmount());
    m.put("previousStatus", s.getPreviousStatus());
    m.put("billingMode", s.getBillingMode());
    m.put("paid", !paid.isEmpty());
    m.put("paidInvoices", paid.size());
    m.put(
      "lifetimePaid",
      paid
        .stream()
        .map(SubscriptionInvoice::getAmount)
        .reduce(BigDecimal.ZERO, BigDecimal::add)
    );
    m.put(
      "pendingInvoices",
      own.stream().filter(i -> "PENDING".equals(i.getStatus())).count()
    );
    m.put(
      "lastPaidAt",
      paid
        .stream()
        .map(SubscriptionInvoice::getPaidAt)
        .filter(Objects::nonNull)
        .max(Instant::compareTo)
        .orElse(null)
    );
    users
      .findByBusinessId(b.getId())
      .stream()
      .filter(u -> u.getRole() == Role.OWNER)
      .findFirst()
      .ifPresent(u -> {
        m.put("ownerName", u.getName());
        m.put("ownerEmail", u.getEmail());
      });
    if (includeUsage) m.put("usage", usage(b.getId()));
    return m;
  }

  private List<Map<String, Object>> history(
    Business b,
    List<SubscriptionInvoice> list,
    List<PlanRequest> rs
  ) {
    List<Map<String, Object>> result = new ArrayList<>();
    for (PlatformActivity a : activities.findTop100ByBusinessIdOrderByCreatedAtDescIdDesc(
      b.getId()
    )) {
      String actor = a.getActorId() == null
        ? "System"
        : users
          .findById(a.getActorId())
          .map(AppUser::getName)
          .orElse("Platform admin");
      result.add(
        activity(a.getId(), a.getType(), a.getNote(), actor, a.getCreatedAt())
      );
    }
    if (b.getCreatedAt() != null) result.add(
      activity(
        null,
        "REGISTERED",
        "Business registered on KirayaBook.",
        "System",
        b.getCreatedAt()
      )
    );
    for (SubscriptionInvoice i : list) {
      String number = "PG-" + i.getId();
      boolean created = result
        .stream()
        .anyMatch(
          a ->
            "INVOICE_CREATED".equals(a.get("type")) &&
            String.valueOf(a.get("note")).contains(number)
        );
      boolean paid = result
        .stream()
        .anyMatch(
          a ->
            "INVOICE_PAID".equals(a.get("type")) &&
            String.valueOf(a.get("note")).contains(number)
        );
      if (!created) {
        if (i.getCreatedAt() != null) result.add(
          activity(
            null,
            "INVOICE_CREATED",
            "Invoice " +
            number +
            " created for " +
            i.getPlan() +
            " · " +
            i.getCycle() +
            ".",
            "System",
            i.getCreatedAt()
          )
        );
      }
      if (!paid) {
        if ("PAID".equals(i.getStatus()) && i.getPaidAt() != null) result.add(
          activity(
            null,
            "INVOICE_PAID",
            "Invoice " + number + " paid.",
            "System",
            i.getPaidAt()
          )
        );
      }
    }
    for (PlanRequest r : rs) if (r.getCreatedAt() != null) {
      String text = "Plan request for " + r.getPlan() + " · " + r.getCycle();
      if (
        result
          .stream()
          .noneMatch(
            a ->
              "REQUESTED".equals(a.get("type")) &&
              String.valueOf(a.get("note")).contains(text)
          )
      ) result.add(
        activity(null, "REQUESTED", text + ".", "System", r.getCreatedAt())
      );
    }
    return result
      .stream()
      .sorted(
        Comparator.comparing(
          (Map<String, Object> a) -> (Instant) a.get("createdAt"),
          Comparator.nullsLast(Comparator.reverseOrder())
        )
      )
      .limit(100)
      .toList();
  }

  private Map<String, Object> activity(
    Long id,
    String type,
    String note,
    String actor,
    Instant date
  ) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", id);
    m.put("type", type);
    m.put("note", note);
    m.put("actor", actor);
    m.put("createdAt", date);
    return m;
  }

  private void log(Long businessId, String type, String note) {
    PlatformActivity a = new PlatformActivity();
    a.setBusinessId(businessId);
    Authentication auth = SecurityContextHolder.getContext()
      .getAuthentication();
    if (
      auth != null && auth.getPrincipal() instanceof AppPrincipal p
    ) a.setActorId(p.userId());
    a.setType(type);
    a.setNote(note);
    activities.save(a);
  }

  private void syncBusiness(Long id, Subscription s) {
    Business b = business(id);
    b.setPlan(s.getPlan());
    b.setStatus(s.getStatus());
    b.setTrialEnds(s.getTrialEnds());
    businesses.save(b);
  }

  private Business business(Long id) {
    return businesses
      .findById(id)
      .orElseThrow(() -> notFound("Business not found."));
  }

  private void ensureCapacity(Plan p, Long businessId, int slots) {
    if(properties.countByBusinessIdAndStatusNot(businessId,"Archived")>slots || properties.findByBusinessIdOrderById(businessId).stream().filter(x->!"Archived".equals(x.getStatus())).anyMatch(x->beds.countByBusinessIdAndRoom_Property_Id(businessId,x.getId())>p.getBedLimit()) || planService.staffCount(businessId)>p.getStaffLimit()) throw bad("Your current usage exceeds this plan. Reduce usage or choose a higher plan.");
  }

  private Plan plan(String name) {
    return plans
      .findByName(name == null ? "" : name)
      .orElseThrow(() -> bad("Invalid plan."));
  }

  private String cycle(String c) {
    if (c == null || !Set.of("MONTHLY", "ANNUAL").contains(c)) throw bad(
      "Invalid billing cycle."
    );
    return c;
  }

  private BigDecimal price(Plan p, String cycle) {
    return "ANNUAL".equals(cycle) ? p.getAnnualPrice() : p.getMonthlyPrice();
  }

  private long paise(BigDecimal amount) {
    return amount
      .multiply(BigDecimal.valueOf(100))
      .setScale(0, RoundingMode.HALF_UP)
      .longValueExact();
  }

  private BigDecimal decimal(Object x) {
    try {
      BigDecimal v = new BigDecimal(String.valueOf(x));
      if (v.signum() < 0) throw bad("Price cannot be negative.");
      return v.setScale(2, RoundingMode.HALF_UP);
    } catch (NumberFormatException e) {
      throw bad("Invalid price.");
    }
  }

  private int integer(Object x) {
    try {
      int v = Integer.parseInt(String.valueOf(x));
      if (v < 1) throw bad("Limit must be positive.");
      return v;
    } catch (NumberFormatException e) {
      throw bad("Invalid limit.");
    }
  }

  private String clean(String value, int max) {
    if (value == null) return "";
    if (value.trim().length() > max) throw bad(
      "Text must be at most " + max + " characters."
    );
    return value.trim();
  }

  private String required(String value, int max, String message) {
    String s = clean(value, max);
    if (s.isBlank()) throw bad(message);
    return s;
  }

  private Map<String, Object> planDto(Plan p) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", p.getId());
    m.put("name", p.getName());
    m.put("monthlyPrice", p.getMonthlyPrice());
    m.put("annualPrice", p.getAnnualPrice());
    m.put("propertyLimit", 1);
    m.put("bedLimit", p.getBedLimit());
    m.put("staffLimit", p.getStaffLimit());
    m.put("storageMb", p.getStorageMb());
    m.put("reporting", p.isReporting());
    m.put("integrations", p.isIntegrations());
    return m;
  }

  private Map<String, Object> subscriptionDto(Subscription s) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", s.getId());
    m.put("plan", s.getPlan());
    m.put("cycle", s.getCycle());
    m.put("propertySlots", PropertySubscriptionCalculator.slots(s.getPropertySlots()));
    m.put("status", access.effective(s));
    m.put("trialEnds", s.getTrialEnds());
    m.put("startsAt", s.getStartsAt());
    m.put("endsAt", s.getEndsAt());
    m.put("graceEnds", s.getGraceEnds());
    m.put("amount", s.getAmount());
    m.put("billingMode", s.getBillingMode());
    m.put(
      "daysRemaining",
      s.getTrialEnds() != null && "TRIAL".equals(access.effective(s))
        ? Math.max(
          0,
          ChronoUnit.DAYS.between(Instant.now(), s.getTrialEnds()) + 1
        )
        : null
    );
    return m;
  }

  private Map<String, Object> invoiceDto(SubscriptionInvoice i) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", i.getId());
    m.put("businessId", i.getBusinessId());
    businesses
      .findById(i.getBusinessId())
      .ifPresent(b -> {
        m.put("business", b.getName());
        m.put("businessEmail", b.getEmail());
      });
    m.put("plan", i.getPlan());
    m.put("cycle", i.getCycle());
    m.put("quantity", PropertySubscriptionCalculator.slots(i.getQuantity()));
    m.put("kind", i.getKind());
    m.put("amount", i.getAmount());
    m.put("currency", i.getCurrency());
    m.put("status", i.getStatus());
    m.put("provider", i.getProvider());
    m.put("orderId", i.getProviderOrderId());
    m.put("paymentId", i.getProviderPaymentId());
    m.put("reference", i.getReference());
    m.put("notes", i.getNotes());
    m.put("createdAt", i.getCreatedAt());
    m.put("paidAt", i.getPaidAt());
    return m;
  }

  private Map<String, Object> requestDto(PlanRequest r) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", r.getId());
    m.put("businessId", r.getBusinessId());
    m.put(
      "business",
      businesses
        .findById(r.getBusinessId())
        .map(Business::getName)
        .orElse("Business")
    );
    m.put("plan", r.getPlan());
    m.put("cycle", r.getCycle());
    m.put("status", r.getStatus());
    m.put("createdAt", r.getCreatedAt());
    return m;
  }

  private ResponseStatusException bad(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  private ResponseStatusException notFound(String message) {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
  }
}
