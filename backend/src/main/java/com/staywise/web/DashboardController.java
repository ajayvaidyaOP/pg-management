package com.staywise.web;
import com.staywise.service.DashboardService;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
@RestController @RequestMapping("/api/dashboard")
public class DashboardController { private final DashboardService service;public DashboardController(DashboardService service){this.service=service;}
 @GetMapping public Map<String,Object> get(@RequestParam(required=false) Long propertyId,@RequestParam(defaultValue="This month") String range,@RequestParam(required=false) @org.springframework.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate start,@RequestParam(required=false) @org.springframework.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate end){return service.get(propertyId,range,start,end);}
}
