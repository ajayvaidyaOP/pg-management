package com.staywise.repository;

import com.staywise.domain.CrmActivity;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CrmActivityRepository extends JpaRepository<CrmActivity, Long> {
  List<CrmActivity> findByBusinessIdOrderByIdDesc(Long businessId);
  List<CrmActivity> findTop8ByBusinessIdAndLeadIdInOrderByIdDesc(Long businessId, Collection<Long> leadIds);
  List<CrmActivity> findByBusinessIdAndLeadIdOrderByIdDesc(Long businessId, Long leadId);
  List<CrmActivity> findByBusinessIdAndTenantIdOrderByIdDesc(Long businessId, Long tenantId);
}
