package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.UserResponse;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.exception.*;
import lk.agrilink.backend.mapper.UserMapper;
import lk.agrilink.backend.repository.UserRepository;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;

@Service
public class AdminUserService {
    private final UserRepository users;
    private final UserMapper mapper;
    private final AdminAuditService audit;
    public AdminUserService(UserRepository users, UserMapper mapper, AdminAuditService audit) {
        this.users=users; this.mapper=mapper; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public List<UserResponse> list(Authentication auth) {
        audit.requireAdmin(auth);
        return users.findAll(Sort.by(Sort.Order.desc("createdAt"),Sort.Order.asc("id")))
            .stream().map(mapper::toResponse).toList();
    }
    @Transactional
    public UserResponse changeStatus(Authentication auth, UUID id, UserStatus status) {
        audit.requireAdmin(auth);
        User target=users.lockById(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"User not found"));
        if(target.getRole()==UserRole.ADMIN) throw new ForbiddenException("Administrator status cannot be modified here");
        UserStatus previous=target.getStatus();
        if(previous==status) return mapper.toResponse(target);
        target.setStatus(status);
        // A session issued before suspension must not regain access after reactivation.
        target.setSessionRevision(target.getSessionRevision()+1);
        users.saveAndFlush(target);
        audit.record(auth,"USER",status==UserStatus.SUSPENDED?"Suspended user":"Activated user",id,
            previous.name()+" → "+status.name());
        return mapper.toResponse(target);
    }
}
