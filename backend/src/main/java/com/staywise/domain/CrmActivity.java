package com.staywise.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="crm_activities", indexes={@Index(name="idx_crm_activity_lead",columnList="business_id,lead_id,created_at"),@Index(name="idx_crm_activity_tenant",columnList="business_id,tenant_id,created_at")})
public class CrmActivity {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="business_id",nullable=false) private Long businessId;
 @Column(name="lead_id") private Long leadId;
 @Column(name="tenant_id") private Long tenantId;
 @Column(name="actor_id") private Long actorId;
 @Column(nullable=false,length=40) private String type;
 @Column(nullable=false,length=2000) private String note;
 @Column(name="created_at",nullable=false) private Instant createdAt=Instant.now();
 public Long getId(){return id;} public Long getBusinessId(){return businessId;} public void setBusinessId(Long value){businessId=value;}
 public Long getLeadId(){return leadId;} public void setLeadId(Long value){leadId=value;}
 public Long getTenantId(){return tenantId;} public void setTenantId(Long value){tenantId=value;}
 public Long getActorId(){return actorId;} public void setActorId(Long value){actorId=value;}
 public String getType(){return type;} public void setType(String value){type=value;}
 public String getNote(){return note;} public void setNote(String value){note=value;}
 public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant value){createdAt=value;}
}
