package com.staywise;
import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.AppPrincipal;
import com.staywise.service.RoomService;
import com.staywise.web.BedRequest;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
@SpringBootTest @ActiveProfiles("test") @Transactional
class RoomAllocationTest {
 @Autowired RoomService service;@Autowired BusinessRepository businesses;@Autowired UserRepository users;@Autowired PropertyRepository properties;@Autowired FloorRepository floors;@Autowired RoomRepository rooms;@Autowired BedRepository beds;private Bed bed;
 @BeforeEach void setup(){Business b=new Business();b.setName("Allocation Test");b=businesses.save(b);AppUser u=new AppUser();u.setBusinessId(b.getId());u.setName("Owner");u.setEmail("allocation@example.com");u.setPasswordHash("unused");u=users.save(u);Property p=new Property();p.setBusinessId(b.getId());p.setName("PG");p.setCode("ALLOC-01");p.setAddress("Address");p.setCity("Pune");p.setState("Maharashtra");p.setPin("411057");p=properties.save(p);Floor f=new Floor();f.setBusinessId(b.getId());f.setProperty(p);f.setNumber(1);f=floors.save(f);Room r=new Room();r.setBusinessId(b.getId());r.setProperty(p);r.setFloor(f);r.setNumber("101");r=rooms.save(r);bed=new Bed();bed.setBusinessId(b.getId());bed.setRoom(r);bed.setNumber("A");bed=beds.save(bed);SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(new AppPrincipal(u.getId(),b.getId(),u.getEmail(),u.getName(),Role.OWNER),null,List.of(new SimpleGrantedAuthority("ROLE_OWNER"))));}
 @AfterEach void clear(){SecurityContextHolder.clearContext();}
 @Test void genericBedApiCannotBypassBookingOrCheckin(){assertThrows(ResponseStatusException.class,()->service.updateBed(bed.getId(),new BedRequest("Occupied","Tenant One")));assertThrows(ResponseStatusException.class,()->service.updateBed(bed.getId(),new BedRequest("Reserved","Tenant Two")));}
 @Test void availableBedCanBeBlockedAndReleased(){assertEquals("Blocked",service.updateBed(bed.getId(),new BedRequest("Blocked",null)).get("status"));assertEquals("Available",service.updateBed(bed.getId(),new BedRequest("Available",null)).get("status"));}
}
