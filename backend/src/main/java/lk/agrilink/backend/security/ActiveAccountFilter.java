package lk.agrilink.backend.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.*;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.repository.UserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;

// Explicitly registered in the security chain (not a servlet-container filter bean).
public class ActiveAccountFilter extends OncePerRequestFilter {
    private final UserRepository users;
    public ActiveAccountFilter(UserRepository users) {this.users=users;}

    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain)
            throws ServletException, IOException {
        Authentication auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth!=null && auth.getPrincipal() instanceof UserPrincipal p &&
            users.findById(p.id()).filter(u->u.getStatus()==UserStatus.ACTIVE
                && u.getRole()==p.role() && u.getSessionRevision()==p.sessionRevision()
                && u.getEmail().equalsIgnoreCase(p.email())).isEmpty()){
            // Continue anonymously so public endpoints stay public; protected routes return 401.
            SecurityContextHolder.clearContext();
            HttpSession session=request.getSession(false);
            if(session!=null) session.invalidate();
        }
        chain.doFilter(request,response);
    }
}
