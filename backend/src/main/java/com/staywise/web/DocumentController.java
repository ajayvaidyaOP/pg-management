package com.staywise.web;

import com.staywise.service.DocumentService;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {
  private final DocumentService service;
  public DocumentController(DocumentService service) { this.service = service; }
  @GetMapping public List<Map<String, Object>> list(@RequestParam(required = false) Long propertyId) { return service.list(propertyId); }
  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE) public Map<String, Object> upload(@RequestPart("file") MultipartFile file, @RequestParam(required = false) String name, @RequestParam(required = false) Long propertyId, @RequestParam(required = false) Long tenantId) { return service.upload(file, name, propertyId, tenantId); }
  @GetMapping("/{id}/download") public ResponseEntity<Resource> download(@PathVariable Long id) { DocumentService.Download download = service.download(id); return ResponseEntity.ok().contentType(MediaType.parseMediaType(download.document().getContentType())).contentLength(download.document().getSize()).header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(download.document().getFilename(), StandardCharsets.UTF_8).build().toString()).header(HttpHeaders.CACHE_CONTROL, "private, no-store").header("X-Content-Type-Options", "nosniff").body(download.resource()); }
  @DeleteMapping("/{id}") public Map<String, String> delete(@PathVariable Long id) { return service.delete(id); }
}
