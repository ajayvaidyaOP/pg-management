package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record TenantRequest(@NotBlank @Size(max=160) String name,@Email String email,@NotBlank @Size(max=30) String phone,Long propertyId,String property,String room,String bed,Long bedId,String status,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal rent,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal deposit,LocalDate joined,LocalDate checkout){}
