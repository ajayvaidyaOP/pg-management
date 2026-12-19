package com.staywise.service;

import com.staywise.domain.*;
import com.staywise.repository.*;
import com.staywise.security.TenantGuard;
import java.io.*;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class DocumentService {
  private final DocumentRepository documents; private final TenantRepository tenants; private final PropertyRepository properties; private final TenantGuard guard; private final AuditService audit;
  private final Path root; private final long maxBytes;
  public DocumentService(DocumentRepository documents, TenantRepository tenants, PropertyRepository properties, TenantGuard guard, AuditService audit, @Value("${app.storage-path:./data/documents}") String path, @Value("${app.documents.max-size-bytes:10485760}") long maxBytes) {
    this.documents = documents; this.tenants = tenants; this.properties = properties; this.guard = guard; this.audit = audit; this.root = Path.of(path).toAbsolutePath().normalize(); this.maxBytes = maxBytes;
  }
  public List<Map<String, Object>> list(Long propertyId) {
    guard.authorize("documents", "VIEW"); if (propertyId != null) guard.property(propertyId);
    return documents.findByBusinessIdOrderByIdDesc(guard.business()).stream().filter(d -> (propertyId == null || Objects.equals(propertyId, d.getPropertyId())) && guard.canAccessRecord(d.getPropertyId())).map(this::dto).toList();
  }
  @Transactional
  public Map<String, Object> upload(MultipartFile file, String name, Long propertyId, Long tenantId) {
    guard.authorize("documents", "CREATE");
    if (file == null || file.isEmpty()) throw bad("Select a non-empty document.");
    if (file.getSize() > maxBytes) throw bad("Document exceeds the 10 MB limit.");
    if (name != null && name.length() > 200) throw bad("Document name must be 200 characters or fewer.");
    if (propertyId != null) { guard.property(propertyId); properties.findByIdAndBusinessId(propertyId, guard.business()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Property not found.")); }
    if (tenantId != null) { Tenant tenant = tenants.findByIdAndBusinessId(tenantId, guard.business()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tenant not found.")); guard.property(tenant.getPropertyId()); if (propertyId != null && !Objects.equals(propertyId, tenant.getPropertyId())) throw bad("Tenant belongs to another property."); propertyId = tenant.getPropertyId(); }
    if (!guard.canAccessRecord(propertyId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Select an assigned property for this document.");
    String original = safeName(file.getOriginalFilename()); String type = type(file, original); String key = UUID.randomUUID().toString(); Path target = target(key);
    try {
      directory(target.getParent());
      try (InputStream in = file.getInputStream(); OutputStream out = Files.newOutputStream(target, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) { in.transferTo(out); }
      privateFile(target);
      if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() { @Override public void afterCompletion(int status) { if (status == STATUS_ROLLED_BACK) { try { Files.deleteIfExists(target); } catch (IOException ignored) {} } } });
      String checksum; try (InputStream in = Files.newInputStream(target)) { checksum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes())); }
      StoredDocument d = new StoredDocument(); d.setBusinessId(guard.business()); d.setPropertyId(propertyId); d.setTenantId(tenantId); d.setUploadedBy(guard.principal().userId()); d.setName(name == null || name.isBlank() ? original : name.trim()); d.setFilename(original); d.setContentType(type); d.setSize(file.getSize()); d.setStorageKey(key); d.setChecksum(checksum);
      d = documents.save(d); audit.log("documents", "CREATE", d.getId(), "Uploaded private document " + d.getName(), d.getPropertyId()); return dto(d);
    } catch (Exception e) { try { Files.deleteIfExists(target); } catch (IOException ignored) {} if (e instanceof ResponseStatusException r) throw r; throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store the document."); }
  }
  public Download download(Long id) {
    guard.authorize("documents", "VIEW"); StoredDocument d = find(id); if (!guard.canAccessRecord(d.getPropertyId())) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
    Path file = target(d.getStorageKey()); if (!Files.isRegularFile(file)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Document file is unavailable.");
    audit.log("documents", "VIEW", id, "Downloaded private document " + d.getName(), d.getPropertyId()); return new Download(d, new FileSystemResource(file));
  }
  @Transactional
  public Map<String, String> delete(Long id) {
    guard.authorize("documents", "DELETE"); StoredDocument d = find(id); if (!guard.canAccessRecord(d.getPropertyId())) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
    Path file = target(d.getStorageKey()), tombstone = file.resolveSibling(file.getFileName() + ".deleting");
    try { if (Files.exists(file)) Files.move(file, tombstone, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING); } catch (IOException e) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not delete the document."); }
    if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() { @Override public void afterCompletion(int status) { try { if (status == STATUS_COMMITTED) Files.deleteIfExists(tombstone); else if (Files.exists(tombstone)) Files.move(tombstone, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING); } catch (IOException e) { org.slf4j.LoggerFactory.getLogger(DocumentService.class).warn("Could not finalize private document cleanup", e); } } });
    else { try { Files.deleteIfExists(tombstone); } catch (IOException e) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not delete the document."); } }
    documents.delete(d); audit.log("documents", "DELETE", id, "Deleted private document " + d.getName(), d.getPropertyId()); return Map.of("message", "Document deleted.");
  }
  private StoredDocument find(Long id) { return documents.findByIdAndBusinessId(id, guard.business()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found.")); }
  private Path target(String key) { if (!key.matches("[a-f0-9-]{36}")) throw bad("Invalid document key."); return root.resolve(String.valueOf(guard.business())).resolve(key).normalize(); }
  private void directory(Path dir) throws IOException { Files.createDirectories(dir); try { if (Files.getFileStore(dir).supportsFileAttributeView("posix")) { Files.setPosixFilePermissions(dir, PosixFilePermissions.fromString("rwx------")); if (!Files.exists(root)) Files.createDirectories(root); if (Files.getFileStore(root).supportsFileAttributeView("posix")) Files.setPosixFilePermissions(root, PosixFilePermissions.fromString("rwx------")); } } catch (UnsupportedOperationException ignored) {} }
  private void privateFile(Path file) throws IOException { try { if (Files.getFileStore(file).supportsFileAttributeView("posix")) Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------")); } catch (UnsupportedOperationException ignored) {} }
  private String safeName(String original) { if (original == null || original.isBlank()) throw bad("A filename is required."); String clean = original.replace('\\', '/'); clean = clean.substring(clean.lastIndexOf('/') + 1).replaceAll("[\\x00-\\x1F\\x7F]", "").trim(); if (clean.isBlank() || clean.length() > 255) throw bad("Invalid filename."); return clean; }
  private String type(MultipartFile file, String filename) { try (InputStream in = file.getInputStream()) { byte[] head = in.readNBytes(8); String detected = head.length >= 5 && head[0] == '%' && head[1] == 'P' && head[2] == 'D' && head[3] == 'F' && head[4] == '-' ? "application/pdf" : head.length >= 3 && (head[0] & 255) == 255 && (head[1] & 255) == 216 && (head[2] & 255) == 255 ? "image/jpeg" : head.length >= 8 && (head[0] & 255) == 137 && head[1] == 'P' && head[2] == 'N' && head[3] == 'G' && head[4] == 13 && head[5] == 10 && head[6] == 26 && head[7] == 10 ? "image/png" : null; if (detected == null) throw bad("Only PDF, JPG and PNG documents are supported."); String ext = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT); if ((detected.equals("application/pdf") && !ext.equals("pdf")) || (detected.equals("image/jpeg") && !Set.of("jpg", "jpeg").contains(ext)) || (detected.equals("image/png") && !ext.equals("png"))) throw bad("File extension does not match its contents."); return detected; } catch (IOException e) { throw bad("Could not read the document."); } }
  private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
  public Map<String, Object> dto(StoredDocument d) { Map<String, Object> m = new LinkedHashMap<>(); m.put("id", d.getId()); m.put("name", d.getName()); m.put("filename", d.getFilename()); m.put("propertyId", d.getPropertyId()); m.put("tenantId", d.getTenantId()); m.put("contentType", d.getContentType()); m.put("size", d.getSize()); m.put("createdAt", d.getCreatedAt()); return m; }
  public record Download(StoredDocument document, Resource resource) {}
}
