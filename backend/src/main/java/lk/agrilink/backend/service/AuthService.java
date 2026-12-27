package lk.agrilink.backend.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lk.agrilink.backend.dto.ChangePasswordRequest;
import lk.agrilink.backend.dto.LoginRequest;
import lk.agrilink.backend.dto.RegisterRequest;
import lk.agrilink.backend.dto.UserResponse;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.exception.ConflictException;
import lk.agrilink.backend.exception.ForbiddenException;
import lk.agrilink.backend.exception.UnauthorizedException;
import lk.agrilink.backend.mapper.UserMapper;
import lk.agrilink.backend.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final UserMapper userMapper;
    private final boolean sessionCookieSecure;
    private final String sessionCookieSameSite;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository,
            UserMapper userMapper,
            @Value("${server.servlet.session.cookie.secure:false}") boolean sessionCookieSecure,
            @Value("${server.servlet.session.cookie.same-site:lax}") String sessionCookieSameSite
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
        this.userMapper = userMapper;
        this.sessionCookieSecure = sessionCookieSecure;
        this.sessionCookieSameSite = sessionCookieSameSite;
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        if (request.role() == UserRole.ADMIN) {
            throw new BadRequestException("Public administrator registration is not allowed");
        }
        if (userRepository.existsByEmailIgnoreCase(request.email().trim())) {
            throw new ConflictException("An account with this email already exists");
        }

        User user = new User();
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setEmail(request.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setPhone(request.phone().trim());
        user.setDistrict("Colombo");
        user.setAddress("Not specified");
        user.setRole(request.role());
        user.setStatus(UserStatus.ACTIVE);

        try {
            return userMapper.toResponse(userRepository.save(user));
        } catch (DataIntegrityViolationException exception) {
            throw new ConflictException("An account with this email already exists");
        }
    }

    @Transactional(readOnly = true)
    public UserResponse login(
            LoginRequest request,
            HttpServletRequest servletRequest,
            HttpServletResponse servletResponse
    ) {
        userRepository.findByEmailIgnoreCase(request.email().trim())
                .filter(user -> user.getStatus() == UserStatus.SUSPENDED)
                .ifPresent(user -> {
                    throw new ForbiddenException("Your account has been suspended");
                });

        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(
                            request.email().trim().toLowerCase(),
                            request.password()
                    )
            );
        } catch (DisabledException exception) {
            throw new ForbiddenException("Your account has been suspended");
        } catch (BadCredentialsException exception) {
            throw new UnauthorizedException("Invalid email or password");
        } catch (Exception exception) {
            throw new UnauthorizedException("Invalid email or password");
        }

        SecurityContextHolderStrategy strategy = SecurityContextHolder.getContextHolderStrategy();
        SecurityContext context = strategy.createEmptyContext();
        context.setAuthentication(authentication);
        strategy.setContext(context);

        servletRequest.getSession(true);
        servletRequest.changeSessionId();
        securityContextRepository.saveContext(context, servletRequest, servletResponse);

        return findActiveUser(authentication.getName());
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(Authentication authentication) {
        return findActiveUser(authentication.getName());
    }

    @Transactional
    public void changePassword(
            Authentication authentication,
            ChangePasswordRequest request
    ) {
        User user = findActiveEntity(authentication.getName());
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BadRequestException("New password must be different from the current password");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
    }

    public void logout(HttpServletRequest request, HttpServletResponse response) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null) {
            SecurityContextHolder.clearContext();
        }
        if (request.getSession(false) != null) {
            request.getSession(false).invalidate();
        }

        ResponseCookie expiredSessionCookie = ResponseCookie.from("AGRILINK_SESSION", "")
                .path("/")
                .httpOnly(true)
                .secure(sessionCookieSecure)
                .sameSite(sessionCookieSameSite)
                .maxAge(Duration.ZERO)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, expiredSessionCookie.toString());
    }

    private UserResponse findActiveUser(String email) {
        return userMapper.toResponse(findActiveEntity(email));
    }

    private User findActiveEntity(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ForbiddenException("Authenticated account no longer exists"));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Your account has been suspended");
        }
        return user;
    }
}
