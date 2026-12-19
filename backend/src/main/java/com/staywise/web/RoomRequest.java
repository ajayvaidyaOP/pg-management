package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record RoomRequest(@NotBlank @Size(max=30) String number,@NotNull Long propertyId,@NotNull @Min(1) Integer floor,@Size(max=60) String category,@Min(1) int capacity,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal rent,boolean ac,boolean bathroom){}
