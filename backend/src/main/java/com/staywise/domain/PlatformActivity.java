package com.staywise.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(
  name = "platform_activities",
  indexes = @Index(
    name = "idx_platform_activity_business",
    columnList = "business_id,created_at"
  )
)
public class PlatformActivity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "business_id", nullable = false)
  private Long businessId;

  @Column(name = "actor_id")
  private Long actorId;

  @Column(nullable = false, length = 40)
  private String type;

  @Column(nullable = false, length = 1500)
  private String note;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt = Instant.now();

  public Long getId() {
    return id;
  }

  public Long getBusinessId() {
    return businessId;
  }

  public void setBusinessId(Long value) {
    businessId = value;
  }

  public Long getActorId() {
    return actorId;
  }

  public void setActorId(Long value) {
    actorId = value;
  }

  public String getType() {
    return type;
  }

  public void setType(String value) {
    type = value;
  }

  public String getNote() {
    return note;
  }

  public void setNote(String value) {
    note = value;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant value) {
    createdAt = value;
  }
}
