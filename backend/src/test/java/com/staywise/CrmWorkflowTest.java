package com.staywise;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CrmWorkflowTest {

  @Autowired
  MockMvc mvc;

  @Autowired
  BusinessRepository businesses;

  @Autowired
  UserRepository users;

  @Autowired
  PropertyRepository properties;

  @Autowired
  FloorRepository floors;

  @Autowired
  RoomRepository rooms;

  @Autowired
  BedRepository beds;

  @Autowired
  RecordRepository records;

  @Autowired
  TenantRepository tenants;

  @Autowired
  CrmFollowupRepository followups;

  AppPrincipal owner;
  Long propertyId;
  Long bedId;
  Long businessId;

  @BeforeEach
  void setup() {
    Business b = new Business();
    b.setName("CRM PG");
    b = businesses.save(b);
    businessId = b.getId();
    AppUser u = new AppUser();
    u.setBusinessId(b.getId());
    u.setName("Owner");
    u.setEmail("crm-owner@example.com");
    u.setPasswordHash("unused");
    u = users.save(u);
    owner = new AppPrincipal(u.getId(), b.getId(), u.getEmail(), u.getName(), Role.OWNER);
    Property p = new Property();
    p.setBusinessId(b.getId());
    p.setName("CRM Property");
    p.setCode("CRM-01");
    p.setAddress("Pune");
    p.setCity("Pune");
    p.setState("Maharashtra");
    p.setPin("411057");
    p.setDeposit(new BigDecimal("16000"));
    p = properties.save(p);
    propertyId = p.getId();
    Floor f = new Floor();
    f.setBusinessId(b.getId());
    f.setProperty(p);
    f.setNumber(1);
    f = floors.save(f);
    Room r = new Room();
    r.setBusinessId(b.getId());
    r.setProperty(p);
    r.setFloor(f);
    r.setNumber("101");
    r.setCapacity(1);
    r.setRent(new BigDecimal("8000"));
    r = rooms.save(r);
    Bed bed = new Bed();
    bed.setBusinessId(b.getId());
    bed.setRoom(r);
    bed.setNumber("A");
    bed = beds.save(bed);
    bedId = bed.getId();
  }

  private org.springframework.test.web.servlet.request.RequestPostProcessor auth() {
    return authentication(
      new UsernamePasswordAuthenticationToken(owner, null, List.of(new SimpleGrantedAuthority("ROLE_OWNER")))
    );
  }

  private long lead(String name, String phone) throws Exception {
    String body =
      "{\"name\":\"" +
      name +
      "\",\"phone\":\"" +
      phone +
      "\",\"propertyId\":" +
      propertyId +
      ",\"budget\":8000}";
    String response = mvc
      .perform(
        post("/api/crm/leads").with(auth()).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body)
      )
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
    return Long.parseLong(response.replaceAll(".*\"id\":([0-9]+).*", "$1"));
  }

  private long book(long leadId) throws Exception {
    String body =
      "{\"leadId\":" +
      leadId +
      ",\"propertyId\":" +
      propertyId +
      ",\"bedId\":" +
      bedId +
      ",\"date\":\"" +
      LocalDate.now() +
      "\",\"amount\":3000}";
    String response = mvc
      .perform(
        post("/api/crm/bookings")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(body)
      )
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
    return Long.parseLong(response.replaceAll(".*\"id\":([0-9]+).*", "$1"));
  }

  @Test
  void duplicatePhoneIsRejectedAfterNormalization() throws Exception {
    lead("First", "+91 98765 43210");
    mvc
      .perform(
        post("/api/crm/leads")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"name\":\"Duplicate\",\"phone\":\"9876543210\",\"propertyId\":" + propertyId + "}")
      )
      .andExpect(status().isConflict());
  }

  @Test
  void bedCannotBeBookedTwiceAndConversionIsIdempotent() throws Exception {
    long lead = lead("Resident", "9876543210");
    long other = lead("Other", "9876543211");
    long booking = book(lead);
    mvc
      .perform(
        post("/api/crm/bookings")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(
            "{\"leadId\":" +
            other +
            ",\"propertyId\":" +
            propertyId +
            ",\"bedId\":" +
            bedId +
            ",\"date\":\"" +
            LocalDate.now() +
            "\"}"
          )
      )
      .andExpect(status().isConflict());
    String conversion =
      "{\"bookingId\":" +
      booking +
      ",\"joined\":\"" +
      LocalDate.now() +
      "\",\"rent\":8000,\"deposit\":16000}";
    mvc
      .perform(
        post("/api/crm/leads/" + lead + "/convert")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(conversion)
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("Active"));
    mvc
      .perform(
        post("/api/crm/leads/" + lead + "/convert")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(conversion)
      )
      .andExpect(status().isOk());
    Assertions.assertEquals("Occupied", beds.findById(bedId).orElseThrow().getStatus());
    Assertions.assertEquals(1, tenants.findByBusinessIdOrderByIdDesc(businessId).size());
  }

  @Test
  void checkoutReleasesLinkedBedAndAuditRemainsReadOnly() throws Exception {
    long lead = lead("Resident", "9876543210");
    long booking = book(lead);
    String conversion =
      "{\"bookingId\":" + booking + ",\"joined\":\"" + LocalDate.now() + "\",\"deposit\":16000}";
    String response = mvc
      .perform(
        post("/api/crm/leads/" + lead + "/convert")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(conversion)
      )
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
    long tenant = Long.parseLong(response.replaceAll(".*\"id\":([0-9]+).*", "$1"));
    mvc
      .perform(
        post("/api/crm/tenants/" + tenant + "/checkout")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"date\":\"" + LocalDate.now() + "\",\"deductions\":1000,\"refund\":15000}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("Checked Out"));
    Bed released = beds.findById(bedId).orElseThrow();
    Assertions.assertEquals("Available", released.getStatus());
    Assertions.assertNull(released.getTenantId());
    mvc
      .perform(get("/api/records/audit").with(auth()))
      .andExpect(status().isOk())
      .andExpect(content().string(org.hamcrest.Matchers.containsString("Checked out Resident")));
    mvc
      .perform(
        post("/api/records/audit")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"name\":\"Tamper\"}")
      )
      .andExpect(status().isForbidden());
  }

  @Test
  void globalReceiptReferenceAndFinancialEditsAreConsistent() throws Exception {
    String payment =
      "{\"name\":\"Resident\",\"propertyId\":" +
      propertyId +
      ",\"amount\":100,\"status\":\"Paid\",\"category\":\"Monthly Rent\",\"reference\":\"REF-1\",\"method\":\"UPI\"}";
    String response = mvc
      .perform(
        post("/api/records/payments")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(payment)
      )
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
    long id = Long.parseLong(response.replaceAll(".*\"id\":([0-9]+).*", "$1"));
    mvc
      .perform(
        post("/api/records/deposits")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(
            "{\"name\":\"Resident\",\"propertyId\":" +
            propertyId +
            ",\"amount\":100,\"status\":\"Held\",\"category\":\"Security Deposit\",\"reference\":\"REF-1\"}"
          )
      )
      .andExpect(status().isConflict());
    String edit =
      "{\"name\":\"Resident\",\"propertyId\":" +
      propertyId +
      ",\"amount\":100,\"status\":\"Paid\",\"category\":\"Other\",\"reference\":\"REF-1\",\"method\":\"Cash\"}";
    mvc
      .perform(
        put("/api/records/payments/" + id)
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(edit)
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.category").value("Other"))
      .andExpect(jsonPath("$.method").value("Cash"))
      .andExpect(jsonPath("$.reference").value("REF-1"));
  }

  @Test
  void checkoutRejectsRefundAboveDeposit() throws Exception {
    long lead = lead("Resident", "9876543210");
    long booking = book(lead);
    String response = mvc
      .perform(
        post("/api/crm/leads/" + lead + "/convert")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"bookingId\":" + booking + ",\"joined\":\"" + LocalDate.now() + "\",\"deposit\":16000}")
      )
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
    long tenant = Long.parseLong(response.replaceAll(".*\"id\":([0-9]+).*", "$1"));
    mvc
      .perform(
        post("/api/crm/tenants/" + tenant + "/checkout")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"date\":\"" + LocalDate.now() + "\",\"deductions\":1000,\"refund\":16000}")
      )
      .andExpect(status().isBadRequest());
  }

  @Test
  void overviewAndReminderLifecycleAreScopedAndPersisted() throws Exception {
    long lead = lead("Reminder Resident", "9876543210");
    String due = Instant.now().plusSeconds(7200).toString();
    String response = mvc
      .perform(
        post("/api/crm/leads/" + lead + "/followups")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"dueAt\":\"" + due + "\",\"note\":\"Initial callback\"}")
      )
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
    long followup = Long.parseLong(response.replaceAll(".*\"id\":([0-9]+).*", "$1"));
    mvc
      .perform(get("/api/crm/overview").with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.total").value(1))
      .andExpect(jsonPath("$.active").value(1))
      .andExpect(jsonPath("$.pipelineValue").value(8000))
      .andExpect(jsonPath("$.followups[0].leadName").value("Reminder Resident"));
    String next = Instant.now().plusSeconds(10800).toString();
    mvc
      .perform(
        patch("/api/crm/followups/" + followup)
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"dueAt\":\"" + next + "\",\"note\":\"Rescheduled callback\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.note").value("Rescheduled callback"));
    mvc
      .perform(post("/api/crm/followups/" + followup + "/complete").with(auth()).with(csrf()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("DONE"));
    mvc
      .perform(get("/api/crm/leads/" + lead).with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.followups[0].status").value("DONE"));
    mvc
      .perform(get("/api/crm/followups").with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.length()").value(0));
  }

  @Test
  void lostStageRequiresReasonAndCancelsOpenReminders() throws Exception {
    long lead = lead("Lost Resident", "9876543210");
    String due = Instant.now().plusSeconds(7200).toString();
    mvc
      .perform(
        post("/api/crm/leads/" + lead + "/followups")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"dueAt\":\"" + due + "\",\"note\":\"Callback\"}")
      )
      .andExpect(status().isOk());
    mvc
      .perform(
        patch("/api/crm/leads/" + lead + "/stage")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"status\":\"Lost\"}")
      )
      .andExpect(status().isBadRequest());
    mvc
      .perform(
        patch("/api/crm/leads/" + lead + "/stage")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"status\":\"Lost\",\"lostReason\":\"Budget mismatch\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("Lost"));
    Assertions.assertTrue(
      followups
        .findByBusinessIdAndLeadIdOrderByDueAtAsc(businessId, lead)
        .stream()
        .allMatch(f -> f.getStatus().equals("CANCELLED"))
    );
    mvc
      .perform(get("/api/crm/overview").with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.lost").value(1))
      .andExpect(jsonPath("$.active").value(0));
  }

  @Test
  void linkedReservedTenantIsActivatedRatherThanDuplicated() throws Exception {
    long lead = lead("Reserved Resident", "9876543210");
    long booking = book(lead);
    WorkspaceRecord leadRecord = records.findById(lead).orElseThrow();
    WorkspaceRecord bookingRecord = records.findById(booking).orElseThrow();
    Bed bed = beds.findById(bedId).orElseThrow();
    Tenant t = new Tenant();
    t.setBusinessId(businessId);
    t.setName("Reserved Resident");
    t.setPhone("9876543210");
    t.setPropertyId(propertyId);
    t.setProperty("CRM Property");
    t.setRoom("101");
    t.setBed("A");
    t.setRoomId(bed.getRoom().getId());
    t.setBedId(bedId);
    t.setStatus("Reserved");
    t.setRent(new BigDecimal("8000"));
    t.setDeposit(new BigDecimal("16000"));
    t.setJoined(LocalDate.now());
    t = tenants.save(t);
    bed.setTenantId(t.getId());
    beds.save(bed);
    leadRecord.setTenantId(t.getId());
    records.save(leadRecord);
    bookingRecord.setTenantId(t.getId());
    records.save(bookingRecord);
    String body = "{\"bookingId\":" + booking + ",\"joined\":\"" + LocalDate.now() + "\"}";
    mvc
      .perform(
        post("/api/crm/leads/" + lead + "/convert")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(body)
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.id").value(t.getId()))
      .andExpect(jsonPath("$.status").value("Active"));
    Assertions.assertEquals(1, tenants.findByBusinessIdOrderByIdDesc(businessId).size());
    Assertions.assertEquals("Occupied", beds.findById(bedId).orElseThrow().getStatus());
  }

  @Test
  void manualBookingStageIsRejectedAndCancellationReturnsLeadToInterested() throws Exception {
    long lead = lead("Stage Resident", "9876543210");
    mvc
      .perform(
        patch("/api/crm/leads/" + lead + "/stage")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"status\":\"Booking Confirmed\"}")
      )
      .andExpect(status().isBadRequest());
    long booking = book(lead);
    mvc
      .perform(
        patch("/api/crm/leads/" + lead + "/stage")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"status\":\"Lost\",\"lostReason\":\"Changed mind\"}")
      )
      .andExpect(status().isBadRequest());
    mvc
      .perform(post("/api/crm/bookings/" + booking + "/cancel").with(auth()).with(csrf()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("Cancelled"));
    Assertions.assertEquals("Available", beds.findById(bedId).orElseThrow().getStatus());
    mvc
      .perform(get("/api/crm/leads/" + lead).with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("Interested"));
  }
}
