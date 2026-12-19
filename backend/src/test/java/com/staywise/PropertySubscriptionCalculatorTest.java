package com.staywise;
import static org.junit.jupiter.api.Assertions.*;
import com.staywise.service.PropertySubscriptionCalculator;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
class PropertySubscriptionCalculatorTest {
 @Test void fullAndProratedPricesUseExplicitQuantity(){Instant now=Instant.parse("2026-12-15T12:00:00Z");assertEquals(4,PropertySubscriptionCalculator.slots(4));assertEquals(1,PropertySubscriptionCalculator.slots(0));assertEquals(new BigDecimal("9996.00"),PropertySubscriptionCalculator.full(new BigDecimal("2499"),4));assertEquals(new BigDecimal("1249.50"),PropertySubscriptionCalculator.addon(new BigDecimal("2499"),1,"MONTHLY",now,now.plus(15,ChronoUnit.DAYS)));assertEquals(new BigDecimal("13145.21"),PropertySubscriptionCalculator.addon(new BigDecimal("23990"),2,"ANNUAL",now,now.plus(100,ChronoUnit.DAYS)));assertThrows(IllegalArgumentException.class,()->PropertySubscriptionCalculator.quantity(0));assertThrows(IllegalArgumentException.class,()->PropertySubscriptionCalculator.add(Integer.MAX_VALUE,1));}
}
