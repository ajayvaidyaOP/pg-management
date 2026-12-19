package com.staywise.security;
import com.staywise.domain.Role;
import com.staywise.repository.UserPropertyRepository;
import com.staywise.repository.RolePermissionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
@Component
public class TenantGuard {
 private final UserPropertyRepository assignments;private final com.staywise.service.SubscriptionAccessService subscriptions;private final RolePermissionRepository permissions;
 public TenantGuard(UserPropertyRepository assignments,com.staywise.service.SubscriptionAccessService subscriptions,RolePermissionRepository permissions){this.assignments=assignments;this.subscriptions=subscriptions;this.permissions=permissions;}
 public AppPrincipal principal(){Authentication a=SecurityContextHolder.getContext().getAuthentication();if(a==null||!(a.getPrincipal() instanceof AppPrincipal p))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Sign in to continue.");return p;}
 public Long business(){Long id=principal().businessId();if(id==null)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"No business workspace is assigned.");return id;}
 public void authorize(String module,String action){AppPrincipal p=principal();if(p.role()==Role.SUPER_ADMIN)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Use the platform administration API.");subscriptions.assertAccess(p.businessId(),module,action);if(p.role()==Role.OWNER)return;var custom=permissions.findByBusinessIdAndRoleAndModule(business(),p.role(),module);boolean allowed=custom.map(x->Arrays.asList(x.getActions().split(",")).contains(action)).orElseGet(()->Set.of("dashboard","notifications").contains(module)&&Set.of("VIEW","EDIT").contains(action)||RolePermissionDefaults.actions(p.role(),module).contains(action));if(!allowed)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"You do not have permission for this action.");}
 public boolean can(String module,String action){try{authorize(module,action);return true;}catch(ResponseStatusException e){return false;}}
 public void property(Long propertyId){if(propertyId==null)return;AppPrincipal p=principal();if(p.role()==Role.OWNER||p.role()==Role.BUSINESS_ADMIN)return;boolean assigned=assignments.findByBusinessIdAndUserId(business(),p.userId()).stream().anyMatch(a->Objects.equals(a.getPropertyId(),propertyId));if(!assigned)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"This property is not assigned to you.");}
 public List<Long> assignedPropertyIds(){return assignments.findByBusinessIdAndUserId(business(),principal().userId()).stream().map(a->a.getPropertyId()).toList();}
 public boolean canAccessRecord(Long propertyId){if(propertyId==null)return principal().role()==Role.OWNER||principal().role()==Role.BUSINESS_ADMIN;return canAccess(propertyId);}
 public boolean canAccess(Long propertyId){if(propertyId==null)return true;try{property(propertyId);return true;}catch(ResponseStatusException e){return false;}}
 public void superAdmin(){if(principal().role()!=Role.SUPER_ADMIN)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Super admin access required.");}
}
