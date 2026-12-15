package com.staywise.repository;

import com.staywise.domain.PlatformActivity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlatformActivityRepository
  extends JpaRepository<PlatformActivity, Long> {
  List<PlatformActivity> findTop100ByBusinessIdOrderByCreatedAtDescIdDesc(
    Long businessId
  );
}
