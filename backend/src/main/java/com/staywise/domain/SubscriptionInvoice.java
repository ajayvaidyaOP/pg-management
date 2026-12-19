package com.staywise.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(
  name = "subscription_invoices",
  uniqueConstraints = {
    @UniqueConstraint(
      name = "uk_subscription_order",
      columnNames = "provider_order_id"
    ),
    @UniqueConstraint(
      name = "uk_subscription_payment",
      columnNames = "provider_payment_id"
    ),
    @UniqueConstraint(
      name = "uk_subscription_reference",
      columnNames = "reference"
    ),
  },
  indexes = {
    @Index(
      name = "idx_subscription_invoice_business",
      columnList = "business_id,created_at"
    ),
    @Index(
      name = "idx_subscription_invoice_status",
      columnList = "status,created_at"
    ),
  }
)
public class SubscriptionInvoice {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "business_id", nullable = false)
  private Long businessId;

  @Column(nullable = false, length = 30)
  private String plan;

  @Column(nullable = false, length = 20)
  private String cycle;

  @Column(nullable = false)
  private int quantity = 1;

  @Column(nullable = false, length = 20)
  private String kind = "FULL";

  @Column(nullable = false, precision = 14, scale = 2)
  private BigDecimal amount;

  @Column(nullable = false, length = 3)
  private String currency = "INR";

  @Column(nullable = false, length = 20)
  private String status = "PENDING";

  @Column(nullable = false, length = 30)
  private String provider = "MANUAL";

  @Column(name = "provider_order_id", length = 120)
  private String providerOrderId;

  @Column(name = "provider_payment_id", length = 120)
  private String providerPaymentId;

  @Column(length = 120)
  private String reference;

  @Column(length = 1000)
  private String notes;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  @Column(name = "paid_at")
  private Instant paidAt;

  public Long getId() {
    return id;
  }

  public Long getBusinessId() {
    return businessId;
  }

  public void setBusinessId(Long value) {
    businessId = value;
  }

  public String getPlan() {
    return plan;
  }

  public void setPlan(String value) {
    plan = value;
  }

  public String getCycle() {
    return cycle;
  }

  public void setCycle(String value) {
    cycle = value;
  }

  public int getQuantity() { return quantity; }
  public void setQuantity(int value) { quantity = value; }
  public String getKind() { return kind; }
  public void setKind(String value) { kind = value; }

  public BigDecimal getAmount() {
    return amount;
  }

  public void setAmount(BigDecimal value) {
    amount = value;
  }

  public String getCurrency() {
    return currency;
  }

  public void setCurrency(String value) {
    currency = value;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String value) {
    status = value;
  }

  public String getProvider() {
    return provider;
  }

  public void setProvider(String value) {
    provider = value;
  }

  public String getProviderOrderId() {
    return providerOrderId;
  }

  public void setProviderOrderId(String value) {
    providerOrderId = value;
  }

  public String getProviderPaymentId() {
    return providerPaymentId;
  }

  public void setProviderPaymentId(String value) {
    providerPaymentId = value;
  }

  public String getReference() {
    return reference;
  }

  public void setReference(String value) {
    reference = value;
  }

  public String getNotes() {
    return notes;
  }

  public void setNotes(String value) {
    notes = value;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant value) {
    createdAt = value;
  }

  public Instant getPaidAt() {
    return paidAt;
  }

  public void setPaidAt(Instant value) {
    paidAt = value;
  }
}
