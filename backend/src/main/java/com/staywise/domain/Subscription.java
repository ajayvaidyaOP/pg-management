package com.staywise.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "subscriptions")
public class Subscription {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "business_id", nullable = false, unique = true)
  private Long businessId;

  @Column(nullable = false, length = 30)
  private String plan = "Growth";

  @Column(name = "property_slots", nullable = false)
  private int propertySlots = 1;

  @Column(nullable = false, length = 20)
  private String cycle = "MONTHLY";

  @Column(nullable = false, length = 30)
  private String status = "TRIAL";

  @Column(name = "starts_at", nullable = false)
  private Instant startsAt = Instant.now();

  @Column(name = "ends_at")
  private Instant endsAt;

  @Column(name = "grace_ends")
  private Instant graceEnds;

  @Column(name = "trial_ends")
  private Instant trialEnds;

  @Column(nullable = false, precision = 14, scale = 2)
  private BigDecimal amount = BigDecimal.ZERO;

  @Column(length = 50)
  private String coupon;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  @Column(name = "previous_status", length = 30)
  private String previousStatus;

  @Column(name = "billing_mode", nullable = false, length = 20)
  private String billingMode = "UNKNOWN";

  public int getPropertySlots() { return propertySlots; }
  public void setPropertySlots(int value) { propertySlots = value; }

  public String getBillingMode() {
    return billingMode;
  }

  public void setBillingMode(String value) {
    billingMode = value;
  }

  public String getPreviousStatus() {
    return previousStatus;
  }

  public void setPreviousStatus(String value) {
    previousStatus = value;
  }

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

  public String getStatus() {
    return status;
  }

  public void setStatus(String value) {
    status = value;
  }

  public Instant getStartsAt() {
    return startsAt;
  }

  public void setStartsAt(Instant value) {
    startsAt = value;
  }

  public Instant getEndsAt() {
    return endsAt;
  }

  public void setEndsAt(Instant value) {
    endsAt = value;
  }

  public Instant getGraceEnds() {
    return graceEnds;
  }

  public void setGraceEnds(Instant value) {
    graceEnds = value;
  }

  public Instant getTrialEnds() {
    return trialEnds;
  }

  public void setTrialEnds(Instant value) {
    trialEnds = value;
  }

  public BigDecimal getAmount() {
    return amount;
  }

  public void setAmount(BigDecimal value) {
    amount = value;
  }

  public String getCoupon() {
    return coupon;
  }

  public void setCoupon(String value) {
    coupon = value;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant value) {
    updatedAt = value;
  }
}
