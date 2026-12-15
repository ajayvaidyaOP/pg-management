package com.staywise.web;
import com.staywise.service.PropertyService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api/properties")
public class PropertyController { private final PropertyService service;public PropertyController(PropertyService service){this.service=service;}
 @GetMapping public List<Map<String,Object>> list(){return service.list();}
 @GetMapping("/{id}") public Map<String,Object> get(@PathVariable Long id){return service.dto(service.get(id));}
 @PostMapping public Map<String,Object> create(@Valid @RequestBody PropertyRequest request){return service.create(request);}
 @PutMapping("/{id}") public Map<String,Object> update(@PathVariable Long id,@Valid @RequestBody PropertyRequest request){return service.update(id,request);}
 @DeleteMapping("/{id}") public Map<String,String> archive(@PathVariable Long id){return service.archive(id);}
}
