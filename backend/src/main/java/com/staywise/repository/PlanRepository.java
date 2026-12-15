package com.staywise.repository;
import com.staywise.domain.Plan;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface PlanRepository extends JpaRepository<Plan,Long> { Optional<Plan> findByName(String name); }
