package lk.agrilink.backend;

import lk.agrilink.backend.security.AuthRateLimiter;
import lk.agrilink.backend.validation.PasswordValidator;
import org.junit.jupiter.api.Test;
import java.util.concurrent.atomic.AtomicLong;
import static org.assertj.core.api.Assertions.assertThat;

class AuthRateLimiterTest {
    @Test void windowEnforcesLimitAndRecoversWithoutTrustingSuppliedIdentity(){
        AtomicLong now=new AtomicLong(10_000);
        AuthRateLimiter limiter=new AuthRateLimiter(60,10,now::get);
        assertThat(limiter.acquire("127.0.0.1","login",2).allowed()).isTrue();
        assertThat(limiter.acquire("127.0.0.1","login",2).allowed()).isTrue();
        var blocked=limiter.acquire("127.0.0.1","login",2);
        assertThat(blocked.allowed()).isFalse();
        assertThat(blocked.retryAfterSeconds()).isEqualTo(60);
        assertThat(limiter.acquire("127.0.0.1","register",1).allowed()).isTrue();
        assertThat(limiter.acquire("127.0.0.2","login",2).allowed()).isTrue();
        now.addAndGet(60_000);
        assertThat(limiter.acquire("127.0.0.1","login",2).allowed()).isTrue();
    }
    @Test void limiterMemoryIsBoundedAndExpiredKeysCanBeReused(){
        AtomicLong now=new AtomicLong(0);
        AuthRateLimiter limiter=new AuthRateLimiter(10,1,now::get);
        assertThat(limiter.acquire("a","login",1).allowed()).isTrue();
        assertThat(limiter.acquire("b","login",1).allowed()).isFalse();
        now.set(10_000);
        assertThat(limiter.acquire("b","login",1).allowed()).isTrue();
    }
    @Test void bcryptPasswordValidationCountsUtf8Bytes(){
        PasswordValidator validator=new PasswordValidator();
        assertThat(validator.isValid("valid123",null)).isTrue();
        assertThat(validator.isValid("x".repeat(71)+"1",null)).isTrue();
        assertThat(validator.isValid("a"+"é".repeat(36)+"1",null)).isFalse();
        assertThat(validator.isValid("onlyletters",null)).isFalse();
        assertThat(validator.isValid("short1",null)).isFalse();
    }
}
