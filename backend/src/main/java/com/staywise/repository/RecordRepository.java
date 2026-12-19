package com.staywise.repository;
import com.staywise.domain.WorkspaceRecord;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;
public interface RecordRepository extends JpaRepository<WorkspaceRecord,Long> {
 List<WorkspaceRecord> findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(Long businessId,String module);
 Optional<WorkspaceRecord> findByIdAndBusinessIdAndModuleAndDeletedFalse(Long id,Long businessId,String module);
 Optional<WorkspaceRecord> findByIdAndBusinessIdAndModule(Long id,Long businessId,String module);
 List<WorkspaceRecord> findByBusinessIdAndTenantIdAndDeletedFalseOrderByIdDesc(Long businessId,Long tenantId);
 List<WorkspaceRecord> findByBusinessIdAndLeadIdAndModuleAndDeletedFalseOrderByIdDesc(Long businessId,Long leadId,String module);
 List<WorkspaceRecord> findByBusinessIdAndModuleAndPhoneNormalizedAndDeletedFalse(Long businessId,String module,String phone);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from WorkspaceRecord r where r.id=:id and r.businessId=:businessId and r.module=:module and r.deleted=false") Optional<WorkspaceRecord> lockById(@Param("id") Long id,@Param("businessId") Long businessId,@Param("module") String module);
}
