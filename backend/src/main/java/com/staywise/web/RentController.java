package com.staywise.web;
import com.staywise.service.RentService;
import java.util.*;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api")
public class RentController {
 private final RentService service;
 public RentController(RentService service){this.service=service;}
 @GetMapping("/rent/overview") public Map<String,Object> overview(@RequestParam(required=false) Long propertyId){return service.overview(propertyId);}
 @PutMapping("/rent/reminders/settings") public Map<String,Object> settings(@RequestBody RentService.Settings input){return service.settings(input);}
 @PostMapping("/rent/reminders/run") public Map<String,Object> run(@RequestParam(required=false) Long propertyId,@RequestParam(required=false) Long tenantId){return service.run(propertyId,tenantId);}
 @PostMapping("/rent/tenants/{tenantId}/approve") public Map<String,Object> approve(@PathVariable Long tenantId,@RequestBody RentService.Approval input){return service.approve(tenantId,input);}
 @PostMapping("/payments/{id}/approve") public Map<String,Object> approvePayment(@PathVariable Long id,@RequestBody RentService.Approval input){return service.approveRecord(id,input);}
}
