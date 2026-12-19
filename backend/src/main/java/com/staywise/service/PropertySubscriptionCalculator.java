package com.staywise.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;

public final class PropertySubscriptionCalculator {
  private PropertySubscriptionCalculator() {}
  public static int slots(int value) { return Math.max(1, value); }
  public static int add(int current, int additional) { if (current < 1) throw new IllegalArgumentException("Current subscriptions must be positive."); if (additional < 0) throw new IllegalArgumentException("Additional subscriptions cannot be negative."); if ((long) current + additional > Integer.MAX_VALUE) throw new IllegalArgumentException("Too many property subscriptions."); return current + additional; }
  public static int quantity(Integer value) { if (value == null || value < 1) throw new IllegalArgumentException("Property subscriptions must be a positive whole number."); return value; }
  public static BigDecimal full(BigDecimal unit, int quantity) { return unit.multiply(BigDecimal.valueOf(quantity)).setScale(2, RoundingMode.HALF_UP); }
  public static BigDecimal addon(BigDecimal unit, int quantity, String cycle, Instant now, Instant ends) {
    if (ends == null || !ends.isAfter(now)) return full(unit, quantity);
    int period = "ANNUAL".equals(cycle) ? 365 : 30;
    Duration remaining = Duration.between(now, ends); long seconds = remaining.getSeconds() + (remaining.getNano() > 0 ? 1 : 0);
    long days = Math.min(period, Math.max(1, (seconds + 86399) / 86400));
    return unit.multiply(BigDecimal.valueOf(quantity)).multiply(BigDecimal.valueOf(days)).divide(BigDecimal.valueOf(period), 2, RoundingMode.HALF_UP);
  }
}
