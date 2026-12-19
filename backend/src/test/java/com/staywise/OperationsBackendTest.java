package com.staywise;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import java.math.BigDecimal;
import java.nio.file.*;
import java.time.*;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class OperationsBackendTest {
  private static final Path STORAGE;
  static { try { STORAGE = Files.createTempDirectory("kirayabook-operations-"); } catch (Exception e) { throw new RuntimeException(e); } }
  @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) { registry.add("app.storage-path", () -> STORAGE.toString()); }
  @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired BusinessRepository businesses; @Autowired UserRepository users; @Autowired PropertyRepository properties; @Autowired TenantRepository tenants; @Autowired RecordRepository records; @Autowired RecurringInvoiceRepository recurring; @Autowired DocumentRepository documents; @Autowired LedgerRepository ledger; @Autowired AuditRepository audits;
  private AppPrincipal owner, other; private Long business, property, secondProperty, tenant;
  @BeforeEach void setup() {
    Business b = new Business(); b.setName("Operations PG"); b = businesses.save(b); business = b.getId();
    Business b2 = new Business(); b2.setName("Other PG"); b2 = businesses.save(b2);
    owner = user(b.getId(), "operations-owner@example.com"); other = user(b2.getId(), "operations-other@example.com");
    property = property(b.getId(), "OP-1", "First"); secondProperty = property(b.getId(), "OP-2", "Second");
    Tenant t = new Tenant(); t.setBusinessId(b.getId()); t.setPropertyId(property); t.setProperty("First"); t.setName("Resident"); t.setStatus("Active"); t.setRent(new BigDecimal("8500")); tenant = tenants.save(t).getId();
  }
  private AppPrincipal user(Long business, String email) { AppUser u = new AppUser(); u.setBusinessId(business); u.setName(email); u.setEmail(email); u.setPasswordHash("unused"); u = users.save(u); return new AppPrincipal(u.getId(), business, email, email, Role.OWNER); }
  private Long property(Long business, String code, String name) { Property p = new Property(); p.setBusinessId(business); p.setName(name); p.setCode(code); p.setAddress("Pune"); p.setCity("Pune"); p.setState("Maharashtra"); p.setPin("411057"); return properties.save(p).getId(); }
  private org.springframework.test.web.servlet.request.RequestPostProcessor auth(AppPrincipal p) { return authentication(new UsernamePasswordAuthenticationToken(p, null, List.of(new SimpleGrantedAuthority("ROLE_OWNER")))); }
  private void payment(String name, Long property, LocalDate date) { WorkspaceRecord r = new WorkspaceRecord(); r.setBusinessId(business); r.setModule("payments"); r.setName(name); r.setStatus("Paid"); r.setPropertyId(property); r.setProperty(name); r.setAmount(new BigDecimal("100")); r.setDate(date); records.save(r); }
  @Test void personalProfilePersistsAndValidatesWithoutChangingWorkspace() throws Exception {
    mvc.perform(get("/api/auth/profile")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/auth/profile").with(auth(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(owner.userId()));
    String body = "{\"firstName\":\"Ajay\",\"lastName\":\"Patil\",\"email\":\"ajay-profile@example.com\",\"phone\":\"+91 98765 43210\",\"city\":\"Pune\",\"state\":\"Maharashtra\"}";
    mvc.perform(put("/api/auth/profile").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Ajay Patil")).andExpect(jsonPath("$.city").value("Pune"));
    AppUser saved = users.findById(owner.userId()).orElseThrow(); assertEquals("Ajay Patil",saved.getName()); assertEquals("ajay-profile@example.com",saved.getEmail()); assertEquals("Maharashtra",saved.getState()); assertEquals(business,saved.getBusinessId());
    mvc.perform(get("/api/auth/me").with(auth(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.lastName").value("Patil"));
    mvc.perform(put("/api/auth/profile").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body.replace("+91 98765 43210","invalid"))).andExpect(status().isBadRequest());
    mvc.perform(put("/api/auth/profile").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body.replace("ajay-profile@example.com","operations-other@example.com"))).andExpect(status().isConflict());
  }
  @Test void reportsRespectPropertyAndDate() throws Exception {
    LocalDate day = LocalDate.of(2026, 12, 15); payment("First day", property, day); payment("Second property", secondProperty, day); payment("Old date", property, day.minusDays(1));
    mvc.perform(get("/api/reports").with(auth(owner)).param("report", "rent-collection").param("propertyId", property.toString()).param("range", "Custom").param("start", day.toString()).param("end", day.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.rows.length()").value(1)).andExpect(jsonPath("$.rows[0].name").value("First day"));
    mvc.perform(get("/api/reports").with(auth(owner)).param("report", "rent-collection").param("propertyId", secondProperty.toString()).param("range", "Custom").param("start", day.toString()).param("end", day.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.rows[0].name").value("Second property"));
  }
  @Test void reportsIncludeLedgerOnlyRecordsWithoutDuplicatingLinkedPayments() throws Exception {
    LocalDate day = LocalDate.of(2026, 12, 15); WorkspaceRecord linked = new WorkspaceRecord(); linked.setBusinessId(business); linked.setModule("payments"); linked.setName("Linked"); linked.setStatus("Paid"); linked.setPropertyId(property); linked.setAmount(new BigDecimal("100")); linked.setDate(day); linked.setLedgerId(entry(property, day, "100", "Monthly Rent", "Paid")); records.save(linked);
    entry(property, day, "700", "Monthly Rent", "Paid"); entry(secondProperty, day, "800", "Monthly Rent", "Paid"); entry(property, day.minusDays(1), "900", "Monthly Rent", "Paid");
    mvc.perform(get("/api/reports").with(auth(owner)).param("report", "rent-collection").param("propertyId", property.toString()).param("range", "Custom").param("start", day.toString()).param("end", day.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.rows.length()").value(2));
    mvc.perform(get("/api/reports").with(auth(owner)).param("report", "summary").param("propertyId", property.toString()).param("range", "Custom").param("start", day.toString()).param("end", day.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.rows[0].revenue").value(800.0));
    mvc.perform(get("/api/reports").with(auth(owner)).param("range", "Custom")).andExpect(status().isBadRequest());
  }
  private Long entry(Long property, LocalDate date, String amount, String category, String status) { LedgerEntry e = new LedgerEntry(); e.setBusinessId(business); e.setPropertyId(property); e.setCategory(category); e.setStatus(status); e.setAmount(new BigDecimal(amount)); e.setEntryDate(date); return ledger.save(e).getId(); }
  @Test void privateFilesRequireAuthenticationAndBusinessIsolation() throws Exception {
    MockMultipartFile file = new MockMultipartFile("file", "identity.pdf", "application/pdf", "%PDF-1.4\nprivate\n%%EOF".getBytes());
    mvc.perform(multipart("/api/documents").file(file).with(csrf())).andExpect(status().isUnauthorized());
    String response = mvc.perform(multipart("/api/documents").file(file).param("name", "Identity").param("propertyId", property.toString()).param("tenantId", tenant.toString()).with(auth(owner)).with(csrf())).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    long id = json.readTree(response).get("id").asLong();
    mvc.perform(get("/api/documents/" + id + "/download").with(auth(other))).andExpect(status().isNotFound());
    mvc.perform(get("/api/documents/" + id + "/download").with(auth(owner))).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(content().contentType(MediaType.APPLICATION_PDF));
    mvc.perform(multipart("/api/documents").file(new MockMultipartFile("file", "bad.pdf", "application/pdf", "invalid".getBytes())).with(auth(owner)).with(csrf())).andExpect(status().isBadRequest());
    mvc.perform(delete("/api/documents/" + id).with(auth(owner)).with(csrf())).andExpect(status().isOk());
    assertFalse(documents.findById(id).isPresent());
  }
  @Test void ownerCanCreateAndEditLargeRoomsWithIndividualBedRent() throws Exception {
    String response=mvc.perform(post("/api/rooms").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"number\":\"901\",\"propertyId\":"+property+",\"floor\":1,\"capacity\":30,\"rent\":12345.67,\"category\":\"Dormitory\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.beds.length()").value(30)).andExpect(jsonPath("$.beds[29].number").value("AD")).andReturn().getResponse().getContentAsString();
    long room=json.readTree(response).get("id").asLong(), bed=json.readTree(response).get("beds").get(0).get("id").asLong();
    mvc.perform(put("/api/rooms/"+room).with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"number\":\"901\",\"propertyId\":"+property+",\"floor\":1,\"capacity\":32,\"rent\":13000,\"category\":\"Dormitory\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.beds.length()").value(32)).andExpect(jsonPath("$.beds[31].number").value("AF"));
    mvc.perform(patch("/api/beds/"+bed).with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"Available\",\"rent\":14000}")).andExpect(status().isOk()).andExpect(jsonPath("$.rent").value(14000.0));
    mvc.perform(get("/api/rooms").with(auth(owner)).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$[0].beds[0].rent").value(14000.0));
  }
  @Test void rentRemindersAreDeduplicatedAndReceivedRentIsExplicitlyApproved() throws Exception {
    LocalDate today=LocalDate.now(ZoneId.of("Asia/Kolkata")), due=today.withDayOfMonth(1); Tenant t=tenants.findById(tenant).orElseThrow();t.setJoined(due.minusMonths(1));t.setEmail("resident@example.com");tenants.save(t);
    WorkspaceRecord pending=new WorkspaceRecord();pending.setBusinessId(business);pending.setModule("payments");pending.setName("Resident");pending.setTenantId(tenant);pending.setPropertyId(property);pending.setStatus("Pending");pending.setAmount(new BigDecimal("8500"));pending.setDate(due);pending.setDueDate(due);pending=records.save(pending);final Long pendingId=pending.getId();
    WorkspaceRecord invoice=new WorkspaceRecord();invoice.setBusinessId(business);invoice.setModule("invoices");invoice.setName("INV-RENT");invoice.setTenantId(tenant);invoice.setPropertyId(property);invoice.setStatus("Pending");invoice.setAmount(new BigDecimal("8500"));invoice.setDate(due);invoice.setDueDate(due);invoice=records.save(invoice);final Long invoiceId=invoice.getId();
    mvc.perform(get("/api/rent/overview").with(auth(owner)).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.rows[0].amount").value(8500.0));
    mvc.perform(post("/api/rent/reminders/run").with(auth(owner)).with(csrf()).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.queued").value(1));
    mvc.perform(post("/api/rent/reminders/run").with(auth(owner)).with(csrf()).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.queued").value(1));
    mvc.perform(get("/api/rent/overview").with(auth(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.history.length()").value(1)).andExpect(jsonPath("$.history[0].status").value("PENDING"));
    mvc.perform(post("/api/rent/tenants/"+tenant+"/approve").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("amount",3000,"reference","PART-1","date",today.toString(),"dueDate",due.toString())))).andExpect(status().isOk()).andExpect(jsonPath("$.remaining").value(5500.0));
    assertEquals("Partially Paid",records.findById(invoiceId).orElseThrow().getStatus());assertEquals("Partially Paid",records.findById(pendingId).orElseThrow().getStatus());
    mvc.perform(post("/api/rent/tenants/"+tenant+"/approve").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("amount",3000,"reference","part-1","date",today.toString(),"dueDate",due.toString())))).andExpect(status().isOk()).andExpect(jsonPath("$.alreadyPaid").value(true));
    mvc.perform(post("/api/rent/tenants/"+tenant+"/approve").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("amount",5500,"reference","REST-1","date",today.toString(),"dueDate",due.toString())))).andExpect(status().isOk()).andExpect(jsonPath("$.remaining").value(0.0));
    assertEquals("Paid",records.findById(invoiceId).orElseThrow().getStatus());assertEquals("Paid",records.findById(pendingId).orElseThrow().getStatus());
    mvc.perform(get("/api/rent/overview").with(auth(owner))).andExpect(status().isOk()).andExpect(jsonPath("$.rows[0].status").value("Paid"));
  }
  @Test void ownerAndSuperAdminDashboardsRemainIsolated() throws Exception {
    AppPrincipal platform=new AppPrincipal(999999L,null,"admin@example.com","Platform",Role.SUPER_ADMIN);
    var platformAuth=authentication(new UsernamePasswordAuthenticationToken(platform,null,List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"))));
    mvc.perform(get("/api/admin/businesses").with(auth(owner))).andExpect(status().isForbidden());
    mvc.perform(get("/api/admin/businesses").with(platformAuth)).andExpect(status().isOk());
    mvc.perform(get("/api/rent/overview").with(auth(owner))).andExpect(status().isOk());
    mvc.perform(get("/api/rent/overview").with(platformAuth)).andExpect(status().isForbidden());
  }
  @Test void operationalRecordsValidateAndExposeScopedDashboardQueues() throws Exception {
    LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
    String complaint = mvc.perform(post("/api/records/complaints").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Operational complaint","propertyId",property,"status","New","priority","High","details",Map.of("category","Plumbing"))))).andExpect(status().isOk()).andExpect(jsonPath("$.details.category").value("Plumbing")).andReturn().getResponse().getContentAsString();
    long complaintId = json.readTree(complaint).get("id").asLong();
    mvc.perform(put("/api/records/complaints/"+complaintId).with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Operational complaint","propertyId",property,"status","Resolved")))).andExpect(status().isBadRequest());
    mvc.perform(put("/api/records/complaints/"+complaintId).with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Operational complaint","propertyId",property,"status","Resolved","details",Map.of("resolution","Fixed the pipe"))))).andExpect(status().isOk()).andExpect(jsonPath("$.details.category").value("Plumbing")).andExpect(jsonPath("$.details.resolution").value("Fixed the pipe"));
    mvc.perform(get("/api/dashboard").with(auth(owner)).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.operations.complaints.length()").value(0));
    mvc.perform(post("/api/records/complaints").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Second property complaint","propertyId",secondProperty,"status","New")))).andExpect(status().isOk());
    mvc.perform(get("/api/dashboard").with(auth(owner)).param("propertyId",secondProperty.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.operations.complaints[0].name").value("Second property complaint"));
    mvc.perform(post("/api/records/inventory").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Soap","propertyId",property,"amount",2,"details",Map.of("minimumStock",5,"location","Store"))))).andExpect(status().isOk()).andExpect(jsonPath("$.details.minimumStock").value(5));
    mvc.perform(get("/api/dashboard").with(auth(owner)).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.operations.lowStock").value(1));
    mvc.perform(post("/api/records/agreements").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Renewal","propertyId",property,"status","Active","details",Map.of("startDate",today.toString(),"endDate",today.plusDays(30).toString(),"noticeDays",30))))).andExpect(status().isOk());
    mvc.perform(get("/api/dashboard").with(auth(owner)).param("propertyId",property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.renewals").value(1));
    mvc.perform(post("/api/records/agreements").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Invalid","propertyId",property,"details",Map.of("noticeDays",4294967296L))))).andExpect(status().isBadRequest());
  }
  @Test void expensesPersistCategoriesAndDashboardGroupsOnlyApprovedPropertyExpenses() throws Exception {
    LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
    mvc.perform(post("/api/records/expenses").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Cleaning","propertyId",property,"status","Approved","amount",1000,"date",today.toString(),"category","Maintenance")))).andExpect(status().isOk()).andExpect(jsonPath("$.category").value("Maintenance")).andExpect(jsonPath("$.details.category").value("Maintenance"));
    mvc.perform(post("/api/records/expenses").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("name","Other property","propertyId",secondProperty,"status","Approved","amount",2000,"date",today.toString(),"category","Other")))).andExpect(status().isOk());
    mvc.perform(get("/api/dashboard").with(auth(owner)).param("propertyId",property.toString()).param("range","Today")).andExpect(status().isOk()).andExpect(jsonPath("$.expenses").value(1000.0)).andExpect(jsonPath("$.expenseCategories[0].name").value("Maintenance")).andExpect(jsonPath("$.expenseCategories[0].value").value(1000.0));
    mvc.perform(get("/api/dashboard").with(auth(owner)).param("propertyId",secondProperty.toString()).param("range","Today")).andExpect(status().isOk()).andExpect(jsonPath("$.expenses").value(2000.0)).andExpect(jsonPath("$.expenseCategories[0].name").value("Other"));
  }
  @Test void recurringInvoicesAreIdempotentAndDownloadAsPdf() throws Exception {
    mvc.perform(post("/api/invoices/recurring").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"tenantId\":" + tenant + ",\"dayOfMonth\":1,\"amount\":8500}")).andExpect(status().isOk());
    RecurringInvoice schedule = recurring.findByBusinessIdAndTenantId(business, tenant).orElseThrow(); schedule.setNextDate(LocalDate.now(ZoneId.of("Asia/Kolkata")).withDayOfMonth(1)); recurring.save(schedule);
    Tenant second = new Tenant(); second.setBusinessId(business); second.setPropertyId(secondProperty); second.setProperty("Second"); second.setName("Second resident"); second.setStatus("Active"); second = tenants.save(second);
    final Long secondTenant = second.getId();
    mvc.perform(post("/api/invoices/recurring").with(auth(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"tenantId\":" + secondTenant + ",\"dayOfMonth\":1,\"amount\":9000}")).andExpect(status().isOk());
    RecurringInvoice secondSchedule = recurring.findByBusinessIdAndTenantId(business, secondTenant).orElseThrow(); secondSchedule.setNextDate(LocalDate.now(ZoneId.of("Asia/Kolkata")).withDayOfMonth(1)); recurring.save(secondSchedule);
    mvc.perform(post("/api/invoices/recurring/run").with(auth(owner)).with(csrf()).param("propertyId", property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.created").value(1));
    assertFalse(records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(business, "invoices").stream().anyMatch(r -> r.getName().startsWith("RENT-" + secondTenant + "-")));
    mvc.perform(post("/api/invoices/recurring/run").with(auth(owner)).with(csrf()).param("propertyId", property.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.created").value(0));
    mvc.perform(post("/api/invoices/recurring/run").with(auth(owner)).with(csrf()).param("propertyId", secondProperty.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.created").value(1));
    mvc.perform(patch("/api/invoices/recurring/" + schedule.getId()).with(auth(owner)).with(csrf()).param("active", "false")).andExpect(status().isOk());
    assertTrue(audits.findByBusinessIdOrderByIdDesc(business).stream().anyMatch(a -> "Paused recurring invoice schedule".equals(a.getDetails()) && property.equals(a.getPropertyId())));
    WorkspaceRecord invoice = records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(business, "invoices").stream().filter(r -> r.getName().startsWith("RENT-" + tenant + "-")).findFirst().orElseThrow();
    mvc.perform(get("/api/invoices/" + invoice.getId() + "/pdf").with(auth(owner))).andExpect(status().isOk()).andExpect(content().contentType(MediaType.APPLICATION_PDF)).andExpect(result -> assertTrue(new String(result.getResponse().getContentAsByteArray()).startsWith("%PDF-1.4")));
  }
}
