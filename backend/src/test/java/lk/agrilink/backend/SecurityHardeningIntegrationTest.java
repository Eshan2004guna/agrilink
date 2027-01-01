package lk.agrilink.backend;

import lk.agrilink.backend.repository.UserRepository;
import lk.agrilink.backend.security.UserPrincipal;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityHardeningIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    String email;
    @AfterEach void cleanup(){
        if(email!=null) users.findByEmailIgnoreCase(email).ifPresent(users::delete);
    }

    @Test void registrationHasNoAuthenticatedSessionAndLoginStoresNoPasswordHash() throws Exception {
        email="hardening-"+UUID.randomUUID()+"@example.invalid";
        var registration=mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json")
            .content(registration(email,"valid123"))).andExpect(status().isCreated()).andReturn();
        MockHttpSession registrationSession=(MockHttpSession) registration.getRequest().getSession(false);
        if(registrationSession!=null)
            mvc.perform(get("/api/auth/me").session(registrationSession)).andExpect(status().isUnauthorized());
        else
            mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        var login=mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json")
            .content("{\"email\":\""+email+"\",\"password\":\"valid123\"}")).andExpect(status().isOk()).andReturn();
        MockHttpSession session=(MockHttpSession)login.getRequest().getSession(false);
        SecurityContext context=(SecurityContext)session.getAttribute("SPRING_SECURITY_CONTEXT");
        assertThat(context).isNotNull();
        assertThat(context.getAuthentication().getCredentials()).isNull();
        UserPrincipal principal=(UserPrincipal)context.getAuthentication().getPrincipal();
        assertThat(principal.getPassword()).isNull();
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk());
        mvc.perform(patch("/api/users/me").session(session).with(csrf()).contentType("application/json")
            .content("{\"email\":\"changed@example.invalid\"}")).andExpect(status().isBadRequest());
        assertThat(users.findByEmailIgnoreCase(email)).isPresent();
        mvc.perform(patch("/api/users/me").session(session).with(csrf()).contentType("text/plain")
            .content("invalid")).andExpect(status().isUnsupportedMediaType());
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk());
    }
    @Test void overlongUnicodePasswordsAreRejectedAtValidation() throws Exception {
        email="unicode-"+UUID.randomUUID()+"@example.invalid";
        mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json")
            .content(registration(email,"a"+"é".repeat(36)+"1"))).andExpect(status().isBadRequest());
        assertThat(users.findByEmailIgnoreCase(email)).isEmpty();
    }
    @Test void corsUsesExplicitAllowedOriginAndRejectsUnapprovedOrigin() throws Exception {
        mvc.perform(options("/api/auth/login").header("Origin","http://localhost:5173")
            .header("Access-Control-Request-Method","POST").header("Access-Control-Request-Headers","content-type,x-xsrf-token"))
            .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin","http://localhost:5173"))
            .andExpect(header().string("Access-Control-Allow-Credentials","true"));
        mvc.perform(options("/api/auth/login").header("Origin","https://unapproved.example.invalid")
            .header("Access-Control-Request-Method","POST")).andExpect(status().isForbidden())
            .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }
    private String registration(String email,String password){
        return "{\"firstName\":\"Security\",\"lastName\":\"Smoke\",\"email\":\""+email+"\",\"password\":\""+password+"\",\"phone\":\"+94771234567\",\"role\":\"BUYER\"}";
    }
}
