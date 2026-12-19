package com.staywise.web;

import com.staywise.service.*;
import com.staywise.security.TenantGuard;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController @RequestMapping("/api/subscription")
public class SubscriptionController {
 private final SubscriptionService service; private final PlanService plans; private final TenantGuard guard;
 public SubscriptionController(SubscriptionService service,PlanService plans,TenantGuard guard){this.service=service;this.plans=plans;this.guard=guard;}
 @GetMapping public Map<String,Object> get(){return service.get();}
 @PostMapping("/request") public Map<String,String> request(@RequestBody Map<String,String> data){guard.authorize("subscription","EDIT");plans.request(data.get("plan"),data.getOrDefault("cycle","MONTHLY"));return Map.of("message","Plan change request recorded.");}
 @PostMapping("/checkout") public Map<String,Object> checkout(@RequestBody Map<String,String> data){return service.checkout(data.get("plan"),data.getOrDefault("cycle","MONTHLY"),quantity(data.get("additional")));}
 private Integer quantity(String value){if(value==null||value.isBlank())return null;try{return Integer.valueOf(value);}catch(NumberFormatException e){throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Additional subscriptions must be a whole number.");}}
 @PostMapping("/verify") public Map<String,Object> verify(@RequestBody Map<String,String> data){try{return service.verify(Long.valueOf(data.get("invoiceId")),data.get("orderId"),data.get("paymentId"),data.get("signature"));}catch(NumberFormatException|NullPointerException e){throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"A valid invoice ID is required.");}}
}
