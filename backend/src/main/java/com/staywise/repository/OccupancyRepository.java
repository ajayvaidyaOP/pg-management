package com.staywise.repository;
import com.staywise.domain.OccupancySnapshot;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
public interface OccupancyRepository extends JpaRepository<OccupancySnapshot,Long> { List<OccupancySnapshot> findByBusinessIdAndSnapshotMonthBetweenOrderBySnapshotMonth(Long businessId,LocalDate start,LocalDate end); }
