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
class AdminAuditIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired AdminAuditRepository audits;
    @Autowired CategoryRepository categories;
    private String farmerEmail, adminEmail;
    private UUID farmerId, adminId;
    private MockHttpSession farmer, admin;

    @BeforeEach void setup() throws Exception {
        farmerEmail="admin-audit-farmer-"+UUID.randomUUID()+"@test.lk";
        adminEmail="admin-audit-admin-"+UUID.randomUUID()+"@test.lk";
        register(farmerEmail,"FARMER");
        register(adminEmail,"BUYER");
        User a=users.findByEmailIgnoreCase(adminEmail).orElseThrow();
        a.setRole(UserRole.ADMIN); users.saveAndFlush(a);
        farmerId=users.findByEmailIgnoreCase(farmerEmail).orElseThrow().getId();
        adminId=a.getId();
        farmer=login(farmerEmail); admin=login(adminEmail);
    }
    @AfterEach void clean() {
        if(adminId!=null) audits.findAll().stream().filter(a->a.getActorId().equals(adminId)).forEach(audits::delete);
        if(farmerId!=null) users.deleteById(farmerId);
        if(adminId!=null) users.deleteById(adminId);
    }
    @Test void listAndAuditAreAdminOnlyAndNeverExposeCredentials() throws Exception {
        mvc.perform(get("/api/admin/users")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/users").session(farmer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/activity-logs").session(farmer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users").session(admin)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data[0].passwordHash").doesNotExist())
            .andExpect(jsonPath("$.data[0].password").doesNotExist());
        mvc.perform(get("/api/admin/activity-logs").session(admin)).andExpect(status().isOk());
    }

    @Test void suspensionRevokesBothExistingSessionsIncludingAfterReactivation() throws Exception {
        MockHttpSession second=login(farmerEmail);
        change(admin,farmerId,"{\"status\":\"SUSPENDED\",\"role\":\"ADMIN\",\"actorId\":\"forged\"}",200);
        assertThat(users.findById(farmerId).orElseThrow().getRole()).isEqualTo(UserRole.FARMER);
        assertThat(users.findById(farmerId).orElseThrow().getSessionRevision()).isOne();
        mvc.perform(get("/api/auth/me").session(farmer)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json").content(loginBody(farmerEmail)))
            .andExpect(status().isForbidden());
        change(admin,farmerId,"{\"status\":\"ACTIVE\"}",200);
        mvc.perform(get("/api/auth/me").session(second)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").session(login(farmerEmail))).andExpect(status().isOk());
        assertThat(users.findById(farmerId).orElseThrow().getSessionRevision()).isEqualTo(2);
        assertThat(events()).hasSize(2).allMatch(e->e.getTargetId().equals(farmerId) && e.getActorRole()==UserRole.ADMIN);
    }

    @Test void deniedAndIdempotentMutationsCannotFabricateAuditEvents() throws Exception {
        change(farmer,farmerId,"{\"status\":\"SUSPENDED\"}",403);
        change(admin,adminId,"{\"status\":\"SUSPENDED\"}",403);
        change(admin,UUID.randomUUID(),"{\"status\":\"SUSPENDED\"}",404);
        change(admin,farmerId,"{}",400);
        mvc.perform(patch("/api/admin/users/"+farmerId+"/status").session(admin).contentType("application/json").content("{\"status\":\"SUSPENDED\"}")).andExpect(status().isForbidden());
        change(admin,farmerId,"{\"status\":\"ACTIVE\"}",200);
        assertThat(events()).isEmpty();
        change(admin,farmerId,"{\"status\":\"SUSPENDED\"}",200);
        change(admin,farmerId,"{\"status\":\"SUSPENDED\"}",200);
        assertThat(events()).hasSize(1);
    }

    @Test void categoryMutationAndAuditPersistAfterDeletion() throws Exception {
        String name="Audit "+UUID.randomUUID();
        String body="{\"name\":\""+name+"\",\"description\":\"Test\"}";
        try {
            mvc.perform(post("/api/admin/categories").session(admin).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isCreated());
            UUID id=categories.findByNameKey(Category.key(name)).orElseThrow().getId();
            mvc.perform(post("/api/admin/categories").session(admin).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isConflict());
            mvc.perform(patch("/api/admin/categories/"+id).session(admin).with(csrf()).contentType("application/json")
                .content("{\"name\":\""+name+" updated\"}")).andExpect(status().isOk());
            mvc.perform(delete("/api/admin/categories/"+id).session(admin).with(csrf())).andExpect(status().isOk());
            assertThat(categories.findById(id)).isEmpty();
            assertThat(events()).hasSize(3).allMatch(e->e.getCategory().equals("CATEGORY") && e.getTargetId().equals(id));
            mvc.perform(get("/api/admin/activity-logs").session(login(adminEmail))).andExpect(status().isOk());
        } finally {
            categories.findByNameKey(Category.key(name)).ifPresent(categories::delete);
            categories.findByNameKey(Category.key(name+" updated")).ifPresent(categories::delete);
        }
    }
    private java.util.List<AdminAuditEvent> events(){
        return audits.findAll().stream().filter(e->e.getActorId().equals(adminId)).toList();
    }
    private void change(MockHttpSession session,UUID id,String body,int expected)throws Exception{
        mvc.perform(patch("/api/admin/users/"+id+"/status").session(session).with(csrf()).contentType("application/json").content(body))
            .andExpect(status().is(expected));
    }
    private String loginBody(String email){return "{\"email\":\""+email+"\",\"password\":\"password123\"}";}
    private MockHttpSession login(String email)throws Exception{
        return (MockHttpSession)mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json").content(loginBody(email)))
            .andExpect(status().isOk()).andReturn().getRequest().getSession(false);
    }
    private void register(String email,String role)throws Exception{
        mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json")
            .content("{\"firstName\":\"Smoke\",\"lastName\":\"Audit\",\"email\":\""+email+"\",\"password\":\"password123\",\"phone\":\"+94771234567\",\"role\":\""+role+"\"}"))
            .andExpect(status().isCreated());
    }
}
