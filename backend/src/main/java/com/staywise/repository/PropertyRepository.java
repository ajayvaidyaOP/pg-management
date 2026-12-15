package com.staywise.repository;
import com.staywise.domain.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
public interface PropertyRepository extends JpaRepository<Property,Long> { List<Property> findByBusinessIdOrderById(Long businessId); Optional<Property> findByIdAndBusinessId(Long id,Long businessId); boolean existsByBusinessIdAndCodeIgnoreCase(Long businessId,String code); long countByBusinessIdAndStatusNot(Long businessId,String status); }
