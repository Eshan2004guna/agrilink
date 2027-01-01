package lk.agrilink.backend;

import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthenticationIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void clearUsers() {
        userRepository.deleteAll();
    }

    @Test
    void healthChecksDatabase() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UP"))
                .andExpect(jsonPath("$.data.database").value("UP"));
    }

    @Test
    void registrationRequiresCsrfAndHashesPassword() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType("application/json")
                        .content(registerJson("farmer@agrilink.lk")))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType("application/json")
                        .content(registerJson("farmer@agrilink.lk")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.email").value("farmer@agrilink.lk"))
                .andExpect(jsonPath("$.data.role").value("FARMER"));

        User user = userRepository.findByEmailIgnoreCase("farmer@agrilink.lk").orElseThrow();
        assertThat(user.getPasswordHash()).isNotEqualTo("password123");
        assertThat(passwordEncoder.matches("password123", user.getPasswordHash())).isTrue();
    }

    @Test
    void rejectsDuplicateEmailAndPublicAdminRegistration() throws Exception {
        register("farmer@agrilink.lk");

        mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType("application/json")
                        .content(registerJson("FARMER@AGRILINK.LK")))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType("application/json")
                        .content(registerJson("admin@agrilink.lk", "ADMIN")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void loginCreatesSessionAndRestoresCurrentUser() throws Exception {
        register("buyer@agrilink.lk", "BUYER");

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType("application/json")
                        .content(loginJson("buyer@agrilink.lk", "password123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("buyer@agrilink.lk"))
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertThat(session).isNotNull();

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("buyer@agrilink.lk"));

        mockMvc.perform(get("/api/users/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("BUYER"));
    }

    @Test
    void rejectsIncorrectPasswordAndUnauthenticatedRequests() throws Exception {
        register("buyer@agrilink.lk");

        mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType("application/json")
                        .content(loginJson("buyer@agrilink.lk", "wrongpass123")))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void suspendedAccountCannotLogin() throws Exception {
        register("farmer@agrilink.lk");
        User user = userRepository.findByEmailIgnoreCase("farmer@agrilink.lk").orElseThrow();
        user.setStatus(UserStatus.SUSPENDED);
        userRepository.save(user);

        mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType("application/json")
                        .content(loginJson("farmer@agrilink.lk", "password123")))
                .andExpect(status().isForbidden());
    }

    @Test
    void changesPasswordAndUpdatesProfile() throws Exception {
        register("buyer@agrilink.lk");
        MockHttpSession session = login("buyer@agrilink.lk", "password123");
        MockHttpSession otherSession = login("buyer@agrilink.lk", "password123");

        mockMvc.perform(post("/api/auth/change-password")
                        .with(csrf())
                        .session(session)
                        .contentType("application/json")
                        .content("""
                                {
                                  "currentPassword": "password123",
                                  "newPassword": "newpassword123"
                                }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/auth/me").session(session)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").session(otherSession)).andExpect(status().isUnauthorized());
        session = login("buyer@agrilink.lk", "newpassword123");

        mockMvc.perform(patch("/api/users/me")
                        .with(csrf())
                        .session(session)
                        .contentType("application/json")
                        .content("""
                                {
                                  "firstName": "Updated",
                                  "district": "Kandy",
                                  "address": "New address"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.firstName").value("Updated"))
                .andExpect(jsonPath("$.data.district").value("Kandy"));

        mockMvc.perform(post("/api/auth/logout")
                        .with(csrf())
                        .session(session))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType("application/json")
                        .content(loginJson("buyer@agrilink.lk", "password123")))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType("application/json")
                        .content(loginJson("buyer@agrilink.lk", "newpassword123")))
                .andExpect(status().isOk());
    }

    private void register(String email) throws Exception {
        register(email, "FARMER");
    }

    private void register(String email, String role) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType("application/json")
                        .content(registerJson(email, role)))
                .andExpect(status().isCreated());
    }

    private MockHttpSession login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType("application/json")
                        .content(loginJson(email, password)))
                .andExpect(status().isOk())
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private String registerJson(String email) {
        return registerJson(email, "FARMER");
    }

    private String registerJson(String email, String role) {
        return """
                {
                  "firstName": "Test",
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
