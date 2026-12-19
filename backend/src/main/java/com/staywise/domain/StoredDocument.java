package com.staywise.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "stored_documents", indexes = {@Index(name = "idx_document_business", columnList = "business_id,created_at"), @Index(name = "idx_document_tenant", columnList = "business_id,tenant_id")})
public class StoredDocument {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @Column(name = "business_id", nullable = false) private Long businessId;
  @Column(name = "property_id") private Long propertyId;
  @Column(name = "tenant_id") private Long tenantId;
  @Column(name = "uploaded_by") private Long uploadedBy;
  @Column(nullable = false, length = 200) private String name;
  @Column(nullable = false, length = 255) private String filename;
  @Column(name = "content_type", nullable = false, length = 100) private String contentType;
  @Column(name = "file_size", nullable = false) private long size;
  @Column(name = "storage_key", nullable = false, unique = true, length = 100) private String storageKey;
  @Column(nullable = false, length = 64) private String checksum;
  @Column(name = "created_at", nullable = false) private Instant createdAt = Instant.now();
  public Long getId() { return id; } public void setId(Long id) { this.id = id; }
  public Long getBusinessId() { return businessId; } public void setBusinessId(Long value) { businessId = value; }
  public Long getPropertyId() { return propertyId; } public void setPropertyId(Long value) { propertyId = value; }
  public Long getTenantId() { return tenantId; } public void setTenantId(Long value) { tenantId = value; }
  public Long getUploadedBy() { return uploadedBy; } public void setUploadedBy(Long value) { uploadedBy = value; }
  public String getName() { return name; } public void setName(String value) { name = value; }
  public String getFilename() { return filename; } public void setFilename(String value) { filename = value; }
  public String getContentType() { return contentType; } public void setContentType(String value) { contentType = value; }
  public long getSize() { return size; } public void setSize(long value) { size = value; }
  public String getStorageKey() { return storageKey; } public void setStorageKey(String value) { storageKey = value; }
  public String getChecksum() { return checksum; } public void setChecksum(String value) { checksum = value; }
  public Instant getCreatedAt() { return createdAt; } public void setCreatedAt(Instant value) { createdAt = value; }
}
