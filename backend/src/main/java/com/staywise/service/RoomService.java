package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import com.staywise.web.*;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RoomService {
  private final RoomRepository rooms;
  private final BedRepository beds;
  private final FloorRepository floors;
  private final PropertyRepository properties;
  private final TenantGuard guard;
  private final AuditService audit;
  private final PlanService plans;
  private final BusinessRepository businesses;
  public RoomService(RoomRepository rooms, BedRepository beds, FloorRepository floors, PropertyRepository properties, TenantGuard guard, AuditService audit, PlanService plans, BusinessRepository businesses) {
    this.rooms = rooms; this.beds = beds; this.floors = floors; this.properties = properties; this.guard = guard; this.audit = audit; this.plans = plans; this.businesses = businesses;
  }
  public List<Map<String,Object>> list(Long propertyId) {
    guard.authorize("rooms", "VIEW"); guard.property(propertyId);
    if (propertyId != null) properties.findByIdAndBusinessId(propertyId, guard.business()).orElseThrow(() -> notFound("Property not found."));
    List<Room> list = propertyId == null ? rooms.findByBusinessIdOrderById(guard.business()) : rooms.findByBusinessIdAndProperty_IdOrderById(guard.business(), propertyId);
    return list.stream().filter(r -> guard.canAccess(r.getProperty().getId())).map(this::dto).toList();
  }
  @Transactional public Map<String,Object> create(RoomRequest r) {
    guard.authorize("rooms", "CREATE"); guard.property(r.propertyId());
    businesses.lockById(guard.business()).orElseThrow(() -> notFound("Business not found."));
    validate(r); plans.bedLimit(r.propertyId(), r.capacity());
    Property p = properties.findByIdAndBusinessId(r.propertyId(), guard.business()).orElseThrow(() -> notFound("Property not found."));
    if ("Archived".equals(p.getStatus())) throw bad("Archived properties cannot receive new rooms.");
    if (rooms.existsByBusinessIdAndProperty_IdAndNumberIgnoreCase(guard.business(), p.getId(), r.number().trim())) throw new ResponseStatusException(HttpStatus.CONFLICT, "This room number already exists in the property.");
    Floor f = floor(p, r.floor()); Room room = new Room(); room.setBusinessId(guard.business()); room.setProperty(p); room.setFloor(f);
    room.setNumber(r.number().trim()); room.setCategory(category(r)); room.setCapacity(r.capacity()); room.setRent(r.rent() == null ? BigDecimal.ZERO : r.rent()); room.setAc(r.ac()); room.setBathroom(r.bathroom()); room = rooms.save(room);
    addBeds(room, 0, r.capacity()); audit.log("rooms", "CREATE", room.getId(), "Created room " + room.getNumber(), p.getId()); return dto(room);
  }
  @Transactional public Map<String,Object> update(Long id, RoomRequest r) {
    guard.authorize("rooms", "EDIT"); guard.property(r.propertyId());
    businesses.lockById(guard.business()).orElseThrow(() -> notFound("Business not found."));
    Room room = rooms.lockById(id, guard.business()).orElseThrow(() -> notFound("Room not found."));
    guard.property(room.getProperty().getId()); validate(r);
    if (!Objects.equals(room.getProperty().getId(), r.propertyId())) throw bad("A room cannot be moved to another property.");
    if (rooms.existsByBusinessIdAndProperty_IdAndNumberIgnoreCase(guard.business(), r.propertyId(), r.number().trim()) && !room.getNumber().equalsIgnoreCase(r.number().trim())) throw new ResponseStatusException(HttpStatus.CONFLICT, "This room number already exists in the property.");
    List<Bed> current = beds.findByBusinessIdAndRoom_Id(guard.business(), room.getId());
    int existing = current.size();
    if (r.capacity() > existing) plans.bedLimit(r.propertyId(), (long) r.capacity() - existing);
    if (r.capacity() < existing) {
      List<Bed> ordered = current.stream().sorted(Comparator.comparingInt(b -> bedIndex(b.getNumber()))).toList();
      for (Bed b : ordered.subList(r.capacity(), ordered.size())) if (b.getTenantId() != null || b.getReservationId() != null || Set.of("Occupied", "Reserved").contains(b.getStatus())) throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot remove an allocated bed. Release the trailing beds first.");
      for (Bed b : ordered.subList(r.capacity(), ordered.size())) beds.delete(b);
    }
    room.setNumber(r.number().trim()); room.setCategory(category(r)); room.setCapacity(r.capacity()); room.setRent(r.rent() == null ? BigDecimal.ZERO : r.rent()); room.setAc(r.ac()); room.setBathroom(r.bathroom()); room.setFloor(floor(room.getProperty(), r.floor())); rooms.save(room);
    if (r.capacity() > existing) { Set<String> used = new HashSet<>(); current.forEach(b -> used.add(b.getNumber())); int n = 0; while (used.size() < r.capacity()) { String label = RoomNumbering.bed(n++); if (used.add(label)) addBed(room, label); } }
    audit.log("rooms", "EDIT", room.getId(), "Updated room " + room.getNumber() + " · " + r.capacity() + " beds", room.getProperty().getId()); return dto(room);
  }
  @Transactional public Map<String,Object> updateBed(Long id, BedRequest r) {
    guard.authorize("rooms", "EDIT");
    if (!Set.of("Available", "Blocked", "Under Maintenance", "Occupied", "Reserved").contains(r.status())) throw bad("Invalid bed status.");
    Bed b = beds.lockById(id, guard.business()).orElseThrow(() -> notFound("Bed not found.")); guard.property(b.getRoom().getProperty().getId());
    if (!Objects.equals(r.status(), b.getStatus())) {
      if (!Set.of("Available", "Blocked", "Under Maintenance").contains(r.status())) throw bad("Use Bookings to reserve a bed and Tenants to check in. Only availability and maintenance can be edited here.");
      if (b.getReservationId() != null) throw new ResponseStatusException(HttpStatus.CONFLICT, "This bed is linked to a booking. Manage it from Bookings.");
      if (b.getTenantId() != null) throw new ResponseStatusException(HttpStatus.CONFLICT, "This bed is linked to a tenant. Use the checkout workflow to release it.");
      if (Set.of("Occupied", "Reserved").contains(b.getStatus())) throw new ResponseStatusException(HttpStatus.CONFLICT, "Use the booking or checkout workflow to release an allocated bed.");
    }
    b.setStatus(r.status()); if (Boolean.TRUE.equals(r.clearRent())) b.setRent(null); else if (r.rent() != null) b.setRent(r.rent()); if (r.status().equals("Available")) b.setTenant(null); beds.save(b);
    audit.log("rooms", "EDIT", id, "Updated bed " + b.getNumber() + " · " + b.getStatus(), b.getRoom().getProperty().getId()); return bedDto(b);
  }
  private Floor floor(Property p, int number) {
    if (number < 1 || number > p.getFloors()) throw bad("Floor must be within the property's configured floors.");
    return floors.findByBusinessIdAndProperty_Id(guard.business(), p.getId()).stream().filter(f -> f.getNumber() == number).findFirst().orElseGet(() -> { Floor f = new Floor(); f.setBusinessId(guard.business()); f.setProperty(p); f.setNumber(number); return floors.save(f); });
  }
  private void validate(RoomRequest r) {
    if (r.capacity() < 1) throw bad("Bed capacity must be at least 1.");
    if (r.number() == null || r.number().isBlank() || r.number().trim().length() > 30) throw bad("Room number is required and must be 30 characters or fewer.");
    if (r.floor() == null || r.floor() < 1) throw bad("Floor must be at least 1.");
    if (r.rent() != null && r.rent().signum() < 0) throw bad("Rent cannot be negative.");
  }
  private String category(RoomRequest r) { return r.category() == null || r.category().isBlank() ? RoomNumbering.category(r.capacity()) : r.category().trim(); }
  private void addBeds(Room r, int from, int to) { for (int i = from; i < to; i++) addBed(r, RoomNumbering.bed(i)); }
  private void addBed(Room r, String number) { Bed b = new Bed(); b.setBusinessId(guard.business()); b.setRoom(r); b.setNumber(number); beds.save(b); }
  private int bedIndex(String value) { int n = 0; for (char c : value.toUpperCase(Locale.ROOT).toCharArray()) { if (c < 'A' || c > 'Z') return Integer.MAX_VALUE; n = n * 26 + c - 'A' + 1; } return n; }
  private Map<String,Object> dto(Room r) {
    Map<String,Object> m = new LinkedHashMap<>(); m.put("id", r.getId()); m.put("number", r.getNumber()); m.put("floor", r.getFloor().getNumber()); m.put("propertyId", r.getProperty().getId()); m.put("category", r.getCategory()); m.put("capacity", r.getCapacity()); m.put("rent", r.getRent()); m.put("ac", r.isAc()); m.put("bathroom", r.isBathroom()); m.put("status", r.getStatus()); m.put("beds", beds.findByBusinessIdAndRoom_Id(guard.business(), r.getId()).stream().sorted(Comparator.comparingInt(b -> bedIndex(b.getNumber()))).map(this::bedDto).toList()); return m;
  }
  private Map<String,Object> bedDto(Bed b) { Map<String,Object> m = new LinkedHashMap<>(); m.put("id", b.getId()); m.put("number", b.getNumber()); m.put("status", b.getStatus()); m.put("roomId", b.getRoom().getId()); m.put("tenant", b.getTenant()); m.put("tenantId", b.getTenantId()); m.put("reservationId", b.getReservationId()); m.put("rent", b.getRent()); return m; }
  private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
  private ResponseStatusException notFound(String message) { return new ResponseStatusException(HttpStatus.NOT_FOUND, message); }
}
