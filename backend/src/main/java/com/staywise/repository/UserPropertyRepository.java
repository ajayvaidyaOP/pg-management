package com.staywise.repository;
import com.staywise.domain.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
public interface UserPropertyRepository extends JpaRepository<UserProperty,Long> { List<UserProperty> findByBusinessIdAndUserId(Long businessId,Long userId); void deleteByBusinessIdAndUserId(Long businessId,Long userId); }
