package lk.agrilink.backend;

import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.repository.FarmRepository;
import lk.agrilink.backend.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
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
class FarmIntegrationTest {
    private static final String FARM_PATH = "/api/farmer/farms";
    private static final String VALID = """
            {"name":"Central Farm","description":"Vegetables","district":"Kandy","city":"Peradeniya",
             "address":"Test Road","landSize":2.5,"landSizeUnit":"Acres"}
            """;

    @Autowired MockMvc mvc;
    @Autowired FarmRepository farms;
    @Autowired UserRepository users;

    @BeforeEach
    void clean() {
        farms.deleteAll();
        users.deleteAll();
    }

    @AfterEach
    void cleanupAfterTest() { clean(); }

    @Test
    void crudIsPersistedAndScopedToAuthenticatedFarmer() throws Exception {
        MockHttpSession farmer = account("farmer@test.lk", "FARMER");
        UUID owner = users.findByEmailIgnoreCase("farmer@test.lk").orElseThrow().getId();
        String base = VALID.strip();
        String spoofed = base.substring(0, base.length() - 1) + ",\"farmerId\":\"" + UUID.randomUUID() + "\",\"farmerName\":\"Forged\"}";
        mvc.perform(get(FARM_PATH).session(farmer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(post(FARM_PATH).session(farmer).with(csrf())
                        .contentType("application/json").content(spoofed))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.farmerId").value(owner.toString()))
                .andExpect(jsonPath("$.data.farmerName").value("Test User"))
                .andExpect(jsonPath("$.data.cropCount").value(0));
        UUID id = farms.findAllByFarmer_IdOrderByCreatedAtDesc(owner).getFirst().getId();
        mvc.perform(get(FARM_PATH + "/" + id).session(farmer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("Central Farm"));
        mvc.perform(patch(FARM_PATH + "/" + id).session(farmer).with(csrf())
                        .contentType("application/json").content("{\"name\":\"Updated Farm\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("Updated Farm"))
                .andExpect(jsonPath("$.data.landSize").value(2.5));
        assertThat(farms.findById(id).orElseThrow().getName()).isEqualTo("Updated Farm");
        mvc.perform(delete(FARM_PATH + "/" + id).session(farmer).with(csrf()))
                .andExpect(status().isOk());
        assertThat(farms.existsById(id)).isFalse();
        mvc.perform(get(FARM_PATH + "/" + id).session(farmer)).andExpect(status().isNotFound());
    }

    @Test
    void otherFarmersAndBuyersCannotReadOrModifyOwnerData() throws Exception {
        MockHttpSession owner = account("owner@test.lk", "FARMER");
        MockHttpSession stranger = account("stranger@test.lk", "FARMER");
        MockHttpSession buyer = account("buyer@test.lk", "BUYER");
        mvc.perform(post(FARM_PATH).session(owner).with(csrf())
                        .contentType("application/json").content(VALID))
                .andExpect(status().isCreated());
        UUID id = farms.findAll().getFirst().getId();
        mvc.perform(get(FARM_PATH)).andExpect(status().isUnauthorized());
        mvc.perform(get(FARM_PATH).session(stranger))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(get(FARM_PATH + "/" + id).session(stranger)).andExpect(status().isNotFound());
        mvc.perform(patch(FARM_PATH + "/" + id).session(stranger).with(csrf())
                        .contentType("application/json").content("{\"name\":\"Unauthorized\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(delete(FARM_PATH + "/" + id).session(stranger).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(get(FARM_PATH).session(buyer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/farms").session(owner)).andExpect(status().isForbidden());
        assertThat(farms.findById(id).orElseThrow().getName()).isEqualTo("Central Farm");
    }

    @Test
    void validatesInputCsrfAndExistingSessionsAfterSuspension() throws Exception {
        MockHttpSession farmer = account("valid@test.lk", "FARMER");
        mvc.perform(post(FARM_PATH).session(farmer).contentType("application/json").content(VALID))
                .andExpect(status().isForbidden());
        mvc.perform(post(FARM_PATH).session(farmer).with(csrf()).contentType("application/json")
                        .content(VALID.replace("2.5", "-1")))
                .andExpect(status().isBadRequest());
        mvc.perform(post(FARM_PATH).session(farmer).with(csrf()).contentType("application/json")
                        .content(VALID.replace("Central Farm", " ")))
                .andExpect(status().isBadRequest());
        mvc.perform(post(FARM_PATH).session(farmer).with(csrf()).contentType("application/json")
                        .content(VALID.replace("\"Acres\"", "\"Invalid\"")))
                .andExpect(status().isBadRequest());
        mvc.perform(post(FARM_PATH).session(farmer).with(csrf()).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(FARM_PATH + "/invalid").session(farmer)).andExpect(status().isBadRequest());
        assertThat(farms.count()).isZero();
        User user = users.findByEmailIgnoreCase("valid@test.lk").orElseThrow();
        user.setStatus(UserStatus.SUSPENDED);
        users.saveAndFlush(user);
        mvc.perform(get(FARM_PATH).session(farmer)).andExpect(status().isUnauthorized());
    }

    @Test
    void adminCanListPersistedFarmsButCannotUseFarmerWriteRoutes() throws Exception {
        MockHttpSession farmer = account("farmer@test.lk", "FARMER");
        account("admin@test.lk", "BUYER");
        User admin = users.findByEmailIgnoreCase("admin@test.lk").orElseThrow();
        admin.setRole(UserRole.ADMIN);
        users.saveAndFlush(admin);
        MockHttpSession adminSession = login("admin@test.lk");
        mvc.perform(post(FARM_PATH).session(farmer).with(csrf())
                        .contentType("application/json").content(VALID))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/admin/farms").session(adminSession))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        mvc.perform(post(FARM_PATH).session(adminSession).with(csrf())
                        .contentType("application/json").content(VALID))
                .andExpect(status().isForbidden());
    }

    private MockHttpSession account(String email, String role) throws Exception {
        mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json")
                .content("""
                        {"firstName":"Test","lastName":"User","email":"%s","phone":"+94 77 123 4567",
                         "role":"%s","password":"password123"}
                        """.formatted(email, role))).andExpect(status().isCreated());
        return login(email);
    }

    private MockHttpSession login(String email) throws Exception {
        return (MockHttpSession) mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json")
                .content("""
                        {"email":"%s","password":"password123"}
                        """.formatted(email))).andExpect(status().isOk()).andReturn().getRequest().getSession(false);
    }
}
