package com.staywise.domain;
import jakarta.persistence.*;
@Entity @Table(name="role_permissions",uniqueConstraints=@UniqueConstraint(name="uk_role_permission",columnNames={"business_id","role","module"}),indexes=@Index(name="idx_role_permission_business_role",columnList="business_id,role"))
public class RolePermission {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="business_id",nullable=false) private Long businessId;
 @Enumerated(EnumType.STRING) @Column(nullable=false,length=40) private Role role;
 @Column(nullable=false,length=60) private String module;
 @Column(nullable=false,length=120) private String actions;
 public Long getId(){return id;} public Long getBusinessId(){return businessId;} public void setBusinessId(Long value){businessId=value;}
 public Role getRole(){return role;} public void setRole(Role value){role=value;}
 public String getModule(){return module;} public void setModule(String value){module=value;}
 public String getActions(){return actions;} public void setActions(String value){actions=value;}
}
