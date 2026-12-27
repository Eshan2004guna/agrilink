package lk.agrilink.backend.dto;

import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;

import java.time.Instant;

public record UserResponse(
        String id,
        String firstName,
        String lastName,
        String email,
        String phone,
        UserRole role,
        String district,
        String address,
        String avatarUrl,
        UserStatus status,
        Instant registeredAt
) {
}
