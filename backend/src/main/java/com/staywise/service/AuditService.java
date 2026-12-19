package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import java.util.*;
import org.springframework.stereotype.Service;

@Service
public class AuditService {
  private final AuditRepository repo; private final TenantGuard guard; private final RecordRepository records; private final TenantRepository tenants; private final PropertyRepository properties; private final RoomRepository rooms; private final BedRepository beds; private final DocumentRepository documents; private final LedgerRepository ledger;
  public AuditService(AuditRepository repo, TenantGuard guard, RecordRepository records, TenantRepository tenants, PropertyRepository properties, RoomRepository rooms, BedRepository beds, DocumentRepository documents, LedgerRepository ledger) { this.repo = repo; this.guard = guard; this.records = records; this.tenants = tenants; this.properties = properties; this.rooms = rooms; this.beds = beds; this.documents = documents; this.ledger = ledger; }
  public List<AuditLog> list() { guard.authorize("audit", "VIEW"); return repo.findByBusinessIdOrderByIdDesc(guard.business()).stream().filter(a -> visible(a, null)).toList(); }
  public boolean visible(AuditLog a, Long selected) {
    if (selected != null && !Objects.equals(selected, property(a))) return false;
    Long property = property(a);
    if (property != null) return guard.canAccess(property);
    return guard.principal().role() == Role.OWNER || guard.principal().role() == Role.BUSINESS_ADMIN || (selected == null && Objects.equals(a.getUserId(), guard.principal().userId()));
  }
  public Long property(AuditLog a) {
    if (a.getPropertyId() != null || a.getRecordId() == null) return a.getPropertyId();
    Long id = a.getRecordId(), business = a.getBusinessId();
    return switch (a.getModule()) {
      case "properties" -> properties.findByIdAndBusinessId(id, business).map(Property::getId).orElse(null);
      case "tenants" -> tenants.findByIdAndBusinessId(id, business).map(Tenant::getPropertyId).orElse(null);
      case "rooms" -> a.getDetails() != null && a.getDetails().startsWith("Bed ") ? beds.findByIdAndBusinessId(id, business).map(b -> b.getRoom().getProperty().getId()).orElse(null) : rooms.findById(id).filter(r -> Objects.equals(r.getBusinessId(), business)).map(r -> r.getProperty().getId()).orElse(null);
      case "beds" -> beds.findByIdAndBusinessId(id, business).map(b -> b.getRoom().getProperty().getId()).orElse(null);
      case "documents" -> documents.findByIdAndBusinessId(id, business).map(StoredDocument::getPropertyId).orElse(null);
      case "payments" -> paymentProperty(id, business);
      case "enquiries", "bookings", "check-in-out", "invoices", "expenses", "deposits", "staff", "complaints", "maintenance", "visitors", "attendance", "food", "inventory", "agreements" -> records.findByIdAndBusinessIdAndModule(id, business, a.getModule()).map(WorkspaceRecord::getPropertyId).orElse(null);
      default -> null;
    };
  }
  private Long paymentProperty(Long id, Long business) { var record = records.findByIdAndBusinessIdAndModule(id, business, "payments"); var entry = ledger.findById(id).filter(e -> Objects.equals(e.getBusinessId(), business)); if (record.isPresent() && entry.isPresent() && !Objects.equals(record.get().getPropertyId(), entry.get().getPropertyId())) return null; return record.map(WorkspaceRecord::getPropertyId).orElseGet(() -> entry.map(LedgerEntry::getPropertyId).orElse(null)); }
  public void log(String module, String action, Long recordId, String details) { log(module, action, recordId, details, null); }
  public void log(String module, String action, Long recordId, String details, Long propertyId) {
    AuditLog a = new AuditLog(); a.setBusinessId(guard.business()); a.setUserId(guard.principal().userId()); a.setModule(module); a.setAction(action); a.setRecordId(recordId); a.setDetails(details); a.setPropertyId(propertyId == null ? property(a) : propertyId); repo.save(a);
  }
}
