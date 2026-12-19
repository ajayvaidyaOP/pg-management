package com.staywise.service;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
public final class RentCalculator {
  private RentCalculator() {}
  public static LocalDate due(LocalDate month, int day, LocalDate joined) {
    LocalDate date = month.withDayOfMonth(Math.min(day, month.lengthOfMonth()));
    if (joined != null && joined.getYear() == month.getYear() && joined.getMonth() == month.getMonth() && joined.isAfter(date)) return joined;
    return date;
  }
  public static String cycle(LocalDate date) { return date == null ? "" : date.toString().substring(0, 7); }
  public static String status(LocalDate due, LocalDate today, BigDecimal remaining) { if (remaining.signum() <= 0) return "Paid"; if (due.isBefore(today)) return "Overdue"; if (due.equals(today)) return "Due today"; return "Upcoming"; }
  public static boolean eligible(LocalDate due, LocalDate today, int daysBefore) { return !due.minusDays(daysBefore).isAfter(today); }
  public static BigDecimal amount(BigDecimal value) { return value == null ? BigDecimal.ZERO : value; }
  public static BigDecimal remaining(BigDecimal expected, BigDecimal paid) { return expected.subtract(paid).max(BigDecimal.ZERO); }
  public static boolean pending(String status) { return status != null && Set.of("Pending", "Overdue", "Partially Paid").contains(status); }
  public static boolean active(String status) { return status != null && Set.of("Active", "Notice Period").contains(status); }
}
