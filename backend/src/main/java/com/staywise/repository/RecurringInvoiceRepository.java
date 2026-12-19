package com.staywise.repository;

import com.staywise.domain.RecurringInvoice;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface RecurringInvoiceRepository extends JpaRepository<RecurringInvoice, Long> {
  List<RecurringInvoice> findByBusinessIdOrderByIdDesc(Long businessId);
  Optional<RecurringInvoice> findByBusinessIdAndTenantId(Long businessId, Long tenantId);
  Optional<RecurringInvoice> findByIdAndBusinessId(Long id, Long businessId);
  List<RecurringInvoice> findByActiveTrueAndNextDateLessThanEqual(LocalDate date);
  @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from RecurringInvoice r where r.id=:id") Optional<RecurringInvoice> lockById(@Param("id") Long id);
}
