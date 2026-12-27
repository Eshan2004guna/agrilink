package lk.agrilink.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @Size(max = 100) @Pattern(regexp = ".*\\S.*")
        String firstName,

        @Size(max = 100) @Pattern(regexp = ".*\\S.*")
        String lastName,

        @Email @Size(max = 255)
        String email,

        @Pattern(regexp = "^[+0-9 ()-]{7,20}$")
        String phone,

        @Size(max = 100)
        String district,

        @Size(max = 500)
        String address,

        @Size(max = 2048)
        String avatarUrl
) {
}
