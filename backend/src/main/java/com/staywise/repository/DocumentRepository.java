package com.staywise.repository;

import com.staywise.domain.StoredDocument;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentRepository extends JpaRepository<StoredDocument, Long> {
  List<StoredDocument> findByBusinessIdOrderByIdDesc(Long businessId);
  Optional<StoredDocument> findByIdAndBusinessId(Long id, Long businessId);
}
