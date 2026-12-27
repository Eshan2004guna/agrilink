package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.UpdateProfileRequest;
import lk.agrilink.backend.dto.UserResponse;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.exception.ConflictException;
import lk.agrilink.backend.exception.ForbiddenException;
import lk.agrilink.backend.mapper.UserMapper;
import lk.agrilink.backend.repository.UserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;

    public UserService(UserRepository userRepository, UserMapper userMapper) {
        this.userRepository = userRepository;
        this.userMapper = userMapper;
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(Authentication authentication) {
        User user = findActiveUser(authentication.getName());
        return userMapper.toResponse(user);
    }

    @Transactional
    public UserResponse updateProfile(
            Authentication authentication,
            UpdateProfileRequest request
    ) {
        User user = findActiveUser(authentication.getName());

        if (request.firstName() != null) {
            user.setFirstName(request.firstName().trim());
        }
        if (request.lastName() != null) {
            user.setLastName(request.lastName().trim());
        }
        if (request.email() != null) {
            String normalizedEmail = request.email().trim().toLowerCase();
            if (!normalizedEmail.equalsIgnoreCase(user.getEmail())
                    && userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
                throw new ConflictException("An account with this email already exists");
            }
            user.setEmail(normalizedEmail);
        }
        if (request.phone() != null) {
            user.setPhone(request.phone().trim());
        }
        if (request.district() != null) {
            user.setDistrict(request.district().trim());
        }
        if (request.address() != null) {
            user.setAddress(request.address().trim());
        }
        if (request.avatarUrl() != null) {
            user.setAvatarUrl(request.avatarUrl().trim());
        }

        return userMapper.toResponse(userRepository.save(user));
    }

    private User findActiveUser(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ForbiddenException("Authenticated account no longer exists"));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Your account has been suspended");
        }
        return user;
    }
}
