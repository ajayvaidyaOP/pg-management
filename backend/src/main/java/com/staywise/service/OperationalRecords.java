package com.staywise.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.staywise.web.RecordRequest;
import com.staywise.domain.WorkspaceRecord;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class OperationalRecords {
  private static final Map<String, List<String>> STATUSES = Map.of(
    "complaints",List.of("New","Assigned","In Progress","Resolved","Closed"),
    "maintenance",List.of("Scheduled","In Progress","Completed","Cancelled"),
    "visitors",List.of("Pending","Approved","Checked In","Checked Out","Denied"),
    "attendance",List.of("Present","Absent","On Leave","Late","Outing"),
    "food",List.of("Active","Draft","Archived"),
    "inventory",List.of("Good","Needs Repair","Under Maintenance","Replaced"),
    "agreements",List.of("Draft","Active","Expiring Soon","Expired","Renewed"),
    "expenses",List.of("Pending","Approved","Rejected","Paid")
  );
  private static final Map<String, Set<String>> FIELDS = Map.of(
    "complaints",Set.of("category","resolution","resolvedAt"),
    "maintenance",Set.of("category","scheduledDate","completedAt"),
    "visitors",Set.of("purpose","entryTime","exitTime"),
    "attendance",Set.of("shift","checkIn","checkOut","leaveReason"),
    "food",Set.of("breakfast","lunch","dinner"),
    "inventory",Set.of("location","vendor","minimumStock"),
    "agreements",Set.of("startDate","endDate","noticeDays"),
    "expenses",Set.of("category")
  );
  public static final List<String> EXPENSE_CATEGORIES = List.of("Food & groceries","Staff salaries","Utilities","Maintenance","Other");
  public static String expenseCategory(WorkspaceRecord record, ObjectMapper json) { String explicit = String.valueOf(deserialize(record.getData(),json).getOrDefault("category", "")); if (EXPENSE_CATEGORIES.contains(explicit)) return explicit; String text = ((record.getName() == null ? "" : record.getName())+" "+(record.getDescription() == null ? "" : record.getDescription())).toLowerCase(Locale.ROOT); if (text.matches(".*(grocer|food|provision|kitchen|meal).*")) return "Food & groceries"; if (text.matches(".*(salary|staff|payroll|wage).*")) return "Staff salaries"; if (text.matches(".*(electric|wifi|wi-fi|internet|water|gas|utility|utilities).*")) return "Utilities"; if (text.matches(".*(maintenance|servic|repair|plumb|appliance|cleaning).*")) return "Maintenance"; return "Other"; }
  private OperationalRecords() {}
  public static String status(String module, String value) { if (!STATUSES.containsKey(module)) return value == null ? "New" : value; if (value == null) return STATUSES.get(module).get(0); if (!STATUSES.get(module).contains(value)) throw bad("Invalid status for this module."); return value; }
  public static void validate(String module, RecordRequest r) { validate(module,r,Map.of()); }
  public static void validate(String module, RecordRequest r, Map<String,Object> existing) {
    if (!STATUSES.containsKey(module)) return;
    status(module,r.status());
    if (Set.of("complaints","maintenance").contains(module) && r.priority() != null && !Set.of("Low","Medium","High","Urgent").contains(r.priority())) throw bad("Select a valid priority.");
    Map<String,Object> d = new LinkedHashMap<>(existing); if (r.details() != null) d.putAll(r.details()); if (module.equals("expenses") && r.category() != null) d.put("category",r.category());
    if (module.equals("expenses") && d.get("category") != null && !text(d.get("category")).isBlank() && !EXPENSE_CATEGORIES.contains(text(d.get("category")))) throw bad("Select a valid expense category.");
    if (module.equals("complaints") && "Resolved".equals(r.status()) && text(d.get("resolution")).isBlank()) throw bad("Add a resolution before marking the complaint resolved.");
    if (module.equals("inventory")) { if (r.amount() != null && (r.amount().signum() < 0 || r.amount().stripTrailingZeros().scale() > 0)) throw bad("Quantity must be a non-negative whole number."); if (d.get("minimumStock") != null && !text(d.get("minimumStock")).isBlank() && (!integer(d.get("minimumStock")) || new BigDecimal(String.valueOf(d.get("minimumStock"))).signum() < 0 || new BigDecimal(String.valueOf(d.get("minimumStock"))).compareTo(new BigDecimal("999999999999")) > 0)) throw bad("Minimum stock must be a non-negative whole number within 999999999999."); }
    if (module.equals("agreements")) { String start = text(d.get("startDate")), end = text(d.get("endDate")); if (!start.isBlank()) date(start); if (!end.isBlank()) date(end); if (!start.isBlank() && !end.isBlank() && date(end).isBefore(date(start))) throw bad("Agreement end date must be on or after the start date."); if (d.get("noticeDays") != null && !text(d.get("noticeDays")).isBlank() && (!integer(d.get("noticeDays")) || new BigDecimal(String.valueOf(d.get("noticeDays"))).signum() < 0 || new BigDecimal(String.valueOf(d.get("noticeDays"))).compareTo(BigDecimal.valueOf(365)) > 0)) throw bad("Notice period must be between 0 and 365 days."); }
    if (module.equals("visitors")) { String entry = text(d.get("entryTime")), exit = text(d.get("exitTime")); if (!entry.isBlank()) time(entry); if (!exit.isBlank()) time(exit); if (!entry.isBlank() && !exit.isBlank() && exit.compareTo(entry) < 0) throw bad("Exit time must be after entry time."); }
    for (var e : d.entrySet()) if (FIELDS.get(module).contains(e.getKey()) && e.getValue() != null && !(e.getValue() instanceof String || e.getValue() instanceof Number || e.getValue() instanceof Boolean)) throw bad("Operational details must contain simple values.");
  }
  public static String serialize(String module, Map<String,Object> incoming, String previous, ObjectMapper json) {
    if (!FIELDS.containsKey(module)) return previous;
    Map<String,Object> values = new LinkedHashMap<>(); if (previous != null && !previous.isBlank()) try { values.putAll(json.readValue(previous,new TypeReference<Map<String,Object>>(){})); } catch (Exception ignored) { }
    if (incoming != null) for (var e : incoming.entrySet()) if (FIELDS.get(module).contains(e.getKey()) && e.getValue() != null && !String.valueOf(e.getValue()).isBlank()) values.put(e.getKey(), e.getValue()); else if (FIELDS.get(module).contains(e.getKey())) values.remove(e.getKey());
    if (values.isEmpty()) return null;
    try { String result = json.writeValueAsString(values); if (result.length() > 10000) throw bad("Operational details are too long."); return result; } catch (ResponseStatusException e) { throw e; } catch (Exception e) { throw new IllegalStateException(e); }
  }
  public static Map<String,Object> deserialize(String data, ObjectMapper json) { if (data == null || data.isBlank()) return Map.of(); try { return json.readValue(data,new TypeReference<Map<String,Object>>(){}); } catch (Exception ignored) { return Map.of(); } }
  private static String text(Object value) { return value == null ? "" : String.valueOf(value).trim(); }
  private static boolean integer(Object value) { try { BigDecimal n = new BigDecimal(String.valueOf(value)); return n.stripTrailingZeros().scale() <= 0; } catch (Exception e) { return false; } }
  private static LocalDate date(String value) { try { return LocalDate.parse(value); } catch (Exception e) { throw bad("Enter a valid agreement date."); } }
  private static void time(String value) { try { if (!value.matches("[0-9]{2}:[0-9]{2}")) throw new IllegalArgumentException(); LocalTime.parse(value); } catch (Exception e) { throw bad("Enter a valid visitor time."); } }
  private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
