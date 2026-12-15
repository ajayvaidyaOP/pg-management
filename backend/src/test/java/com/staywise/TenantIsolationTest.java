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
import java.util.List;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class TenantIsolationTest { @Autowired MockMvc mvc;@Autowired BusinessRepository businesses;@Autowired UserRepository users;@Autowired PropertyRepository properties;private AppPrincipal owner1;private AppPrincipal owner2;private Property property1;
 @BeforeEach void setup(){Business b1=new Business();b1.setName("Business One");b1=businesses.save(b1);Business b2=new Business();b2.setName("Business Two");b2=businesses.save(b2);AppUser u1=new AppUser();u1.setBusinessId(b1.getId());u1.setName("Owner One");u1.setEmail("one@example.com");u1.setPasswordHash("unused");u1=users.save(u1);AppUser u2=new AppUser();u2.setBusinessId(b2.getId());u2.setName("Owner Two");u2.setEmail("two@example.com");u2.setPasswordHash("unused");u2=users.save(u2);owner1=new AppPrincipal(u1.getId(),b1.getId(),u1.getEmail(),u1.getName(),Role.OWNER);owner2=new AppPrincipal(u2.getId(),b2.getId(),u2.getEmail(),u2.getName(),Role.OWNER);property1=new Property();property1.setBusinessId(b1.getId());property1.setName("Private PG");property1.setCode("PRIVATE-01");property1.setAddress("Test address");property1.setCity("Pune");property1.setState("Maharashtra");property1.setPin("411057");property1=properties.save(property1);}
 private org.springframework.test.web.servlet.request.RequestPostProcessor auth(AppPrincipal p){return authentication(new UsernamePasswordAuthenticationToken(p,null,List.of(new SimpleGrantedAuthority("ROLE_"+p.role().name()))));}
 @Test void ownerCannotReadAnotherBusinessProperty() throws Exception {mvc.perform(get("/api/properties/"+property1.getId()).with(auth(owner2))).andExpect(status().isNotFound());}
 @Test void ownerCanReadOwnProperty() throws Exception {mvc.perform(get("/api/properties/"+property1.getId()).with(auth(owner1))).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Private PG"));}
 @Test void unauthenticatedRequestsAreRejected() throws Exception {mvc.perform(get("/api/properties")).andExpect(status().isUnauthorized());}
 @Test void invalidPropertyIsRejected() throws Exception {mvc.perform(post("/api/properties").with(auth(owner1)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\",\"code\":\"X\",\"pin\":\"bad\"}")).andExpect(status().isBadRequest());}
 @Test void duplicatePropertyCodeIsRejected() throws Exception {String json="{\"name\":\"Duplicate\",\"code\":\"PRIVATE-01\",\"address\":\"Address\",\"city\":\"Pune\",\"state\":\"Maharashtra\",\"pin\":\"411057\",\"floors\":1}";mvc.perform(post("/api/properties").with(auth(owner1)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().isConflict());}
}
