package com.staywise.web;

import jakarta.validation.constraints.*;

public record SubscriberRequest(
  @NotBlank @Size(max=160) String businessName,
  @NotBlank @Size(max=160) String ownerName,
  @NotBlank @Email @Size(max=180) String email,
  @NotBlank @Size(min=8,max=128) String password,
  @Size(max=30) String plan,
  @Size(max=20) String cycle,
  @Min(1) Integer propertySlots,
  @Min(1) @Max(90) Integer trialDays,
  @Size(max=30) String phone,
  @Size(max=100) String city,
  @Size(max=100) String state
) {}
