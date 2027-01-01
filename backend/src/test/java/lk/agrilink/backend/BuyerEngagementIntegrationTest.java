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
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BuyerEngagementIntegrationTest {
    static final String BUY="/api/buyer/orders", FARM="/api/farmer/orders";
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired FarmRepository farms;
    @Autowired CategoryRepository categories;
    @Autowired CropRepository crops;
    @Autowired ProductRepository products;
    @Autowired TradeOrderRepository orders;
    @Autowired OrderNotificationRepository notifications;
    @Autowired ProductReviewRepository reviews;
    @Autowired ProductFavoriteRepository favorites;

    @BeforeEach void seed(){
        clean();
        Category c=new Category();c.setName("Vegetables");c.setDescription("");c.setIconName("Leaf");categories.saveAndFlush(c);
    }
    @AfterEach void clean(){
        reviews.deleteAll();favorites.deleteAll();notifications.deleteAll();orders.deleteAll();products.deleteAll();crops.deleteAll();farms.deleteAll();categories.deleteAll();users.deleteAll();
    }

    @Test void deliveredPurchaseRequiredAndReviewIdentityCannotBeForged() throws Exception {
        MockHttpSession farmer=account("reviewfarmer@test.lk","FARMER"),buyer=account("reviewbuyer@test.lk","BUYER"),other=account("reviewother@test.lk","BUYER");
        UUID p=product(farmer,"reviewfarmer@test.lk","Beans");
        String review="/api/buyer/products/"+p+"/review";
        String input="{\"rating\":4,\"comment\":\"Fresh beans\",\"userId\":\"forged\",\"userName\":\"Forged Name\",\"verifiedPurchase\":false}";
        mvc.perform(get("/api/products/"+p+"/reviews")).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(post(review).session(buyer).with(csrf()).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(get(review).session(buyer)).andExpect(status().isOk()).andExpect(jsonPath("$.data.eligible").value(false));
        UUID order=buy(buyer,p);
        mvc.perform(post(review).session(buyer).with(csrf()).contentType("application/json").content(input)).andExpect(status().isForbidden());
        deliver(farmer,order);
        mvc.perform(get(review).session(buyer)).andExpect(status().isOk()).andExpect(jsonPath("$.data.eligible").value(true));
        mvc.perform(post(review).session(farmer).with(csrf()).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(post(review).session(other).with(csrf()).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(post(review).session(buyer).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(post(review).session(buyer).with(csrf()).contentType("application/json").content(input.replace("4,","1.5,"))).andExpect(status().isBadRequest());
        mvc.perform(post(review).session(buyer).with(csrf()).contentType("application/json").content(input.replace("4,","6,"))).andExpect(status().isBadRequest());
        mvc.perform(post(review).session(buyer).with(csrf()).contentType("application/json").content(input)).andExpect(status().isCreated())
           .andExpect(jsonPath("$.data.userName").value("Order T.")).andExpect(jsonPath("$.data.verifiedPurchase").value(true)).andExpect(jsonPath("$.data.userId").doesNotExist());
        mvc.perform(post(review).session(buyer).with(csrf()).contentType("application/json").content(input)).andExpect(status().isConflict());
        assertThat(reviews.count()).isEqualTo(1);
        mvc.perform(get("/api/products/"+p)).andExpect(status().isOk()).andExpect(jsonPath("$.data.rating").value(4.0)).andExpect(jsonPath("$.data.reviewCount").value(1));
        mvc.perform(patch(review).session(other).with(csrf()).contentType("application/json").content(input)).andExpect(status().isNotFound());
        mvc.perform(delete(review).session(other).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(get("/api/products/"+p+"/reviews")).andExpect(status().isOk()).andExpect(jsonPath("$.data[0].buyerId").doesNotExist());
    }

    @Test void reviewChangesRecalculateRatingAndAdminCanModerate() throws Exception {
        MockHttpSession farmer=account("ratingfarmer@test.lk","FARMER"),a=account("ratinga@test.lk","BUYER"),b=account("ratingb@test.lk","BUYER"),admin=admin("ratingadmin@test.lk");
        UUID p=product(farmer,"ratingfarmer@test.lk","Beans");
        deliver(farmer,buy(a,p));deliver(farmer,buy(b,p));
        String path="/api/buyer/products/"+p+"/review";
        mvc.perform(post(path).session(a).with(csrf()).contentType("application/json").content("{\"rating\":3,\"comment\":\"Good\"}")).andExpect(status().isCreated());
        mvc.perform(post(path).session(b).with(csrf()).contentType("application/json").content("{\"rating\":4,\"comment\":\"Fresh\"}")).andExpect(status().isCreated());
        mvc.perform(get("/api/products/"+p)).andExpect(status().isOk()).andExpect(jsonPath("$.data.rating").value(3.5)).andExpect(jsonPath("$.data.reviewCount").value(2));
        mvc.perform(patch(path).session(a).with(csrf()).contentType("application/json").content("{\"rating\":5,\"comment\":\"Updated\"}")).andExpect(status().isOk());
        mvc.perform(get("/api/products/"+p)).andExpect(status().isOk()).andExpect(jsonPath("$.data.rating").value(4.5));
        mvc.perform(delete(path).session(a).with(csrf())).andExpect(status().isOk());
        UUID review=reviews.findAll().getFirst().getId();
        mvc.perform(delete("/api/admin/reviews/"+review).session(b).with(csrf())).andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/reviews/"+review).session(admin).with(csrf())).andExpect(status().isOk());
        mvc.perform(get("/api/products/"+p)).andExpect(status().isOk()).andExpect(jsonPath("$.data.reviewCount").value(0)).andExpect(jsonPath("$.data.rating").doesNotExist());
        assertThat(reviews.count()).isZero();
    }

    @Test void favoritesAreScopedIdempotentAndRespectListingVisibility() throws Exception {
        MockHttpSession farmer=account("favfarmer@test.lk","FARMER"),a=account("fava@test.lk","BUYER"),b=account("favb@test.lk","BUYER"),admin=admin("favadmin@test.lk");
        UUID p=product(farmer,"favfarmer@test.lk","Beans");
        String list="/api/buyer/favorites",path=list+"/"+p;
        mvc.perform(get(list)).andExpect(status().isUnauthorized());
        mvc.perform(get(list).session(farmer)).andExpect(status().isForbidden());
        mvc.perform(put(path).session(a)).andExpect(status().isForbidden());
        for(int i=0;i<2;i++)mvc.perform(put(path).session(a).with(csrf())).andExpect(status().isOk());
        assertThat(favorites.count()).isEqualTo(1);
        mvc.perform(get(list).session(login("fava@test.lk"))).andExpect(status().isOk()).andExpect(jsonPath("$.data[0]").value(p.toString()));
        mvc.perform(get(list).session(b)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(delete(path).session(b).with(csrf())).andExpect(status().isOk());
        assertThat(favorites.count()).isEqualTo(1);
        mvc.perform(patch("/api/admin/products/"+p).session(admin).with(csrf()).contentType("application/json").content("{\"status\":\"ARCHIVED\"}")).andExpect(status().isOk());
        mvc.perform(get(list).session(a)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(put(path).session(b).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(get("/api/products/"+p+"/reviews")).andExpect(status().isNotFound());
        mvc.perform(patch("/api/admin/products/"+p).session(admin).with(csrf()).contentType("application/json").content("{\"status\":\"AVAILABLE\"}")).andExpect(status().isOk());
        mvc.perform(get(list).session(a)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        mvc.perform(delete("/api/farmer/products/"+p).session(farmer).with(csrf())).andExpect(status().isOk());
        assertThat(favorites.count()).isZero();
    }
    private UUID buy(MockHttpSession buyer,UUID product)throws Exception{
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(product,"1","250.50")))).andExpect(status().isCreated());
        return orders.findAll().stream().filter(o->o.getStatus()==OrderStatus.PENDING).findFirst().orElseThrow().getId();
    }
    private void deliver(MockHttpSession farmer,UUID order)throws Exception{
        for(String state:List.of("CONFIRMED","PROCESSING","READY_FOR_DELIVERY","DELIVERED"))
            mvc.perform(patch(FARM+"/"+order+"/status").session(farmer).with(csrf()).contentType("application/json").content("{\"status\":\""+state+"\"}")).andExpect(status().isOk());
    }

    private BigDecimal stock(UUID p){return products.findById(p).orElseThrow().getAvailableQuantity();}
    private User user(String email){return users.findByEmailIgnoreCase(email).orElseThrow();}
    private UUID product(MockHttpSession farmer,String email,String name) throws Exception {
        mvc.perform(post("/api/farmer/farms").session(farmer).with(csrf()).contentType("application/json").content("""
            {"name":"Order farm","district":"Kandy","city":"Kandy","address":"Street","landSize":1,"landSizeUnit":"Acres"}
            """)).andExpect(status().isCreated());
        UUID farm=farms.findAllByFarmer_IdOrderByCreatedAtDesc(user(email).getId()).getFirst().getId();
        mvc.perform(post("/api/farmer/products").session(farmer).with(csrf()).contentType("application/json").content("""
            {"farmId":"%s","name":"%s","description":"Order test","category":"Vegetables","price":250.50,"availableQuantity":10,"unit":"kg","imageUrls":["https://example.invalid/a.jpg"]}
            """.formatted(farm,name))).andExpect(status().isCreated());
        return products.findAll().stream().filter(p->p.getName().equals(name)).findFirst().orElseThrow().getId();
    }
    private String item(UUID id,String qty,String price){return "{\"productId\":\""+id+"\",\"quantity\":"+qty+",\"expectedPrice\":"+price+",\"expectedUnit\":\"kg\",\"price\":1}";}
    private String checkout(UUID key,String items){return "{\"requestId\":\""+key+"\",\"deliveryName\":\"Buyer\",\"phone\":\"+94 77 123 4567\",\"district\":\"Colombo\",\"address\":\"Delivery street\",\"buyerId\":\"forged\",\"totalAmount\":1,\"items\":["+items+"]}";}
    private MockHttpSession account(String email,String role)throws Exception{
        mvc.perform(post("/api/auth/register").with(csrf()).contentType("application/json").content("""
            {"firstName":"Order","lastName":"Tester","email":"%s","phone":"+94 77 123 4567","role":"%s","password":"password123"}
            """.formatted(email,role))).andExpect(status().isCreated());
        return login(email);
    }
    private MockHttpSession login(String email)throws Exception{
        return (MockHttpSession)mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json").content("""
            {"email":"%s","password":"password123"}
            """.formatted(email))).andExpect(status().isOk()).andReturn().getRequest().getSession(false);
    }
    private MockHttpSession admin(String email)throws Exception{account(email,"BUYER");User u=user(email);u.setRole(UserRole.ADMIN);users.saveAndFlush(u);return login(email);}
}
