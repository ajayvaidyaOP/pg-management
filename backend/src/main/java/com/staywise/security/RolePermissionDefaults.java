package com.staywise.security;
import com.staywise.domain.Role;
import java.util.*;
public final class RolePermissionDefaults {
 private RolePermissionDefaults(){}
 public static final Set<String> MODULES=Set.of("properties","rooms","tenants","enquiries","bookings","check-in-out","payments","invoices","expenses","deposits","reports","staff","complaints","maintenance","visitors","attendance","food","inventory","agreements","documents","notifications","dashboard","analytics","users","settings","subscription","audit");
 public static Set<String> modules(Role role){return switch(role){case BUSINESS_ADMIN->MODULES;case PROPERTY_MANAGER->Set.of("properties","rooms","tenants","enquiries","bookings","check-in-out","complaints","maintenance","visitors","attendance","food","inventory","agreements","documents","notifications","dashboard");case ACCOUNTANT->Set.of("payments","invoices","expenses","deposits","reports","dashboard","notifications");case WARDEN->Set.of("tenants","complaints","visitors","attendance","food","rooms","notifications","dashboard");case RECEPTIONIST->Set.of("enquiries","bookings","tenants","visitors","check-in-out","rooms","notifications","dashboard");case MAINTENANCE_STAFF->Set.of("complaints","maintenance","inventory","notifications","dashboard");default->Set.of();};}
 public static Set<String> actions(Role role,String module){if(!modules(role).contains(module))return Set.of();if(role==Role.BUSINESS_ADMIN&&Set.of("audit").contains(module))return Set.of("VIEW");return role==Role.PROPERTY_MANAGER||role==Role.BUSINESS_ADMIN?Set.of("VIEW","CREATE","EDIT","DELETE"):Set.of("VIEW","CREATE","EDIT");}
}
