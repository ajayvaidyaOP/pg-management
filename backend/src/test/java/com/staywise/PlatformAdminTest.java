package com.staywise;

import static org.hamcrest.Matchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class PlatformAdminTest {

  @Autowired
  MockMvc mvc;

  @Autowired
  BusinessRepository businesses;

  @Autowired
  UserRepository users;

  @Autowired
  SubscriptionRepository subscriptions;

  @Autowired
  SubscriptionInvoiceRepository invoices;

  @Autowired
  PlanRequestRepository requests;

  @Autowired
  PlatformActivityRepository activities;

  private AppPrincipal admin;
  private Business trial;
  private Business paid;
  private Business pending;

  @BeforeEach
  void setup() {
    AppUser u = new AppUser();
    u.setName("Platform QA");
    u.setEmail("platform-qa@example.com");
    u.setPasswordHash("unused");
    u.setRole(Role.SUPER_ADMIN);
    u = users.save(u);
    admin = new AppPrincipal(
      u.getId(),
      null,
      u.getEmail(),
      u.getName(),
      Role.SUPER_ADMIN
    );
    trial = business(
      "QA Trial",
      "trial@example.com",
      "TRIAL",
      null,
      null,
      BigDecimal.ZERO
    );
    paid = business(
      "QA Paid",
      "paid@example.com",
      "ACTIVE",
      Instant.now().plus(20, ChronoUnit.DAYS),
      null,
      BigDecimal.valueOf(2499)
    );
    pending = business(
      "QA Pending",
      "pending@example.com",
      "TRIAL",
      null,
      Instant.now().plus(10, ChronoUnit.DAYS),
      BigDecimal.ZERO
    );
    invoice(
      paid.getId(),
      "PAID",
      2499,
      "QA-PAID",
      Instant.now().minus(2, ChronoUnit.DAYS)
    );
    invoice(pending.getId(), "PENDING", 2499, null, null);
  }

  private Business business(
    String name,
    String email,
    String status,
    Instant ends,
    Instant trialEnds,
    BigDecimal amount
  ) {
    Business b = new Business();
    b.setName(name);
    b.setEmail(email);
    b.setStatus(status);
    b.setTrialEnds(trialEnds);
    b = businesses.save(b);
    Subscription s = new Subscription();
    s.setBusinessId(b.getId());
    s.setPlan("Growth");
    s.setStatus(status);
    s.setEndsAt(ends);
    s.setTrialEnds(trialEnds);
    s.setAmount(amount);
    s.setBillingMode("ACTIVE".equals(status) ? "PAID" : "TRIAL");
    subscriptions.save(s);
    return b;
  }

  private SubscriptionInvoice invoice(
    Long businessId,
    String status,
    int amount,
    String reference,
    Instant paidAt
  ) {
    SubscriptionInvoice i = new SubscriptionInvoice();
    i.setBusinessId(businessId);
    i.setPlan("Growth");
    i.setCycle("MONTHLY");
    i.setAmount(BigDecimal.valueOf(amount));
    i.setStatus(status);
    i.setReference(reference);
    i.setPaidAt(paidAt);
    return invoices.save(i);
  }

  private RequestPostProcessor auth() {
    return authentication(
      new UsernamePasswordAuthenticationToken(
        admin,
        null,
        List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"))
      )
    );
  }

  @Test
  void overviewSeparatesPaidTrialsAndPendingAndSubscriberHasHistory()
    throws Exception {
    mvc
      .perform(get("/api/admin/overview").with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.businesses").value(3))
      .andExpect(jsonPath("$.paidSubscribers").value(1))
      .andExpect(jsonPath("$.activePaid").value(1))
      .andExpect(jsonPath("$.trials").value(2))
      .andExpect(jsonPath("$.pendingInvoices").value(1))
      .andExpect(jsonPath("$.pendingAmount").value(2499.0))
      .andExpect(jsonPath("$.mrr").value(2499.0));
    mvc
      .perform(get("/api/admin/businesses/" + paid.getId()).with(auth()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.business.name").value("QA Paid"))
      .andExpect(jsonPath("$.business.paid").value(true))
      .andExpect(jsonPath("$.business.lifetimePaid").value(2499.0))
      .andExpect(jsonPath("$.invoices[0].status").value("PAID"))
      .andExpect(
        jsonPath("$.activities[*].type", hasItems("REGISTERED", "INVOICE_PAID"))
      );
  }

  @Test
  void manualPaymentRequiresReferenceAndIsIdempotent() throws Exception {
    SubscriptionInvoice i = invoices
      .findByBusinessIdOrderByIdDesc(pending.getId())
      .get(0);
    mvc
      .perform(
        post("/api/admin/invoices/" + i.getId() + "/paid")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{}")
      )
      .andExpect(status().isBadRequest());
    mvc
      .perform(
        post("/api/admin/invoices/" + i.getId() + "/paid")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"reference\":\"QA-UTR-1\",\"notes\":\"Bank checked\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("PAID"));
    mvc
      .perform(
        post("/api/admin/invoices/" + i.getId() + "/paid")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"reference\":\"QA-UTR-1\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("PAID"));
    Assertions.assertEquals(
      1,
      activities
        .findTop100ByBusinessIdOrderByCreatedAtDescIdDesc(pending.getId())
        .stream()
        .filter(a -> "INVOICE_PAID".equals(a.getType()))
        .count()
    );
    mvc
      .perform(get("/api/admin/overview").with(auth()))
      .andExpect(jsonPath("$.paidSubscribers").value(2))
      .andExpect(jsonPath("$.pendingInvoices").value(0));
  }

  @Test
  void duplicateReferenceAndOwnerAccessAreRejected() throws Exception {
    SubscriptionInvoice i = invoices
      .findByBusinessIdOrderByIdDesc(pending.getId())
      .get(0);
    mvc
      .perform(
        post("/api/admin/invoices/" + i.getId() + "/paid")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"reference\":\"QA-PAID\"}")
      )
      .andExpect(status().isConflict());
    AppPrincipal owner = new AppPrincipal(
      999L,
      trial.getId(),
      "owner@example.com",
      "Owner",
      Role.OWNER
    );
    mvc
      .perform(
        get("/api/admin/overview").with(
          authentication(
            new UsernamePasswordAuthenticationToken(
              owner,
              null,
              List.of(new SimpleGrantedAuthority("ROLE_OWNER"))
            )
          )
        )
      )
      .andExpect(status().isForbidden());
  }

  @Test
  void trialExtensionSuspendAndResumePreserveTrialAndDoNotCountAsPaid()
    throws Exception {
    mvc
      .perform(
        post("/api/admin/businesses/" + trial.getId() + "/trial")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"days\":7,\"reason\":\"Onboarding\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("TRIAL"));
    mvc
      .perform(
        patch("/api/admin/businesses/" + trial.getId() + "/suspend")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"reason\":\"Review\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("SUSPENDED"));
    mvc
      .perform(
        patch("/api/admin/businesses/" + trial.getId() + "/resume")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("TRIAL"));
    mvc
      .perform(get("/api/admin/overview").with(auth()))
      .andExpect(jsonPath("$.paidSubscribers").value(1))
      .andExpect(jsonPath("$.suspended").value(0));
    Assertions.assertTrue(
      activities
        .findTop100ByBusinessIdOrderByCreatedAtDescIdDesc(trial.getId())
        .stream()
        .anyMatch(a -> "TRIAL_EXTENDED".equals(a.getType()))
    );
  }

  @Test
  void complimentaryAccessDoesNotInflateMrrAndRequestApprovalDoesNotActivate()
    throws Exception {
    mvc
      .perform(
        post("/api/admin/businesses/" + paid.getId() + "/subscription")
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content(
            "{\"plan\":\"Growth\",\"cycle\":\"MONTHLY\",\"days\":30,\"reason\":\"Support grant\"}"
          )
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("ACTIVE"));
    mvc
      .perform(get("/api/admin/overview").with(auth()))
      .andExpect(jsonPath("$.paidSubscribers").value(1))
      .andExpect(jsonPath("$.activePaid").value(0))
      .andExpect(jsonPath("$.mrr").value(0.0));
    PlanRequest r = new PlanRequest();
    r.setBusinessId(trial.getId());
    r.setPlan("Business");
    r.setCycle("ANNUAL");
    r = requests.save(r);
    mvc
      .perform(
        patch("/api/admin/requests/" + r.getId())
          .with(auth())
          .with(csrf())
          .contentType(MediaType.APPLICATION_JSON)
          .content("{\"status\":\"APPROVED\"}")
      )
      .andExpect(status().isOk());
    mvc
      .perform(get("/api/admin/businesses/" + trial.getId()).with(auth()))
      .andExpect(jsonPath("$.subscription.status").value("TRIAL"))
      .andExpect(jsonPath("$.subscription.plan").value("Growth"));
  }
}
