package com.staywise.repository;
import com.staywise.domain.RentReminder;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
public interface RentReminderRepository extends JpaRepository<RentReminder,Long> {
 List<RentReminder> findByBusinessIdOrderByIdDesc(Long businessId);
 Optional<RentReminder> findByBusinessIdAndTenantIdAndDueDate(Long businessId,Long tenantId,LocalDate dueDate);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from RentReminder r where r.id=:id") Optional<RentReminder> lockById(@Param("id") Long id);
}
