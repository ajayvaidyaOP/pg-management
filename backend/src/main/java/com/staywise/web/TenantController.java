package com.staywise.web;
import com.staywise.service.TenantService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api/tenants")
public class TenantController { private final TenantService service;public TenantController(TenantService service){this.service=service;}
 @GetMapping public List<Map<String,Object>> list(){return service.list();}
 @GetMapping("/search") public Page<Map<String,Object>> search(@RequestParam(defaultValue="") String query,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return service.search(query,page,size);}
 @PostMapping public Map<String,Object> create(@Valid @RequestBody TenantRequest request){return service.create(request);}
 @PutMapping("/{id}") public Map<String,Object> update(@PathVariable Long id,@Valid @RequestBody TenantRequest request){return service.update(id,request);}
}
