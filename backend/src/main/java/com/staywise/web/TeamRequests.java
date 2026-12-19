package com.staywise.web;
import jakarta.validation.constraints.*;
import java.util.List;
public final class TeamRequests {
 private TeamRequests(){}
 public record Invite(@NotBlank @Size(max=160) String name,@NotBlank @Email String email,@NotBlank String role,List<Long> propertyIds,@Size(max=30) String phone){public Invite(String name,String email,String role,List<Long> propertyIds){this(name,email,role,propertyIds,null);}}
 public record Update(@NotBlank String role,List<Long> propertyIds,Boolean enabled){}
 public record Permission(@NotBlank String role,@NotBlank String module,List<String> actions){}
}
