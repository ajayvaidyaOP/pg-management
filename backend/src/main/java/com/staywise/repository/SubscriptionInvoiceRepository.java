package com.staywise.repository;

import com.staywise.domain.SubscriptionInvoice;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface SubscriptionInvoiceRepository
  extends JpaRepository<SubscriptionInvoice, Long> {
  List<SubscriptionInvoice> findByBusinessIdOrderByIdDesc(Long businessId);
  Optional<SubscriptionInvoice> findByIdAndBusinessId(Long id, Long businessId);
  Optional<SubscriptionInvoice> findByProviderOrderId(String orderId);
  Optional<SubscriptionInvoice> findByProviderPaymentId(String paymentId);
  Optional<SubscriptionInvoice> findByReferenceIgnoreCase(String reference);
  Optional<
    SubscriptionInvoice
  > findFirstByBusinessIdAndPlanAndCycleAndStatusAndProviderOrderByIdDesc(
    Long businessId,
    String plan,
    String cycle,
    String status,
    String provider
  );

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from SubscriptionInvoice i where i.id=:id")
  Optional<SubscriptionInvoice> lockById(@Param("id") Long id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from SubscriptionInvoice i where i.providerOrderId=:orderId")
  Optional<SubscriptionInvoice> lockByOrderId(@Param("orderId") String orderId);
}
