package com.staywise.web;

import com.staywise.service.RecurringInvoiceService;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/invoices")
public class InvoiceController {
  private final RecurringInvoiceService service;
  public InvoiceController(RecurringInvoiceService service) { this.service = service; }
  @GetMapping("/recurring") public List<Map<String, Object>> list() { return service.list(); }
  @PostMapping("/recurring") public Map<String, Object> save(@RequestBody RecurringInvoiceService.Schedule input) { return service.save(input); }
  @PatchMapping("/recurring/{id}") public Map<String, Object> toggle(@PathVariable Long id, @RequestParam boolean active) { return service.toggle(id, active); }
  @PostMapping("/recurring/run") public Map<String, Object> run(@RequestParam(required = false) Long propertyId) { return service.run(propertyId); }
  @GetMapping("/{id}/pdf") public ResponseEntity<byte[]> pdf(@PathVariable Long id) { return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("invoice-" + id + ".pdf", StandardCharsets.UTF_8).build().toString()).header(HttpHeaders.CACHE_CONTROL, "private, no-store").body(service.pdf(id)); }
}
