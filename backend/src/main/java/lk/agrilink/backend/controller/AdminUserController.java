package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.service.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
public class AdminUserController {
    private final AdminUserService users;
    private final AdminAuditService audit;
    public AdminUserController(AdminUserService users, AdminAuditService audit) {
        this.users=users; this.audit=audit;
    }
    @GetMapping("/users")
    public ApiResponse<List<UserResponse>> list(Authentication auth) {
        return ApiResponse.success("Users retrieved",users.list(auth));
    }
    @PatchMapping("/users/{id}/status")
    public ApiResponse<UserResponse> changeStatus(Authentication auth,@PathVariable("id") UUID id,
        @Valid @RequestBody AdminUserStatusRequest request) {
        return ApiResponse.success("User status updated",users.changeStatus(auth,id,request.status()));
    }
    @GetMapping("/activity-logs")
    public ApiResponse<List<AdminAuditResponse>> logs(Authentication auth) {
        return ApiResponse.success("Recent audit events retrieved",audit.list(auth));
    }
}
