package com.staywise.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="crm_followups", indexes={@Index(name="idx_crm_followup_due",columnList="business_id,status,due_at"),@Index(name="idx_crm_followup_lead",columnList="business_id,lead_id,status")})
public class CrmFollowup {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="business_id",nullable=false) private Long businessId;
 @Column(name="lead_id",nullable=false) private Long leadId;
 @Column(name="assigned_user_id") private Long assignedUserId;
 @Column(name="due_at",nullable=false) private Instant dueAt;
 @Column(nullable=false,length=20) private String status="OPEN";
 @Column(length=1000) private String note;
 @Column(name="created_at",nullable=false) private Instant createdAt=Instant.now();
 @Column(name="completed_at") private Instant completedAt;
 public Long getId(){return id;} public Long getBusinessId(){return businessId;} public void setBusinessId(Long value){businessId=value;}
 public Long getLeadId(){return leadId;} public void setLeadId(Long value){leadId=value;}
 public Long getAssignedUserId(){return assignedUserId;} public void setAssignedUserId(Long value){assignedUserId=value;}
 public Instant getDueAt(){return dueAt;} public void setDueAt(Instant value){dueAt=value;}
 public String getStatus(){return status;} public void setStatus(String value){status=value;}
 public String getNote(){return note;} public void setNote(String value){note=value;}
 public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant value){createdAt=value;}
 public Instant getCompletedAt(){return completedAt;} public void setCompletedAt(Instant value){completedAt=value;}
}
