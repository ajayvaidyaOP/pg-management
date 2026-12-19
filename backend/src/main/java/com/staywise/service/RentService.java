package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RentService {
  private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
  private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);
  private final TenantRepository tenants; private final BusinessRepository businesses; private final PropertyRepository properties; private final RecordRepository records; private final LedgerRepository ledger; private final RecurringInvoiceRepository recurring; private final RentReminderRepository reminders; private final NotificationRepository notifications; private final AuditRepository audits; private final TenantGuard guard; private final EmailService email; private final boolean automation;
  public RentService(TenantRepository tenants,BusinessRepository businesses,PropertyRepository properties,RecordRepository records,LedgerRepository ledger,RecurringInvoiceRepository recurring,RentReminderRepository reminders,NotificationRepository notifications,AuditRepository audits,TenantGuard guard,EmailService email,@Value("${app.automation-enabled:true}") boolean automation) { this.tenants=tenants;this.businesses=businesses;this.properties=properties;this.records=records;this.ledger=ledger;this.recurring=recurring;this.reminders=reminders;this.notifications=notifications;this.audits=audits;this.guard=guard;this.email=email;this.automation=automation; }
  public record Settings(Boolean enabled,Integer day,Integer daysBefore) {}
  public record Approval(BigDecimal amount,LocalDate date,String method,String reference,String notes,LocalDate dueDate) {}
  private record Entry(Long id,Long recordId,Long ledgerId,boolean invoice,String status,BigDecimal amount,LocalDate date,LocalDate dueDate,String reference) {}
  private record Cycle(Tenant tenant,RecurringInvoice schedule,LocalDate due,BigDecimal expected,BigDecimal paid,List<Entry> entries) { BigDecimal remaining(){return RentCalculator.remaining(expected,paid);} }

  public Map<String,Object> overview(Long propertyId) {
    guard.authorize("payments","VIEW"); if(propertyId!=null){guard.property(propertyId);properties.findByIdAndBusinessId(propertyId,guard.business()).orElseThrow(()->notFound("Property not found."));}
    Business b=businesses.findById(guard.business()).orElseThrow(); LocalDate today=LocalDate.now(INDIA); List<Map<String,Object>> rows=new ArrayList<>();
    for(Tenant t:tenants.findByBusinessIdOrderByIdDesc(b.getId())) if((RentCalculator.active(t.getStatus())||"Checked Out".equals(t.getStatus()))&&scope(t.getPropertyId(),propertyId)) for(Cycle c:cycles(b,t,today)) rows.add(dto(b,c,today));
    rows.sort(Comparator.comparing(x->String.valueOf(x.get("dueDate"))).thenComparing(x->String.valueOf(x.get("tenant"))));
    Map<String,Object> result=new LinkedHashMap<>(); result.put("settings",settingsDto(b)); result.put("rows",rows); result.put("history",reminders.findByBusinessIdOrderByIdDesc(b.getId()).stream().filter(r->scope(r.getPropertyId(),propertyId)).limit(100).map(this::reminderDto).toList()); result.put("emailConfigured",email.configured()); result.put("automation",automation); result.put("today",today); return result;
  }
  @Transactional public Map<String,Object> settings(Settings input) {
    guard.authorize("payments","EDIT"); if(input.day()!=null&&(input.day()<1||input.day()>28))throw bad("Billing day must be between 1 and 28."); if(input.daysBefore()!=null&&(input.daysBefore()<0||input.daysBefore()>7))throw bad("Reminder lead time must be between 0 and 7 days.");
    Business b=businesses.lockById(guard.business()).orElseThrow(); if(input.enabled()!=null)b.setRentRemindersEnabled(input.enabled()); if(input.day()!=null)b.setRentReminderDay(input.day()); if(input.daysBefore()!=null)b.setRentReminderDaysBefore(input.daysBefore()); businesses.save(b); audit(b.getId(),guard.principal().userId(),b.getId(),"Updated rent reminder settings",null); return settingsDto(b);
  }
  @Transactional public Map<String,Object> run(Long propertyId,Long tenantId) {
    guard.authorize("payments","EDIT"); if(propertyId!=null){guard.property(propertyId);properties.findByIdAndBusinessId(propertyId,guard.business()).orElseThrow(()->notFound("Property not found."));} if(tenantId!=null){Tenant t=tenants.findByIdAndBusinessId(tenantId,guard.business()).orElseThrow(()->notFound("Tenant not found."));guard.property(t.getPropertyId());if(propertyId!=null&&!Objects.equals(propertyId,t.getPropertyId()))throw bad("Tenant belongs to another property.");}
    Business b=businesses.lockById(guard.business()).orElseThrow(); return process(b,propertyId,tenantId,LocalDate.now(INDIA),guard.principal().userId());
  }
  @Scheduled(cron="0 0 9 * * *",zone="Asia/Kolkata") @Transactional public void scheduled() { if(!automation)return; LocalDate today=LocalDate.now(INDIA); for(Business b:businesses.findByRentRemindersEnabledTrue()) { Business locked=businesses.lockById(b.getId()).orElse(null); if(locked!=null&&locked.isRentRemindersEnabled())process(locked,null,null,today,null); } }
  private Map<String,Object> process(Business b,Long propertyId,Long tenantId,LocalDate today,Long actor) {
    Map<String,Object> result=new LinkedHashMap<>(); int sent=0,queued=0,failed=0,missing=0,skipped=0;
    if(!b.isRentRemindersEnabled()){result.put("enabled",false);result.put("sent",0);result.put("queued",0);result.put("failed",0);result.put("missing",0);result.put("skipped",0);return result;}
    for(Tenant t:tenants.findByBusinessIdOrderByIdDesc(b.getId())) {
      if((!RentCalculator.active(t.getStatus())&&!"Checked Out".equals(t.getStatus()))||(tenantId!=null&&!Objects.equals(tenantId,t.getId()))||(propertyId!=null&&!Objects.equals(propertyId,t.getPropertyId()))|| (actor!=null&&!scope(t.getPropertyId(),propertyId)))continue;
      for(Cycle c:cycles(b,t,today)) {
        if(c.remaining().signum()<=0||!RentCalculator.eligible(c.due(),today,b.getRentReminderDaysBefore())){skipped++;continue;}
        RentReminder r=reminders.findByBusinessIdAndTenantIdAndDueDate(b.getId(),t.getId(),c.due()).flatMap(x->reminders.lockById(x.getId())).orElseGet(()->{RentReminder n=new RentReminder();n.setBusinessId(b.getId());n.setTenantId(t.getId());n.setPropertyId(t.getPropertyId());n.setDueDate(c.due());return n;});
        if("SENT".equals(r.getStatus())){skipped++;continue;}
        if(r.getLastAttemptAt()!=null&&r.getLastAttemptAt().atZone(INDIA).toLocalDate().equals(today)&&!"NO_EMAIL".equals(r.getStatus())){switch(r.getStatus()){case "PENDING"->queued++;case "FAILED"->failed++;default->skipped++;}continue;}
        String recipient=t.getEmail()==null?null:t.getEmail().trim(); r.setRecipient(recipient==null||recipient.isBlank()?null:recipient); r.setAmount(c.remaining()); r.setMessage(message(b,t,c)); r.setLastAttemptAt(Instant.now());
        if(r.getRecipient()==null){r.setStatus("NO_EMAIL");missing++;}
        else if(!email.configured()){r.setStatus("PENDING");queued++;}
        else {r.setAttempts(r.getAttempts()+1);if(email.send(r.getRecipient(),"Rent reminder · "+(t.getProperty()==null?b.getName():t.getProperty()),r.getMessage())){r.setStatus("SENT");r.setSentAt(Instant.now());sent++;}else{r.setStatus("FAILED");failed++;}}
        reminders.save(r);
      }
    }
    if(sent+queued+failed+missing>0) { notify(b,propertyId,today,sent,queued,failed,missing); audit(b.getId(),actor,null,"Rent reminders: "+sent+" sent, "+queued+" queued, "+failed+" failed, "+missing+" missing email",propertyId); }
    result.put("enabled",true);result.put("sent",sent);result.put("queued",queued);result.put("failed",failed);result.put("missing",missing);result.put("skipped",skipped);return result;
  }
  @Transactional public Map<String,Object> approve(Long tenantId,Approval input) { return approve(tenantId,null,input); }
  @Transactional public Map<String,Object> approveRecord(Long id,Approval input) {
    guard.authorize("payments","EDIT"); WorkspaceRecord r=records.lockById(id,guard.business(),"payments").orElseThrow(()->notFound("Payment not found.")); guard.property(r.getPropertyId()); if(r.getTenantId()==null)throw bad("Link this payment to a tenant before approving rent."); return approve(r.getTenantId(),r.getId(),input);
  }
  private Map<String,Object> approve(Long tenantId,Long recordId,Approval input) {
    guard.authorize("payments","EDIT"); Tenant t=tenants.lockById(tenantId,guard.business()).orElseThrow(()->notFound("Tenant not found.")); guard.property(t.getPropertyId()); if("Cancelled".equals(t.getStatus())||"Reserved".equals(t.getStatus()))throw bad("Only an admitted tenant can have rent approved.");
    Business b=businesses.findById(guard.business()).orElseThrow(); LocalDate today=LocalDate.now(INDIA); LocalDate due=input.dueDate(); WorkspaceRecord selected=recordId==null?null:records.lockById(recordId,guard.business(),"payments").orElseThrow(()->notFound("Payment not found."));
    if(selected!=null){if(!Objects.equals(selected.getTenantId(),t.getId()))throw bad("Payment belongs to another tenant.");if(due==null)due=selected.getDueDate()!=null?selected.getDueDate():selected.getDate();}
    if(due==null)due=cycles(b,t,today).stream().filter(c->!c.due().isAfter(today)).findFirst().map(Cycle::due).orElse(RentCalculator.due(today,b.getRentReminderDay(),t.getJoined()));
    final LocalDate target=due; Cycle cycle=cycles(b,t,today).stream().filter(c->c.due().equals(target)).findFirst().orElseGet(()->cycle(b,t,target));
    if(cycle.remaining().signum()<=0){Map<String,Object> done=new LinkedHashMap<>();done.put("message","Rent is already paid for this period.");done.put("alreadyPaid",true);done.put("remaining",BigDecimal.ZERO);return done;}
    if(selected!=null&&"Paid".equals(selected.getStatus()))return Map.of("message","Payment already approved.","alreadyPaid",true,"remaining",cycle.remaining());
    BigDecimal amount=input.amount()==null?(selected!=null&&selected.getAmount()!=null?selected.getAmount().min(cycle.remaining()):cycle.remaining()):input.amount(); if(amount.signum()<=0||amount.compareTo(cycle.remaining())>0)throw bad("Enter an amount greater than zero and no more than the remaining rent.");
    String reference=input.reference()==null||input.reference().isBlank()?null:input.reference().trim(); if(reference!=null&&reference.length()>60)throw bad("Payment reference must be 60 characters or fewer."); if(reference!=null){var same=ledger.findByBusinessIdAndReceiptNumberIgnoreCase(guard.business(),reference);if(same.isPresent()){LedgerEntry e=same.get();if(Objects.equals(e.getTenantId(),t.getId())&&RentCalculator.cycle(e.getDueDate()==null?e.getEntryDate():e.getDueDate()).equals(RentCalculator.cycle(target))&&"Paid".equals(e.getStatus()))return Map.of("message","Payment already approved.","alreadyPaid",true,"remaining",cycle.remaining(),"ledgerId",e.getId());if(!Objects.equals(e.getTenantId(),t.getId())||!RentCalculator.cycle(e.getDueDate()==null?e.getEntryDate():e.getDueDate()).equals(RentCalculator.cycle(target))||!RentCalculator.pending(e.getStatus()))throw new ResponseStatusException(HttpStatus.CONFLICT,"This payment reference already exists.");if(amount.compareTo(cycle.remaining())<0)throw bad("Use a new receipt reference for partial approvals.");}}
    if(amount.compareTo(cycle.remaining())<0&&reference==null)throw bad("A payment reference is required for partial approval to prevent duplicates.");
    if(input.method()!=null&&input.method().length()>30)throw bad("Payment method must be 30 characters or fewer."); LocalDate date=input.date()==null?today:input.date(); if(date.isAfter(today))throw bad("Received date cannot be in the future.");
    WorkspaceRecord payment=selected; if(payment==null)payment=cycle.entries().stream().filter(e->!e.invoice()&&e.recordId()!=null&&RentCalculator.pending(e.status())&&e.amount().compareTo(amount)>=0).sorted(Comparator.comparingInt(e->e.amount().compareTo(amount)==0?0:1)).map(e->records.findByIdAndBusinessIdAndModuleAndDeletedFalse(e.recordId(),guard.business(),"payments").orElse(null)).filter(Objects::nonNull).findFirst().orElse(null);
    if(payment!=null&&RentCalculator.pending(payment.getStatus())&&payment.getAmount()!=null&&payment.getAmount().compareTo(amount)>0) { payment.setAmount(payment.getAmount().subtract(amount));payment.setStatus("Partially Paid");payment.setDueDate(target);records.save(payment);updateLedger(payment,payment.getStatus(),payment.getAmount(),payment.getDate(),payment.getDueDate(),null,null,null,false);payment=null; }
    if(payment!=null&&!RentCalculator.pending(payment.getStatus()))throw bad("This payment cannot be approved.");
    LedgerEntry entry=null; if(payment!=null&&payment.getLedgerId()!=null)entry=ledger.findById(payment.getLedgerId()).filter(e->Objects.equals(e.getBusinessId(),guard.business())).orElse(null); if(entry==null){final BigDecimal wanted=amount;entry=cycle.entries().stream().filter(e->!e.invoice()&&e.recordId()==null&&e.ledgerId()!=null&&RentCalculator.pending(e.status())&&e.amount().compareTo(wanted)>=0).sorted(Comparator.comparingInt(e->e.amount().compareTo(wanted)==0?0:1)).map(e->ledger.findById(e.ledgerId()).filter(x->Objects.equals(x.getBusinessId(),guard.business())).orElse(null)).filter(Objects::nonNull).findFirst().orElse(null);if(entry!=null&&entry.getAmount().compareTo(amount)>0){entry.setAmount(entry.getAmount().subtract(amount));entry.setStatus("Partially Paid");entry.setDueDate(target);ledger.save(entry);entry=null;}} if(entry==null&&reference!=null)entry=ledger.findByBusinessIdAndReceiptNumberIgnoreCase(guard.business(),reference).filter(e->Objects.equals(e.getTenantId(),t.getId())&&RentCalculator.pending(e.getStatus())).orElse(null);
    if(entry==null){entry=new LedgerEntry();entry.setBusinessId(guard.business());entry.setPropertyId(t.getPropertyId());entry.setTenantId(t.getId());entry.setCategory("Monthly Rent");}
    entry.setStatus("Paid");entry.setAmount(amount);entry.setEntryDate(date);entry.setDueDate(target);if(input.method()!=null&&!input.method().isBlank())entry.setMethod(input.method().trim());if(reference!=null)entry.setReceiptNumber(reference);if(input.notes()!=null&&!input.notes().isBlank())entry.setNotes(input.notes().trim());entry=ledger.save(entry);
    if(payment==null){payment=new WorkspaceRecord();payment.setBusinessId(guard.business());payment.setModule("payments");payment.setName(t.getName());payment.setPropertyId(t.getPropertyId());payment.setProperty(t.getProperty());payment.setTenantId(t.getId());}
    payment.setStatus("Paid");payment.setAmount(amount);payment.setDate(date);payment.setDueDate(target);payment.setLedgerId(entry.getId());if(input.notes()!=null&&!input.notes().isBlank())payment.setDescription(input.notes().trim());records.save(payment);
    if(cycle.remaining().subtract(amount).signum()<=0)for(Entry e:cycle.entries())if(e.invoice()&&RentCalculator.pending(e.status())){if(e.recordId()!=null)records.findByIdAndBusinessIdAndModuleAndDeletedFalse(e.recordId(),guard.business(),"invoices").ifPresent(r->{r.setStatus("Paid");r.setDueDate(target);records.save(r);});if(e.ledgerId()!=null)ledger.findById(e.ledgerId()).filter(x->Objects.equals(x.getBusinessId(),guard.business())).ifPresent(x->{x.setStatus("Paid");x.setDueDate(target);ledger.save(x);});}
    else for(Entry e:cycle.entries())if(e.invoice()&&RentCalculator.pending(e.status())){if(e.recordId()!=null)records.findByIdAndBusinessIdAndModuleAndDeletedFalse(e.recordId(),guard.business(),"invoices").ifPresent(r->{r.setStatus("Partially Paid");r.setDueDate(target);records.save(r);});if(e.ledgerId()!=null)ledger.findById(e.ledgerId()).filter(x->Objects.equals(x.getBusinessId(),guard.business())).ifPresent(x->{x.setStatus("Partially Paid");x.setDueDate(target);ledger.save(x);});}
    audit(guard.business(),guard.principal().userId(),payment.getId(),"Approved rent for "+t.getName()+": "+amount+(reference==null?"":" · "+reference),t.getPropertyId());
    Map<String,Object> result=new LinkedHashMap<>();result.put("message","Rent approved.");result.put("alreadyPaid",false);result.put("recordId",payment.getId());result.put("ledgerId",entry.getId());result.put("remaining",cycle.remaining().subtract(amount));return result;
  }
  private void updateLedger(WorkspaceRecord r,String status,BigDecimal amount,LocalDate date,LocalDate due,String method,String reference,String notes,boolean clearReference) { if(r.getLedgerId()==null)return;ledger.findById(r.getLedgerId()).filter(e->Objects.equals(e.getBusinessId(),r.getBusinessId())).ifPresent(e->{e.setStatus(status);e.setAmount(amount);e.setEntryDate(date);e.setDueDate(due);if(method!=null)e.setMethod(method);if(reference!=null||clearReference)e.setReceiptNumber(reference);if(notes!=null)e.setNotes(notes);ledger.save(e);}); }
  private List<Cycle> cycles(Business b,Tenant t,LocalDate today) {
    RecurringInvoice schedule=recurring.findByBusinessIdAndTenantId(b.getId(),t.getId()).filter(RecurringInvoice::isActive).orElse(null); int day=schedule==null?b.getRentReminderDay():schedule.getDayOfMonth(); LocalDate current=RentCalculator.due(today,day,t.getJoined());
    List<Entry> entries=entries(b.getId(),t); Set<LocalDate> dates=new TreeSet<>(); if(RentCalculator.active(t.getStatus())&&(t.getJoined()==null||!t.getJoined().isAfter(today)))dates.add(current);
    for(Entry e:entries)if(RentCalculator.pending(e.status())&&e.date()!=null){LocalDate d=e.dueDate()!=null?e.dueDate():e.date();if(d.isBefore(today.withDayOfMonth(1))||("Checked Out".equals(t.getStatus())&&!d.isAfter(today)))dates.add(e.dueDate()!=null?e.dueDate():RentCalculator.due(d,day,t.getJoined()));}
    if(RentCalculator.active(t.getStatus())&&today.isBefore(current)&&t.getJoined()!=null&&!t.getJoined().isAfter(today.minusMonths(1).withDayOfMonth(day))) {LocalDate previous=RentCalculator.due(today.minusMonths(1),day,t.getJoined());Cycle p=cycle(b,t,schedule,previous,entries);if(p.remaining().signum()>0)dates.add(previous);}
    List<Cycle> result=new ArrayList<>();for(LocalDate d:dates)result.add(cycle(b,t,schedule,d,entries));return result;
  }
  private Cycle cycle(Business b,Tenant t,LocalDate due) { RecurringInvoice s=recurring.findByBusinessIdAndTenantId(b.getId(),t.getId()).filter(RecurringInvoice::isActive).orElse(null);return cycle(b,t,s,due,entries(b.getId(),t)); }
  private Cycle cycle(Business b,Tenant t,RecurringInvoice schedule,LocalDate due,List<Entry> all) {
    List<Entry> entries=all.stream().filter(e->e.date()!=null&&RentCalculator.cycle(e.dueDate()!=null?e.dueDate():e.date()).equals(RentCalculator.cycle(due))).toList();
    BigDecimal expected=schedule!=null&&schedule.getAmount()!=null&&schedule.getAmount().signum()>0?schedule.getAmount():RentCalculator.amount(t.getRent());
    for(Entry e:entries)if(e.invoice()&&e.amount().compareTo(expected)>0)expected=e.amount();
    if(expected.signum()<=0)for(Entry e:entries)if(e.amount().compareTo(expected)>0)expected=e.amount();
    BigDecimal receipts=entries.stream().filter(e->!e.invoice()&&"Paid".equals(e.status())).map(Entry::amount).reduce(BigDecimal.ZERO,BigDecimal::add); BigDecimal invoices=entries.stream().filter(e->e.invoice()&&"Paid".equals(e.status())).map(Entry::amount).reduce(BigDecimal.ZERO,BigDecimal::add); BigDecimal paid=receipts.signum()>0?receipts:invoices;
    return new Cycle(t,schedule,due,expected,paid,entries);
  }
  private List<Entry> entries(Long business,Tenant t) {
    List<Entry> out=new ArrayList<>(); Set<Long> linked=new HashSet<>();
    for(String module:List.of("payments","invoices"))for(WorkspaceRecord r:records.findByBusinessIdAndModuleAndDeletedFalseOrderByIdDesc(business,module)){
      boolean match=Objects.equals(r.getTenantId(),t.getId())||(r.getTenantId()==null&&Objects.equals(r.getPropertyId(),t.getPropertyId())&&(t.getName().equalsIgnoreCase(r.getName())||(r.getDescription()!=null&&r.getDescription().contains(t.getName()))));if(!match)continue;
      LedgerEntry e=r.getLedgerId()==null?null:ledger.findById(r.getLedgerId()).filter(x->Objects.equals(x.getBusinessId(),business)).orElse(null);if(e!=null)linked.add(e.getId());String category=e==null?"Monthly Rent":e.getCategory();if(!"Monthly Rent".equals(category))continue;
      out.add(new Entry(r.getId(),r.getId(),r.getLedgerId(),module.equals("invoices"),r.getStatus(),RentCalculator.amount(r.getAmount()),r.getDate(),r.getDueDate()!=null?r.getDueDate():e==null?null:e.getDueDate(),e==null?null:e.getReceiptNumber()));
    }
    for(LedgerEntry e:ledger.findByBusinessIdAndTenantIdOrderByEntryDateDesc(business,t.getId()))if(!linked.contains(e.getId())&&"Monthly Rent".equals(e.getCategory()))out.add(new Entry(e.getId(),null,e.getId(),e.getInvoiceNumber()!=null&&!e.getInvoiceNumber().isBlank()&&(e.getReceiptNumber()==null||e.getReceiptNumber().isBlank()||e.getInvoiceNumber().equalsIgnoreCase(e.getReceiptNumber())||e.getInvoiceNumber().startsWith("RENT-")||RentCalculator.pending(e.getStatus())),e.getStatus(),RentCalculator.amount(e.getAmount()),e.getEntryDate(),e.getDueDate(),e.getReceiptNumber()));
    return out;
  }
  private Map<String,Object> dto(Business b,Cycle c,LocalDate today) { Tenant t=c.tenant();RentReminder r=reminders.findByBusinessIdAndTenantIdAndDueDate(b.getId(),t.getId(),c.due()).orElse(null);Map<String,Object> m=new LinkedHashMap<>();m.put("tenantId",t.getId());m.put("tenant",t.getName());m.put("email",t.getEmail());m.put("phone",t.getPhone());m.put("propertyId",t.getPropertyId());m.put("property",t.getProperty());m.put("dueDate",c.due());m.put("amount",c.remaining());m.put("expected",c.expected());m.put("paid",c.paid());m.put("status",RentCalculator.status(c.due(),today,c.remaining()));m.put("reminderStatus",r==null?null:r.getStatus());m.put("reminderId",r==null?null:r.getId());m.put("lastAttemptAt",r==null?null:r.getLastAttemptAt());return m; }
  private Map<String,Object> settingsDto(Business b){Map<String,Object> m=new LinkedHashMap<>();m.put("enabled",b.isRentRemindersEnabled());m.put("day",b.getRentReminderDay());m.put("daysBefore",b.getRentReminderDaysBefore());return m;}
  private Map<String,Object> reminderDto(RentReminder r){Map<String,Object> m=new LinkedHashMap<>();m.put("id",r.getId());m.put("tenantId",r.getTenantId());m.put("tenant",tenants.findByIdAndBusinessId(r.getTenantId(),r.getBusinessId()).map(Tenant::getName).orElse("Tenant"));m.put("propertyId",r.getPropertyId());m.put("dueDate",r.getDueDate());m.put("recipient",r.getRecipient());m.put("amount",r.getAmount());m.put("status",r.getStatus());m.put("attempts",r.getAttempts());m.put("message",r.getMessage());m.put("lastAttemptAt",r.getLastAttemptAt());m.put("sentAt",r.getSentAt());return m;}
  private String message(Business b,Tenant t,Cycle c){String money=NumberFormat.getCurrencyInstance(Locale.forLanguageTag("en-IN")).format(c.remaining());return "Hi "+t.getName()+", your rent of "+money+" for "+(t.getProperty()==null?b.getName():t.getProperty())+" is due on "+c.due().format(DATE)+". Please pay the outstanding amount. Thank you, "+b.getName()+".";}
  private boolean scope(Long property,Long selected){return (selected==null||Objects.equals(property,selected))&&guard.canAccessRecord(property);}
  private void notify(Business b,Long property,LocalDate today,int sent,int queued,int failed,int missing){String title="Rent reminders · "+today;boolean exists=notifications.findByBusinessIdOrderByIdDesc(b.getId()).stream().anyMatch(n->title.equals(n.getTitle())&&Objects.equals(n.getCreatedAt().atZone(INDIA).toLocalDate(),today));if(exists)return;Notification n=new Notification();n.setBusinessId(b.getId());n.setTitle(title);n.setMessage(sent+" sent, "+queued+" queued (SMTP not configured), "+failed+" failed, "+missing+" missing email. Open Rent & Payments for details.");n.setType("payment");notifications.save(n);}
  private void audit(Long business,Long actor,Long id,String details,Long property){AuditLog a=new AuditLog();a.setBusinessId(business);a.setUserId(actor);a.setModule("payments");a.setAction(actor==null?"AUTOMATION":"APPROVE");a.setRecordId(id);a.setDetails(details);a.setPropertyId(property);audits.save(a);}
  private ResponseStatusException bad(String message){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
  private ResponseStatusException notFound(String message){return new ResponseStatusException(HttpStatus.NOT_FOUND,message);}
}
