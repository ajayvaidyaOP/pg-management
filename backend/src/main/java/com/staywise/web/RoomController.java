package com.staywise.web;
import com.staywise.service.RoomService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api")
public class RoomController { private final RoomService service;public RoomController(RoomService service){this.service=service;}
 @GetMapping("/rooms") public List<Map<String,Object>> list(@RequestParam(required=false) Long propertyId){return service.list(propertyId);}
 @PostMapping("/rooms") public Map<String,Object> create(@Valid @RequestBody RoomRequest request){return service.create(request);}
 @PutMapping("/rooms/{id}") public Map<String,Object> update(@PathVariable Long id,@Valid @RequestBody RoomRequest request){return service.update(id,request);}
 @PatchMapping("/beds/{id}") public Map<String,Object> bed(@PathVariable Long id,@Valid @RequestBody BedRequest request){return service.updateBed(id,request);}
}
