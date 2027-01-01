package lk.agrilink.backend.dto;

import lk.agrilink.backend.entity.AdminAuditEvent;
import lk.agrilink.backend.entity.UserRole;
import java.time.Instant;
import java.util.UUID;

public record AdminAuditResponse(UUID id, UUID actorId, String actorName, UserRole actorRole,
    String category, String action, UUID targetId, String details, Instant createdAt) {
    public static AdminAuditResponse from(AdminAuditEvent event) {
        return new AdminAuditResponse(event.getId(),event.getActorId(),event.getActorName(),event.getActorRole(),
            event.getCategory(),event.getAction(),event.getTargetId(),event.getDetails(),event.getCreatedAt());
    }
}
