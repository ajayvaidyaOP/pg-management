package com.staywise.web;
import jakarta.validation.constraints.*;
public record OwnerPasswordRequest(@NotBlank @Size(min=8,max=128) String password) {}
