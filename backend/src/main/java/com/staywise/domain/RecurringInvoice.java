package com.staywise.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.*;

@Entity
@Table(name = "recurring_invoices", uniqueConstraints = @UniqueConstraint(name = "uk_recurring_tenant", columnNames = {"business_id", "tenant_id"}), indexes = @Index(name = "idx_recurring_due", columnList = "active,next_date"))
public class RecurringInvoice {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @Column(name = "business_id", nullable = false) private Long businessId;
  @Column(name = "property_id", nullable = false) private Long propertyId;
  @Column(name = "tenant_id", nullable = false) private Long tenantId;
  @Column(name = "day_of_month", nullable = false) private int dayOfMonth = 1;
  @Column(nullable = false, precision = 14, scale = 2) private BigDecimal amount = BigDecimal.ZERO;
  @Column(nullable = false) private boolean active = true;
  @Column(name = "next_date", nullable = false) private LocalDate nextDate;
  @Column(name = "last_generated") private LocalDate lastGenerated;
  @Column(name = "created_at", nullable = false) private Instant createdAt = Instant.now();
  public Long getId() { return id; } public void setId(Long value) { id = value; }
  public Long getBusinessId() { return businessId; } public void setBusinessId(Long value) { businessId = value; }
  public Long getPropertyId() { return propertyId; } public void setPropertyId(Long value) { propertyId = value; }
  public Long getTenantId() { return tenantId; } public void setTenantId(Long value) { tenantId = value; }
  public int getDayOfMonth() { return dayOfMonth; } public void setDayOfMonth(int value) { dayOfMonth = value; }
  public BigDecimal getAmount() { return amount; } public void setAmount(BigDecimal value) { amount = value; }
  public boolean isActive() { return active; } public void setActive(boolean value) { active = value; }
  public LocalDate getNextDate() { return nextDate; } public void setNextDate(LocalDate value) { nextDate = value; }
  public LocalDate getLastGenerated() { return lastGenerated; } public void setLastGenerated(LocalDate value) { lastGenerated = value; }
  public Instant getCreatedAt() { return createdAt; } public void setCreatedAt(Instant value) { createdAt = value; }
}
