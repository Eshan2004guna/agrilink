package lk.agrilink.backend;

import lk.agrilink.backend.security.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.ObjectMapper;
import org.springframework.mock.web.*;
import java.util.concurrent.atomic.AtomicLong;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthRateLimitFilterTest {
    @Autowired ObjectMapper objectMapper;
    @Test void rateLimitedRequestsReturn429AndCannotSpoofForwardedAddress() throws Exception {
        AtomicLong now=new AtomicLong(0);
        var filter=new AuthRateLimitFilter(new AuthRateLimiter(60,10,now::get),new SecurityProblemHandler(objectMapper),1,1,1);
        var first=new MockHttpServletRequest("POST","/api/auth/login");
        first.setRemoteAddr("127.0.0.1");
        var response=new MockHttpServletResponse();
        var chain=new MockFilterChain();
        filter.doFilter(first,response,chain);
        assertThat(chain.getRequest()).isNotNull();
        var second=new MockHttpServletRequest("POST","/api/auth/login");
        second.setRemoteAddr("127.0.0.1");
        second.addHeader("X-Forwarded-For","192.0.2.123");
        var blocked=new MockHttpServletResponse();
        var blockedChain=new MockFilterChain();
        filter.doFilter(second,blocked,blockedChain);
        assertThat(blocked.getStatus()).isEqualTo(429);
        assertThat(blocked.getHeader("Retry-After")).isEqualTo("60");
        assertThat(blockedChain.getRequest()).isNull();
    }
}
