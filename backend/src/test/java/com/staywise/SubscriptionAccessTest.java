package com.staywise;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class SubscriptionAccessTest {
 @Autowired MockMvc mvc; @Autowired BusinessRepository businesses; @Autowired UserRepository users; @Autowired SubscriptionRepository subscriptions;
 private AppPrincipal owner;
 @BeforeEach void setup(){Business b=new Business();b.setName("Expired PG");b=businesses.save(b);AppUser u=new AppUser();u.setBusinessId(b.getId());u.setName("Owner");u.setEmail("expired@example.com");u.setPasswordHash("unused");u=users.save(u);owner=new AppPrincipal(u.getId(),b.getId(),u.getEmail(),u.getName(),Role.OWNER);Subscription s=new Subscription();s.setBusinessId(b.getId());s.setPlan("Growth");s.setStatus("TRIAL");s.setTrialEnds(Instant.now().minusSeconds(60));subscriptions.save(s);}
 private org.springframework.test.web.servlet.request.RequestPostProcessor auth(){return authentication(new UsernamePasswordAuthenticationToken(owner,null,List.of(new SimpleGrantedAuthority("ROLE_OWNER"))));}
 @Test void expiredTrialAllowsReadsButBlocksWrites(){try{mvc.perform(get("/api/properties").with(auth())).andExpect(status().isOk());mvc.perform(post("/api/properties").with(auth()).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Test\",\"code\":\"EXPIRED\",\"address\":\"Pune\",\"city\":\"Pune\",\"state\":\"Maharashtra\",\"pin\":\"411057\",\"floors\":1}")).andExpect(status().isPaymentRequired());}catch(Exception e){throw new RuntimeException(e);}}
 @Test void ownerCannotUsePlatformAdmin(){try{mvc.perform(get("/api/admin/overview").with(auth())).andExpect(status().isForbidden());}catch(Exception e){throw new RuntimeException(e);}}
}
