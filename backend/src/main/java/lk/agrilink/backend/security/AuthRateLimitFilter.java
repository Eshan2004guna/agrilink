package lk.agrilink.backend.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;

public final class AuthRateLimitFilter extends OncePerRequestFilter {
    private final AuthRateLimiter limiter;
    private final SecurityProblemHandler problems;
    private final int loginLimit;
    private final int registrationLimit;
    private final int passwordLimit;

    public AuthRateLimitFilter(AuthRateLimiter limiter, SecurityProblemHandler problems,
                              int loginLimit, int registrationLimit, int passwordLimit) {
        if(loginLimit < 1 || registrationLimit < 1 || passwordLimit < 1)
            throw new IllegalArgumentException("Authentication rate limits must be positive");
        this.limiter=limiter; this.problems=problems;
        this.loginLimit=loginLimit; this.registrationLimit=registrationLimit; this.passwordLimit=passwordLimit;
    }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path=request.getRequestURI().substring(request.getContextPath().length());
        int limit = switch(path) {
            case "/api/auth/login" -> loginLimit;
            case "/api/auth/register" -> registrationLimit;
            case "/api/auth/change-password" -> passwordLimit;
            default -> 0;
        };
        if("POST".equals(request.getMethod()) && limit > 0) {
            var decision=limiter.acquire(request.getRemoteAddr(),path,limit);
            if(!decision.allowed()) {
                problems.tooManyRequests(request,response,decision.retryAfterSeconds());
                return;
            }
        }
        chain.doFilter(request,response);
    }
}
