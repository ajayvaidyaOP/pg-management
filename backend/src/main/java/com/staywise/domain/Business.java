package com.staywise.domain;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="businesses")
public class Business {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,length=160) private String name;
 @Column(length=180) private String email; @Column(length=30) private String phone; @Column(length=100) private String city; @Column(length=100) private String state;
 @Column(nullable=false,length=30) private String plan="Growth";
 @Column(nullable=false,length=30) private String status="TRIAL";
 @Column(name="trial_ends") private Instant trialEnds;
 @Column(columnDefinition="TEXT") private String settings;
 @Column(name="rent_reminders_enabled",nullable=false) private boolean rentRemindersEnabled=true; @Column(name="rent_reminder_day",nullable=false) private int rentReminderDay=1; @Column(name="rent_reminder_days_before",nullable=false) private int rentReminderDaysBefore=0;
 @Column(name="created_at",nullable=false) private Instant createdAt=Instant.now();
 public boolean isRentRemindersEnabled(){return rentRemindersEnabled;} public void setRentRemindersEnabled(boolean value){rentRemindersEnabled=value;} public int getRentReminderDay(){return rentReminderDay;} public void setRentReminderDay(int value){rentReminderDay=value;} public int getRentReminderDaysBefore(){return rentReminderDaysBefore;} public void setRentReminderDaysBefore(int value){rentReminderDaysBefore=value;}
 public Long getId(){return id;} public void setId(Long id){this.id=id;} public String getName(){return name;} public void setName(String name){this.name=name;} public String getEmail(){return email;} public void setEmail(String email){this.email=email;} public String getPhone(){return phone;} public void setPhone(String phone){this.phone=phone;} public String getCity(){return city;} public void setCity(String city){this.city=city;} public String getState(){return state;} public void setState(String state){this.state=state;} public String getPlan(){return plan;} public void setPlan(String plan){this.plan=plan;} public String getStatus(){return status;} public void setStatus(String status){this.status=status;} public Instant getTrialEnds(){return trialEnds;} public void setTrialEnds(Instant trialEnds){this.trialEnds=trialEnds;} public String getSettings(){return settings;} public void setSettings(String settings){this.settings=settings;} public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant createdAt){this.createdAt=createdAt;}
}
