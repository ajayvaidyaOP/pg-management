package com.staywise.repository;

import com.staywise.domain.*;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface BusinessRepository extends JpaRepository<Business, Long> {
  List<Business> findByRentRemindersEnabledTrue();
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select b from Business b where b.id=:id")
  Optional<Business> lockById(@Param("id") Long id);
}
