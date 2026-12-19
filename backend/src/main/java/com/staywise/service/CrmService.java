package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import com.staywise.web.CrmRequests;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CrmService {

  private static final List<String> STAGE_ORDER = List.of(
    "New Enquiry",
    "Contacted",
    "Visit Scheduled",
    "Visited",
    "Interested",
    "Booking Confirmed",
    "Converted",
    "Lost"
  );
  private static final Set<String> STAGES = Set.copyOf(STAGE_ORDER);
  private static final DateTimeFormatter FOLLOWUP_TIME = DateTimeFormatter
    .ofPattern("d MMM, h:mm a", Locale.ENGLISH)
    .withZone(ZoneId.of("Asia/Kolkata"));
  private static final Set<String> ACTIVITY_TYPES = Set.of(
    "Call",
    "WhatsApp",
    "Email",
    "Visit",
    "Note",
    "System"
  );
  private final RecordRepository records;
  private final CrmActivityRepository activities;
  private final CrmFollowupRepository followups;
  private final PropertyRepository properties;
  private final BedRepository beds;
  private final TenantRepository tenants;
  private final UserRepository users;
  private final UserPropertyRepository assignments;
  private final LedgerRepository ledger;
  private final TenantGuard guard;
  private final AuditService audit;
  private final BusinessRepository businesses;

  public CrmService(
    RecordRepository records,
    CrmActivityRepository activities,
    CrmFollowupRepository followups,
    PropertyRepository properties,
    BedRepository beds,
    TenantRepository tenants,
    UserRepository users,
    UserPropertyRepository assignments,
    LedgerRepository ledger,
    TenantGuard guard,
    AuditService audit,
    BusinessRepository businesses
  ) {
    this.records = records;
    this.activities = activities;
    this.followups = followups;
    this.properties = properties;
    this.beds = beds;
    this.tenants = tenants;
    this.users = users;
    this.assignments = assignments;
    this.ledger = ledger;
    this.guard = guard;
    this.audit = audit;
    this.businesses = businesses;
  }

  public List<Map<String, Object>> leads() {
    guard.authorize("enquiries", "VIEW");
    List<CrmFollowup> open = followups.findByBusinessIdAndStatusOrderByDueAtAsc(guard.business(), "OPEN");
    return records
      .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "enquiries")
      .stream()
      .filter(r -> guard.canAccessRecord(r.getPropertyId()))
      .map(r -> {
        Map<String, Object> m = leadDto(r);
        open
          .stream()
          .filter(f -> Objects.equals(f.getLeadId(), r.getId()))
          .findFirst()
          .ifPresent(f -> m.put("nextFollowUp", followupDto(f)));
        return m;
      })
      .toList();
  }

  public Map<String, Object> lead(Long id) {
    guard.authorize("enquiries", "VIEW");
    WorkspaceRecord r = record(id, "enquiries");
    guard.property(r.getPropertyId());
    if (!guard.canAccessRecord(r.getPropertyId())) throw forbidden();
    Map<String, Object> m = leadDto(r);
    m.put(
      "activities",
      activities
        .findByBusinessIdAndLeadIdOrderByIdDesc(guard.business(), id)
        .stream()
        .map(this::activityDto)
        .toList()
    );
    List<CrmFollowup> leadFollowups = followups.findByBusinessIdAndLeadIdOrderByDueAtAsc(
      guard.business(),
      id
    );
    m.put("followups", leadFollowups.stream().map(this::followupDto).toList());
    leadFollowups
      .stream()
      .filter(f -> f.getStatus().equals("OPEN"))
      .findFirst()
      .ifPresent(f -> m.put("nextFollowUp", followupDto(f)));
    m.put(
      "bookings",
      records
        .findByBusinessIdAndLeadIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), id, "bookings")
        .stream()
        .filter(b -> guard.canAccessRecord(b.getPropertyId()))
        .map(this::bookingDto)
        .toList()
    );
    return m;
  }

  public List<Map<String, Object>> assignees() {
    guard.authorize("enquiries", "VIEW");
    return users
      .findByBusinessId(guard.business())
      .stream()
      .filter(AppUser::isEnabled)
      .map(u -> {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("name", u.getName());
        m.put("role", u.getRole().name());
        m.put(
          "propertyIds",
          assignments
            .findByBusinessIdAndUserId(guard.business(), u.getId())
            .stream()
            .map(a -> a.getPropertyId())
            .toList()
        );
        return m;
      })
      .toList();
  }

  @Transactional
  public Map<String, Object> create(CrmRequests.Lead r) {
    guard.authorize("enquiries", "CREATE");
    businesses.lockById(guard.business()).orElseThrow(() -> bad("Business not found."));
    property(r.propertyId());
    String phone = normalize(r.phone());
    if (phone.length() < 10 || phone.length() > 12) throw bad("Enter a valid mobile number.");
    var duplicate = records
      .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "enquiries")
      .stream()
      .filter(x -> normalize(x.getPhone()).equals(phone))
      .findFirst();
    if (duplicate.isPresent()) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "An enquiry already exists for this mobile number (ID " + duplicate.get().getId() + ")."
    );
    WorkspaceRecord x = new WorkspaceRecord();
    x.setBusinessId(guard.business());
    x.setModule("enquiries");
    x.setStatus("New Enquiry");
    apply(x, r);
    x = records.save(x);
    event(x.getId(), null, "System", "Enquiry created");
    audit.log("enquiries", "CREATE", x.getId(), "Created enquiry " + x.getName(), x.getPropertyId());
    return leadDto(x);
  }

  @Transactional
  public Map<String, Object> update(Long id, CrmRequests.Lead r) {
    guard.authorize("enquiries", "EDIT");
    businesses.lockById(guard.business()).orElseThrow(() -> bad("Business not found."));
    WorkspaceRecord x = records
      .lockById(id, guard.business(), "enquiries")
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Enquiry not found."));
    guard.property(x.getPropertyId());
    property(r.propertyId());
    String phone = normalize(r.phone());
    if (phone.length() < 10 || phone.length() > 12) throw bad("Enter a valid mobile number.");
    if (
      records
        .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "enquiries")
        .stream()
        .anyMatch(v -> !Objects.equals(v.getId(), id) && normalize(v.getPhone()).equals(phone))
    ) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This mobile number already belongs to another enquiry."
    );
    if (
      x.getStatus().equals("Booking Confirmed") &&
      r.propertyId() != null &&
      !Objects.equals(x.getPropertyId(), r.propertyId())
    ) throw bad("Cancel the confirmed booking before changing the enquiry property.");
    String old = x.getStatus();
    String next = r.status() == null ? old : r.status();
    String reason = r.lostReason() == null ? x.getLostReason() : r.lostReason();
    validateStage(x, next, reason);
    apply(x, r);
    changeStage(x, next, reason);
    records.save(x);
    audit.log("enquiries", "EDIT", id, "Updated enquiry " + x.getName(), x.getPropertyId());
    return leadDto(x);
  }

  @Transactional
  public Map<String, Object> stage(Long id, CrmRequests.Stage r) {
    guard.authorize("enquiries", "EDIT");
    WorkspaceRecord x = records
      .lockById(id, guard.business(), "enquiries")
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Enquiry not found."));
    guard.property(x.getPropertyId());
    String reason = r.lostReason() == null ? x.getLostReason() : r.lostReason();
    validateStage(x, r.status(), reason);
    changeStage(x, r.status(), reason);
    records.save(x);
    audit.log("enquiries", "EDIT", id, "Updated enquiry " + x.getName(), x.getPropertyId());
    return leadDto(x);
  }

  private void validateStage(WorkspaceRecord x, String status, String lostReason) {
    if (!STAGES.contains(status)) throw bad("Invalid enquiry stage.");
    if (Set.of("Booking Confirmed", "Converted").contains(status) && !status.equals(x.getStatus())) throw bad(
      "Use the booking and conversion workflow to change to this stage."
    );
    if (x.getStatus().equals("Converted") && !status.equals("Converted")) throw bad(
      "Converted enquiries cannot be reopened."
    );
    if (x.getStatus().equals("Booking Confirmed") && !status.equals("Booking Confirmed")) throw bad(
      "Cancel the confirmed booking before changing this enquiry stage."
    );
    if (status.equals("Lost") && (lostReason == null || lostReason.isBlank())) throw bad(
      "A lost reason is required."
    );
  }

  private void changeStage(WorkspaceRecord x, String status, String lostReason) {
    String old = x.getStatus();
    if (!Objects.equals(old, status)) {
      event(
        x.getId(),
        null,
        "System",
        "Stage changed from " + old + " to " + status + (status.equals("Lost") ? ": " + lostReason : "")
      );
      if (status.equals("Lost")) closeFollowups(x.getId());
    } else if (
      status.equals("Lost") && lostReason != null && !Objects.equals(lostReason, x.getLostReason())
    ) event(x.getId(), null, "System", "Lost reason updated: " + lostReason);
    x.setStatus(status);
    x.setLostReason(status.equals("Lost") ? lostReason : null);
  }

  private void closeFollowups(Long leadId) {
    followups
      .findByBusinessIdAndLeadIdOrderByDueAtAsc(guard.business(), leadId)
      .stream()
      .filter(f -> f.getStatus().equals("OPEN"))
      .forEach(f -> {
        f.setStatus("CANCELLED");
        followups.save(f);
      });
  }

  @Transactional
  public Map<String, Object> activity(Long id, CrmRequests.Activity r) {
    guard.authorize("enquiries", "EDIT");
    WorkspaceRecord x = record(id, "enquiries");
    guard.property(x.getPropertyId());
    if (!ACTIVITY_TYPES.contains(r.type())) throw bad("Invalid activity type.");
    CrmActivity a = event(id, x.getTenantId(), r.type(), r.note().trim());
    return activityDto(a);
  }

  @Transactional
  public Map<String, Object> followup(Long id, CrmRequests.Followup r) {
    guard.authorize("enquiries", "EDIT");
    WorkspaceRecord x = record(id, "enquiries");
    guard.property(x.getPropertyId());
    if (Set.of("Converted", "Lost").contains(x.getStatus())) throw bad(
      "Follow-ups cannot be scheduled for a closed enquiry."
    );
    if (r.dueAt().isBefore(Instant.now().minusSeconds(60))) throw bad(
      "Follow-up date must be in the future."
    );
    Long assignee = r.assignedUserId() == null
      ? x.getAssignedUserId()
      : Objects.equals(r.assignedUserId(), 0L) ? null : r.assignedUserId();
    if (assignee != null) assignee(assignee, x.getPropertyId());
    CrmFollowup f = new CrmFollowup();
    f.setBusinessId(guard.business());
    f.setLeadId(id);
    f.setAssignedUserId(assignee);
    f.setDueAt(r.dueAt());
    f.setNote(r.note());
    f = followups.save(f);
    event(id, null, "System", "Follow-up scheduled for " + FOLLOWUP_TIME.format(r.dueAt()));
    return followupDto(f);
  }

  public List<Map<String, Object>> due() {
    guard.authorize("enquiries", "VIEW");
    return followups
      .findByBusinessIdAndStatusOrderByDueAtAsc(guard.business(), "OPEN")
      .stream()
      .filter(f -> {
        WorkspaceRecord x = records
          .findByIdAndBusinessIdAndModuleAndDeletedFalse(f.getLeadId(), guard.business(), "enquiries")
          .orElse(null);
        return x != null && guard.canAccessRecord(x.getPropertyId());
      })
      .map(this::followupDto)
      .toList();
  }

  @Transactional
  public Map<String, Object> complete(Long id) {
    guard.authorize("enquiries", "EDIT");
    CrmFollowup f = followups
      .findByIdAndBusinessId(id, guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Follow-up not found."));
    WorkspaceRecord x = record(f.getLeadId(), "enquiries");
    guard.property(x.getPropertyId());
    if (!f.getStatus().equals("OPEN")) return followupDto(f);
    f.setStatus("DONE");
    f.setCompletedAt(Instant.now());
    followups.save(f);
    event(x.getId(), null, "System", "Follow-up completed");
    return followupDto(f);
  }

  @Transactional
  public Map<String, Object> reschedule(Long id, CrmRequests.Followup r) {
    guard.authorize("enquiries", "EDIT");
    CrmFollowup f = followups
      .findByIdAndBusinessId(id, guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Follow-up not found."));
    WorkspaceRecord x = record(f.getLeadId(), "enquiries");
    guard.property(x.getPropertyId());
    if (!f.getStatus().equals("OPEN")) throw bad("Only open follow-ups can be rescheduled.");
    if (r.dueAt().isBefore(Instant.now().minusSeconds(60))) throw bad(
      "Follow-up date must be in the future."
    );
    Long owner = r.assignedUserId() == null
      ? f.getAssignedUserId()
      : Objects.equals(r.assignedUserId(), 0L) ? null : r.assignedUserId();
    if (owner != null) assignee(owner, x.getPropertyId());
    f.setDueAt(r.dueAt());
    f.setNote(r.note());
    f.setAssignedUserId(owner);
    followups.save(f);
    event(x.getId(), null, "System", "Follow-up rescheduled");
    return followupDto(f);
  }

  @Transactional
  public Map<String, Object> cancelFollowup(Long id) {
    guard.authorize("enquiries", "EDIT");
    CrmFollowup f = followups
      .findByIdAndBusinessId(id, guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Follow-up not found."));
    WorkspaceRecord x = record(f.getLeadId(), "enquiries");
    guard.property(x.getPropertyId());
    if (!f.getStatus().equals("OPEN")) return followupDto(f);
    f.setStatus("CANCELLED");
    followups.save(f);
    event(x.getId(), null, "System", "Follow-up cancelled");
    return followupDto(f);
  }

  public List<Map<String, Object>> bookings() {
    guard.authorize("bookings", "VIEW");
    return records
      .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "bookings")
      .stream()
      .filter(r -> guard.canAccessRecord(r.getPropertyId()))
      .map(this::bookingDto)
      .toList();
  }

  @Transactional
  public Map<String, Object> book(CrmRequests.Booking r) {
    guard.authorize("bookings", "CREATE");
    WorkspaceRecord lead = records
      .lockById(r.leadId(), guard.business(), "enquiries")
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Enquiry not found."));
    guard.property(lead.getPropertyId());
    property(r.propertyId());
    if (lead.getPropertyId() != null && !Objects.equals(lead.getPropertyId(), r.propertyId())) throw bad(
      "The booking property must match the enquiry property."
    );
    if (Set.of("Converted", "Lost").contains(lead.getStatus())) throw bad("This enquiry is closed.");
    if (lead.getStatus().equals("Booking Confirmed")) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This enquiry already has a confirmed booking."
    );
    var active = records
      .findByBusinessIdAndLeadIdAndModuleAndDeletedFalseOrderByIdDesc(
        guard.business(),
        lead.getId(),
        "bookings"
      )
      .stream()
      .filter(b -> b.getStatus().equals("Confirmed"))
      .findFirst();
    if (active.isPresent()) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This enquiry already has a confirmed booking."
    );
    Bed bed = beds
      .lockById(r.bedId(), guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Bed not found."));
    if (!Objects.equals(bed.getRoom().getProperty().getId(), r.propertyId())) throw bad(
      "The bed belongs to another property."
    );
    guard.property(r.propertyId());
    if (!bed.getStatus().equals("Available")) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This bed is not available."
    );
    WorkspaceRecord b = new WorkspaceRecord();
    b.setBusinessId(guard.business());
    b.setModule("bookings");
    b.setName(lead.getName());
    b.setStatus("Confirmed");
    b.setLeadId(lead.getId());
    b.setBedId(bed.getId());
    b.setPropertyId(r.propertyId());
    b.setProperty(properties.findById(r.propertyId()).orElseThrow().getName());
    b.setDate(r.date());
    b.setAmount(r.amount() == null ? BigDecimal.ZERO : r.amount());
    b.setDescription(r.notes());
    b = records.save(b);
    bed.setStatus("Reserved");
    bed.setTenant(lead.getName());
    bed.setReservationId(b.getId());
    beds.save(bed);
    if (lead.getPropertyId() == null) {
      lead.setPropertyId(r.propertyId());
      lead.setProperty(b.getProperty());
    }
    lead.setStatus("Booking Confirmed");
    records.save(lead);
    event(lead.getId(), null, "System", "Bed " + bed.getNumber() + " reserved for " + r.date());
    audit.log("bookings", "CREATE", b.getId(), "Reserved bed for " + lead.getName(), b.getPropertyId());
    return bookingDto(b);
  }

  @Transactional
  public Map<String, Object> cancelBooking(Long id) {
    guard.authorize("bookings", "EDIT");
    WorkspaceRecord b = records
      .lockById(id, guard.business(), "bookings")
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
    guard.property(b.getPropertyId());
    if (b.getStatus().equals("Cancelled")) return bookingDto(b);
    if (b.getStatus().equals("Converted")) throw bad("A converted booking cannot be cancelled.");
    if (b.getBedId() != null) {
      Bed bed = beds.lockById(b.getBedId(), guard.business()).orElseThrow();
      if (Objects.equals(bed.getReservationId(), id) && bed.getStatus().equals("Reserved")) {
        bed.setStatus("Available");
        bed.setTenant(null);
        bed.setTenantId(null);
        bed.setReservationId(null);
        beds.save(bed);
      }
    }
    if (b.getTenantId() != null) {
      tenants
        .findByIdAndBusinessId(b.getTenantId(), guard.business())
        .filter(t -> t.getStatus().equals("Reserved"))
        .ifPresent(t -> {
          t.setStatus("Cancelled");
          tenants.save(t);
        });
    }
    b.setStatus("Cancelled");
    records.save(b);
    if (b.getLeadId() != null) {
      WorkspaceRecord lead = record(b.getLeadId(), "enquiries");
      if (lead.getStatus().equals("Booking Confirmed")) lead.setStatus("Interested");
      if (b.getTenantId() != null && Objects.equals(lead.getTenantId(), b.getTenantId())) lead.setTenantId(
        null
      );
      records.save(lead);
      event(b.getLeadId(), null, "System", "Booking cancelled");
    }
    audit.log("bookings", "EDIT", id, "Cancelled booking " + b.getName(), b.getPropertyId());
    return bookingDto(b);
  }

  @Transactional
  public Map<String, Object> convert(Long leadId, CrmRequests.Conversion r) {
    guard.authorize("tenants", "CREATE");
    WorkspaceRecord lead = records
      .lockById(leadId, guard.business(), "enquiries")
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Enquiry not found."));
    guard.property(lead.getPropertyId());
    if (lead.getTenantId() != null) {
      Tenant existing = tenants.findByIdAndBusinessId(lead.getTenantId(), guard.business()).orElseThrow();
      records
        .findByIdAndBusinessIdAndModuleAndDeletedFalse(r.bookingId(), guard.business(), "bookings")
        .filter(
          b -> Objects.equals(b.getLeadId(), leadId) && Objects.equals(b.getTenantId(), existing.getId())
        )
        .orElseThrow(() -> bad("This enquiry is already linked to another booking."));
      if (!existing.getStatus().equals("Reserved")) return tenantDto(existing);
    }
    WorkspaceRecord b = records
      .lockById(r.bookingId(), guard.business(), "bookings")
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
    if (!Objects.equals(b.getLeadId(), leadId) || !b.getStatus().equals("Confirmed")) throw bad(
      "A confirmed booking for this enquiry is required."
    );
    guard.property(b.getPropertyId());
    if (b.getBedId() == null) throw bad("The booking has no bed assigned.");
    Bed bed = beds.lockById(b.getBedId(), guard.business()).orElseThrow();
    if (
      !bed.getStatus().equals("Reserved") || !Objects.equals(bed.getReservationId(), b.getId())
    ) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "This bed is no longer reserved for this booking."
    );
    Tenant t = b.getTenantId() == null
      ? null
      : tenants.findByIdAndBusinessId(b.getTenantId(), guard.business()).orElse(null);
    if (
      t != null &&
      (!t.getStatus().equals("Reserved") ||
        !Objects.equals(t.getPropertyId(), b.getPropertyId()) ||
        !Objects.equals(t.getBedId(), bed.getId()) ||
        !Objects.equals(bed.getTenantId(), t.getId()))
    ) throw bad("This booking is linked to a different stay.");
    if (t == null) t = new Tenant();
    t.setBusinessId(guard.business());
    t.setPropertyId(b.getPropertyId());
    t.setProperty(b.getProperty());
    t.setRoomId(bed.getRoom().getId());
    t.setRoom(bed.getRoom().getNumber());
    t.setBedId(bed.getId());
    t.setBed(bed.getNumber());
    t.setName(lead.getName());
    t.setEmail(lead.getEmail());
    t.setPhone(lead.getPhone());
    t.setStatus("Active");
    t.setRent(r.rent() == null ? (t.getId() != null ? t.getRent() : bed.getRoom().getRent()) : r.rent());
    t.setDeposit(
      r.deposit() == null
        ? (t.getId() != null
            ? t.getDeposit()
            : properties
              .findByIdAndBusinessId(b.getPropertyId(), guard.business())
              .map(Property::getDeposit)
              .orElse(BigDecimal.ZERO))
        : r.deposit()
    );
    t.setJoined(r.joined());
    t = tenants.save(t);
    bed.setStatus("Occupied");
    bed.setTenant(t.getName());
    bed.setTenantId(t.getId());
    bed.setReservationId(null);
    beds.save(bed);
    b.setTenantId(t.getId());
    b.setStatus("Converted");
    records.save(b);
    lead.setTenantId(t.getId());
    lead.setStatus("Converted");
    records.save(lead);
    closeFollowups(leadId);
    event(leadId, t.getId(), "System", "Enquiry converted and tenant checked in");
    audit.log("tenants", "CREATE", t.getId(), "Checked in " + t.getName(), t.getPropertyId());
    return tenantDto(t);
  }

  public Map<String, Object> tenantProfile(Long id) {
    guard.authorize("tenants", "VIEW");
    Tenant t = tenants
      .findByIdAndBusinessId(id, guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tenant not found."));
    guard.property(t.getPropertyId());
    if (!guard.canAccessRecord(t.getPropertyId())) throw forbidden();
    Map<String, Object> m = tenantDto(t);
    Map<Long, CrmActivity> history = new LinkedHashMap<>();
    activities
      .findByBusinessIdAndTenantIdOrderByIdDesc(guard.business(), id)
      .forEach(a -> history.put(a.getId(), a));
    records
      .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "enquiries")
      .stream()
      .filter(x -> Objects.equals(x.getTenantId(), id))
      .forEach(x -> {
        m.put("lead", leadDto(x));
        activities
          .findByBusinessIdAndLeadIdOrderByIdDesc(guard.business(), x.getId())
          .forEach(a -> history.put(a.getId(), a));
      });
    m.put(
      "activities",
      history
        .values()
        .stream()
        .sorted(Comparator.comparing(CrmActivity::getId).reversed())
        .map(this::activityDto)
        .toList()
    );
    List<LedgerEntry> entries = ledger.findByBusinessIdAndTenantIdOrderByEntryDateDesc(guard.business(), id);
    List<Map<String, Object>> payments = new ArrayList<>(
      entries.stream().filter(e -> !e.getCategory().equals("Security Deposit")).map(this::ledgerDto).toList()
    );
    List<Map<String, Object>> deposits = new ArrayList<>(
      entries.stream().filter(e -> e.getCategory().equals("Security Deposit")).map(this::ledgerDto).toList()
    );
    for (String module : List.of("payments", "deposits")) {
      for (WorkspaceRecord x : records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(
        guard.business(),
        module
      )) {
        if (
          x.getLedgerId() == null &&
          x.getTenantId() == null &&
          Objects.equals(x.getPropertyId(), t.getPropertyId()) &&
          (Objects.equals(x.getName(), t.getName()) ||
            (x.getDescription() != null && x.getDescription().contains(t.getName())))
        ) {
          if (module.equals("payments")) payments.add(recordLedgerDto(x, "Monthly Rent"));
          else deposits.add(recordLedgerDto(x, "Security Deposit"));
        }
      }
    }
    m.put("payments", payments);
    m.put("deposits", deposits);
    var linked = records.findByBusinessIdAndTenantIdAndDeletedFalseOrderByIdDesc(guard.business(), id);
    List<WorkspaceRecord> legacy = new ArrayList<>();
    for (String module : List.of("bookings", "complaints", "agreements", "documents", "visitors")) {
      legacy.addAll(
        records
          .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), module)
          .stream()
          .filter(
            x ->
              x.getTenantId() == null &&
              Objects.equals(x.getPropertyId(), t.getPropertyId()) &&
              (Objects.equals(x.getName(), t.getName()) ||
                (x.getDescription() != null && x.getDescription().contains(t.getName())))
          )
          .toList()
      );
    }
    linked = new ArrayList<>(linked);
    linked.addAll(legacy);
    for (String module : List.of("bookings", "complaints", "agreements", "documents", "visitors")) m.put(
      module,
      linked
        .stream()
        .filter(x -> x.getModule().equals(module))
        .map(x -> module.equals("bookings") ? bookingDto(x) : recordDto(x))
        .toList()
    );
    return m;
  }

  @Transactional
  public Map<String, Object> checkout(Long tenantId, CrmRequests.Checkout r) {
    guard.authorize("tenants", "EDIT");
    Tenant t = tenants
      .lockById(tenantId, guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tenant not found."));
    guard.property(t.getPropertyId());
    if (t.getStatus().equals("Checked Out")) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "Tenant is already checked out."
    );
    if (Set.of("Reserved", "Cancelled").contains(t.getStatus())) throw bad(
      "Use Bookings to cancel a reservation before check-in."
    );
    BigDecimal deductions = r.deductions() == null ? BigDecimal.ZERO : r.deductions();
    BigDecimal refund = r.refund() == null ? BigDecimal.ZERO : r.refund();
    if (
      deductions.compareTo(t.getDeposit()) > 0 || refund.compareTo(t.getDeposit().subtract(deductions)) > 0
    ) throw bad("Refund plus deductions cannot exceed the security deposit.");
    if (r.date().isBefore(t.getJoined())) throw bad("Checkout cannot be before joining date.");
    if (t.getBedId() != null) {
      Bed b = beds.lockById(t.getBedId(), guard.business()).orElseThrow();
      if (Objects.equals(b.getTenantId(), t.getId())) {
        b.setStatus("Available");
        b.setTenant(null);
        b.setTenantId(null);
        b.setReservationId(null);
        beds.save(b);
      }
    }
    for (WorkspaceRecord booking : records.findByBusinessIdAndTenantIdAndDeletedFalseOrderByIdDesc(
      guard.business(),
      tenantId
    )) {
      if (booking.getModule().equals("bookings") && booking.getStatus().equals("Confirmed")) {
        booking.setStatus("Cancelled");
        records.save(booking);
      }
    }
    t.setStatus("Checked Out");
    t.setCheckout(r.date());
    tenants.save(t);
    if (deductions.signum() > 0) {
      LedgerEntry e = new LedgerEntry();
      e.setBusinessId(guard.business());
      e.setPropertyId(t.getPropertyId());
      e.setTenantId(t.getId());
      e.setCategory("Security Deposit");
      e.setStatus("Adjusted");
      e.setAmount(deductions);
      e.setEntryDate(r.date());
      e.setNotes(r.notes() == null ? "Checkout deductions" : r.notes());
      e = ledger.save(e);
      financialRecord(t, "deposits", "Adjusted", deductions, r.date(), e.getId(), r.notes());
    }
    if (refund.signum() > 0) {
      LedgerEntry e = new LedgerEntry();
      e.setBusinessId(guard.business());
      e.setPropertyId(t.getPropertyId());
      e.setTenantId(t.getId());
      e.setCategory("Security Deposit");
      e.setStatus("Refunded");
      e.setAmount(refund);
      e.setEntryDate(r.date());
      e.setNotes(r.notes() == null ? "Checkout refund; deductions " + deductions : r.notes());
      e = ledger.save(e);
      financialRecord(t, "deposits", "Refunded", refund, r.date(), e.getId(), r.notes());
    }
    event(null, t.getId(), "System", "Checked out; refund " + refund + ", deductions " + deductions);
    audit.log("tenants", "EDIT", t.getId(), "Checked out " + t.getName(), t.getPropertyId());
    return tenantDto(t);
  }

  @Transactional
  public Map<String, Object> payment(CrmRequests.Payment r) {
    guard.authorize("payments", "CREATE");
    Tenant t = tenants
      .findByIdAndBusinessId(r.tenantId(), guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tenant not found."));
    guard.property(t.getPropertyId());
    if (
      !Set.of("Monthly Rent", "Security Deposit", "Booking Amount", "Other").contains(r.category())
    ) throw bad("Invalid payment category.");
    if (!Set.of("Paid", "Pending", "Overdue", "Partially Paid").contains(r.status())) throw bad(
      "Invalid payment status."
    );
    String reference = r.reference() == null || r.reference().isBlank() ? null : r.reference().trim();
    if (
      reference != null && ledger.existsByBusinessIdAndReceiptNumber(guard.business(), reference)
    ) throw new ResponseStatusException(HttpStatus.CONFLICT, "This payment reference already exists.");
    LedgerEntry e = new LedgerEntry();
    e.setBusinessId(guard.business());
    e.setPropertyId(t.getPropertyId());
    e.setTenantId(t.getId());
    e.setCategory(r.category());
    e.setStatus(r.category().equals("Security Deposit") && r.status().equals("Paid") ? "Held" : r.status());
    e.setAmount(r.amount());
    e.setEntryDate(r.date());
    e.setMethod(r.method());
    e.setReceiptNumber(reference);
    e.setNotes(r.notes());
    e = ledger.save(e);
    financialRecord(
      t,
      r.category().equals("Security Deposit") ? "deposits" : "payments",
      r.category().equals("Security Deposit") && r.status().equals("Paid") ? "Held" : r.status(),
      r.amount(),
      r.date(),
      e.getId(),
      r.notes()
    );
    event(null, t.getId(), "System", r.category() + " recorded as " + r.status() + ": " + r.amount());
    audit.log("payments", "CREATE", e.getId(), "Recorded " + r.category() + " for " + t.getName(), t.getPropertyId());
    return ledgerDto(e);
  }

  public Map<String, Object> overview(Long propertyId) {
    guard.authorize("enquiries", "VIEW");
    if (propertyId != null) property(propertyId);
    List<WorkspaceRecord> scoped = records
      .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "enquiries")
      .stream()
      .filter(
        x ->
          guard.canAccessRecord(x.getPropertyId()) &&
          (propertyId == null || Objects.equals(propertyId, x.getPropertyId()))
      )
      .toList();
    Set<Long> ids = new HashSet<>();
    scoped.forEach(x -> ids.add(x.getId()));
    List<CrmFollowup> open = followups
      .findByBusinessIdAndStatusOrderByDueAtAsc(guard.business(), "OPEN")
      .stream()
      .filter(f -> ids.contains(f.getLeadId()))
      .toList();
    List<WorkspaceRecord> bookings = records
      .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "bookings")
      .stream()
      .filter(
        x ->
          guard.canAccessRecord(x.getPropertyId()) &&
          (propertyId == null || Objects.equals(propertyId, x.getPropertyId()))
      )
      .toList();
    Map<String, Object> m = new LinkedHashMap<>();
    long converted = scoped.stream().filter(x -> "Converted".equals(x.getStatus())).count();
    long lost = scoped.stream().filter(x -> "Lost".equals(x.getStatus())).count();
    List<WorkspaceRecord> active = scoped
      .stream()
      .filter(x -> !Set.of("Converted", "Lost").contains(x.getStatus()))
      .toList();
    m.put("total", scoped.size());
    m.put("active", active.size());
    m.put("converted", converted);
    m.put("lost", lost);
    m.put("conversionRate", scoped.isEmpty() ? 0 : Math.round((converted * 1000.0) / scoped.size()) / 10.0);
    m.put(
      "pipelineValue",
      active
        .stream()
        .map(x -> x.getAmount() == null ? BigDecimal.ZERO : x.getAmount())
        .reduce(BigDecimal.ZERO, BigDecimal::add)
    );
    m.put("confirmedBookings", bookings.stream().filter(x -> "Confirmed".equals(x.getStatus())).count());
    Instant now = Instant.now();
    ZoneId zone = ZoneId.of("Asia/Kolkata");
    LocalDate today = LocalDate.now(zone);
    m.put("overdue", open.stream().filter(f -> f.getDueAt().isBefore(now)).count());
    m.put(
      "today",
      open
        .stream()
        .filter(f -> !f.getDueAt().isBefore(now) && f.getDueAt().atZone(zone).toLocalDate().equals(today))
        .count()
    );
    m.put(
      "upcoming",
      open
        .stream()
        .filter(f -> !f.getDueAt().isBefore(now) && f.getDueAt().atZone(zone).toLocalDate().isAfter(today))
        .count()
    );
    m.put(
      "stages",
      STAGE_ORDER.stream()
        .map(name ->
          Map.of("name", name, "count", scoped.stream().filter(x -> name.equals(x.getStatus())).count())
        )
        .toList()
    );
    Map<String, Long> sources = new TreeMap<>();
    for (WorkspaceRecord x : scoped) {
      String source = x.getSource() == null || x.getSource().isBlank() ? "Manual" : x.getSource();
      sources.merge(source, 1L, Long::sum);
    }
    m.put(
      "sources",
      sources
        .entrySet()
        .stream()
        .sorted((a, b) -> Long.compare(b.getValue(), a.getValue()))
        .map(e -> Map.of("name", e.getKey(), "count", e.getValue()))
        .toList()
    );
    Map<Long, Map<String, Object>> owners = new LinkedHashMap<>();
    for (WorkspaceRecord x : active) {
      Long id = x.getAssignedUserId() == null ? 0L : x.getAssignedUserId();
      Map<String, Object> o = owners.computeIfAbsent(id, key -> {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("id", key);
        v.put("name", x.getAssignee() == null ? "Unassigned" : x.getAssignee());
        v.put("count", 0L);
        return v;
      });
      o.put("count", (Long) o.get("count") + 1);
    }
    m.put(
      "assignees",
      owners
        .values()
        .stream()
        .sorted((a, b) -> Long.compare((Long) b.get("count"), (Long) a.get("count")))
        .toList()
    );
    m.put("followups", open.stream().limit(8).map(this::followupDto).toList());
    m.put(
      "activities",
      ids.isEmpty()
        ? List.of()
        : activities
          .findTop8ByBusinessIdAndLeadIdInOrderByIdDesc(guard.business(), ids)
          .stream()
          .map(this::activityDto)
          .toList()
    );
    return m;
  }

  private void financialRecord(
    Tenant t,
    String module,
    String status,
    BigDecimal amount,
    LocalDate date,
    Long ledgerId,
    String notes
  ) {
    WorkspaceRecord x = new WorkspaceRecord();
    x.setBusinessId(guard.business());
    x.setModule(module);
    x.setName(t.getName());
    x.setStatus(status);
    x.setPropertyId(t.getPropertyId());
    x.setProperty(t.getProperty());
    x.setTenantId(t.getId());
    x.setAmount(amount);
    x.setDate(date);
    x.setDescription(notes);
    x.setLedgerId(ledgerId);
    records.save(x);
  }

  private void apply(WorkspaceRecord x, CrmRequests.Lead r) {
    x.setName(r.name().trim());
    x.setPhone(r.phone().trim());
    x.setPhoneNormalized(normalize(r.phone()));
    x.setEmail(r.email());
    x.setPropertyId(r.propertyId());
    x.setProperty(
      r.propertyId() == null
        ? "All properties"
        : properties.findByIdAndBusinessId(r.propertyId(), guard.business()).orElseThrow().getName()
    );
    x.setAmount(r.budget());
    if (r.priority() != null && !Set.of("Low", "Medium", "High").contains(r.priority())) throw bad(
      "Invalid enquiry priority."
    );
    x.setSource(r.source() == null || r.source().isBlank() ? "Manual" : r.source().trim());
    x.setPriority(r.priority() == null ? "Medium" : r.priority());
    x.setDescription(r.notes());
    x.setDate(x.getDate() == null ? LocalDate.now() : x.getDate());
    if (r.assignedUserId() != null) x.setAssignedUserId(assignee(r.assignedUserId(), r.propertyId()));
    else x.setAssignedUserId(null);
    x.setAssignee(
      r.assignedUserId() == null
        ? null
        : users.findById(r.assignedUserId()).map(AppUser::getName).orElse(null)
    );
  }

  private Long assignee(Long id, Long propertyId) {
    AppUser u = users.findById(id).orElseThrow(() -> bad("Assignee not found."));
    if (!Objects.equals(u.getBusinessId(), guard.business()) || !u.isEnabled()) throw bad(
      "Assignee is not in your business."
    );
    if (
      propertyId != null &&
      u.getRole() != Role.OWNER &&
      u.getRole() != Role.BUSINESS_ADMIN &&
      !assignments
        .findByBusinessIdAndUserId(guard.business(), id)
        .stream()
        .anyMatch(a -> Objects.equals(a.getPropertyId(), propertyId))
    ) throw bad("Assignee is not assigned to this property.");
    return id;
  }

  private void property(Long id) {
    if (id == null) {
      if (!guard.canAccessRecord(null)) throw bad("Select a property for this enquiry.");
      return;
    }
    Property p = properties
      .findByIdAndBusinessId(id, guard.business())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found."));
    if ("Archived".equals(p.getStatus())) throw bad("This property is archived.");
    guard.property(id);
  }

  private WorkspaceRecord record(Long id, String module) {
    return records
      .findByIdAndBusinessIdAndModuleAndDeletedFalse(id, guard.business(), module)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Record not found."));
  }

  private CrmActivity event(Long leadId, Long tenantId, String type, String note) {
    CrmActivity a = new CrmActivity();
    a.setBusinessId(guard.business());
    a.setLeadId(leadId);
    a.setTenantId(tenantId);
    a.setActorId(guard.principal().userId());
    a.setType(type);
    a.setNote(note);
    return activities.save(a);
  }

  public static String normalize(String phone) {
    if (phone == null) return "";
    String n = phone.replaceAll("[^0-9]", "");
    return n.length() == 12 && n.startsWith("91")
      ? n.substring(2)
      : n.length() == 11 && n.startsWith("0") ? n.substring(1) : n;
  }

  private Map<String, Object> leadDto(WorkspaceRecord x) {
    Map<String, Object> m = recordDto(x);
    m.put("budget", x.getAmount());
    m.put("source", x.getSource() == null || x.getSource().isBlank() ? "Manual" : x.getSource());
    m.put("lostReason", x.getLostReason());
    m.put("assignedUserId", x.getAssignedUserId());
    m.put("tenantId", x.getTenantId());
    return m;
  }

  private Map<String, Object> bookingDto(WorkspaceRecord x) {
    Map<String, Object> m = recordDto(x);
    m.put("leadId", x.getLeadId());
    m.put("bedId", x.getBedId());
    m.put("tenantId", x.getTenantId());
    if (x.getBedId() != null) beds
      .findByIdAndBusinessId(x.getBedId(), guard.business())
      .ifPresent(b -> {
        m.put("room", b.getRoom().getNumber());
        m.put("bed", b.getNumber());
      });
    return m;
  }

  private Map<String, Object> recordDto(WorkspaceRecord x) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", x.getId());
    m.put("name", x.getName());
    m.put("module", x.getModule());
    m.put("status", x.getStatus());
    m.put("property", x.getProperty());
    m.put("propertyId", x.getPropertyId());
    m.put("phone", x.getPhone());
    m.put("email", x.getEmail());
    m.put("amount", x.getAmount());
    m.put("date", x.getDate());
    m.put("description", x.getDescription());
    m.put("assignee", x.getAssignee());
    m.put("priority", x.getPriority());
    m.put("tenantId", x.getTenantId());
    return m;
  }

  private Map<String, Object> activityDto(CrmActivity a) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", a.getId());
    m.put("leadId", a.getLeadId());
    m.put("tenantId", a.getTenantId());
    if (a.getLeadId() != null) records
      .findByIdAndBusinessIdAndModuleAndDeletedFalse(a.getLeadId(), guard.business(), "enquiries")
      .ifPresent(x -> {
        m.put("leadName", x.getName());
        m.put("propertyId", x.getPropertyId());
      });
    m.put("type", a.getType());
    m.put("note", a.getNote());
    m.put("createdAt", a.getCreatedAt());
    m.put(
      "actor",
      a.getActorId() == null
        ? "System"
        : users
          .findById(a.getActorId())
          .filter(u -> Objects.equals(u.getBusinessId(), guard.business()))
          .map(AppUser::getName)
          .orElse("Team member")
    );
    return m;
  }

  private Map<String, Object> followupDto(CrmFollowup f) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", f.getId());
    m.put("leadId", f.getLeadId());
    m.put("assignedUserId", f.getAssignedUserId());
    if (f.getAssignedUserId() != null) users
      .findById(f.getAssignedUserId())
      .filter(u -> Objects.equals(u.getBusinessId(), guard.business()))
      .ifPresent(u -> m.put("assignee", u.getName()));
    records
      .findByIdAndBusinessIdAndModuleAndDeletedFalse(f.getLeadId(), guard.business(), "enquiries")
      .ifPresent(x -> {
        m.put("leadName", x.getName());
        m.put("propertyId", x.getPropertyId());
        m.put("property", x.getProperty());
      });
    m.put("dueAt", f.getDueAt());
    m.put("status", f.getStatus());
    m.put("note", f.getNote());
    m.put("completedAt", f.getCompletedAt());
    return m;
  }

  private Map<String, Object> tenantDto(Tenant t) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", t.getId());
    m.put("name", t.getName());
    m.put("email", t.getEmail());
    m.put("phone", t.getPhone());
    m.put("property", t.getProperty());
    m.put("propertyId", t.getPropertyId());
    m.put("room", t.getRoom());
    m.put("bed", t.getBed());
    m.put("roomId", t.getRoomId());
    m.put("bedId", t.getBedId());
    m.put("status", t.getStatus());
    m.put("rent", t.getRent());
    m.put("deposit", t.getDeposit());
    m.put("joined", t.getJoined());
    m.put("checkout", t.getCheckout());
    return m;
  }

  private Map<String, Object> recordLedgerDto(WorkspaceRecord x, String category) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", -x.getId());
    m.put("category", category);
    m.put("status", x.getStatus());
    m.put("amount", x.getAmount());
    m.put("date", x.getDate());
    m.put("notes", x.getDescription());
    return m;
  }

  private Map<String, Object> ledgerDto(LedgerEntry e) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", e.getId());
    m.put("category", e.getCategory());
    m.put("status", e.getStatus());
    m.put("amount", e.getAmount());
    m.put("date", e.getEntryDate());
    m.put("method", e.getMethod());
    m.put("reference", e.getReceiptNumber());
    m.put("notes", e.getNotes());
    return m;
  }

  private ResponseStatusException bad(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  private ResponseStatusException forbidden() {
    return new ResponseStatusException(HttpStatus.FORBIDDEN, "This record is not assigned to you.");
  }
}
