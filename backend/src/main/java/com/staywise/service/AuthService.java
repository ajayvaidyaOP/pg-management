package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import com.staywise.web.*;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

  private final UserRepository users;
  private final BusinessRepository businesses;
  private final SubscriptionRepository subscriptions;
  private final PasswordEncoder encoder;
  private final AuthenticationManager manager;
  private final EmailService email;
  private final boolean demoEnabled;
  private final String frontend;

  public AuthService(
    UserRepository users,
    BusinessRepository businesses,
    SubscriptionRepository subscriptions,
    PasswordEncoder encoder,
    AuthenticationManager manager,
    EmailService email,
    @Value("${app.demo-enabled:false}") boolean demoEnabled,
    @Value("${app.frontend-url:http://localhost:5173}") String frontend
  ) {
    this.users = users;
    this.businesses = businesses;
    this.subscriptions = subscriptions;
    this.encoder = encoder;
    this.manager = manager;
    this.email = email;
    this.demoEnabled = demoEnabled;
    this.frontend = frontend.replaceAll("/$", "");
  }

  public Map<String, Object> me() {
    Authentication a = SecurityContextHolder.getContext().getAuthentication();
    if (
      a == null || !(a.getPrincipal() instanceof AppPrincipal p)
    ) throw new ResponseStatusException(
      HttpStatus.UNAUTHORIZED,
      "Sign in to continue."
    );
    AppUser u = users.findById(p.userId()).orElseThrow();
    return dto(u);
  }

  public Map<String, Object> login(
    LoginRequest request,
    HttpServletRequest http
  ) {
    try {
      String email = loginEmail(request.email());
      manager.authenticate(
        new UsernamePasswordAuthenticationToken(
          email,
          request.password()
        )
      );
    } catch (org.springframework.security.core.AuthenticationException e) {
      throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Invalid email or password."
      );
    }
    AppUser u = users
      .findByEmailIgnoreCase(loginEmail(request.email()))
      .orElseThrow();
    session(u, http);
    return dto(u);
  }

  private String loginEmail(String value) {
    String email = value.trim().toLowerCase(Locale.ROOT);
    if (demoEnabled) {
      List<String> demoEmails = List.of("admin@kirayabook.example", "admin@pgrova.example", "admin@staywise.example");
      if (demoEmails.contains(email) && !users.existsByEmailIgnoreCase(email)) {
        for (String candidate : demoEmails) {
          if (users.existsByEmailIgnoreCase(candidate)) return candidate;
        }
      }
    }
    return email;
  }

  @Transactional
  public Map<String, Object> register(
    RegisterRequest request,
    HttpServletRequest http
  ) {
    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accounts are created by the platform administrator. Contact KirayaBook for your login credentials.");
  }

  public Map<String, Object> demo(HttpServletRequest http) {
    if (!demoEnabled) throw new ResponseStatusException(
      HttpStatus.NOT_FOUND,
      "Demo mode is disabled."
    );
    AppUser u = users
      .findByEmailIgnoreCase("ajay@urbannest.in")
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.NOT_FOUND,
          "Demo account is not configured."
        )
      );
    session(u, http);
    return dto(u);
  }

  private void session(AppUser u, HttpServletRequest http) {
    http.getSession(true);
    http.changeSessionId();
    AppPrincipal p = new AppPrincipal(
      u.getId(),
      u.getBusinessId(),
      u.getEmail(),
      u.getName(),
      u.getRole()
    );
    Authentication a = new UsernamePasswordAuthenticationToken(
      p,
      null,
      List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name()))
    );
    var context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(a);
    SecurityContextHolder.setContext(context);
    http
      .getSession(true)
      .setAttribute(
        HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
        context
      );
  }

  public Map<String, Object> profile() { return me(); }

  @Transactional
  public Map<String, Object> profile(Map<String, Object> data) {
    Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
    if (authentication == null || !(authentication.getPrincipal() instanceof AppPrincipal p)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue.");
    AppUser u = users.findById(p.userId()).orElseThrow();
    String first = field(data, "firstName", 80), last = field(data, "lastName", 80), email = field(data, "email", 180).toLowerCase(Locale.ROOT), phone = field(data, "phone", 30), city = field(data, "city", 100), state = field(data, "state", 100);
    if (first.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "First name is required.");
    if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address.");
    if (!phone.isBlank() && !phone.matches("\\+?[0-9() .-]{7,25}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid mobile number.");
    if (!email.equalsIgnoreCase(u.getEmail()) && users.existsByEmailIgnoreCase(email)) throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
    u.setFirstName(first); u.setLastName(last); u.setName((first + " " + last).trim()); u.setEmail(email); u.setPhone(phone); u.setCity(city); u.setState(state); users.save(u);
    SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(new AppPrincipal(u.getId(),u.getBusinessId(),u.getEmail(),u.getName(),u.getRole()),null,authentication.getAuthorities()));
    return dto(u);
  }

  private String field(Map<String, Object> data, String key, int limit) { String value = data.get(key) == null ? "" : String.valueOf(data.get(key)).trim(); if (value.length() > limit) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, key + " must be at most " + limit + " characters."); return value; }

  public Map<String, Object> dto(AppUser u) {
    String business = u.getBusinessId() == null
      ? "Platform"
      : businesses
        .findById(u.getBusinessId())
        .map(Business::getName)
        .orElse("Workspace");
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", u.getId());
    m.put("name", u.getName());
    String[] parts = u.getName() == null ? new String[0] : u.getName().trim().split("\\s+", 2);
    m.put("firstName", u.getFirstName() != null ? u.getFirstName() : parts.length > 0 ? parts[0] : "");
    m.put("lastName", u.getLastName() != null ? u.getLastName() : parts.length > 1 ? parts[1] : "");
    m.put("phone", u.getPhone() == null ? "" : u.getPhone());
    m.put("city", u.getCity() == null ? "" : u.getCity());
    m.put("state", u.getState() == null ? "" : u.getState());
    m.put("email", u.getEmail());
    m.put("role", u.getRole().name());
    m.put("businessId", u.getBusinessId());
    m.put("businessName", business);
    m.put("verified", u.isVerified());
    return m;
  }

  @Transactional
  public Map<String, String> forgot(EmailRequest request) {
    users
      .findByEmailIgnoreCase(request.email().trim())
      .ifPresent(u -> {
        String token = UUID.randomUUID().toString();
        u.setResetToken(hash(token));
        u.setResetExpires(Instant.now().plus(30, ChronoUnit.MINUTES));
        users.save(u);
        email.send(
          u.getEmail(),
          "Reset your KirayaBook password",
          "Reset your password: " + frontend + "/reset-password?token=" + token
        );
      });
    return Map.of(
      "message",
      "If an account exists, a reset link has been requested. Email delivery depends on a configured provider."
    );
  }

  @Transactional
  public Map<String, String> reset(ResetRequest request) {
    AppUser u = users
      .findByResetToken(hash(request.token()))
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "Invalid or expired reset token."
        )
      );
    if (
      u.getResetExpires() == null || u.getResetExpires().isBefore(Instant.now())
    ) throw new ResponseStatusException(
      HttpStatus.BAD_REQUEST,
      "Invalid or expired reset token."
    );
    u.setPasswordHash(encoder.encode(request.password()));
    u.setResetToken(null);
    u.setResetExpires(null);
    users.save(u);
    return Map.of("message", "Password reset successfully.");
  }

  @Transactional
  public Map<String, Object> acceptInvite(
    ResetRequest request,
    HttpServletRequest http
  ) {
    AppUser u = users
      .findByInviteToken(hash(request.token()))
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "Invalid or expired invitation."
        )
      );
    if (
      u.getInviteExpires() == null ||
      u.getInviteExpires().isBefore(Instant.now())
    ) throw new ResponseStatusException(
      HttpStatus.BAD_REQUEST,
      "Invalid or expired invitation."
    );
    u.setPasswordHash(encoder.encode(request.password()));
    u.setInviteToken(null);
    u.setInviteExpires(null);
    u.setEnabled(true);
    u.setVerified(true);
    users.save(u);
    session(u, http);
    return dto(u);
  }

  @Transactional
  public Map<String, String> verify(String token) {
    AppUser u = users
      .findByVerificationToken(hash(token))
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "Invalid verification token."
        )
      );
    u.setVerified(true);
    u.setVerificationToken(null);
    users.save(u);
    return Map.of("message", "Email verified.");
  }

  private String hash(String value) {
    try {
      return HexFormat.of()
        .formatHex(
          MessageDigest.getInstance("SHA-256").digest(
            value.getBytes(StandardCharsets.UTF_8)
          )
        );
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }
}
