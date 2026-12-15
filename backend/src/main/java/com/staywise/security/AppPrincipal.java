package com.staywise.security;
import com.staywise.domain.Role;
import java.io.Serializable;
public record AppPrincipal(Long userId, Long businessId, String email, String name, Role role) implements Serializable {}
