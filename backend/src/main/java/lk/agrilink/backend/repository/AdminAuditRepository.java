package lk.agrilink.backend.repository;

import lk.agrilink.backend.entity.AdminAuditEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface AdminAuditRepository extends JpaRepository<AdminAuditEvent, UUID> {
    List<AdminAuditEvent> findTop500ByOrderByCreatedAtDescIdDesc();
}
