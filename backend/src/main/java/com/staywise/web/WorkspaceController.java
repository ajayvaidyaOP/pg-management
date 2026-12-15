package com.staywise.web;
import com.staywise.service.WorkspaceService;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api")
public class WorkspaceController { private final WorkspaceService service;public WorkspaceController(WorkspaceService service){this.service=service;}
 @GetMapping("/settings") public Map<String,Object> settings(){return service.settings();}
 @PutMapping("/settings") public Map<String,Object> settings(@RequestBody Map<String,Object> data){return service.settings(data);}
 @GetMapping("/notifications") public List<Map<String,Object>> notifications(){return service.notifications();}
 @PatchMapping("/notifications/{id}/read") public Map<String,String> read(@PathVariable Long id){return service.read(id);}
 @PostMapping("/notifications/read-all") public Map<String,String> readAll(){return service.readAll();}
 @PostMapping("/onboarding") public Map<String,Object> onboarding(@RequestBody Map<String,Object> data){return service.onboarding(data);}
}
