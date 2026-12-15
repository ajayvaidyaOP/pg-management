package com.staywise.repository;
import com.staywise.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface RolePermissionRepository extends JpaRepository<RolePermission,Long> {
 List<RolePermission> findByBusinessIdAndRole(Long businessId,Role role);
 Optional<RolePermission> findByBusinessIdAndRoleAndModule(Long businessId,Role role,String module);
}
