package com.staywise;

import com.staywise.domain.WorkspaceRecord;
import com.staywise.service.InvoicePdfService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class InvoicePdfTest {
  @Test void createsAValidCrossReferenceAndEscapesInput() {
    WorkspaceRecord invoice = new WorkspaceRecord(); invoice.setName("RENT-1-202612"); invoice.setStatus("Pending"); invoice.setProperty("Hinjewadi"); invoice.setDate(LocalDate.of(2026, 12, 1)); invoice.setAmount(new BigDecimal("8500.00"));
    String pdf = new String(InvoicePdfService.invoice("Urban Nest (Pune)", invoice, null), StandardCharsets.US_ASCII);
    assertTrue(pdf.startsWith("%PDF-1.4")); assertTrue(pdf.contains("Urban Nest \\(Pune\\)")); assertTrue(pdf.contains("RENT-1-202612")); assertTrue(pdf.contains("KIRAYABOOK - TENANT INVOICE")); assertTrue(pdf.contains("Powered by Invincible Systems")); assertTrue(pdf.contains("8500.00")); assertTrue(pdf.endsWith("%%EOF\n"));
    int xref = Integer.parseInt(pdf.split("startxref\\n")[1].split("\\n")[0]); assertEquals("xref", pdf.substring(xref, xref + 4));
  }
}
