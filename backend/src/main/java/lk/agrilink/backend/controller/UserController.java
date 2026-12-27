package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.ApiResponse;
import lk.agrilink.backend.dto.UpdateProfileRequest;
import lk.agrilink.backend.dto.UserResponse;
import lk.agrilink.backend.service.UserService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/me")
    public ApiResponse<UserResponse> me(Authentication authentication) {
        return ApiResponse.success("Current user profile", userService.getCurrentUser(authentication));
    }

    @PatchMapping("/me")
    public ApiResponse<UserResponse> updateProfile(
            Authentication authentication,
            @Valid @RequestBody UpdateProfileRequest request
    ) {
        return ApiResponse.success(
                "Profile updated",
                userService.updateProfile(authentication, request)
        );
    }
}
