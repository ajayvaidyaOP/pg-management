package com.staywise.web;
import jakarta.validation.constraints.*;
import java.util.List;
public final class TeamRequests {
 private TeamRequests(){}
 public record Invite(@NotBlank @Size(max=160) String name,@NotBlank @Email String email,@NotBlank String role,List<Long> propertyIds){}
 public record Update(@NotBlank String role,List<Long> propertyIds,Boolean enabled){}
 public record Permission(@NotBlank String role,@NotBlank String module,List<String> actions){}
}
