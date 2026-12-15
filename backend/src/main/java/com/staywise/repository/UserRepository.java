package com.staywise.repository;
import com.staywise.domain.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.*;
public interface UserRepository extends JpaRepository<AppUser,Long> { Optional<AppUser> findByEmailIgnoreCase(String email); Optional<AppUser> findByResetToken(String token); Optional<AppUser> findByVerificationToken(String token); boolean existsByEmailIgnoreCase(String email); java.util.List<AppUser> findByBusinessId(Long businessId); Optional<AppUser> findByInviteToken(String token); }
