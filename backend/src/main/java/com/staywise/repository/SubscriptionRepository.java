package com.staywise.repository;
import com.staywise.domain.Subscription;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;
public interface SubscriptionRepository extends JpaRepository<Subscription,Long> {
 Optional<Subscription> findByBusinessId(Long businessId);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select s from Subscription s where s.businessId=:businessId") Optional<Subscription> lockByBusinessId(@Param("businessId") Long businessId);
}
