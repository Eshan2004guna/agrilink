package lk.agrilink.backend;

import lk.agrilink.backend.entity.CropStatus;
import lk.agrilink.backend.entity.Category;
import lk.agrilink.backend.repository.CategoryRepository;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.repository.CropRepository;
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
class CropIntegrationTest {
    private static final String PATH = "/api/farmer/crops";
    private static final String FARMS = "/api/farmer/farms";
    @Autowired MockMvc mvc;
    @Autowired CropRepository crops;
    @Autowired FarmRepository farms;
    @Autowired UserRepository users;

    @Autowired CategoryRepository categories;

    @BeforeEach
    void setup() {
        clean();
        Category category = new Category();
        category.setName("Vegetables");
        category.setDescription("");
        category.setIconName("Leaf");
        categories.saveAndFlush(category);
    }

    void clean() {
        crops.deleteAll();
        categories.deleteAll();
        farms.deleteAll();
        users.deleteAll();
    }

    @AfterEach
    void cleanup() { clean(); }

    @Test
    void cropCrudAndFarmCountsReflectPersistedRows() throws Exception {
        MockHttpSession owner = account("cropowner@test.lk", "FARMER");
        UUID farmId = createFarm(owner, "cropowner@test.lk", "Original Farm");
        UUID ownerId = users.findByEmailIgnoreCase("cropowner@test.lk").orElseThrow().getId();
        String body = cropJson(farmId);
        body = body.strip().substring(0, body.strip().length() - 1) + ",\"farmerId\":\"" + UUID.randomUUID() + "\",\"farmName\":\"Forged\"}";
        mvc.perform(post(PATH).session(owner).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.data.farmerId").value(ownerId.toString()))
                .andExpect(jsonPath("$.data.farmName").value("Original Farm"));
        UUID cropId = crops.findAll().getFirst().getId();
        mvc.perform(get(PATH + "/" + cropId).session(owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.cropName").value("Beans"));
        mvc.perform(get(PATH).param("farmId", farmId.toString()).session(owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        mvc.perform(get(FARMS).session(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].cropCount").value(1));
        mvc.perform(patch(PATH + "/" + cropId).session(owner).with(csrf()).contentType("application/json")
                        .content("{\"status\":\"GROWING\",\"quantity\":50}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("GROWING"));
        assertThat(crops.findById(cropId).orElseThrow().getStatus()).isEqualTo(CropStatus.GROWING);
        mvc.perform(patch(FARMS + "/" + farmId).session(owner).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"Renamed Farm\"}")).andExpect(status().isOk());
        mvc.perform(get(PATH + "/" + cropId).session(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.farmName").value("Renamed Farm"));
        mvc.perform(delete(PATH + "/" + cropId).session(owner).with(csrf())).andExpect(status().isOk());
        assertThat(crops.existsById(cropId)).isFalse();
        mvc.perform(get(FARMS + "/" + farmId).session(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cropCount").value(0));
    }

    @Test
    void ownerScopePreventsCrossFarmerAccessAndReassignment() throws Exception {
        MockHttpSession owner = account("first@test.lk", "FARMER");
        MockHttpSession other = account("other@test.lk", "FARMER");
        MockHttpSession buyer = account("buyer@test.lk", "BUYER");
        UUID farm = createFarm(owner, "first@test.lk", "Owner Farm");
        UUID otherFarm = createFarm(other, "other@test.lk", "Other Farm");
        mvc.perform(post(PATH).session(owner).with(csrf()).contentType("application/json").content(cropJson(farm)))
                .andExpect(status().isCreated());
        UUID cropId = crops.findAll().getFirst().getId();
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(get(PATH).session(buyer)).andExpect(status().isForbidden());
        mvc.perform(get(PATH).param("farmId", farm.toString()).session(other))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(get(PATH + "/" + cropId).session(other)).andExpect(status().isNotFound());
        mvc.perform(post(PATH).session(other).with(csrf()).contentType("application/json").content(cropJson(farm)))
                .andExpect(status().isNotFound());
        mvc.perform(patch(PATH + "/" + cropId).session(other).with(csrf()).contentType("application/json")
                        .content("{\"status\":\"HARVESTED\"}")).andExpect(status().isNotFound());
        mvc.perform(delete(PATH + "/" + cropId).session(other).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(patch(PATH + "/" + cropId).session(owner).with(csrf()).contentType("application/json")
                        .content("{\"farmId\":\"" + otherFarm + "\"}")).andExpect(status().isNotFound());
        UUID currentOwner = users.findByEmailIgnoreCase("first@test.lk").orElseThrow().getId();
        assertThat(crops.findByIdAndFarm_Farmer_Id(cropId, currentOwner)).isPresent();
    }

    @Test
    void rejectsInvalidDatesQuantityStatusAndMissingCsrf() throws Exception {
        MockHttpSession owner = account("validate@test.lk", "FARMER");
        UUID farm = createFarm(owner, "validate@test.lk", "Validate Farm");
        String valid = cropJson(farm);
        mvc.perform(post(PATH).session(owner).contentType("application/json").content(valid))
                .andExpect(status().isForbidden());
        for (String invalid : new String[]{valid.replace("2027-02-01", "2025-01-01"), valid.replace("20.5", "0"),
                valid.replace("\"kg\"", "\"invalid\""), valid.replace("\"PLANTED\"", "\"BAD\""), "{}"}) {
            mvc.perform(post(PATH).session(owner).with(csrf()).contentType("application/json").content(invalid))
                    .andExpect(status().isBadRequest());
        }
        assertThat(crops.count()).isZero();
        mvc.perform(get(PATH).param("farmId", "invalid").session(owner)).andExpect(status().isBadRequest());
    }

    @Test
    void farmDeletionCascadesAndAdminCountsAreDatabaseBacked() throws Exception {
        MockHttpSession owner = account("cascade@test.lk", "FARMER");
        UUID farm = createFarm(owner, "cascade@test.lk", "Cascade Farm");
        mvc.perform(post(PATH).session(owner).with(csrf()).contentType("application/json").content(cropJson(farm)))
                .andExpect(status().isCreated());
        account("cropadmin@test.lk", "BUYER");
        User admin = users.findByEmailIgnoreCase("cropadmin@test.lk").orElseThrow();
        admin.setRole(UserRole.ADMIN);
        users.saveAndFlush(admin);
        MockHttpSession adminSession = login("cropadmin@test.lk");
        mvc.perform(get("/api/admin/farms").session(adminSession)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].cropCount").value(1));
        mvc.perform(delete(FARMS + "/" + farm).session(owner).with(csrf())).andExpect(status().isOk());
        assertThat(crops.countByFarm_Id(farm)).isZero();
        assertThat(farms.existsById(farm)).isFalse();
        mvc.perform(get(PATH).param("farmId", farm.toString()).session(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void publicCatalogAndAdministratorCategoryCrud() throws Exception {
        mvc.perform(get("/api/categories")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].name").value("Vegetables"))
                .andExpect(jsonPath("$.data[0].cropCount").doesNotExist());
        MockHttpSession admin = adminAccount("categoryadmin@test.lk");
        String path = "/api/admin/categories";
        mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"  Test Herbs  \",\"description\":\"Test\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.data.name").value("Test Herbs"))
                .andExpect(jsonPath("$.data.cropCount").value(0));
        UUID id = categories.findByNameKey("test herbs").orElseThrow().getId();
        mvc.perform(get("/api/categories/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Test Herbs"));
        mvc.perform(get(path).session(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));
        mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"TEST HERBS\"}")).andExpect(status().isConflict());
        mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"  \"}")).andExpect(status().isBadRequest());
        mvc.perform(patch(path + "/" + id).session(admin).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"Renamed Herbs\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("Renamed Herbs"));
        mvc.perform(delete(path + "/" + id).session(admin).with(csrf())).andExpect(status().isOk());
        mvc.perform(get("/api/categories/" + id)).andExpect(status().isNotFound());
    }

    @Test
    void categoryMutationsRequireAdminAndCsrf() throws Exception {
        String path = "/api/admin/categories";
        MockHttpSession farmer = account("categoryfarmer@test.lk", "FARMER");
        MockHttpSession buyer = account("categorybuyer@test.lk", "BUYER");
        MockHttpSession admin = adminAccount("categoryauthadmin@test.lk");
        UUID id = categories.findByNameKey("vegetables").orElseThrow().getId();
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).session(farmer)).andExpect(status().isForbidden());
        mvc.perform(post(path).session(buyer).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"Forbidden\"}")).andExpect(status().isForbidden());
        mvc.perform(delete(path + "/" + id).session(farmer).with(csrf())).andExpect(status().isForbidden());
        mvc.perform(post(path).session(admin).contentType("application/json")
                        .content("{\"name\":\"Missing csrf\"}")).andExpect(status().isForbidden());
        assertThat(categories.count()).isEqualTo(1);
    }

    @Test
    void categoryRenamePreservesCropRelationAndDeleteRequiresNoCrops() throws Exception {
        MockHttpSession farmer = account("categorycrop@test.lk", "FARMER");
        MockHttpSession admin = adminAccount("categoryintegrityadmin@test.lk");
        UUID farm = createFarm(farmer, "categorycrop@test.lk", "Category Farm");
        UUID category = categories.findByNameKey("vegetables").orElseThrow().getId();
        String path = "/api/admin/categories/" + category;
        mvc.perform(post(PATH).session(farmer).with(csrf()).contentType("application/json")
                        .content(cropJson(farm).replace("Vegetables", "Unknown"))).andExpect(status().isBadRequest());
        mvc.perform(post(PATH).session(farmer).with(csrf()).contentType("application/json")
                        .content(cropJson(farm))).andExpect(status().isCreated());
        UUID crop = crops.findAll().getFirst().getId();
        mvc.perform(delete(path).session(admin).with(csrf())).andExpect(status().isConflict());
        mvc.perform(patch(path).session(admin).with(csrf()).contentType("application/json")
                        .content("{\"name\":\"Fresh Vegetables\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.cropCount").value(1));
        mvc.perform(get(PATH + "/" + crop).session(farmer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.category").value("Fresh Vegetables"));
        assertThat(crops.countByCategory_Id(category)).isEqualTo(1);
        mvc.perform(delete(FARMS + "/" + farm).session(farmer).with(csrf())).andExpect(status().isOk());
        assertThat(crops.countByCategory_Id(category)).isZero();
        mvc.perform(delete(path).session(admin).with(csrf())).andExpect(status().isOk());
    }

    private MockHttpSession adminAccount(String email) throws Exception {
        account(email, "BUYER");
        User admin = users.findByEmailIgnoreCase(email).orElseThrow();
        admin.setRole(UserRole.ADMIN);
        users.saveAndFlush(admin);
        return login(email);
    }

    private UUID createFarm(MockHttpSession session, String email, String name) throws Exception {
        mvc.perform(post(FARMS).session(session).with(csrf()).contentType("application/json").content("""
                {"name":"%s","district":"Kandy","city":"Kandy","address":"Test Street","landSize":1,"landSizeUnit":"Acres"}
                """.formatted(name))).andExpect(status().isCreated());
        UUID owner = users.findByEmailIgnoreCase(email).orElseThrow().getId();
        return farms.findAllByFarmer_IdOrderByCreatedAtDesc(owner).getFirst().getId();
    }

    private String cropJson(UUID farmId) {
        return """
                {"farmId":"%s","cropName":"Beans","category":"Vegetables","plantingDate":"2026-12-30",
                 "expectedHarvestDate":"2027-02-01","quantity":20.5,"unit":"kg","status":"PLANTED","notes":"Test"}
                """.formatted(farmId);
    }

    private MockHttpSession account(String email, String role) throws Exception {
        mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json").content("""
                {"firstName":"Test","lastName":"User","email":"%s","phone":"+94 77 123 4567","role":"%s","password":"password123"}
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
