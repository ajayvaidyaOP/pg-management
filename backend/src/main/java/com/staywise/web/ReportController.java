package com.staywise.web;

import com.staywise.service.ReportService;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
public class ReportController {
  private final ReportService service;
  public ReportController(ReportService service) { this.service = service; }
  @GetMapping
  public Map<String, Object> get(@RequestParam(defaultValue = "summary") String report, @RequestParam(required = false) Long propertyId, @RequestParam(defaultValue = "This month") String range, @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start, @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end) {
    return service.get(report, propertyId, range, start, end);
  }
}
