package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlanService {

  private final PlanRepository plans;
  private final PropertyRepository properties;
  private final BedRepository beds;
  private final RecordRepository records;
  private final TenantGuard guard;
  private final PlanRequestRepository requests;
  private final SubscriptionAccessService access;
  private final UserRepository users;
  private final PlatformActivityRepository activities;
  private final BusinessRepository businesses;

  public PlanService(
    PlanRepository plans,
    PropertyRepository properties,
    BedRepository beds,
    RecordRepository records,
    TenantGuard guard,
    PlanRequestRepository requests,
    SubscriptionAccessService access,
    UserRepository users,
    PlatformActivityRepository activities,
    BusinessRepository businesses
  ) {
    this.plans = plans;
    this.properties = properties;
    this.beds = beds;
    this.records = records;
    this.guard = guard;
    this.requests = requests;
    this.access = access;
    this.users = users;
    this.activities = activities;
    this.businesses = businesses;
  }

  public List<Plan> list() {
    return plans.findAll();
  }

  @Transactional
  public void request(String plan, String cycle) {
    guard.authorize("subscription", "EDIT");
    if (
      plan == null || plans.findByName(plan).isEmpty()
    ) throw new ResponseStatusException(
      HttpStatus.BAD_REQUEST,
      "Invalid plan."
    );
    if (
      cycle == null || !Set.of("MONTHLY", "ANNUAL").contains(cycle)
    ) throw new ResponseStatusException(
      HttpStatus.BAD_REQUEST,
      "Invalid billing cycle."
    );
    businesses
      .lockById(guard.business())
      .orElseThrow(() ->
        new ResponseStatusException(HttpStatus.NOT_FOUND, "Business not found.")
      );
    if (
      requests.existsByBusinessIdAndPlanAndCycleAndStatus(
        guard.business(),
        plan,
        cycle,
        "REQUESTED"
      )
    ) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "A request for this plan and cycle is already pending."
    );
    PlanRequest r = new PlanRequest();
    r.setBusinessId(guard.business());
    r.setPlan(plan);
    r.setCycle(cycle);
    requests.save(r);
    PlatformActivity a = new PlatformActivity();
    a.setBusinessId(guard.business());
    a.setActorId(guard.principal().userId());
    a.setType("REQUESTED");
    a.setNote("Plan request for " + plan + " · " + cycle + ".");
    activities.save(a);
  }

  public Plan current() {
    Subscription s = access.get(guard.business());
    return plans
      .findByName(s.getPlan())
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Subscription plan is not configured."
        )
      );
  }

  public void propertyLimit() {
    if (
      properties.countByBusinessIdAndStatusNot(guard.business(), "Archived") >=
      PropertySubscriptionCalculator.slots(access.get(guard.business()).getPropertySlots())
    ) throw new ResponseStatusException(
      HttpStatus.PAYMENT_REQUIRED,
      "Your property subscription limit has been reached. Add a property subscription to add another property."
    );
  }

  public void bedLimit(Long propertyId, long additional) {
    long used = propertyId == null ? 0 : beds.countByBusinessIdAndRoom_Property_Id(guard.business(), propertyId);
    if (additional < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Additional beds cannot be negative.");
    if (used > current().getBedLimit() - additional) throw new ResponseStatusException(
      HttpStatus.PAYMENT_REQUIRED, "This property has reached its plan bed limit. Upgrade to add more beds."
    );
  }

  public int staffCount(Long businessId) {
    Set<String> unique = new HashSet<>();
    for (AppUser u : users.findByBusinessId(businessId)) if (
      u.getRole() != Role.OWNER &&
      u.getRole() != Role.SUPER_ADMIN &&
      (u.isEnabled() || u.getInviteToken() != null)
    ) unique.add(
      u.getEmail() == null
        ? "user:" + u.getId()
        : u.getEmail().trim().toLowerCase(Locale.ROOT)
    );
    for (WorkspaceRecord r : records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(
      businessId,
      "staff"
    )) if (!"Inactive".equals(r.getStatus())) unique.add(
      r.getEmail() == null || r.getEmail().isBlank()
        ? "staff:" + r.getId()
        : r.getEmail().trim().toLowerCase(Locale.ROOT)
    );
    return unique.size();
  }

  public void staffLimit() {
    staffLimit(null);
  }

  public void staffLimit(String email) {
    if (
      staffCount(guard.business()) >= current().getStaffLimit() &&
      (email == null || email.isBlank() || !hasEmail(guard.business(), email))
    ) throw new ResponseStatusException(
      HttpStatus.PAYMENT_REQUIRED,
      "Your plan's staff limit has been reached. Upgrade to add more staff."
    );
  }

  private boolean hasEmail(Long businessId, String email) {
    String key = email.trim().toLowerCase(Locale.ROOT);
    return (
      users
        .findByBusinessId(businessId)
        .stream()
        .anyMatch(
          u ->
            u.getEmail() != null &&
            u.getEmail().equalsIgnoreCase(key) &&
            u.getRole() != Role.OWNER &&
            u.getRole() != Role.SUPER_ADMIN &&
            (u.isEnabled() || u.getInviteToken() != null)
        ) ||
      records
        .findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(
          businessId,
          "staff"
        )
        .stream()
        .anyMatch(
          r ->
            r.getEmail() != null &&
            r.getEmail().equalsIgnoreCase(key) &&
            !"Inactive".equals(r.getStatus())
        )
    );
  }

  public void teamLimit(String email) {
    staffLimit(email);
  }
}
