package com.staywise.domain;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.*;
@Entity @Table(name="rent_reminders",uniqueConstraints=@UniqueConstraint(name="uk_rent_reminder_due",columnNames={"business_id","tenant_id","due_date"}))
public class RentReminder {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="business_id",nullable=false) private Long businessId;
 @Column(name="property_id") private Long propertyId;
 @Column(name="tenant_id",nullable=false) private Long tenantId;
 @Column(name="due_date",nullable=false) private LocalDate dueDate;
 @Column(length=180) private String recipient;
 @Column(nullable=false,precision=14,scale=2) private BigDecimal amount=BigDecimal.ZERO;
 @Column(nullable=false,length=20) private String status="PENDING";
 @Column(nullable=false) private int attempts;
 @Column(length=2000) private String message;
 @Column(name="last_attempt_at") private Instant lastAttemptAt;
 @Column(name="sent_at") private Instant sentAt;
 @Column(name="created_at",nullable=false) private Instant createdAt=Instant.now();
 public Long getId(){return id;} public void setId(Long v){id=v;} public Long getBusinessId(){return businessId;} public void setBusinessId(Long v){businessId=v;} public Long getPropertyId(){return propertyId;} public void setPropertyId(Long v){propertyId=v;} public Long getTenantId(){return tenantId;} public void setTenantId(Long v){tenantId=v;} public LocalDate getDueDate(){return dueDate;} public void setDueDate(LocalDate v){dueDate=v;} public String getRecipient(){return recipient;} public void setRecipient(String v){recipient=v;} public BigDecimal getAmount(){return amount;} public void setAmount(BigDecimal v){amount=v;} public String getStatus(){return status;} public void setStatus(String v){status=v;} public int getAttempts(){return attempts;} public void setAttempts(int v){attempts=v;} public String getMessage(){return message;} public void setMessage(String v){message=v;} public Instant getLastAttemptAt(){return lastAttemptAt;} public void setLastAttemptAt(Instant v){lastAttemptAt=v;} public Instant getSentAt(){return sentAt;} public void setSentAt(Instant v){sentAt=v;} public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
}
