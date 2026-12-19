package com.staywise.domain;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="app_users",indexes=@Index(name="idx_users_business",columnList="business_id"))
public class AppUser {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="business_id") private Long businessId;
 @Column(nullable=false,length=160) private String name;
 @Column(nullable=false,unique=true,length=180) private String email;
 @Column(length=30) private String phone;
 @Column(length=100) private String city;
 @Column(length=100) private String state;
 @Column(name="first_name",length=80) private String firstName;
 @Column(name="last_name",length=80) private String lastName;
 @Column(name="password_hash",nullable=false) private String passwordHash;
 @Enumerated(EnumType.STRING) @Column(nullable=false,length=40) private Role role=Role.OWNER;
 @Column(nullable=false) private boolean verified=false;
 @Column(nullable=false) private boolean enabled=true;
 @Column(name="reset_token",length=64) private String resetToken;
 @Column(name="reset_expires") private Instant resetExpires;
 @Column(name="verification_token",length=64) private String verificationToken;
 @Column(name="invite_token",length=64) private String inviteToken;
 @Column(name="invite_expires") private Instant inviteExpires;
 @Column(name="created_at",nullable=false) private Instant createdAt=Instant.now();
 public String getPhone(){return phone;} public void setPhone(String value){phone=value;} public String getCity(){return city;} public void setCity(String value){city=value;} public String getState(){return state;} public void setState(String value){state=value;} public String getFirstName(){return firstName;} public void setFirstName(String value){firstName=value;} public String getLastName(){return lastName;} public void setLastName(String value){lastName=value;}
 public Long getId(){return id;} public void setId(Long id){this.id=id;} public Long getBusinessId(){return businessId;} public void setBusinessId(Long businessId){this.businessId=businessId;} public String getName(){return name;} public void setName(String name){this.name=name;} public String getEmail(){return email;} public void setEmail(String email){this.email=email;} public String getPasswordHash(){return passwordHash;} public void setPasswordHash(String passwordHash){this.passwordHash=passwordHash;} public Role getRole(){return role;} public void setRole(Role role){this.role=role;} public boolean isVerified(){return verified;} public void setVerified(boolean verified){this.verified=verified;} public boolean isEnabled(){return enabled;} public void setEnabled(boolean enabled){this.enabled=enabled;} public String getResetToken(){return resetToken;} public void setResetToken(String resetToken){this.resetToken=resetToken;} public Instant getResetExpires(){return resetExpires;} public void setResetExpires(Instant resetExpires){this.resetExpires=resetExpires;} public String getVerificationToken(){return verificationToken;} public void setVerificationToken(String verificationToken){this.verificationToken=verificationToken;} public String getInviteToken(){return inviteToken;} public void setInviteToken(String value){inviteToken=value;} public Instant getInviteExpires(){return inviteExpires;} public void setInviteExpires(Instant value){inviteExpires=value;} public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant createdAt){this.createdAt=createdAt;}
}
