package com.staywise.web;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public final class CrmRequests {

  private CrmRequests() {}

  public record Lead(
    @NotBlank @Size(max = 200) String name,
    @NotBlank @Size(max = 30) String phone,
    @Email @Size(max = 180) String email,
    Long propertyId,
    @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal budget,
    @Size(max = 60) String source,
    @Size(max = 30) String priority,
    Long assignedUserId,
    @Size(max = 2000) String notes,
    String status,
    @Size(max = 500) String lostReason
  ) {}

  public record Stage(@NotBlank String status, @Size(max = 500) String lostReason) {}

  public record Activity(@NotBlank @Size(max = 40) String type, @NotBlank @Size(max = 2000) String note) {}

  public record Followup(@NotNull Instant dueAt, @Size(max = 1000) String note, Long assignedUserId) {}

  public record Booking(
    @NotNull Long leadId,
    @NotNull Long propertyId,
    @NotNull Long bedId,
    @NotNull LocalDate date,
    @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal amount,
    @Size(max = 2000) String notes
  ) {}

  public record Conversion(
    @NotNull Long bookingId,
    @NotNull LocalDate joined,
    @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal rent,
    @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal deposit
  ) {}

  public record Checkout(
    @NotNull LocalDate date,
    @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal deductions,
    @DecimalMin("0") @Digits(integer = 12, fraction = 2) BigDecimal refund,
    @Size(max = 2000) String notes
  ) {}

  public record Payment(
    @NotNull Long tenantId,
    @NotNull @DecimalMin("0.01") @Digits(integer = 12, fraction = 2) BigDecimal amount,
    @NotBlank String category,
    @NotBlank String status,
    @NotNull LocalDate date,
    @Size(max = 30) String method,
    @Size(max = 60) String reference,
    @Size(max = 2000) String notes
  ) {}
}
