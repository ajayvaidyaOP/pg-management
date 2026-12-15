package com.staywise.service;
import com.staywise.domain.AuditLog;
import com.staywise.repository.AuditRepository;
import com.staywise.security.TenantGuard;
import org.springframework.stereotype.Service;
@Service
public class AuditService { private final AuditRepository repo; private final TenantGuard guard; public AuditService(AuditRepository repo,TenantGuard guard){this.repo=repo;this.guard=guard;} public java.util.List<AuditLog> list(){guard.authorize("audit","VIEW");return repo.findByBusinessIdOrderByIdDesc(guard.business());}
 public void log(String module,String action,Long recordId,String details){AuditLog a=new AuditLog();a.setBusinessId(guard.business());a.setUserId(guard.principal().userId());a.setModule(module);a.setAction(action);a.setRecordId(recordId);a.setDetails(details);repo.save(a);} }
