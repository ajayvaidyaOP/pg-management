package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import com.staywise.web.OwnerPasswordRequest;
import com.staywise.web.SubscriberRequest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SubscriberService {
  private final TenantGuard guard; private final BusinessRepository businesses; private final UserRepository users; private final SubscriptionRepository subscriptions; private final PlanRepository plans; private final PlatformActivityRepository activities; private final PasswordEncoder encoder;
  public SubscriberService(TenantGuard guard,BusinessRepository businesses,UserRepository users,SubscriptionRepository subscriptions,PlanRepository plans,PlatformActivityRepository activities,PasswordEncoder encoder) { this.guard=guard;this.businesses=businesses;this.users=users;this.subscriptions=subscriptions;this.plans=plans;this.activities=activities;this.encoder=encoder; }

  @Transactional public Map<String,Object> create(SubscriberRequest request) {
    guard.superAdmin();
    String email=request.email().trim().toLowerCase(Locale.ROOT); String businessName=request.businessName().trim(); String ownerName=request.ownerName().trim();
    if(businessName.isBlank()||ownerName.isBlank())throw bad("Business and owner names are required.");
    if(users.existsByEmailIgnoreCase(email))throw new ResponseStatusException(HttpStatus.CONFLICT,"An account with this login email already exists.");
    String plan=request.plan()==null||request.plan().isBlank()?"Growth":request.plan().trim(); if(plans.findByName(plan).isEmpty())throw bad("Invalid plan.");
    String cycle=request.cycle()==null||request.cycle().isBlank()?"MONTHLY":request.cycle(); if(!Set.of("MONTHLY","ANNUAL").contains(cycle))throw bad("Invalid billing cycle.");
    int slots=PropertySubscriptionCalculator.quantity(request.propertySlots()==null?1:request.propertySlots()); int days=request.trialDays()==null?14:request.trialDays();
    Business b=new Business(); b.setName(businessName);b.setEmail(email);b.setPhone(request.phone());b.setCity(request.city());b.setState(request.state());b.setPlan(plan);b.setStatus("TRIAL");b.setTrialEnds(Instant.now().plus(days,ChronoUnit.DAYS));b=businesses.save(b);
    AppUser owner=new AppUser();owner.setBusinessId(b.getId());owner.setName(ownerName);owner.setEmail(email);owner.setPasswordHash(encoder.encode(request.password()));owner.setRole(Role.OWNER);owner.setEnabled(true);owner.setVerified(true);owner=users.save(owner);
    Subscription s=new Subscription();s.setBusinessId(b.getId());s.setPlan(plan);s.setCycle(cycle);s.setStatus("TRIAL");s.setBillingMode("TRIAL");s.setTrialEnds(b.getTrialEnds());s.setPropertySlots(slots);subscriptions.save(s);
    log(b.getId(),"OWNER_CREATED","Platform administrator created the owner account for "+email+" with "+slots+" property subscription(s) and a "+days+"-day trial.");
    Map<String,Object> result=new LinkedHashMap<>();result.put("id",b.getId());result.put("businessId",b.getId());result.put("name",b.getName());result.put("email",email);result.put("ownerId",owner.getId());result.put("ownerName",ownerName);result.put("ownerEmail",email);result.put("plan",plan);result.put("cycle",cycle);result.put("status","TRIAL");result.put("propertySlots",slots);result.put("trialEnds",b.getTrialEnds());result.put("message","Subscriber created. Share the login email and password securely with the client.");return result;
  }

  @Transactional public Map<String,String> resetPassword(Long businessId,OwnerPasswordRequest request) {
    guard.superAdmin(); businesses.findById(businessId).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Business not found."));
    AppUser owner=users.findByBusinessId(businessId).stream().filter(u->u.getRole()==Role.OWNER).findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Owner account not found."));
    owner.setPasswordHash(encoder.encode(request.password()));owner.setResetToken(null);owner.setResetExpires(null);users.save(owner);log(businessId,"OWNER_PASSWORD_RESET","Platform administrator reset the owner password. No password is recorded.");return Map.of("message","Owner password reset. Share the new password securely with the client.");
  }
  private void log(Long business,String type,String note) { PlatformActivity a=new PlatformActivity();a.setBusinessId(business);a.setActorId(guard.principal().userId());a.setType(type);a.setNote(note);activities.save(a); }
  private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
