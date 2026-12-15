package com.staywise.repository;

import com.staywise.domain.PlanRequest;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlanRequestRepository
  extends JpaRepository<PlanRequest, Long> {
  java.util.List<PlanRequest> findByBusinessIdOrderByIdDesc(Long businessId);
  boolean existsByBusinessIdAndPlanAndCycleAndStatus(
    Long businessId,
    String plan,
    String cycle,
    String status
  );

  @org.springframework.data.jpa.repository.Lock(
    jakarta.persistence.LockModeType.PESSIMISTIC_WRITE
  )
  @org.springframework.data.jpa.repository.Query(
    "select r from PlanRequest r where r.id=:id"
  )
  java.util.Optional<PlanRequest> lockById(
    @org.springframework.data.repository.query.Param("id") Long id
  );
}
