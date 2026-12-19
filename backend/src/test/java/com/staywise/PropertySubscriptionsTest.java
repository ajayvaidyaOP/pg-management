package com.staywise;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class PropertySubscriptionsTest {
 @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired UserRepository users; @Autowired SubscriptionRepository subscriptions; @Autowired SubscriptionInvoiceRepository invoices; @Autowired PasswordEncoder encoder;
 private AppPrincipal admin;
 @BeforeEach void setup(){AppUser u=new AppUser();u.setName("Platform QA");u.setEmail("property-admin@example.com");u.setPasswordHash(encoder.encode("Platform@12345"));u.setRole(Role.SUPER_ADMIN);u.setVerified(true);u=users.save(u);admin=new AppPrincipal(u.getId(),null,u.getEmail(),u.getName(),Role.SUPER_ADMIN);}
 private RequestPostProcessor auth(AppPrincipal p){return authentication(new UsernamePasswordAuthenticationToken(p,null,List.of(new SimpleGrantedAuthority("ROLE_"+p.role().name()))));}
 private JsonNode provision(int slots) throws Exception {String text=mvc.perform(post("/api/admin/subscribers").with(auth(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("businessName","Client PG","ownerName","Client Owner","email","client@example.com","password","Client@12345","plan","Growth","cycle","MONTHLY","propertySlots",slots,"trialDays",14)))).andExpect(status().isOk()).andExpect(jsonPath("$.propertySlots").value(slots)).andExpect(jsonPath("$.status").value("TRIAL")).andExpect(jsonPath("$.password").doesNotExist()).andReturn().getResponse().getContentAsString();return json.readTree(text);}
 private AppPrincipal owner(JsonNode result){AppUser u=users.findById(result.get("ownerId").asLong()).orElseThrow();return new AppPrincipal(u.getId(),u.getBusinessId(),u.getEmail(),u.getName(),u.getRole());}
 private long property(AppPrincipal owner,String code) throws Exception {String text=mvc.perform(post("/api/properties").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Property "+code+"\",\"code\":\""+code+"\",\"address\":\"Pune Road\",\"city\":\"Pune\",\"state\":\"Maharashtra\",\"pin\":\"411057\",\"floors\":1}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();return json.readTree(text).get("id").asLong();}
 private JsonNode checkout(AppPrincipal owner,int additional) throws Exception {String text=mvc.perform(post("/api/subscription/checkout").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("plan","Growth","cycle","MONTHLY","additional",additional)))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();return json.readTree(text);}
 private void paid(long id,String reference) throws Exception {mvc.perform(post("/api/admin/invoices/"+id+"/paid").with(auth(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("reference",reference)))).andExpect(status().isOk());}
 @Test void superAdminProvisionsEncodedCredentialsAndOwnerCanLogIn() throws Exception {
  JsonNode result=provision(2);AppPrincipal owner=owner(result);assertTrue(encoder.matches("Client@12345",users.findById(owner.userId()).orElseThrow().getPasswordHash()));assertNotEquals("Client@12345",users.findById(owner.userId()).orElseThrow().getPasswordHash());
  var login=mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"client@example.com\",\"password\":\"Client@12345\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("OWNER")).andReturn();
  MockHttpSession session=(MockHttpSession)login.getRequest().getSession(false);assertNotNull(session);mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.businessId").value(owner.businessId()));
  mvc.perform(post("/api/admin/subscribers").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
  mvc.perform(post("/api/admin/subscribers").with(auth(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"businessName\":\"Duplicate\",\"ownerName\":\"Duplicate\",\"email\":\"CLIENT@example.com\",\"password\":\"Client@12345\"}")).andExpect(status().isConflict());
  mvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Public\",\"businessName\":\"Public\",\"email\":\"public@example.com\",\"password\":\"Public@12345\"}")).andExpect(status().isForbidden());
  mvc.perform(post("/api/admin/businesses/"+owner.businessId()+"/owner-password").with(auth(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"Changed@12345\"}")).andExpect(status().isOk());
  assertTrue(encoder.matches("Changed@12345",users.findById(owner.userId()).orElseThrow().getPasswordHash()));
  mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"client@example.com\",\"password\":\"Client@12345\"}")).andExpect(status().isUnauthorized());
 }
 @Test void twoSlotsAllowTwoPropertiesAndBedsArePerProperty() throws Exception {
  JsonNode result=provision(2);AppPrincipal owner=owner(result);long first=property(owner,"QA-01"),second=property(owner,"QA-02");
  mvc.perform(get("/api/subscription").with(auth(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.propertySlots").value(2)).andExpect(jsonPath("$.current.propertyLimit").value(1)).andExpect(jsonPath("$.current.bedLimit").value(250));
  mvc.perform(post("/api/properties").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Third\",\"code\":\"QA-03\",\"address\":\"Pune Road\",\"city\":\"Pune\",\"state\":\"Maharashtra\",\"pin\":\"411057\",\"floors\":1}")).andExpect(status().isPaymentRequired());
  mvc.perform(post("/api/rooms").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"number\":\"101\",\"propertyId\":"+first+",\"floor\":1,\"capacity\":250}")).andExpect(status().isOk());
  mvc.perform(post("/api/rooms").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"number\":\"102\",\"propertyId\":"+first+",\"floor\":1,\"capacity\":1}")).andExpect(status().isPaymentRequired());
  mvc.perform(post("/api/rooms").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"number\":\"101\",\"propertyId\":"+second+",\"floor\":1,\"capacity\":1}")).andExpect(status().isOk());
 }
 @Test void provisionedOwnersCannotSeeAnotherWorkspace() throws Exception {
  AppPrincipal first=owner(provision(2));long property=property(first,"QA-ISOLATED");
  String body=mvc.perform(post("/api/admin/subscribers").with(auth(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"businessName\":\"Second PG\",\"ownerName\":\"Second Owner\",\"email\":\"second@example.com\",\"password\":\"Second@12345\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();AppPrincipal second=owner(json.readTree(body));
  mvc.perform(get("/api/properties").with(auth(second))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
  mvc.perform(get("/api/properties/"+property).with(auth(second))).andExpect(status().isNotFound());
  mvc.perform(get("/api/properties/"+property).with(auth(first))).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("QA-ISOLATED"));
 }
 @Test void checkoutQuantitiesProrationAndRenewalAreExplicit() throws Exception {
  JsonNode result=provision(2);AppPrincipal owner=owner(result);JsonNode full=checkout(owner,0);assertEquals(2,full.get("quantity").asInt());assertEquals("FULL",full.get("kind").asText());assertEquals(0,new BigDecimal("4998.00").compareTo(full.get("amount").decimalValue()));paid(full.get("id").asLong(),"FULL-2");
  Subscription s=subscriptions.findByBusinessId(owner.businessId()).orElseThrow();Instant ends=Instant.now().truncatedTo(ChronoUnit.SECONDS).plus(15,ChronoUnit.DAYS);s.setEndsAt(ends);s.setGraceEnds(ends.plus(3,ChronoUnit.DAYS));subscriptions.saveAndFlush(s);
  JsonNode addon=checkout(owner,1);assertEquals(1,addon.get("quantity").asInt());assertEquals("ADDON",addon.get("kind").asText());assertEquals(0,new BigDecimal("1249.50").compareTo(addon.get("amount").decimalValue()));paid(addon.get("id").asLong(),"ADDON-1");
  s=subscriptions.findByBusinessId(owner.businessId()).orElseThrow();assertEquals(3,s.getPropertySlots());assertEquals(ends,s.getEndsAt());assertEquals(0,new BigDecimal("7497.00").compareTo(s.getAmount()));
  JsonNode renewal=checkout(owner,0);assertEquals(3,renewal.get("quantity").asInt());assertEquals("FULL",renewal.get("kind").asText());assertEquals(0,new BigDecimal("7497.00").compareTo(renewal.get("amount").decimalValue()));paid(renewal.get("id").asLong(),"RENEW-3");s=subscriptions.findByBusinessId(owner.businessId()).orElseThrow();assertEquals(ends.plus(30,ChronoUnit.DAYS),s.getEndsAt());
 }
 @Test void pendingLegacyInvoiceCannotGrantFreeMultiPropertyRenewal() throws Exception {
  JsonNode result=provision(2);AppPrincipal owner=owner(result);SubscriptionInvoice legacy=new SubscriptionInvoice();legacy.setBusinessId(owner.businessId());legacy.setPlan("Growth");legacy.setCycle("MONTHLY");legacy.setAmount(new BigDecimal("2499.00"));legacy.setKind("LEGACY");legacy=invoices.saveAndFlush(legacy);final Long id=legacy.getId();
  mvc.perform(post("/api/admin/invoices/"+id+"/paid").with(auth(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"reference\":\"OLD-1\"}")).andExpect(status().isBadRequest());assertEquals("PENDING",invoices.findById(id).orElseThrow().getStatus());assertEquals(2,subscriptions.findByBusinessId(owner.businessId()).orElseThrow().getPropertySlots());
 }
}
