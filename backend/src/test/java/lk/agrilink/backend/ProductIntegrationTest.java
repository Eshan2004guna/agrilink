package lk.agrilink.backend;

import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.repository.*;
import org.junit.jupiter.api.*;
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
class ProductIntegrationTest {
    private static final String FARMER="/api/farmer/products", PUBLIC="/api/products", ADMIN="/api/admin/products";
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired FarmRepository farms;
    @Autowired CategoryRepository categories;
    @Autowired ProductRepository products;
    @Autowired CropRepository crops;
    @BeforeEach void seed() {
        clean();
        Category c=new Category();
        c.setName("Vegetables"); c.setDescription(""); c.setIconName("Leaf");
        categories.saveAndFlush(c);
    }
    @AfterEach void clean() {
        products.deleteAll(); crops.deleteAll(); farms.deleteAll(); categories.deleteAll(); users.deleteAll();
    }
    @Test void farmerCrudAndPublicFiltersUsePersistedMetadata() throws Exception {
        MockHttpSession farmer=account("product@test.lk","FARMER");
        UUID farm=farm(farmer,"product@test.lk");
        UUID id=create(farmer,farm);
        mvc.perform(get(PUBLIC).param("search","beans").param("category","vegetables").param("district","Kandy")
                .param("minPrice","200").param("maxPrice","300").param("sort","price-low"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
            .andExpect(jsonPath("$.data[0].id").value(id.toString()))
            .andExpect(jsonPath("$.data[0].farmerId").value(users.findByEmailIgnoreCase("product@test.lk").orElseThrow().getId().toString()))
            .andExpect(jsonPath("$.data[0].imageUrls.length()").value(2))
            .andExpect(jsonPath("$.data[0].isFeatured").value(false));
        mvc.perform(get(PUBLIC).param("maxPrice","100")).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(get(PUBLIC).param("minPrice","300").param("maxPrice","100")).andExpect(status().isBadRequest());
        mvc.perform(patch(FARMER+"/"+id).session(farmer).with(csrf()).contentType("application/json")
            .content("{\"availableQuantity\":0,\"status\":\"AVAILABLE\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("OUT_OF_STOCK"));
        mvc.perform(patch(FARMER+"/"+id).session(farmer).with(csrf()).contentType("application/json")
            .content("{\"availableQuantity\":15}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("AVAILABLE"));
        mvc.perform(get(FARMER+"/"+id).session(login("product@test.lk"))).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.availableQuantity").value(15));
        mvc.perform(delete(FARMER+"/"+id).session(farmer).with(csrf())).andExpect(status().isOk());
        assertThat(products.existsById(id)).isFalse();
        mvc.perform(get(PUBLIC+"/"+id)).andExpect(status().isNotFound());
    }
    @Test void ownershipAndValidationRejectForgedFieldsAndBadRequests() throws Exception {
        MockHttpSession farmer=account("owner@test.lk","FARMER"), other=account("otherproduct@test.lk","FARMER"), buyer=account("productbuyer@test.lk","BUYER");
        UUID farm=farm(farmer,"owner@test.lk"), id=create(farmer,farm);
        mvc.perform(get(FARMER)).andExpect(status().isUnauthorized());
        mvc.perform(get(FARMER).session(buyer)).andExpect(status().isForbidden());
        mvc.perform(get(FARMER).session(other)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(get(FARMER+"/"+id).session(other)).andExpect(status().isNotFound());
        mvc.perform(post(FARMER).session(other).with(csrf()).contentType("application/json").content(body(farm))).andExpect(status().isNotFound());
        mvc.perform(delete(FARMER+"/"+id).session(other).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(post(FARMER).session(farmer).contentType("application/json").content(body(farm))).andExpect(status().isForbidden());
        for (String invalid : new String[]{body(farm).replace("250.50","-1"),body(farm).replace("20.5","-1"),body(farm).replace("Vegetables","Missing"),body(farm).replace("https://example.invalid/a.jpg","javascript:alert(1)"),body(farm).replace("\"kg\"","\"invalid\"")})
            mvc.perform(post(FARMER).session(farmer).with(csrf()).contentType("application/json").content(invalid)).andExpect(status().isBadRequest());
        assertThat(products.count()).isEqualTo(1);
    }
    @Test void adminModerationCannotBeBypassedByFarmerAndSuspensionHidesListing() throws Exception {
        MockHttpSession farmer=account("moderated@test.lk","FARMER"), admin=admin("productadmin@test.lk");
        UUID id=create(farmer,farm(farmer,"moderated@test.lk"));
        mvc.perform(get(ADMIN).session(farmer)).andExpect(status().isForbidden());
        mvc.perform(patch(ADMIN+"/"+id).session(admin).with(csrf()).contentType("application/json")
            .content("{\"isFeatured\":true,\"status\":\"ARCHIVED\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.data.moderationHidden").value(true));
        mvc.perform(get(PUBLIC+"/"+id)).andExpect(status().isNotFound());
        mvc.perform(patch(FARMER+"/"+id).session(farmer).with(csrf()).contentType("application/json")
            .content("{\"status\":\"AVAILABLE\",\"moderationHidden\":false,\"isFeatured\":false}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("ARCHIVED")).andExpect(jsonPath("$.data.isFeatured").value(true));
        mvc.perform(patch(ADMIN+"/"+id).session(admin).with(csrf()).contentType("application/json").content("{\"status\":\"AVAILABLE\"}")).andExpect(status().isOk());
        mvc.perform(get(PUBLIC).param("isFeatured","true")).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        User owner=users.findByEmailIgnoreCase("moderated@test.lk").orElseThrow(); owner.setStatus(UserStatus.SUSPENDED); users.saveAndFlush(owner);
        mvc.perform(get(PUBLIC+"/"+id)).andExpect(status().isNotFound());
        mvc.perform(get(ADMIN).session(admin)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        mvc.perform(delete(ADMIN+"/"+id).session(admin).with(csrf())).andExpect(status().isOk());
    }
    @Test void categoryAndFarmReferencesRestrictDeletionAndFollowRename() throws Exception {
        MockHttpSession farmer=account("reference@test.lk","FARMER"), admin=admin("referenceadmin@test.lk");
        UUID farm=farm(farmer,"reference@test.lk"), id=create(farmer,farm);
        UUID category=categories.findByNameKey("vegetables").orElseThrow().getId();
        mvc.perform(get("/api/categories/"+category)).andExpect(status().isOk()).andExpect(jsonPath("$.data.productCount").value(1));
        mvc.perform(delete("/api/admin/categories/"+category).session(admin).with(csrf())).andExpect(status().isConflict());
        mvc.perform(delete("/api/farmer/farms/"+farm).session(farmer).with(csrf())).andExpect(status().isConflict());
        mvc.perform(patch("/api/admin/categories/"+category).session(admin).with(csrf()).contentType("application/json").content("{\"name\":\"Fresh Vegetables\"}")).andExpect(status().isOk());
        mvc.perform(patch("/api/farmer/farms/"+farm).session(farmer).with(csrf()).contentType("application/json").content("{\"name\":\"New Farm\"}")).andExpect(status().isOk());
        mvc.perform(get(PUBLIC+"/"+id)).andExpect(status().isOk()).andExpect(jsonPath("$.data.category").value("Fresh Vegetables")).andExpect(jsonPath("$.data.farmName").value("New Farm"));
        mvc.perform(delete(FARMER+"/"+id).session(farmer).with(csrf())).andExpect(status().isOk());
        mvc.perform(delete("/api/farmer/farms/"+farm).session(farmer).with(csrf())).andExpect(status().isOk());
        mvc.perform(delete("/api/admin/categories/"+category).session(admin).with(csrf())).andExpect(status().isOk());
    }
    private UUID create(MockHttpSession s,UUID farm) throws Exception {
        mvc.perform(post(FARMER).session(s).with(csrf()).contentType("application/json").content(body(farm)))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.data.farmName").value("Product Farm"));
        return products.findAll().getFirst().getId();
    }
    private String body(UUID farm) {
        return """
            {"farmId":"%s","name":"Organic Beans","description":"New listing","category":"Vegetables",
            "price":250.50,"availableQuantity":20.5,"unit":"kg","imageUrls":["https://example.invalid/a.jpg","https://example.invalid/b.jpg"],
            "farmerId":"forged","farmerName":"Forged","isFeatured":true}
            """.formatted(farm);
    }
    private UUID farm(MockHttpSession s,String email) throws Exception {
        mvc.perform(post("/api/farmer/farms").session(s).with(csrf()).contentType("application/json").content("""
            {"name":"Product Farm","district":"Kandy","city":"Kandy","address":"Street","landSize":1,"landSizeUnit":"Acres"}
            """)).andExpect(status().isCreated());
        return farms.findAllByFarmer_IdOrderByCreatedAtDesc(users.findByEmailIgnoreCase(email).orElseThrow().getId()).getFirst().getId();
    }
    private MockHttpSession account(String email,String role) throws Exception {
        mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json").content("""
            {"firstName":"Product","lastName":"Tester","email":"%s","phone":"+94 77 123 4567","role":"%s","password":"password123"}
            """.formatted(email,role))).andExpect(status().isCreated());
        return login(email);
    }
    private MockHttpSession login(String email) throws Exception {
        return (MockHttpSession)mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json").content("""
            {"email":"%s","password":"password123"}
            """.formatted(email))).andExpect(status().isOk()).andReturn().getRequest().getSession(false);
    }
    private MockHttpSession admin(String email) throws Exception {
        account(email,"BUYER");
        User user=users.findByEmailIgnoreCase(email).orElseThrow(); user.setRole(UserRole.ADMIN); users.saveAndFlush(user);
        return login(email);
    }
}
