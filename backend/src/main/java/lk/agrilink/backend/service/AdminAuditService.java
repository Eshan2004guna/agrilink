package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.AdminAuditResponse;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.exception.ForbiddenException;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.util.List;
import java.util.UUID;

@Service
public class AdminAuditService {
    private final AdminAuditRepository events;
    private final UserRepository users;
    public AdminAuditService(AdminAuditRepository events, UserRepository users) {
        this.events=events; this.users=users;
    }
    public User requireAdmin(Authentication auth) {
        if(auth==null || !(auth.getPrincipal() instanceof UserPrincipal p))
            throw new ForbiddenException("Authenticated administrator required");
        User actor=users.findById(p.id()).orElseThrow(()->new ForbiddenException("Account no longer exists"));
        if(actor.getStatus()!=UserStatus.ACTIVE || actor.getRole()!=UserRole.ADMIN ||
            actor.getSessionRevision()!=p.sessionRevision())
            throw new ForbiddenException("Active ADMIN account required");
        return actor;
    }
    // Same transaction as the mutation: failed or rolled-back operations leave no success log.
    // Callers supply fixed action and category strings, UUIDs, and non-sensitive state only.
    @Transactional(propagation=Propagation.MANDATORY)
    public void record(Authentication auth, String category, String action, UUID target, String details) {
        events.save(new AdminAuditEvent(requireAdmin(auth),category,action,target,details));
    }
    @Transactional(readOnly=true)
    public List<AdminAuditResponse> list(Authentication auth) {
        requireAdmin(auth);
        return events.findTop500ByOrderByCreatedAtDescIdDesc().stream().map(AdminAuditResponse::from).toList();
    }
}
