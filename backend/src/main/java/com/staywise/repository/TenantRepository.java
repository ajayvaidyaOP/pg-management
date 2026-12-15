package com.staywise.repository;
import com.staywise.domain.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
public interface TenantRepository extends JpaRepository<Tenant,Long> { List<Tenant> findByBusinessIdOrderByIdDesc(Long businessId); Optional<Tenant> findByIdAndBusinessId(Long id,Long businessId); @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select t from Tenant t where t.id=:id and t.businessId=:businessId") Optional<Tenant> lockById(@Param("id") Long id,@Param("businessId") Long businessId); Page<Tenant> findByBusinessIdAndNameContainingIgnoreCase(Long businessId,String name,Pageable pageable); Page<Tenant> findByBusinessIdAndPropertyIdInAndNameContainingIgnoreCase(Long businessId,List<Long> propertyIds,String name,Pageable pageable); }
