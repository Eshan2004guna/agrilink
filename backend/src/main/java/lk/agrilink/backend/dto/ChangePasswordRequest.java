package lk.agrilink.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lk.agrilink.backend.validation.ValidPassword;

public record ChangePasswordRequest(
        @NotBlank @Size(max = 72)
        String currentPassword,

        @ValidPassword
        String newPassword
) {
}
