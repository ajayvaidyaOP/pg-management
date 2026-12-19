package com.staywise.config;

import com.staywise.domain.*;
import com.staywise.repository.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "app.demo-enabled", havingValue = "true")
public class DemoDataInitializer implements ApplicationRunner {

  private final UserRepository users;
  private final BusinessRepository businesses;
  private final PropertyRepository properties;
  private final FloorRepository floors;
  private final RoomRepository rooms;
  private final BedRepository beds;
  private final TenantRepository tenants;
  private final RecordRepository records;
  private final LedgerRepository ledger;
  private final NotificationRepository notifications;
  private final AuditRepository audit;
  private final PasswordEncoder encoder;
  private final OccupancyRepository snapshots;
  private final UserPropertyRepository assignments;
  private final CrmActivityRepository crmActivities;
  private final CrmFollowupRepository crmFollowups;
  private final SubscriptionRepository subscriptions;
  private final String configuredAdminEmail;

  public DemoDataInitializer(
    UserRepository users,
    BusinessRepository businesses,
    PropertyRepository properties,
    FloorRepository floors,
    RoomRepository rooms,
    BedRepository beds,
    TenantRepository tenants,
    RecordRepository records,
    LedgerRepository ledger,
    NotificationRepository notifications,
    AuditRepository audit,
    PasswordEncoder encoder,
    OccupancyRepository snapshots,
    UserPropertyRepository assignments,
    CrmActivityRepository crmActivities,
    CrmFollowupRepository crmFollowups,
    SubscriptionRepository subscriptions,
    @Value("${app.super-admin.email:}") String configuredAdminEmail
  ) {
    this.users = users;
    this.businesses = businesses;
    this.properties = properties;
    this.floors = floors;
    this.rooms = rooms;
    this.beds = beds;
    this.tenants = tenants;
    this.records = records;
    this.ledger = ledger;
    this.notifications = notifications;
    this.audit = audit;
    this.encoder = encoder;
    this.snapshots = snapshots;
    this.assignments = assignments;
    this.crmActivities = crmActivities;
    this.crmFollowups = crmFollowups;
    this.subscriptions = subscriptions;
    this.configuredAdminEmail = configuredAdminEmail;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    if ((configuredAdminEmail == null || configuredAdminEmail.isBlank()) && !users.existsByEmailIgnoreCase("admin@kirayabook.example") && !users.existsByEmailIgnoreCase("admin@pgrova.example") && !users.existsByEmailIgnoreCase("admin@staywise.example")) {
      AppUser admin = new AppUser(); admin.setName("Platform Demo"); admin.setEmail("admin@kirayabook.example"); admin.setPasswordHash(encoder.encode("Admin@123456")); admin.setRole(Role.SUPER_ADMIN); admin.setVerified(true); users.save(admin);
    }
    if (users.existsByEmailIgnoreCase("ajay@urbannest.in")) return;
    Business b = new Business();
    b.setName("Urban Nest Living");
    b.setEmail("hello@urbannest.in");
    b.setPhone("+91 98765 43210");
    b.setCity("Pune");
    b.setState("Maharashtra");
    b.setTrialEnds(Instant.now().plus(14, java.time.temporal.ChronoUnit.DAYS));
    b = businesses.save(b);
    Subscription subscription = new Subscription(); subscription.setBusinessId(b.getId()); subscription.setPlan("Growth"); subscription.setCycle("MONTHLY"); subscription.setStatus("TRIAL"); subscription.setBillingMode("TRIAL"); subscription.setTrialEnds(b.getTrialEnds()); subscription.setPropertySlots(4); subscriptions.save(subscription);
    AppUser u = new AppUser();
    u.setBusinessId(b.getId());
    u.setName("Ajay Kumar");
    u.setEmail("ajay@urbannest.in");
    u.setPasswordHash(encoder.encode("Demo@12345"));
    u.setRole(Role.OWNER);
    u.setVerified(true);
    u = users.save(u);
    String[] names = { "Hinjewadi", "Wakad", "Baner", "Kharadi" };
    String[] codes = { "UN-HIN-01", "UN-WAK-02", "UN-BAN-03", "UN-KHA-04" };
    String[] addresses = {
      "Plot 12, Phase 1, Hinjewadi",
      "Survey 42, Datta Mandir Road, Wakad",
      "Lane 3, Baner Road",
      "EON IT Park Road, Kharadi",
    };
    String[] managers = { "Priya Sharma", "Rahul Patil", "Sneha Joshi", "Amit Deshmukh" };
    int[] roomCounts = { 28, 22, 20, 12 };
    int[] bedCounts = { 84, 66, 60, 30 };
    int[] occupied = { 78, 59, 52, 25 };
    int[] floorCounts = { 4, 3, 3, 2 };
    int[] rents = { 8500, 7500, 9000, 8000 };
    List<Property> ps = new ArrayList<>();
    Map<Long, Map<String, Bed>> namedBeds = new HashMap<>();
    Map<Long, List<Bed>> propertyBeds = new HashMap<>();
    int bedIndex = 0;
    for (int i = 0; i < 4; i++) {
      Property p = new Property();
      p.setBusinessId(b.getId());
      p.setName("Urban Nest – " + names[i]);
      p.setCode(codes[i]);
      p.setAddress(addresses[i]);
      p.setCity("Pune");
      p.setState("Maharashtra");
      p.setPin(i == 2 ? "411045" : i == 3 ? "411014" : "411057");
      p.setGender(i == 1 ? "Male" : i == 2 ? "Female" : "Co-living");
      p.setFloors(floorCounts[i]);
      p.setRent(BigDecimal.valueOf(rents[i]));
      p.setDeposit(BigDecimal.valueOf(rents[i] * 2));
      p.setManager(managers[i]);
      p.setContact("+91 98765 4321" + i);
      p.setImage("/property-" + ((i % 3) + 1) + ".jpg");
      p.setAmenities("[\"Wi-Fi\",\"Food\",\"Laundry\",\"CCTV\"]");
      p.setFood(i != 3);
      p.setParking(i != 1);
      p = properties.save(p);
      ps.add(p);
      List<Floor> fs = new ArrayList<>();
      for (int f = 1; f <= floorCounts[i]; f++) {
        Floor floor = new Floor();
        floor.setBusinessId(b.getId());
        floor.setProperty(p);
        floor.setNumber(f);
        fs.add(floors.save(floor));
      }
      int assigned = 0;
      int[] roomNumbers = new int[floorCounts[i]];
      namedBeds.put(p.getId(), new HashMap<>());
      propertyBeds.put(p.getId(), new ArrayList<>());
      for (int r = 0; r < roomCounts[i]; r++) {
        int floorIndex = Math.min(floorCounts[i] - 1, (r * floorCounts[i]) / roomCounts[i]);
        Room room = new Room();
        room.setBusinessId(b.getId());
        room.setProperty(p);
        room.setFloor(fs.get(floorIndex));
        room.setNumber(String.valueOf((floorIndex + 1) * 100 + (++roomNumbers[floorIndex])));
        room.setCategory(i == 3 ? "Double sharing" : "Triple sharing");
        int capacity = i == 3 ? (r < 6 ? 3 : 2) : 3;
        room.setCapacity(capacity);
        room.setRent(p.getRent());
        room.setAc(r % 2 == 0);
        room.setBathroom(r % 2 == 0);
        room = rooms.save(room);
        for (int x = 0; x < capacity; x++) {
          Bed bed = new Bed();
          bed.setBusinessId(b.getId());
          bed.setRoom(room);
          bed.setNumber(String.valueOf((char) ('A' + x)));
          bed.setStatus(assigned < occupied[i] ? "Occupied" : "Available");
          if (assigned < occupied[i]) bed.setTenant("Resident " + String.format("%03d", ++bedIndex));
          beds.save(bed);
          namedBeds.get(p.getId()).put(room.getNumber() + ":" + bed.getNumber(), bed);
          propertyBeds.get(p.getId()).add(bed);
          assigned++;
        }
      }
    }
    staff(b.getId(), ps.get(0).getId(), "Priya Sharma", "priya@urbannest.in", Role.PROPERTY_MANAGER);
    staff(b.getId(), ps.get(1).getId(), "Rahul Patil", "rahul@urbannest.in", Role.WARDEN);
    String[] tenantNames = {
      "Aarav Sharma",
      "Ananya Patel",
      "Rohan Mehta",
      "Priya Singh",
      "Vikram Desai",
      "Sneha Kulkarni",
      "Aditya Rao",
      "Meera Joshi",
    };
    int[] propertyIndexes = { 0, 2, 1, 0, 3, 2, 1, 0 };
    String[] statuses = {
      "Active",
      "Active",
      "Active",
      "Notice Period",
      "Active",
      "Reserved",
      "Active",
      "Checked Out",
    };
    String[] tenantRooms = { "101", "204", "102", "305", "201", "103", "203", "202" };
    String[] tenantBeds = { "A", "B", "A", "C", "B", "A", "B", "A" };
    List<Tenant> ts = new ArrayList<>();
    for (int i = 0; i < tenantNames.length; i++) {
      Property p = ps.get(propertyIndexes[i]);
      Tenant t = new Tenant();
      t.setBusinessId(b.getId());
      t.setName(tenantNames[i]);
      t.setEmail(tenantNames[i].toLowerCase().replace(' ', '.') + "@example.com");
      t.setPhone("+91 98765 1234" + (5 + i));
      t.setPropertyId(p.getId());
      t.setProperty(p.getName());
      t.setRoom(tenantRooms[i]);
      t.setBed(tenantBeds[i]);
      t.setStatus(statuses[i]);
      t.setRent(p.getRent());
      t.setDeposit(p.getDeposit());
      t.setJoined(LocalDate.now().minusDays(i + 1));
      if (statuses[i].equals("Checked Out")) t.setCheckout(LocalDate.now());
      Bed bed = namedBeds.get(p.getId()).get(tenantRooms[i] + ":" + tenantBeds[i]);
      if (bed != null) {
        t.setRoomId(bed.getRoom().getId());
        t.setBedId(bed.getId());
      }
      t = tenants.save(t);
      ts.add(t);
      if (bed != null) {
        if (statuses[i].equals("Reserved") || statuses[i].equals("Checked Out")) {
          if (bed.getStatus().equals("Occupied")) {
            Bed other = propertyBeds
              .get(p.getId())
              .stream()
              .filter(x -> !x.getId().equals(bed.getId()) && x.getStatus().equals("Available"))
              .findFirst()
              .orElse(null);
            if (other != null) {
              other.setStatus("Occupied");
              other.setTenant(bed.getTenant());
              beds.save(other);
            }
          }
          bed.setStatus(statuses[i].equals("Reserved") ? "Reserved" : "Available");
          bed.setTenant(statuses[i].equals("Reserved") ? t.getName() : null);
          bed.setTenantId(statuses[i].equals("Reserved") ? t.getId() : null);
        } else {
          bed.setStatus("Occupied");
          bed.setTenant(t.getName());
          bed.setTenantId(t.getId());
        }
        beds.save(bed);
      }
    }

    LocalDate now = LocalDate.now();
    int[] revenues = { 326000, 241500, 198000, 77000 };
    for (int i = 0; i < 4; i++) {
      int amount = revenues[i] - (i == 0 ? 8500 : i == 2 ? 9000 : 0);
      entry(
        b.getId(),
        ps.get(i).getId(),
        null,
        "Monthly Rent",
        "Paid",
        amount,
        "INV-" + now.getYear() + "-" + String.format("%02d", now.getMonthValue()) + "-" + i,
        now.withDayOfMonth(1)
      );
    }
    entry(b.getId(), ps.get(0).getId(), ts.get(0).getId(), "Monthly Rent", "Paid", 8500, "INV-2026-001", now);
    entry(b.getId(), ps.get(2).getId(), ts.get(1).getId(), "Monthly Rent", "Paid", 9000, "INV-2026-002", now);
    entry(
      b.getId(),
      ps.get(1).getId(),
      ts.get(2).getId(),
      "Monthly Rent",
      "Pending",
      7500,
      "INV-2026-003",
      now
    );
    entry(
      b.getId(),
      ps.get(0).getId(),
      ts.get(3).getId(),
      "Monthly Rent",
      "Overdue",
      8500,
      "INV-2026-004",
      now
    );
    entry(b.getId(), null, null, "Monthly Rent", "Pending", 48500, "INV-2026-005", now);
    entry(
      b.getId(),
      ps.get(0).getId(),
      ts.get(0).getId(),
      "Security Deposit",
      "Paid",
      17000,
      "DEP-2026-001",
      now
    );
    entry(
      b.getId(),
      ps.get(2).getId(),
      ts.get(1).getId(),
      "Security Deposit",
      "Paid",
      18000,
      "DEP-2026-002",
      now
    );
    int[] history = { 590000, 640000, 610000, 720000, 746000 };
    for (int i = 0; i < 5; i++) {
      LocalDate month = now.minusMonths(5 - i);
      entry(
        b.getId(),
        null,
        null,
        "Monthly Rent",
        "Paid",
        history[i],
        "INV-HIST-" + i,
        month.withDayOfMonth(1)
      );
    }
    WorkspaceRecord kunal = record(
      b.getId(),
      "enquiries",
      "Kunal Verma",
      "New Enquiry",
      ps.get(1),
      8000,
      "Looking for a single room from January."
    );
    WorkspaceRecord isha = record(
      b.getId(),
      "enquiries",
      "Isha Kapoor",
      "Visit Scheduled",
      ps.get(2),
      9000,
      "Visit scheduled for 4 PM."
    );
    WorkspaceRecord neha = record(
      b.getId(),
      "enquiries",
      "Neha Shah",
      "Interested",
      ps.get(0),
      8500,
      "Interested in triple sharing."
    );
    WorkspaceRecord sahil = record(
      b.getId(),
      "enquiries",
      "Sahil Jain",
      "Contacted",
      ps.get(3),
      8000,
      "Follow up tomorrow."
    );
    assignLead(kunal, "Referral", "High", users.findByEmailIgnoreCase("rahul@urbannest.in").orElseThrow());
    assignLead(isha, "Website", "High", u);
    assignLead(neha, "Walk-in", "Medium", users.findByEmailIgnoreCase("priya@urbannest.in").orElseThrow());
    assignLead(sahil, "Google", "Medium", u);
    WorkspaceRecord snehaLead = record(
      b.getId(),
      "enquiries",
      "Sneha Kulkarni",
      "Booking Confirmed",
      ps.get(2),
      9000,
      "Bed reservation for upcoming admission."
    );
    snehaLead.setPhone("+91 98765 12350");
    snehaLead.setPhoneNormalized("9876512350");
    snehaLead.setEmail("sneha.k@example.com");
    snehaLead.setTenantId(ts.get(5).getId());
    assignLead(snehaLead, "Referral", "High", u);
    records.save(snehaLead);
    WorkspaceRecord snehaBooking = record(
      b.getId(),
      "bookings",
      "Sneha Kulkarni",
      "Confirmed",
      ps.get(2),
      5000,
      "Room 103, Bed A • Booking amount received."
    );
    snehaBooking.setLeadId(snehaLead.getId());
    snehaBooking.setTenantId(ts.get(5).getId());
    snehaBooking.setBedId(ts.get(5).getBedId());
    records.save(snehaBooking);
    Bed snehaBed = beds.findById(ts.get(5).getBedId()).orElseThrow();
    snehaBed.setReservationId(snehaBooking.getId());
    beds.save(snehaBed);
    crmSeed(
      b.getId(),
      kunal.getId(),
      users.findByEmailIgnoreCase("rahul@urbannest.in").orElseThrow().getId(),
      "Call",
      "Interested in a single room; requested a callback.",
      -1,
      9,
      "Call back about a single room",
      10
    );
    crmSeed(
      b.getId(),
      isha.getId(),
      u.getId(),
      "WhatsApp",
      "Visit requested at 4 PM; send directions before the visit.",
      0,
      9,
      "Confirm the property visit",
      16
    );
    crmSeed(
      b.getId(),
      snehaLead.getId(),
      u.getId(),
      "System",
      "Bed 103 / A reserved for upcoming admission.",
      -1,
      15,
      null,
      0
    );
    crmSeed(
      b.getId(),
      sahil.getId(),
      u.getId(),
      "Call",
      "Follow up about room availability.",
      0,
      8,
      "Share room availability and pricing",
      11
    );
    record(
      b.getId(),
      "complaints",
      "Water leakage in bathroom",
      "New",
      ps.get(1),
      null,
      "Room 203 • Reported by Rohan Mehta"
    );
    record(
      b.getId(),
      "complaints",
      "Wi-Fi connectivity issue",
      "Resolved",
      ps.get(2),
      null,
      "Room 204 • Router reset and connection restored"
    );
    record(
      b.getId(),
      "complaints",
      "AC not cooling",
      "In Progress",
      ps.get(0),
      null,
      "Room 305 • Technician visit scheduled"
    );
    record(b.getId(), "staff", "Priya Sharma", "Active", ps.get(0), 28000, "Property Manager");
    record(b.getId(), "staff", "Rahul Patil", "Active", ps.get(1), 22000, "Warden");
    record(b.getId(), "expenses", "Electricity bill", "Approved", ps.get(0), 18500, "MSEDCL • December 2026");
    record(
      b.getId(),
      "expenses",
      "Groceries & provisions",
      "Approved",
      ps.get(1),
      24000,
      "Fresh Basket • Monthly supplies"
    );
    record(
      b.getId(),
      "expenses",
      "Wi-Fi subscription",
      "Pending",
      ps.get(2),
      1499,
      "Airtel Business • Monthly"
    );
    record(b.getId(), "expenses", "Staff salaries", "Approved", ps.get(0), 65000, "Monthly salaries");
    record(b.getId(), "expenses", "Utilities", "Approved", ps.get(2), 35400, "Water and electricity");
    record(b.getId(), "expenses", "Maintenance", "Approved", ps.get(3), 24000, "Repairs and maintenance");
    record(
      b.getId(),
      "expenses",
      "Other operating costs",
      "Approved",
      ps.get(1),
      51500,
      "Food, cleaning and other costs"
    );
    record(
      b.getId(),
      "agreements",
      "Priya Singh – Renewal",
      "Expiring Soon",
      ps.get(0),
      null,
      "Renewal due • 11 months completed"
    );
    record(
      b.getId(),
      "check-in-out",
      "Priya Singh",
      "Notice Period",
      ps.get(0),
      null,
      "Room 305, Bed C • Checkout requested"
    );
    record(
      b.getId(),
      "check-in-out",
      "Sneha Kulkarni",
      "Upcoming",
      ps.get(2),
      null,
      "Room 103, Bed A • Check-in scheduled"
    );
    int[] occupancy = { 75, 78, 82, 80, 85, 89 };
    for (int i = 0; i < 6; i++) {
      LocalDate month = now.minusMonths(5 - i).withDayOfMonth(1);
      OccupancySnapshot s = new OccupancySnapshot();
      s.setBusinessId(b.getId());
      s.setSnapshotMonth(month);
      s.setOccupancy(i == 5 ? new BigDecimal("89.20") : BigDecimal.valueOf(occupancy[i]));
      s.setOccupied(i == 5 ? 214 : Math.round((240 * occupancy[i]) / 100f));
      s.setBeds(240);
      snapshots.save(s);
      for (int p = 0; p < 4; p++) {
        OccupancySnapshot x = new OccupancySnapshot();
        x.setBusinessId(b.getId());
        x.setPropertyId(ps.get(p).getId());
        x.setSnapshotMonth(month);
        double value = i == 5
          ? (occupied[p] * 100.0) / bedCounts[p]
          : Math.max(50, (occupied[p] * 100.0) / bedCounts[p] - ((5 - i) * 2));
        x.setOccupancy(BigDecimal.valueOf(Math.round(value * 100) / 100.0));
        x.setOccupied(i == 5 ? occupied[p] : (int) Math.round((bedCounts[p] * value) / 100));
        x.setBeds(bedCounts[p]);
        snapshots.save(x);
      }
    }
    int[] historicExpenses = { 180000, 192000, 185000, 205000, 210000 };
    for (int i = 0; i < 5; i++) {
      WorkspaceRecord e = new WorkspaceRecord();
      e.setBusinessId(b.getId());
      e.setModule("expenses");
      e.setName("Operating expenses");
      e.setStatus("Approved");
      e.setAmount(BigDecimal.valueOf(historicExpenses[i]));
      e.setDate(now.minusMonths(5 - i).withDayOfMonth(1));
      e.setProperty("All properties");
      records.save(e);
    }
    notification(
      b.getId(),
      "Rent payments are due",
      "8 tenants have rent due today. Send a friendly reminder.",
      "payment"
    );
    notification(
      b.getId(),
      "New tenant admission",
      "Aarav Sharma checked in to Hinjewadi, Room 101.",
      "tenant"
    );
    notification(
      b.getId(),
      "Agreements expiring soon",
      "5 agreements expire in the next 30 days.",
      "agreement"
    );
    audit(b.getId(), u.getId(), "CREATE", "tenants", "Aarav Sharma checked in to Hinjewadi");
    audit(b.getId(), u.getId(), "CREATE", "payments", "₹9,000 received from Ananya Patel");
    audit(b.getId(), u.getId(), "CREATE", "enquiries", "Kunal Verma is interested in Wakad");
    audit(b.getId(), u.getId(), "EDIT", "complaints", "Wi-Fi issue resolved in Baner");
  }

  private void entry(
    Long b,
    Long p,
    Long t,
    String category,
    String status,
    int amount,
    String invoice,
    LocalDate date
  ) {
    LedgerEntry e = new LedgerEntry();
    e.setBusinessId(b);
    e.setPropertyId(p);
    e.setTenantId(t);
    e.setCategory(category);
    e.setStatus(status);
    e.setAmount(BigDecimal.valueOf(amount));
    e.setInvoiceNumber(invoice);
    if (t != null && invoice.startsWith("INV-2026-")) e.setReceiptNumber(invoice);
    if (t != null && invoice.startsWith("DEP-2026-")) e.setReceiptNumber(invoice);
    e.setEntryDate(date);
    e.setMethod("UPI");
    ledger.save(e);
  }

  private WorkspaceRecord record(
    Long b,
    String module,
    String name,
    String status,
    Property p,
    Integer amount,
    String description
  ) {
    WorkspaceRecord r = new WorkspaceRecord();
    r.setBusinessId(b);
    r.setModule(module);
    r.setName(name);
    r.setStatus(status);
    r.setPropertyId(p.getId());
    r.setProperty(p.getName());
    r.setAmount(amount == null ? null : BigDecimal.valueOf(amount));
    r.setDate(LocalDate.now());
    r.setDescription(description);
    if (module.equals("enquiries")) {
      String phone =
        switch (name) {
          case "Kunal Verma" -> "+91 98222 12345";
          case "Isha Kapoor" -> "+91 98222 12346";
          case "Neha Shah" -> "+91 98222 12347";
          case "Sahil Jain" -> "+91 98222 12348";
          default -> null;
        };
      r.setPhone(phone);
      if (phone != null) r.setPhoneNormalized(phone.replaceAll("[^0-9]", "").substring(2));
      r.setSource("Manual");
      r.setPriority("Medium");
    }
    if (module.equals("staff")) {
      if (name.equals("Priya Sharma")) r.setEmail("priya@urbannest.in");
      if (name.equals("Rahul Patil")) r.setEmail("rahul@urbannest.in");
    }
    return records.save(r);
  }

  private void staff(Long b, Long p, String name, String email, Role role) {
    AppUser u = new AppUser();
    u.setBusinessId(b);
    u.setName(name);
    u.setEmail(email);
    u.setPasswordHash(encoder.encode("Demo@12345"));
    u.setRole(role);
    u.setVerified(true);
    u = users.save(u);
    UserProperty a = new UserProperty();
    a.setBusinessId(b);
    a.setUserId(u.getId());
    a.setPropertyId(p);
    assignments.save(a);
  }

  private void assignLead(WorkspaceRecord r, String source, String priority, AppUser user) {
    r.setSource(source);
    r.setPriority(priority);
    r.setAssignedUserId(user.getId());
    r.setAssignee(user.getName());
    records.save(r);
  }

  private void crmSeed(
    Long business,
    Long lead,
    Long actor,
    String type,
    String note,
    int days,
    int activityHour,
    String reminder,
    int reminderHour
  ) {
    ZoneId zone = ZoneId.of("Asia/Kolkata");
    LocalDate day = LocalDate.now(zone).plusDays(days);
    CrmActivity a = new CrmActivity();
    a.setBusinessId(business);
    a.setLeadId(lead);
    a.setActorId(actor);
    a.setType(type);
    a.setNote(note);
    a.setCreatedAt(day.atTime(activityHour, 0).atZone(zone).toInstant());
    crmActivities.save(a);
    if (reminder != null) {
      CrmFollowup f = new CrmFollowup();
      f.setBusinessId(business);
      f.setLeadId(lead);
      f.setAssignedUserId(actor);
      f.setDueAt(
        day.plusDays(days == 0 && reminderHour == 11 ? 1 : 0).atTime(reminderHour, 0).atZone(zone).toInstant()
      );
      f.setNote(reminder);
      crmFollowups.save(f);
    }
  }

  private void notification(Long b, String title, String message, String type) {
    Notification n = new Notification();
    n.setBusinessId(b);
    n.setTitle(title);
    n.setMessage(message);
    n.setType(type);
    notifications.save(n);
  }

  private void audit(Long b, Long u, String action, String module, String details) {
    AuditLog a = new AuditLog();
    a.setBusinessId(b);
    a.setUserId(u);
    a.setAction(action);
    a.setModule(module);
    a.setDetails(details);
    audit.save(a);
  }
}
