package com.staywise.repository;

import com.staywise.domain.CrmFollowup;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CrmFollowupRepository extends JpaRepository<CrmFollowup, Long> {
  List<CrmFollowup> findByBusinessIdAndLeadIdOrderByDueAtAsc(Long businessId, Long leadId);
  List<CrmFollowup> findByBusinessIdAndStatusOrderByDueAtAsc(Long businessId, String status);
  Optional<CrmFollowup> findByIdAndBusinessId(Long id, Long businessId);
}
