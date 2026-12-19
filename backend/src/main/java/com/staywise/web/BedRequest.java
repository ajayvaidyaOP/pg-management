package com.staywise.web;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
public record BedRequest(@NotBlank String status,String tenant,@DecimalMin("0") @Digits(integer=12,fraction=2) BigDecimal rent,Boolean clearRent){
 public BedRequest(String status,String tenant){this(status,tenant,null,false);}
}
