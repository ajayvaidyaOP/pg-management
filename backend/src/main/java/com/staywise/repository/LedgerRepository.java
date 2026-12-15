package com.staywise.repository;
import com.staywise.domain.LedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
public interface LedgerRepository extends JpaRepository<LedgerEntry,Long> {
 List<LedgerEntry> findByBusinessIdAndEntryDateBetween(Long businessId,LocalDate start,LocalDate end);
 List<LedgerEntry> findByBusinessIdAndPropertyIdAndEntryDateBetween(Long businessId,Long propertyId,LocalDate start,LocalDate end);
 List<LedgerEntry> findByBusinessIdAndTenantIdOrderByEntryDateDesc(Long businessId,Long tenantId);
 boolean existsByBusinessIdAndReceiptNumber(Long businessId,String receiptNumber);
 boolean existsByBusinessIdAndInvoiceNumber(Long businessId,String invoiceNumber);
}
