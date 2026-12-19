package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReportService {
  private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
  private static final Set<String> TYPES = Set.of("summary", "revenue", "rent-collection", "pending-dues", "overdue-payments", "expenses", "profit-loss", "occupancy", "vacant-beds", "property-performance", "tenant-history", "deposit-liabilities", "refunds", "staff-performance", "enquiry-conversion");
  private static final Set<String> PENDING = Set.of("Pending", "Overdue", "Partially Paid");
  private final RecordRepository records;
  private final TenantRepository tenants;
  private final PropertyRepository properties;
  private final BedRepository beds;
  private final LedgerRepository ledger;
  private final CrmFollowupRepository followups;
  private final UserRepository users;
  private final TenantGuard guard;

  public ReportService(RecordRepository records, TenantRepository tenants, PropertyRepository properties, BedRepository beds, LedgerRepository ledger, CrmFollowupRepository followups, UserRepository users, TenantGuard guard) {
    this.records = records; this.tenants = tenants; this.properties = properties; this.beds = beds; this.ledger = ledger; this.followups = followups; this.users = users; this.guard = guard;
  }

  public record Range(LocalDate start, LocalDate end) {}
  public static Range range(String period, LocalDate from, LocalDate to) {
    if ("Custom".equalsIgnoreCase(period) && (from == null || to == null)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select both start and end dates.");
    LocalDate end = to == null ? LocalDate.now(INDIA) : to;
    LocalDate start = from;
    if (start == null) start = switch (period == null ? "This month" : period) {
      case "Today" -> end;
      case "This week" -> end.minusDays(6);
      case "This quarter" -> end.withDayOfMonth(1).minusMonths((end.getMonthValue() - 1) % 3);
      case "This year" -> end.withDayOfYear(1);
      default -> end.withDayOfMonth(1);
    };
    if (start.isAfter(end)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a valid date range. Start date must be on or before end date.");
    return new Range(start, end);
  }

  public Map<String, Object> get(String type, Long propertyId, String period, LocalDate from, LocalDate to) {
    if (!TYPES.contains(type)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown report.");
    guard.authorize("reports", "VIEW");
    if (propertyId != null) { guard.property(propertyId); properties.findByIdAndBusinessId(propertyId, guard.business()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found.")); }
    if (type.equals("tenant-history")) guard.authorize("tenants", "VIEW");
    if (type.equals("enquiry-conversion") || type.equals("staff-performance")) guard.authorize("enquiries", "VIEW");
    if (type.equals("staff-performance")) guard.authorize("staff", "VIEW");
    Range range = range(period, from, to);
    List<WorkspaceRecord> allPayments = records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "payments"), allInvoices = records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "invoices"), allDeposits = records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), "deposits");
    Set<Long> linked = new HashSet<>(); for (List<WorkspaceRecord> group : List.of(allPayments, allInvoices, allDeposits)) for (WorkspaceRecord r : group) if (r.getLedgerId() != null) linked.add(r.getLedgerId());
    List<WorkspaceRecord> payments = new ArrayList<>(allPayments.stream().filter(r -> property(r.getPropertyId(), propertyId) && in(r.getDate(), range)).toList()), invoices = new ArrayList<>(allInvoices.stream().filter(r -> property(r.getPropertyId(), propertyId) && in(r.getDate(), range)).toList()), deposits = new ArrayList<>(allDeposits.stream().filter(r -> property(r.getPropertyId(), propertyId) && in(r.getDate(), range)).toList());
    List<LedgerEntry> entries = (propertyId == null ? ledger.findByBusinessIdAndEntryDateBetween(guard.business(), range.start(), range.end()) : ledger.findByBusinessIdAndPropertyIdAndEntryDateBetween(guard.business(), propertyId, range.start(), range.end()));
    for (LedgerEntry e : entries) { if (linked.contains(e.getId()) || !property(e.getPropertyId(), propertyId)) continue; WorkspaceRecord r = ledgerRecord(e); switch (r.getModule()) { case "payments" -> payments.add(r); case "invoices" -> invoices.add(r); case "deposits" -> deposits.add(r); default -> {} } }
    List<WorkspaceRecord> paidPayments = payments.stream().filter(this::paid).toList();
    List<WorkspaceRecord> paidInvoices = invoices.stream().filter(r -> paid(r) && !matched(r, paidPayments)).toList();
    List<WorkspaceRecord> pendingPayments = payments.stream().filter(this::pending).toList();
    List<WorkspaceRecord> paidOrPending = combine(paidPayments, pendingPayments);
    List<WorkspaceRecord> pendingInvoices = invoices.stream().filter(r -> pending(r) && !matched(r, pendingPayments)).map(r -> invoiceBalance(r, paidPayments)).filter(r -> amount(r).signum()>0).toList();
    List<WorkspaceRecord> operating = combine(paidPayments, paidInvoices);
    List<WorkspaceRecord> expenses = dated("expenses", propertyId, range).stream().filter(r -> Set.of("Approved", "Paid").contains(r.getStatus())).toList();
    BigDecimal revenue = sum(operating), pending = sum(combine(pendingPayments, pendingInvoices)), expense = sum(expenses);
    List<Map<String, Object>> rows = new ArrayList<>();
    switch (type) {
      case "summary" -> rows.add(row("revenue", revenue, "pending", pending, "expenses", expense, "income", revenue.subtract(expense)));
      case "revenue" -> { rows.add(row("metric", "Collected operating revenue", "amount", revenue)); rows.add(row("metric", "Pending operating dues", "amount", pending)); }
      case "rent-collection" -> rows.addAll(paidPayments.stream().map(this::recordRow).toList());
      case "pending-dues" -> rows.addAll(combine(pendingPayments, pendingInvoices).stream().map(this::recordRow).toList());
      case "overdue-payments" -> rows.addAll(combine(payments, invoices.stream().filter(i -> !matched(i, payments)).toList()).stream().filter(r -> "Overdue".equals(r.getStatus()) && operating(r)).map(this::recordRow).toList());
      case "expenses" -> rows.addAll(expenses.stream().map(this::recordRow).toList());
      case "profit-loss" -> { rows.add(row("metric", "Collected operating revenue", "amount", revenue)); rows.add(row("metric", "Operating expenses", "amount", expense)); rows.add(row("metric", "Net operating income", "amount", revenue.subtract(expense))); }
      case "occupancy" -> { List<Property> ps = scopedProperties(propertyId); long total = ps.stream().mapToLong(this::bedCount).sum(), occupied = ps.stream().mapToLong(this::occupied).sum(); rows.add(row("metric", "Total beds", "value", total)); rows.add(row("metric", "Occupied beds", "value", occupied)); rows.add(row("metric", "Occupancy percentage", "value", percent(occupied, total))); }
      case "vacant-beds" -> scopedProperties(propertyId).forEach(p -> rows.add(row("property", p.getName(), "propertyId", p.getId(), "available", Math.max(0, bedCount(p) - occupied(p)))));
      case "property-performance" -> scopedProperties(propertyId).forEach(p -> { long total = bedCount(p), occupied = occupied(p); rows.add(row("property", p.getName(), "propertyId", p.getId(), "beds", total, "occupied", occupied, "available", Math.max(0, total - occupied), "occupancy", percent(occupied, total), "revenue", sum(operating.stream().filter(r -> Objects.equals(r.getPropertyId(), p.getId())).toList()))); });
      case "tenant-history" -> tenants.findByBusinessIdOrderByIdDesc(guard.business()).stream().filter(t -> property(t.getPropertyId(), propertyId) && (in(t.getJoined(), range) || in(t.getCheckout(), range))).forEach(t -> rows.add(row("id", t.getId(), "name", t.getName(), "property", t.getProperty(), "propertyId", t.getPropertyId(), "room", t.getRoom(), "bed", t.getBed(), "status", t.getStatus(), "joined", t.getJoined(), "checkout", t.getCheckout(), "rent", t.getRent(), "deposit", t.getDeposit())));
      case "deposit-liabilities" -> rows.addAll(deposits.stream().filter(r -> Set.of("Held", "Partially Refunded").contains(r.getStatus())).map(this::recordRow).toList());
      case "refunds" -> rows.addAll(deposits.stream().filter(r -> Set.of("Refunded", "Partially Refunded").contains(r.getStatus())).map(this::recordRow).toList());
      case "staff-performance" -> rows.addAll(staff(propertyId, range));
      case "enquiry-conversion" -> rows.addAll(conversion(propertyId, range));
      default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown report.");
    }
    Map<String, Object> response = new LinkedHashMap<>(); response.put("start", range.start().toString()); response.put("end", range.end().toString()); response.put("rows", rows); return response;
  }

  private List<Property> scopedProperties(Long propertyId) { return properties.findByBusinessIdOrderById(guard.business()).stream().filter(p -> !"Archived".equals(p.getStatus()) && (propertyId == null || Objects.equals(propertyId, p.getId())) && guard.canAccess(p.getId())).toList(); }
  private long bedCount(Property p) { return beds.countByBusinessIdAndRoom_Property_Id(guard.business(), p.getId()); }
  private long occupied(Property p) { return beds.countByBusinessIdAndRoom_Property_IdAndStatus(guard.business(), p.getId(), "Occupied"); }
  private double percent(long value, long total) { return total == 0 ? 0 : Math.round(value * 1000.0 / total) / 10.0; }
  private boolean property(Long id, Long selected) { return (selected == null || Objects.equals(selected, id)) && guard.canAccessRecord(id); }
  private WorkspaceRecord ledgerRecord(LedgerEntry e) {
    boolean deposit = "Security Deposit".equals(e.getCategory()); boolean invoice = !deposit && e.getInvoiceNumber() != null && !e.getInvoiceNumber().isBlank() && (e.getReceiptNumber() == null || e.getReceiptNumber().isBlank()) && PENDING.contains(e.getStatus());
    WorkspaceRecord r = new WorkspaceRecord(); r.setBusinessId(e.getBusinessId()); r.setModule(deposit ? "deposits" : invoice ? "invoices" : "payments"); r.setName(invoice ? e.getInvoiceNumber() : e.getTenantId() == null ? e.getCategory() : tenants.findByIdAndBusinessId(e.getTenantId(), e.getBusinessId()).map(Tenant::getName).orElse(e.getCategory())); r.setPropertyId(e.getPropertyId()); r.setProperty(e.getPropertyId() == null ? "All properties" : properties.findByIdAndBusinessId(e.getPropertyId(), e.getBusinessId()).map(Property::getName).orElse("All properties")); r.setTenantId(e.getTenantId()); r.setStatus(deposit && "Paid".equals(e.getStatus()) ? "Held" : e.getStatus()); r.setAmount(e.getAmount()); r.setDate(e.getEntryDate());r.setDueDate(e.getDueDate()); r.setDescription(e.getNotes()); r.setLedgerId(e.getId()); return r;
  }
  private boolean in(LocalDate value, Range range) { return value != null && !value.isBefore(range.start()) && !value.isAfter(range.end()); }
  private List<WorkspaceRecord> dated(String module, Long selected, Range range) { return records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), module).stream().filter(r -> property(r.getPropertyId(), selected) && in(r.getDate(), range)).toList(); }
  private List<WorkspaceRecord> list(String module, Long selected) { return records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(guard.business(), module).stream().filter(r -> property(r.getPropertyId(), selected)).toList(); }
  private boolean operating(WorkspaceRecord r) { return !Set.of("Security Deposit", "Booking Amount").contains(category(r)); }
  private boolean paid(WorkspaceRecord r) { return "Paid".equals(r.getStatus()) && operating(r); }
  private boolean pending(WorkspaceRecord r) { return PENDING.contains(r.getStatus()) && operating(r); }
  private BigDecimal amount(WorkspaceRecord r) { return r.getAmount() == null ? BigDecimal.ZERO : r.getAmount(); }
  private BigDecimal sum(List<WorkspaceRecord> list) { return list.stream().map(this::amount).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP); }
  private String reference(WorkspaceRecord r) { return r.getLedgerId() == null ? "" : ledger.findById(r.getLedgerId()).filter(e -> Objects.equals(e.getBusinessId(), guard.business())).map(LedgerEntry::getReceiptNumber).orElse(""); }
  private String category(WorkspaceRecord r) { if (r.getModule().equals("deposits")) return "Security Deposit"; return r.getLedgerId() == null ? "Monthly Rent" : ledger.findById(r.getLedgerId()).filter(e -> Objects.equals(e.getBusinessId(), guard.business())).map(LedgerEntry::getCategory).orElse("Monthly Rent"); }
  private String method(WorkspaceRecord r) { return r.getLedgerId() == null ? "" : ledger.findById(r.getLedgerId()).filter(e -> Objects.equals(e.getBusinessId(), guard.business())).map(LedgerEntry::getMethod).orElse(""); }
  private boolean sameCycle(WorkspaceRecord a,WorkspaceRecord b){return a.getTenantId()!=null&&Objects.equals(a.getTenantId(),b.getTenantId())&&a.getDate()!=null&&b.getDate()!=null&&RentCalculator.cycle(a.getDueDate()==null?a.getDate():a.getDueDate()).equals(RentCalculator.cycle(b.getDueDate()==null?b.getDate():b.getDueDate()))&&"Monthly Rent".equals(category(a))&&"Monthly Rent".equals(category(b));}
 private boolean matched(WorkspaceRecord invoice, List<WorkspaceRecord> payments) { return payments.stream().anyMatch(p -> sameCycle(invoice,p) || (invoice.getTenantId() != null && Objects.equals(invoice.getTenantId(), p.getTenantId()) && Objects.equals(invoice.getDate(), p.getDate()) && amount(invoice).compareTo(amount(p)) == 0) || (reference(p) != null && !reference(p).isBlank() && reference(p).trim().equalsIgnoreCase(invoice.getName().trim()))); }
 private WorkspaceRecord invoiceBalance(WorkspaceRecord invoice,List<WorkspaceRecord> payments){BigDecimal paid=payments.stream().filter(p->sameCycle(invoice,p)).map(this::amount).reduce(BigDecimal.ZERO,BigDecimal::add);if(paid.signum()<=0)return invoice;WorkspaceRecord copy=new WorkspaceRecord();copy.setId(invoice.getId());copy.setLedgerId(invoice.getLedgerId());copy.setBusinessId(invoice.getBusinessId());copy.setModule(invoice.getModule());copy.setName(invoice.getName());copy.setProperty(invoice.getProperty());copy.setPropertyId(invoice.getPropertyId());copy.setTenantId(invoice.getTenantId());copy.setStatus(invoice.getStatus());copy.setDate(invoice.getDate());copy.setDueDate(invoice.getDueDate());copy.setDescription(invoice.getDescription());copy.setAmount(amount(invoice).subtract(paid).max(BigDecimal.ZERO));return copy;}
  private List<WorkspaceRecord> combine(List<WorkspaceRecord> a, List<WorkspaceRecord> b) { List<WorkspaceRecord> result = new ArrayList<>(a); result.addAll(b); return result; }
  private Map<String, Object> recordRow(WorkspaceRecord r) { return row("id", r.getId() == null && r.getLedgerId() != null ? "ledger-" + r.getLedgerId() : r.getId(), "name", r.getName(), "property", r.getProperty(), "propertyId", r.getPropertyId(), "date", r.getDate(), "status", r.getStatus(), "category", category(r), "amount", amount(r), "reference", reference(r), "method", method(r), "tenantId", r.getTenantId(), "description", r.getDescription()); }
  private Map<String, Object> row(Object... pairs) { Map<String, Object> m = new LinkedHashMap<>(); for (int i = 0; i < pairs.length; i += 2) m.put(String.valueOf(pairs[i]), pairs[i + 1]); return m; }

  private List<Map<String, Object>> conversion(Long selected, Range range) {
    Map<String, long[]> sources = new TreeMap<>();
    for (WorkspaceRecord r : dated("enquiries", selected, range)) { String key = r.getSource() == null || r.getSource().isBlank() ? "Manual" : r.getSource(); long[] v = sources.computeIfAbsent(key, x -> new long[3]); v[0]++; if ("Converted".equals(r.getStatus())) v[1]++; if ("Lost".equals(r.getStatus())) v[2]++; }
    return sources.entrySet().stream().sorted((a, b) -> Long.compare(b.getValue()[0], a.getValue()[0])).map(e -> row("source", e.getKey(), "enquiries", e.getValue()[0], "converted", e.getValue()[1], "lost", e.getValue()[2], "conversionRate", percent(e.getValue()[1], e.getValue()[0]))).toList();
  }

  private List<Map<String, Object>> staff(Long selected, Range range) {
    Map<String, Map<String, Object>> staff = new LinkedHashMap<>();
    for (WorkspaceRecord r : list("staff", selected)) staff(staff, null, r.getName());
    for (WorkspaceRecord r : dated("enquiries", selected, range)) { Map<String, Object> s = staff(staff, r.getAssignedUserId(), r.getAssignee()); if (s != null) { inc(s, "enquiries"); if ("Converted".equals(r.getStatus())) inc(s, "converted"); } }
    for (CrmFollowup f : followups.findByBusinessIdAndStatusOrderByDueAtAsc(guard.business(), "DONE")) {
      WorkspaceRecord lead = records.findByIdAndBusinessIdAndModuleAndDeletedFalse(f.getLeadId(), guard.business(), "enquiries").orElse(null);
      if (lead == null || !property(lead.getPropertyId(), selected)) continue;
      Instant completed = f.getCompletedAt() == null ? f.getDueAt() : f.getCompletedAt();
      if (completed == null || !in(completed.atZone(INDIA).toLocalDate(), range)) continue;
      String name = f.getAssignedUserId() == null ? null : users.findById(f.getAssignedUserId()).filter(u -> Objects.equals(u.getBusinessId(), guard.business())).map(AppUser::getName).orElse(null);
      Map<String, Object> s = staff(staff, f.getAssignedUserId(), name); if (s != null) inc(s, "completedFollowups");
    }
    staff.values().forEach(s -> s.put("conversionRate", percent((Long) s.get("converted"), (Long) s.get("enquiries")))); return new ArrayList<>(staff.values());
  }
  private Map<String, Object> staff(Map<String, Map<String, Object>> all, Long id, String name) { if (id == null && (name == null || name.isBlank())) return null; String key = id == null ? name : String.valueOf(id); return all.computeIfAbsent(key, x -> row("staff", name == null ? "Unassigned" : name, "staffId", id, "enquiries", 0L, "converted", 0L, "completedFollowups", 0L, "conversionRate", 0)); }
  private void inc(Map<String, Object> map, String key) { map.put(key, ((Number) map.get(key)).longValue() + 1); }
}
