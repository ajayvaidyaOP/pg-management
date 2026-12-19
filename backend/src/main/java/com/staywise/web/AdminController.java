package com.staywise.web;

import com.staywise.domain.Plan;
import com.staywise.repository.PlanRepository;
import com.staywise.security.TenantGuard;
import com.staywise.service.SubscriptionService;
import com.staywise.service.SubscriberService;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

  private final PlanRepository plans;
  private final TenantGuard guard;
  private final SubscriptionService subscriptions;
  private final SubscriberService subscribers;

  public AdminController(
    PlanRepository plans,
    TenantGuard guard,
    SubscriptionService subscriptions,
    SubscriberService subscribers
  ) {
    this.plans = plans;
    this.guard = guard;
    this.subscriptions = subscriptions;
    this.subscribers = subscribers;
  }

  @GetMapping("/overview")
  public Map<String, Object> overview() {
    return subscriptions.overview();
  }

  @PostMapping("/subscribers")
  public Map<String,Object> createSubscriber(@Valid @RequestBody SubscriberRequest request) { return subscribers.create(request); }

  @PostMapping("/businesses/{id}/owner-password")
  public Map<String,String> ownerPassword(@PathVariable Long id,@Valid @RequestBody OwnerPasswordRequest request) { return subscribers.resetPassword(id,request); }

  @GetMapping("/businesses")
  public List<Map<String, Object>> businesses() {
    return subscriptions.adminBusinesses();
  }

  @GetMapping("/businesses/{id}")
  public Map<String, Object> business(@PathVariable Long id) {
    return subscriptions.subscriber(id);
  }

  @GetMapping("/plans")
  public List<Plan> plans() {
    guard.superAdmin();
    return plans.findAll(org.springframework.data.domain.Sort.by("id"));
  }

  @PutMapping("/plans/{name}")
  public Map<String, Object> plan(
    @PathVariable String name,
    @RequestBody Map<String, Object> data
  ) {
    return subscriptions.updatePlan(name, data);
  }

  @GetMapping("/requests")
  public List<Map<String, Object>> requests() {
    return subscriptions.adminRequests();
  }

  @PatchMapping("/requests/{id}")
  public Map<String, String> request(
    @PathVariable Long id,
    @RequestBody Map<String, String> data
  ) {
    return subscriptions.requestStatus(id, data.get("status"));
  }

  @GetMapping("/invoices")
  public List<Map<String, Object>> invoices() {
    return subscriptions.adminInvoices();
  }

  @PostMapping("/invoices/{id}/paid")
  public Map<String, Object> paid(
    @PathVariable Long id,
    @RequestBody Map<String, String> data
  ) {
    return subscriptions.manual(id, data.get("reference"), data.get("notes"));
  }

  @PatchMapping("/businesses/{id}/suspend")
  public Map<String, Object> suspend(
    @PathVariable Long id,
    @RequestBody(required = false) Map<String, String> data
  ) {
    return subscriptions.suspend(
      id,
      true,
      data == null ? null : data.get("reason")
    );
  }

  @PatchMapping("/businesses/{id}/resume")
  public Map<String, Object> resume(
    @PathVariable Long id,
    @RequestBody(required = false) Map<String, String> data
  ) {
    return subscriptions.suspend(
      id,
      false,
      data == null ? null : data.get("reason")
    );
  }

  @PostMapping("/businesses/{id}/subscription")
  public Map<String, Object> activate(
    @PathVariable Long id,
    @RequestBody Map<String, String> data
  ) {
    return subscriptions.adminActivate(
      id,
      data.get("plan"),
      data.getOrDefault("cycle", "MONTHLY"),
      days(data.getOrDefault("days", "30")),
      data.get("reason"),
      optionalInt(data.get("propertySlots"))
    );
  }

  @PostMapping("/businesses/{id}/trial")
  public Map<String, Object> trial(
    @PathVariable Long id,
    @RequestBody Map<String, String> data
  ) {
    return subscriptions.extendTrial(
      id,
      days(data.getOrDefault("days", "14")),
      data.get("reason")
    );
  }

  @PostMapping("/businesses/{id}/invoices")
  public Map<String, Object> invoice(
    @PathVariable Long id,
    @RequestBody Map<String, String> data
  ) {
    return subscriptions.createInvoice(
      id,
      data.get("plan"),
      data.getOrDefault("cycle", "MONTHLY"),
      optionalInt(data.get("additional"))
    );
  }

  private Integer optionalInt(String value) { return value==null||value.isBlank()?null:days(value); }

  private int days(String value) {
    try {
      return Integer.parseInt(value);
    } catch (NumberFormatException | NullPointerException e) {
      throw new ResponseStatusException(
        HttpStatus.BAD_REQUEST,
        "Access days must be a number."
      );
    }
  }
}
