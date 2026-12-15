package com.staywise.config;

import com.staywise.domain.*;
import com.staywise.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminBootstrap implements ApplicationRunner {
 private final UserRepository users; private final PasswordEncoder encoder; private final String email; private final String password;
 public AdminBootstrap(UserRepository users,PasswordEncoder encoder,@Value("${app.super-admin.email:}") String email,@Value("${app.super-admin.password:}") String password){this.users=users;this.encoder=encoder;this.email=email;this.password=password;}
 @Override @Transactional public void run(ApplicationArguments args){if(email==null||email.isBlank()||password==null||password.isBlank()||users.existsByEmailIgnoreCase(email.trim()))return;if(password.length()<12)throw new IllegalStateException("APP_SUPER_ADMIN_PASSWORD must be at least 12 characters.");AppUser u=new AppUser();u.setName("Platform Administrator");u.setEmail(email.trim().toLowerCase());u.setPasswordHash(encoder.encode(password));u.setRole(Role.SUPER_ADMIN);u.setVerified(true);users.save(u);}
}
