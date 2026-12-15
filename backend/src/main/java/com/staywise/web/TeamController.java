package com.staywise.web;
import com.staywise.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api/team")
public class TeamController {
 private final TeamService service; public TeamController(TeamService service){this.service=service;}
 @GetMapping public List<Map<String,Object>> list(){return service.list();}
 @PostMapping("/invite") public Map<String,Object> invite(@Valid @RequestBody TeamRequests.Invite r){return service.invite(r);}
 @PutMapping("/{id}") public Map<String,Object> update(@PathVariable Long id,@Valid @RequestBody TeamRequests.Update r){return service.update(id,r);}
 @PostMapping("/{id}/resend") public Map<String,Object> resend(@PathVariable Long id){return service.resend(id);}
 @DeleteMapping("/{id}") public Map<String,String> deactivate(@PathVariable Long id){return service.deactivate(id);}
 @GetMapping("/permissions") public Map<String,Object> permissions(@RequestParam String role){return service.permissions(role);}
 @PutMapping("/permissions") public Map<String,String> permission(@Valid @RequestBody TeamRequests.Permission r){return service.permission(r);}
}
