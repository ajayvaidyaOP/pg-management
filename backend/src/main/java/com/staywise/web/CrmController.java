package com.staywise.web;

import com.staywise.service.CrmService;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/crm")
public class CrmController {

  private final CrmService service;

  public CrmController(CrmService service) {
    this.service = service;
  }

  @GetMapping("/overview")
  public Map<String, Object> overview(@RequestParam(required = false) Long propertyId) {
    return service.overview(propertyId);
  }

  @PatchMapping("/leads/{id}/stage")
  public Map<String, Object> stage(@PathVariable Long id, @Valid @RequestBody CrmRequests.Stage r) {
    return service.stage(id, r);
  }

  @PatchMapping("/followups/{id}")
  public Map<String, Object> reschedule(@PathVariable Long id, @Valid @RequestBody CrmRequests.Followup r) {
    return service.reschedule(id, r);
  }

  @PostMapping("/followups/{id}/cancel")
  public Map<String, Object> cancelFollowup(@PathVariable Long id) {
    return service.cancelFollowup(id);
  }

  @GetMapping("/leads")
  public List<Map<String, Object>> leads() {
    return service.leads();
  }

  @GetMapping("/leads/{id}")
  public Map<String, Object> lead(@PathVariable Long id) {
    return service.lead(id);
  }

  @PostMapping("/leads")
  public Map<String, Object> create(@Valid @RequestBody CrmRequests.Lead r) {
    return service.create(r);
  }

  @PutMapping("/leads/{id}")
  public Map<String, Object> update(@PathVariable Long id, @Valid @RequestBody CrmRequests.Lead r) {
    return service.update(id, r);
  }

  @GetMapping("/assignees")
  public List<Map<String, Object>> assignees() {
    return service.assignees();
  }

  @PostMapping("/leads/{id}/activities")
  public Map<String, Object> activity(@PathVariable Long id, @Valid @RequestBody CrmRequests.Activity r) {
    return service.activity(id, r);
  }

  @PostMapping("/leads/{id}/followups")
  public Map<String, Object> followup(@PathVariable Long id, @Valid @RequestBody CrmRequests.Followup r) {
    return service.followup(id, r);
  }

  @GetMapping("/followups")
  public List<Map<String, Object>> due() {
    return service.due();
  }

  @PostMapping("/followups/{id}/complete")
  public Map<String, Object> complete(@PathVariable Long id) {
    return service.complete(id);
  }

  @GetMapping("/bookings")
  public List<Map<String, Object>> bookings() {
    return service.bookings();
  }

  @PostMapping("/bookings")
  public Map<String, Object> book(@Valid @RequestBody CrmRequests.Booking r) {
    return service.book(r);
  }

  @PostMapping("/bookings/{id}/cancel")
  public Map<String, Object> cancel(@PathVariable Long id) {
    return service.cancelBooking(id);
  }

  @PostMapping("/leads/{id}/convert")
  public Map<String, Object> convert(@PathVariable Long id, @Valid @RequestBody CrmRequests.Conversion r) {
    return service.convert(id, r);
  }

  @GetMapping("/tenants/{id}")
  public Map<String, Object> profile(@PathVariable Long id) {
    return service.tenantProfile(id);
  }

  @PostMapping("/tenants/{id}/checkout")
  public Map<String, Object> checkout(@PathVariable Long id, @Valid @RequestBody CrmRequests.Checkout r) {
    return service.checkout(id, r);
  }

  @PostMapping("/payments")
  public Map<String, Object> payment(@Valid @RequestBody CrmRequests.Payment r) {
    return service.payment(r);
  }
}
