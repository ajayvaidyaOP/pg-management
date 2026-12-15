package com.staywise;
import org.junit.jupiter.api.Test;
import com.staywise.domain.LedgerEntry;
import com.staywise.service.FinancialCalculator;
import java.math.BigDecimal;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
class FinancialCalculationTest { private LedgerEntry entry(String category,String status,String amount){LedgerEntry e=new LedgerEntry();e.setCategory(category);e.setStatus(status);e.setAmount(new BigDecimal(amount));return e;}
 @Test void depositsAreNotOperatingRevenue(){var entries=List.of(entry("Monthly Rent","Paid","8500.00"),entry("Security Deposit","Paid","17000.00"));assertEquals(new BigDecimal("8500.00"),FinancialCalculator.collectedRevenue(entries));assertEquals(new BigDecimal("6500.00"),FinancialCalculator.operatingIncome(FinancialCalculator.collectedRevenue(entries),new BigDecimal("2000.00")));}
 @Test void refundedAndCancelledPaymentsAreExcluded(){var entries=List.of(entry("Monthly Rent","Paid","8500"),entry("Monthly Rent","Refunded","8500"),entry("Monthly Rent","Cancelled","9000"));assertEquals(new BigDecimal("8500"),FinancialCalculator.collectedRevenue(entries));}
 @Test void pendingExcludesDeposits(){var entries=List.of(entry("Monthly Rent","Pending","7500"),entry("Security Deposit","Pending","17000"),entry("Booking Amount","Pending","3000"));assertEquals(new BigDecimal("7500"),FinancialCalculator.pending(entries));}
}
