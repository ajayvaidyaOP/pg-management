package com.staywise.repository;
import com.staywise.domain.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
public interface RoomRepository extends JpaRepository<Room,Long> { List<Room> findByBusinessIdOrderById(Long businessId); List<Room> findByBusinessIdAndProperty_IdOrderById(Long businessId,Long propertyId); long countByBusinessId(Long businessId); long countByBusinessIdAndProperty_Id(Long businessId,Long propertyId); }
