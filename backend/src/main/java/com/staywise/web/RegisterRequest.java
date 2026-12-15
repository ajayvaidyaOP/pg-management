package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record RegisterRequest(@NotBlank @Size(max=160) String name,@NotBlank @Email String email,@NotBlank @Size(min=8,max=128) String password,@NotBlank @Size(max=160) String businessName){}
