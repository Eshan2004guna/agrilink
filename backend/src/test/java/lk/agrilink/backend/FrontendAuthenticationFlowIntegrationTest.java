package lk.agrilink.backend;

import jakarta.servlet.http.Cookie;
import lk.agrilink.backend.configuration.SecurityConfig;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(SecurityConfig.class)
class FrontendAuthenticationFlowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void clearUsers() {
        userRepository.deleteAll();
    }

    @Test
    void rawAxiosCsrfHeaderAndMaskedTokenFlowPersistSession() throws Exception {
        MvcResult csrfResult = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode csrfJson = objectMapper.readTree(csrfResult.getResponse().getContentAsString());
        String maskedCsrfToken = csrfJson.get("data").get("token").asText();
        Cookie csrfCookie = csrfResult.getResponse().getCookie("XSRF-TOKEN");
        assertThat(csrfCookie).isNotNull();

        mockMvc.perform(post("/api/auth/register")
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .cookie(csrfCookie)
                        .contentType("application/json")
                        .content(registerJson("frontend@agrilink.lk", "FARMER")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.role").value("FARMER"));

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .header("X-XSRF-TOKEN", maskedCsrfToken)
                        .cookie(csrfCookie)
                        .contentType("application/json")
                        .content(loginJson("frontend@agrilink.lk", "password123")))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertThat(session).isNotNull();

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("frontend@agrilink.lk"));

        mockMvc.perform(post("/api/auth/logout")
                        .header("X-XSRF-TOKEN", maskedCsrfToken)
                        .cookie(csrfCookie)
                        .session(session))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unauthenticatedLogoutReturnsSuccessAndDoesNotCreateSession() throws Exception {
        MvcResult csrfResult = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode csrfJson = objectMapper.readTree(csrfResult.getResponse().getContentAsString());
        String maskedCsrfToken = csrfJson.get("data").get("token").asText();
        Cookie csrfCookie = csrfResult.getResponse().getCookie("XSRF-TOKEN");
        assertThat(csrfCookie).isNotNull();

        MvcResult logoutResult = mockMvc.perform(post("/api/auth/logout")
                        .header("X-XSRF-TOKEN", maskedCsrfToken)
                        .cookie(csrfCookie))
                .andExpect(status().isOk())
                .andReturn();

        assertThat(logoutResult.getResponse().getHeader("Set-Cookie"))
                .contains("AGRILINK_SESSION=", "Max-Age=0", "HttpOnly", "SameSite=lax");
        assertThat(logoutResult.getRequest().getSession(false)).isNull();
    }

    @Test
    void logoutInvalidatesSessionForFarmerBuyerAndAdmin() throws Exception {
        createAdmin();
        MvcResult csrfResult = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode csrfJson = objectMapper.readTree(csrfResult.getResponse().getContentAsString());
        String maskedCsrfToken = csrfJson.get("data").get("token").asText();
        Cookie csrfCookie = csrfResult.getResponse().getCookie("XSRF-TOKEN");
        assertThat(csrfCookie).isNotNull();

        for (String role : new String[]{"FARMER", "BUYER", "ADMIN"}) {
            String email = role.toLowerCase() + "@agrilink.lk";
            if (!role.equals("ADMIN")) {
                mockMvc.perform(post("/api/auth/register")
                                .header("X-XSRF-TOKEN", csrfCookie.getValue())
                                .cookie(csrfCookie)
                                .contentType("application/json")
                                .content(registerJson(email, role)))
                        .andExpect(status().isCreated());
            }

            MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                            .header("X-XSRF-TOKEN", maskedCsrfToken)
                            .cookie(csrfCookie)
                            .contentType("application/json")
                            .content(loginJson(email, "password123")))
                    .andExpect(status().isOk())
                    .andReturn();

            MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
            assertThat(session).isNotNull();

            mockMvc.perform(get("/api/auth/me").session(session))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.role").value(role));

            mockMvc.perform(post("/api/auth/logout")
                            .header("X-XSRF-TOKEN", maskedCsrfToken)
                            .cookie(csrfCookie)
                            .session(session))
                    .andExpect(status().isOk());

            mockMvc.perform(get("/api/auth/me").session(session))
                    .andExpect(status().isUnauthorized());
        }
    }

    private void createAdmin() {
        User user = new User();
        user.setFirstName("Admin");
        user.setLastName("User");
        user.setEmail("admin@agrilink.lk");
        user.setPasswordHash(passwordEncoder.encode("password123"));
        user.setPhone("+94 77 123 4567");
        user.setDistrict("Colombo");
        user.setAddress("Not specified");
        user.setRole(UserRole.ADMIN);
        user.setStatus(UserStatus.ACTIVE);
        userRepository.save(user);
    }

    private String registerJson(String email, String role) {
        return """
                {
                  "firstName": "Frontend",
                  "lastName": "User",
                  "email": "%s",
                  "phone": "+94 77 123 4567",
                  "role": "%s",
                  "password": "password123"
                }
                """.formatted(email, role);
    }

    private String loginJson(String email, String password) {
        return """
                {
                  "email": "%s",
                  "password": "%s"
                }
                """.formatted(email, password);
    }
}
