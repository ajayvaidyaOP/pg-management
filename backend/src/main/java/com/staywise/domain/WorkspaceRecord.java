package com.staywise.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name="workspace_records",indexes={@Index(name="idx_records_business_module",columnList="business_id,module"),@Index(name="idx_records_property",columnList="property_id"),@Index(name="idx_records_lead",columnList="business_id,lead_id"),@Index(name="idx_records_tenant",columnList="business_id,tenant_id"),@Index(name="idx_records_phone",columnList="business_id,module,phone_normalized")})
public class WorkspaceRecord {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="business_id",nullable=false) private Long businessId;
 @Column(nullable=false,length=50) private String module;
 @Column(nullable=false,length=200) private String name;
 @Column(nullable=false,length=60) private String status="New";
 @Column(name="property_id") private Long propertyId;
 @Column(length=160) private String property;
 @Column(precision=14,scale=2) private BigDecimal amount;
 private LocalDate date; @Column(name="due_date") private LocalDate dueDate;
 @Column(columnDefinition="TEXT") private String description;
 @Column(length=160) private String assignee;
 @Column(length=180) private String email;
 @Column(length=30) private String phone;
 @Column(length=30) private String priority;
 @Column(columnDefinition="TEXT") private String data;
 @Column(nullable=false) private boolean deleted=false;
 @Column(name="tenant_id") private Long tenantId;
 @Column(name="lead_id") private Long leadId;
 @Column(name="bed_id") private Long bedId;
 @Column(name="assigned_user_id") private Long assignedUserId;
 @Column(length=60) private String source;
 @Column(name="lost_reason",length=500) private String lostReason;
 @Column(name="phone_normalized",length=20) private String phoneNormalized;
 @Column(name="ledger_id") private Long ledgerId;
 public LocalDate getDueDate(){return dueDate;} public void setDueDate(LocalDate value){dueDate=value;} public Long getId(){return id;} public void setId(Long value){id=value;}
 public Long getBusinessId(){return businessId;} public void setBusinessId(Long value){businessId=value;}
 public String getModule(){return module;} public void setModule(String value){module=value;}
 public String getName(){return name;} public void setName(String value){name=value;}
 public String getStatus(){return status;} public void setStatus(String value){status=value;}
 public Long getPropertyId(){return propertyId;} public void setPropertyId(Long value){propertyId=value;}
 public String getProperty(){return property;} public void setProperty(String value){property=value;}
 public BigDecimal getAmount(){return amount;} public void setAmount(BigDecimal value){amount=value;}
 public LocalDate getDate(){return date;} public void setDate(LocalDate value){date=value;}
 public String getDescription(){return description;} public void setDescription(String value){description=value;}
 public String getAssignee(){return assignee;} public void setAssignee(String value){assignee=value;}
 public String getEmail(){return email;} public void setEmail(String value){email=value;}
 public String getPhone(){return phone;} public void setPhone(String value){phone=value;}
 public String getPriority(){return priority;} public void setPriority(String value){priority=value;}
 public String getData(){return data;} public void setData(String value){data=value;}
 public boolean isDeleted(){return deleted;} public void setDeleted(boolean value){deleted=value;}
 public Long getTenantId(){return tenantId;} public void setTenantId(Long value){tenantId=value;}
 public Long getLeadId(){return leadId;} public void setLeadId(Long value){leadId=value;}
 public Long getBedId(){return bedId;} public void setBedId(Long value){bedId=value;}
 public Long getAssignedUserId(){return assignedUserId;} public void setAssignedUserId(Long value){assignedUserId=value;}
 public String getSource(){return source;} public void setSource(String value){source=value;}
 public String getLostReason(){return lostReason;} public void setLostReason(String value){lostReason=value;}
 public String getPhoneNormalized(){return phoneNormalized;} public void setPhoneNormalized(String value){phoneNormalized=value;}
 public Long getLedgerId(){return ledgerId;} public void setLedgerId(Long value){ledgerId=value;}
}
