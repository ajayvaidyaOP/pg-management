package com.staywise;
import com.staywise.service.RentCalculator;
import com.staywise.service.RoomNumbering;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class RentRoomCalculatorTest {
 @Test void dueDateHonorsJoiningAndLeadTime(){LocalDate today=LocalDate.of(2026,12,15);assertEquals(LocalDate.of(2026,12,12),RentCalculator.due(today,1,LocalDate.of(2026,12,12)));assertTrue(RentCalculator.eligible(today,LocalDate.of(2026,12,13),2));assertFalse(RentCalculator.eligible(today,LocalDate.of(2026,12,12),2));assertEquals("Paid",RentCalculator.status(today,today,BigDecimal.ZERO));assertEquals("Overdue",RentCalculator.status(today.minusDays(1),today,BigDecimal.ONE));}
 @Test void roomAndBedNumbersDoNotHaveArbitraryCaps(){assertEquals("Z",RoomNumbering.bed(25));assertEquals("AA",RoomNumbering.bed(26));assertEquals("AZ",RoomNumbering.bed(51));assertEquals("BA",RoomNumbering.bed(52));assertEquals("1-100",RoomNumbering.room(1,100,100));assertEquals("2-001",RoomNumbering.room(2,1,100));assertEquals("2147483699",RoomNumbering.room(21474836,99,99));assertEquals("Multiple sharing",RoomNumbering.category(30));}
}
