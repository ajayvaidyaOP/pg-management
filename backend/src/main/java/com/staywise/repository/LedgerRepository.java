package com.staywise.repository;
import com.staywise.domain.LedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.*;
public interface LedgerRepository extends JpaRepository<LedgerEntry,Long> {
 List<LedgerEntry> findByBusinessIdAndEntryDateBetween(Long businessId,LocalDate start,LocalDate end);
 List<LedgerEntry> findByBusinessIdAndPropertyIdAndEntryDateBetween(Long businessId,Long propertyId,LocalDate start,LocalDate end);
 List<LedgerEntry> findByBusinessIdAndTenantIdOrderByEntryDateDesc(Long businessId,Long tenantId);
 Optional<LedgerEntry> findByBusinessIdAndReceiptNumber(Long businessId,String receiptNumber);
 Optional<LedgerEntry> findByBusinessIdAndReceiptNumberIgnoreCase(Long businessId,String receiptNumber);
 boolean existsByBusinessIdAndReceiptNumber(Long businessId,String receiptNumber);
 boolean existsByBusinessIdAndReceiptNumberIgnoreCase(Long businessId,String receiptNumber);
 boolean existsByBusinessIdAndInvoiceNumber(Long businessId,String invoiceNumber);
}
