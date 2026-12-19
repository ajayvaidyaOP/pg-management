package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
public record RecordRequest(@NotBlank @Size(max=200) String name,String status,Long propertyId,String property,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal amount,LocalDate date,@Size(max=5000) String description,String assignee,@Email String email,String phone,String priority,Long tenantId,@Size(max=60) String category,@Size(max=30) String method,@Size(max=60) String reference,LocalDate dueDate,Map<String,Object> details){}
