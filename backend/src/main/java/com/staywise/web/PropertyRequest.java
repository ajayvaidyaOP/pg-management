package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record PropertyRequest(@NotBlank @Size(max=160) String name,@NotBlank @Size(max=50) String code,@NotBlank @Size(max=255) String address,@NotBlank @Size(max=100) String city,@NotBlank @Size(max=100) String state,@NotBlank @Pattern(regexp="[0-9]{6}") String pin,String gender,@Min(1) int floors,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal rent,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal deposit,String manager,String contact,String image,String mapsUrl,String rules,List<String> amenities,@Pattern(regexp="Active|Inactive|Archived") String status,Boolean food,Boolean parking,String checkIn,String checkOut){}
