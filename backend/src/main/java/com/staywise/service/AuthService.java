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
      manager.authenticate(
        new UsernamePasswordAuthenticationToken(
          request.email().trim().toLowerCase(),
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
      .findByEmailIgnoreCase(request.email().trim())
      .orElseThrow();
    session(u, http);
    return dto(u);
  }

  @Transactional
  public Map<String, Object> register(
    RegisterRequest request,
    HttpServletRequest http
  ) {
    String address = request.email().trim().toLowerCase();
    if (
      users.existsByEmailIgnoreCase(address)
    ) throw new ResponseStatusException(
      HttpStatus.CONFLICT,
      "An account with this email already exists."
    );
    Business b = new Business();
    b.setName(request.businessName().trim());
    b.setEmail(address);
    b.setTrialEnds(Instant.now().plus(14, ChronoUnit.DAYS));
    b = businesses.save(b);
    Subscription subscription = new Subscription();
    subscription.setBusinessId(b.getId());
    subscription.setPlan(b.getPlan());
    subscription.setStatus("TRIAL");
    subscription.setBillingMode("TRIAL");
    subscription.setTrialEnds(b.getTrialEnds());
    subscriptions.save(subscription);
    AppUser u = new AppUser();
    u.setBusinessId(b.getId());
    u.setName(request.name().trim());
    u.setEmail(address);
    u.setPasswordHash(encoder.encode(request.password()));
    u.setRole(Role.OWNER);
    String token = UUID.randomUUID().toString();
    u.setVerificationToken(hash(token));
    u = users.save(u);
    email.send(
      address,
      "Verify your Staywise email",
      "Verify your email: " + frontend + "/verify-email?token=" + token
    );
    session(u, http);
    return dto(u);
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
          "Reset your Staywise password",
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
