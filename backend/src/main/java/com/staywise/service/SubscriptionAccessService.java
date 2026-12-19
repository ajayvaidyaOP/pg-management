package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SubscriptionAccessService {

  private static final Set<String> ALWAYS = Set.of(
    "dashboard",
    "settings",
    "subscription",
    "notifications",
    "audit"
  );
  private final SubscriptionRepository subscriptions;
  private final BusinessRepository businesses;
  private final PlanRepository plans;
  private final PropertyRepository properties;

  public SubscriptionAccessService(
    SubscriptionRepository subscriptions,
    BusinessRepository businesses,
    PlanRepository plans,
    PropertyRepository properties
  ) {
    this.subscriptions = subscriptions;
    this.businesses = businesses;
    this.plans = plans;
    this.properties = properties;
  }

  @Transactional
  public Subscription get(Long businessId) {
    return subscriptions
      .findByBusinessId(businessId)
      .orElseGet(() -> {
        Business b = businesses
          .lockById(businessId)
          .orElseThrow(() ->
            new ResponseStatusException(
              HttpStatus.FORBIDDEN,
              "Business not found."
            )
          );
        Subscription s = new Subscription();
        s.setBusinessId(businessId);
        s.setPlan(b.getPlan());
        long existing = properties.countByBusinessIdAndStatusNot(businessId, "Archived");
        s.setPropertySlots((int)Math.max(1, Math.min(Integer.MAX_VALUE, existing)));
        s.setStatus(b.getStatus());
        if ("TRIAL".equals(b.getStatus())) s.setBillingMode("TRIAL");
        s.setTrialEnds(
          b.getTrialEnds() == null && "TRIAL".equals(b.getStatus())
            ? Instant.now().plus(14, ChronoUnit.DAYS)
            : b.getTrialEnds()
        );
        if ("ACTIVE".equals(b.getStatus())) s.setEndsAt(
          Instant.now().plus(30, ChronoUnit.DAYS)
        );
        return subscriptions.save(s);
      });
  }

  @Transactional
  public Subscription locked(Long businessId) {
    get(businessId);
    return subscriptions
      .lockByBusinessId(businessId)
      .orElseThrow(() ->
        new ResponseStatusException(
          HttpStatus.NOT_FOUND,
          "Subscription not found."
        )
      );
  }

  public String effective(Subscription s) {
    String status = s.getStatus();
    Instant now = Instant.now();
    if ("SUSPENDED".equals(status)) return "SUSPENDED";
    if (
      "TRIAL".equals(status) &&
      s.getTrialEnds() != null &&
      !s.getTrialEnds().isAfter(now)
    ) return "EXPIRED";
    if (
      ("ACTIVE".equals(status) || "CANCELLED".equals(status)) &&
      s.getEndsAt() != null &&
      !s.getEndsAt().isAfter(now)
    ) {
      if (
        s.getGraceEnds() != null && s.getGraceEnds().isAfter(now)
      ) return "PAST_DUE";
      return "EXPIRED";
    }
    return status;
  }

  public boolean canWrite(Subscription s) {
    return (
      Set.of("TRIAL", "ACTIVE", "PAST_DUE").contains(effective(s)) ||
      ("CANCELLED".equals(s.getStatus()) &&
        s.getEndsAt() != null &&
        s.getEndsAt().isAfter(Instant.now()))
    );
  }

  public void assertAccess(Long businessId, String module, String action) {
    if (businessId == null || ALWAYS.contains(module)) return;
    Subscription s = get(businessId);
    if ("SUSPENDED".equals(effective(s))) throw new ResponseStatusException(
      HttpStatus.FORBIDDEN,
      "This business is suspended. Contact support."
    );
    if (
      !action.equals("VIEW") && !canWrite(s)
    ) throw new ResponseStatusException(
      HttpStatus.PAYMENT_REQUIRED,
      "Your trial or subscription has expired. Choose a plan to continue."
    );
    Plan p = plans.findByName(s.getPlan()).orElse(null);
    if (p == null) return;
    String modules = p.getModules();
    if (
      modules == null ||
      modules.isBlank() ||
      modules.contains("all") ||
      modules.contains("\"" + module + "\"")
    ) return;
    throw new ResponseStatusException(
      HttpStatus.FORBIDDEN,
      "This module is not included in your " +
      p.getName() +
      " plan. Upgrade to continue."
    );
  }
}
