package com.staywise.security;
import com.staywise.domain.AppUser;
import com.staywise.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.*;
import org.springframework.web.cors.*;
import java.util.List;
@Configuration
public class SecurityConfig {
 @Bean PasswordEncoder passwordEncoder(){return new BCryptPasswordEncoder(12);}
 @Bean UserDetailsService userDetailsService(UserRepository users){return email-> {AppUser u=users.findByEmailIgnoreCase(email).orElseThrow(()->new UsernameNotFoundException("Invalid email or password."));return new org.springframework.security.core.userdetails.User(u.getEmail(),u.getPasswordHash(),u.isEnabled(),true,true,true,List.of(new SimpleGrantedAuthority("ROLE_"+u.getRole().name())));};}
 @Bean AuthenticationManager authenticationManager(AuthenticationConfiguration c)throws Exception{return c.getAuthenticationManager();}
 @Bean SecurityFilterChain security(HttpSecurity http,@Value("${app.allowed-origins:${app.frontend-url}}") String origins)throws Exception{
  CookieCsrfTokenRepository csrf=CookieCsrfTokenRepository.withHttpOnlyFalse();csrf.setCookieCustomizer(c->c.sameSite("Lax"));
  http.cors(c->c.configurationSource(request->{CorsConfiguration x=new CorsConfiguration();x.setAllowedOriginPatterns(java.util.Arrays.stream(origins.split(",")).map(String::trim).toList());x.setAllowedMethods(List.of("GET","POST","PUT","PATCH","DELETE","OPTIONS"));x.setAllowedHeaders(List.of("Content-Type","X-XSRF-TOKEN","X-Requested-With"));x.setAllowCredentials(true);return x;}));
  http.csrf(c->c.csrfTokenRepository(csrf).csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()).ignoringRequestMatchers("/api/webhooks/razorpay"));
  http.sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED).sessionFixation().migrateSession());
  http.authorizeHttpRequests(a->a.requestMatchers(HttpMethod.OPTIONS,"/**").permitAll().requestMatchers("/api/auth/**","/api/webhooks/razorpay","/actuator/health","/v3/api-docs/**","/swagger-ui/**","/swagger-ui.html").permitAll().requestMatchers("/api/admin/**").hasRole("SUPER_ADMIN").anyRequest().authenticated());
  http.exceptionHandling(e->e.authenticationEntryPoint((req,res,ex)->{res.setStatus(401);res.setContentType("application/json");res.getWriter().write("{\"message\":\"Sign in to continue.\"}");}).accessDeniedHandler((req,res,ex)->{res.setStatus(403);res.setContentType("application/json");res.getWriter().write("{\"message\":\"Access denied.\"}");}));
  http.headers(h->h.frameOptions(f->f.deny()).contentTypeOptions(c->{}).httpStrictTransportSecurity(s->s.includeSubDomains(true)));
  return http.build();
 }
}
