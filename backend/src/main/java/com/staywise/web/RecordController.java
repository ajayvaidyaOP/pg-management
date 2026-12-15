package com.staywise.web;
import com.staywise.service.RecordService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api/records")
public class RecordController { private final RecordService service;public RecordController(RecordService service){this.service=service;}
 @GetMapping("/{module}") public List<Map<String,Object>> list(@PathVariable String module){return service.list(module);}
 @PostMapping("/{module}") public Map<String,Object> create(@PathVariable String module,@Valid @RequestBody RecordRequest request){return service.create(module,request);}
 @PutMapping("/{module}/{id}") public Map<String,Object> update(@PathVariable String module,@PathVariable Long id,@Valid @RequestBody RecordRequest request){return service.update(module,id,request);}
 @DeleteMapping("/{module}/{id}") public Map<String,String> delete(@PathVariable String module,@PathVariable Long id){return service.delete(module,id);}
}
