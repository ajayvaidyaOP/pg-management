package com.staywise.repository;
import com.staywise.domain.Bed;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;
public interface BedRepository extends JpaRepository<Bed,Long> {
 List<Bed> findByBusinessId(Long businessId);
 List<Bed> findByBusinessIdAndRoom_Id(Long businessId,Long roomId);
 Optional<Bed> findByIdAndBusinessId(Long id,Long businessId);
 long countByBusinessId(Long businessId);
 long countByBusinessIdAndRoom_Property_Id(Long businessId,Long propertyId);
 long countByBusinessIdAndRoom_Property_IdAndStatus(Long businessId,Long propertyId,String status);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select b from Bed b where b.id=:id and b.businessId=:businessId") Optional<Bed> lockById(@Param("id") Long id,@Param("businessId") Long businessId);
}
