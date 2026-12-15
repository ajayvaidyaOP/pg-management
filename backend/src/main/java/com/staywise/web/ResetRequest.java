package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record ResetRequest(@NotBlank String token,@NotBlank @Size(min=8,max=128) String password){}
