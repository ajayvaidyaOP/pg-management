package com.staywise.service;
import com.staywise.domain.LedgerEntry;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
public final class FinancialCalculator {
 private FinancialCalculator(){}
 public static BigDecimal collectedRevenue(List<LedgerEntry> entries){return entries.stream().filter(e->"Paid".equals(e.getStatus())&&!Set.of("Security Deposit","Booking Amount").contains(e.getCategory())).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);}
 public static BigDecimal pending(List<LedgerEntry> entries){return entries.stream().filter(e->Set.of("Pending","Overdue","Partially Paid").contains(e.getStatus())&&!Set.of("Security Deposit","Booking Amount").contains(e.getCategory())).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);}
 public static BigDecimal operatingIncome(BigDecimal revenue,BigDecimal expenses){return revenue.subtract(expenses);}
}
