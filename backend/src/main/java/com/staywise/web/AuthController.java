package com.staywise.web;
import com.staywise.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
@RestController @RequestMapping("/api/auth")
public class AuthController { private final AuthService service;public AuthController(AuthService service){this.service=service;}
 @GetMapping("/csrf") public Map<String,String> csrf(CsrfToken token){return Map.of("token",token.getToken());}
 @GetMapping("/me") public Map<String,Object> me(){return service.me();}
 @GetMapping("/profile") public Map<String,Object> profile(){return service.profile();}
 @PutMapping("/profile") public Map<String,Object> profile(@RequestBody Map<String,Object> data){return service.profile(data);}
 @PostMapping("/login") public Map<String,Object> login(@Valid @RequestBody LoginRequest request,HttpServletRequest http){return service.login(request,http);}
 @PostMapping("/register") public Map<String,Object> register(@Valid @RequestBody RegisterRequest request,HttpServletRequest http){return service.register(request,http);}
 @PostMapping("/demo") public Map<String,Object> demo(HttpServletRequest http){return service.demo(http);}
 @PostMapping("/logout") public Map<String,String> logout(HttpServletRequest request){if(request.getSession(false)!=null)request.getSession(false).invalidate();SecurityContextHolder.clearContext();return Map.of("message","Signed out.");}
 @PostMapping("/forgot-password") public Map<String,String> forgot(@Valid @RequestBody EmailRequest request){return service.forgot(request);}
 @PostMapping("/reset-password") public Map<String,String> reset(@Valid @RequestBody ResetRequest request){return service.reset(request);}
 @PostMapping("/accept-invite") public Map<String,Object> acceptInvite(@Valid @RequestBody ResetRequest request,HttpServletRequest http){return service.acceptInvite(request,http);}
 @PostMapping("/verify-email") public Map<String,String> verify(@RequestBody Map<String,String> request){return service.verify(request.getOrDefault("token",""));}
}
