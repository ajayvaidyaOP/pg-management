package com.staywise.service;

import com.staywise.domain.*;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.*;

public final class InvoicePdfService {
  private InvoicePdfService() {}
  public static byte[] invoice(String business, WorkspaceRecord invoice, Tenant tenant) {
    String name = tenant == null ? invoice.getName() : tenant.getName();
    String property = invoice.getProperty() == null ? "All properties" : invoice.getProperty();
    List<String> lines = List.of("KIRAYABOOK - TENANT INVOICE", "Business: " + (business == null ? "KirayaBook" : business), "Invoice: " + invoice.getName(), "Date: " + (invoice.getDate() == null ? LocalDate.now() : invoice.getDate()), "Resident: " + name, "Property: " + property, "Amount: INR " + (invoice.getAmount() == null ? BigDecimal.ZERO : invoice.getAmount()).setScale(2), "Status: " + invoice.getStatus(), "Description: " + (invoice.getDescription() == null || invoice.getDescription().isBlank() ? "Monthly rent" : invoice.getDescription()), "This is a payment record, not a tax invoice.", "Powered by Invincible Systems");
    return pdf(lines);
  }
  public static byte[] pdf(List<String> lines) {
    StringBuilder content = new StringBuilder(); content.append("BT\n/F1 20 Tf\n50 780 Td\n(").append(escape(lines.isEmpty() ? "KirayaBook" : lines.get(0))).append(") Tj\n/F1 11 Tf\n0 -34 Td\n");
    for (int i = 1; i < lines.size(); i++) { content.append("(").append(escape(lines.get(i))).append(") Tj\n0 -24 Td\n"); }
    content.append("ET\n"); byte[] stream = content.toString().getBytes(StandardCharsets.US_ASCII);
    List<String> objects = List.of("<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Length " + stream.length + " >>\nstream\n" + content + "endstream");
    ByteArrayOutputStream out = new ByteArrayOutputStream(); write(out, "%PDF-1.4\n%KirayaBook\n"); List<Integer> offsets = new ArrayList<>(); offsets.add(0); for (int i = 0; i < objects.size(); i++) { offsets.add(out.size()); write(out, (i + 1) + " 0 obj\n" + objects.get(i) + "\nendobj\n"); } int xref = out.size(); write(out, "xref\n0 " + offsets.size() + "\n0000000000 65535 f \n"); for (int i = 1; i < offsets.size(); i++) write(out, String.format(Locale.ROOT, "%010d 00000 n \n", offsets.get(i))); write(out, "trailer\n<< /Size " + offsets.size() + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n"); return out.toByteArray();
  }
  private static String escape(String input) { String text = Normalizer.normalize(input, Normalizer.Form.NFKD).replaceAll("[^\\x20-\\x7E]", " ").replace('\\', '/').replace("(", "\\(").replace(")", "\\)"); return text.length() > 105 ? text.substring(0, 102) + "..." : text; }
  private static void write(ByteArrayOutputStream out, String value) { out.writeBytes(value.getBytes(StandardCharsets.US_ASCII)); }
}
