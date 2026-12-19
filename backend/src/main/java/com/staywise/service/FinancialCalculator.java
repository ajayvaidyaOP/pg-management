package com.staywise.service;
import com.staywise.domain.LedgerEntry;
import java.math.BigDecimal;
import java.util.*;
public final class FinancialCalculator {
 private FinancialCalculator(){}
 private static boolean operating(LedgerEntry e){return !Set.of("Security Deposit","Booking Amount").contains(e.getCategory());}
 private static boolean invoice(LedgerEntry e){return e.getInvoiceNumber()!=null&&!e.getInvoiceNumber().isBlank()&&(e.getReceiptNumber()==null||e.getReceiptNumber().isBlank()||e.getInvoiceNumber().equalsIgnoreCase(e.getReceiptNumber())||e.getInvoiceNumber().startsWith("RENT-")||pending(e));}
 private static boolean pending(LedgerEntry e){return RentCalculator.pending(e.getStatus());}
 private static String key(LedgerEntry e){return e.getTenantId()+":"+RentCalculator.cycle(e.getDueDate()==null?e.getEntryDate():e.getDueDate());}
 private static Map<String,List<LedgerEntry>> groups(List<LedgerEntry> entries){Map<String,List<LedgerEntry>> groups=new LinkedHashMap<>();for(LedgerEntry e:entries)if(operating(e)&&"Monthly Rent".equals(e.getCategory())&&e.getTenantId()!=null)groups.computeIfAbsent(key(e),k->new ArrayList<>()).add(e);return groups;}
 private static boolean grouped(LedgerEntry e){return operating(e)&&"Monthly Rent".equals(e.getCategory())&&e.getTenantId()!=null;}
 public static BigDecimal collectedRevenue(List<LedgerEntry> entries){BigDecimal total=entries.stream().filter(e->!grouped(e)&&operating(e)&&"Paid".equals(e.getStatus())).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);for(List<LedgerEntry> group:groups(entries).values()){BigDecimal receipts=group.stream().filter(e->!invoice(e)&&"Paid".equals(e.getStatus())).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);if(receipts.signum()>0)total=total.add(receipts);else total=total.add(group.stream().filter(e->invoice(e)&&"Paid".equals(e.getStatus())).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add));}return total;}
 public static BigDecimal pending(List<LedgerEntry> entries){BigDecimal total=entries.stream().filter(e->!grouped(e)&&operating(e)&&pending(e)).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);for(List<LedgerEntry> group:groups(entries).values()){BigDecimal paid=group.stream().filter(e->!invoice(e)&&"Paid".equals(e.getStatus())).map(LedgerEntry::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);List<LedgerEntry> payments=group.stream().filter(e->!invoice(e)&&pending(e)).toList();List<LedgerEntry> invoices=group.stream().filter(e->invoice(e)&&pending(e)).toList();if(!payments.isEmpty()){BigDecimal max=payments.stream().map(LedgerEntry::getAmount).max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);boolean remaining=payments.stream().anyMatch(e->"Partially Paid".equals(e.getStatus()));total=total.add(remaining?max:max.subtract(paid).max(BigDecimal.ZERO));}else if(!invoices.isEmpty()){BigDecimal max=invoices.stream().map(LedgerEntry::getAmount).max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);total=total.add(max.subtract(paid).max(BigDecimal.ZERO));}}return total;}
 public static BigDecimal operatingIncome(BigDecimal revenue,BigDecimal expenses){return revenue.subtract(expenses);}
}
