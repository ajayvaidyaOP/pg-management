package com.staywise.service;

public final class RoomNumbering {
  private RoomNumbering() {}
  public static String bed(int index) {
    if (index < 0) throw new IllegalArgumentException("Bed index cannot be negative.");
    StringBuilder value = new StringBuilder();
    for (long n = (long) index + 1; n > 0; n = (n - 1) / 26) value.append((char) ('A' + (n - 1) % 26));
    return value.reverse().toString();
  }
  public static String room(int floor, int room, int roomsPerFloor) {
    return roomsPerFloor <= 99 && floor <= 21474836 ? String.valueOf((long) floor * 100 + room) : floor + "-" + String.format(java.util.Locale.ROOT, "%03d", room);
  }
  public static String category(int capacity) {
    return capacity == 1 ? "Single occupancy" : capacity == 2 ? "Double sharing" : capacity == 3 ? "Triple sharing" : "Multiple sharing";
  }
}
