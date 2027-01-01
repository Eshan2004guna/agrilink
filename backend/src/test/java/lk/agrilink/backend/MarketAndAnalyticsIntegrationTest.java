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
class MarketAndAnalyticsIntegrationTest {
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
    @Autowired MarketRateRepository rates;
    @Autowired MarketRateObservationRepository observations;
    @Autowired FarmerExpenseRepository expenses;

    @BeforeEach void seed(){
        clean();
        Category c=new Category();c.setName("Vegetables");c.setDescription("");c.setIconName("Leaf");categories.saveAndFlush(c);
    }
    @AfterEach void clean(){
        expenses.deleteAll();observations.deleteAll();rates.deleteAll();reviews.deleteAll();favorites.deleteAll();notifications.deleteAll();orders.deleteAll();products.deleteAll();crops.deleteAll();farms.deleteAll();categories.deleteAll();users.deleteAll();
    }


    @Test void manualRatesAreAdminOnlyAndHistoryContainsOnlyRecordedObservations() throws Exception {
        MockHttpSession farmer=account("marketfarmer@test.lk","FARMER"),admin=admin("marketadmin@test.lk");
        String publicPath="/api/market-prices",path="/api/admin/market-prices";
        String input="""
            {"cropName":"Fresh Carrots","cropCategory":"Vegetables","economicCentre":"Dambulla","district":"Kandy","unit":"kg","wholesalePrice":310,"retailMarketPrice":380,"agriLinkDirectPrice":280,"source":"FAKE","trend":"DOWN","priceChange":999}
            """;
        mvc.perform(get(publicPath)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(post(path).session(farmer).with(csrf()).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(post(path).session(admin).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json").content(input))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.data.source").value("MANUAL_ADMIN"))
            .andExpect(jsonPath("$.data.trend").value("STABLE")).andExpect(jsonPath("$.data.history.length()").value(1));
        UUID id=rates.findAll().getFirst().getId();
        mvc.perform(post(path).session(admin).with(csrf()).contentType("application/json").content(input.replace("Fresh Carrots","fresh carrots"))).andExpect(status().isConflict());
        mvc.perform(patch(path+"/"+id).session(admin).with(csrf()).contentType("application/json").content("{\"wholesalePrice\":-1}")).andExpect(status().isBadRequest());
        mvc.perform(patch(path+"/"+id).session(admin).with(csrf()).contentType("application/json").content("{\"unit\":\"nut\"}")).andExpect(status().isConflict());
        mvc.perform(patch(path+"/"+id).session(admin).with(csrf()).contentType("application/json").content("{\"wholesalePrice\":350,\"priceChange\":999,\"trend\":\"DOWN\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.priceChange").value(40.0)).andExpect(jsonPath("$.data.trend").value("UP"))
            .andExpect(jsonPath("$.data.history.length()").value(2));
        mvc.perform(patch(path+"/"+id).session(admin).with(csrf()).contentType("application/json").content("{\"wholesalePrice\":350}")).andExpect(status().isOk());
        assertThat(observations.count()).isEqualTo(2);
        mvc.perform(get(publicPath).param("economicCentre","Dambulla").param("search","carrot")).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        mvc.perform(get(publicPath).param("economicCentre","Jaffna")).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        mvc.perform(get(publicPath+"/"+id)).andExpect(status().isOk()).andExpect(jsonPath("$.data.wholesalePrice").value(350.0));
        mvc.perform(delete(path+"/"+id).session(admin).with(csrf())).andExpect(status().isOk());
        assertThat(observations.count()).isZero();
        mvc.perform(get(publicPath+"/"+id)).andExpect(status().isNotFound());
    }

    @Test void analyticsUseDeliveredOrderValueAndOwnerScopedExpenses() throws Exception {
        MockHttpSession farmer=account("costfarmer@test.lk","FARMER"),other=account("costother@test.lk","FARMER"),buyer=account("costbuyer@test.lk","BUYER");
        UUID product=product(farmer,"costfarmer@test.lk","Carrots");
        UUID farm=farms.findAllByFarmer_IdOrderByCreatedAtDesc(user("costfarmer@test.lk").getId()).getFirst().getId();
        UUID crop=makeCrop(farmer,farm);
        String expensePath="/api/farmer/expenses",analytics="/api/farmer/analytics";
        String body="{\"cropId\":\""+crop+"\",\"category\":\"Seeds & Fertilizer\",\"amount\":125.50,\"notes\":\"Seeds\",\"farmerId\":\"forged\",\"cropName\":\"forged\"}";
        mvc.perform(get(analytics).session(buyer)).andExpect(status().isForbidden());
        mvc.perform(post(expensePath).session(other).with(csrf()).contentType("application/json").content(body)).andExpect(status().isNotFound());
        mvc.perform(post(expensePath).session(farmer).with(csrf()).contentType("application/json").content(body.replace("125.50","0"))).andExpect(status().isBadRequest());
        mvc.perform(post(expensePath).session(farmer).with(csrf()).contentType("application/json").content(body)).andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.farmerId").value(user("costfarmer@test.lk").getId().toString())).andExpect(jsonPath("$.data.cropName").value("Beans"));
        UUID expense=expenses.findAll().getFirst().getId();
        mvc.perform(delete(expensePath+"/"+expense).session(other).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(get(analytics).session(other)).andExpect(status().isOk()).andExpect(jsonPath("$.data.expenses.length()").value(0)).andExpect(jsonPath("$.data.overview.totalExpenses").value(0));
        UUID delivered=buy(buyer,product);
        deliver(farmer,delivered);
        UUID pending=buy(buyer,product);
        // Find the new pending checkout by excluding the earlier pending order.
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(product,"1","250.50")))).andExpect(status().isCreated());
        UUID cancelled=orders.findAll().stream().filter(o->o.getStatus()==OrderStatus.PENDING&&!o.getId().equals(pending)).findFirst().orElseThrow().getId();
        mvc.perform(patch(BUY+"/"+cancelled+"/status").session(buyer).with(csrf()).contentType("application/json").content("{\"status\":\"CANCELLED\"}")).andExpect(status().isOk());
        mvc.perform(get(analytics).session(farmer)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.overview.totalRevenue").value(250.50)).andExpect(jsonPath("$.data.overview.pendingOrderValue").value(250.50))
            .andExpect(jsonPath("$.data.overview.totalExpenses").value(125.50)).andExpect(jsonPath("$.data.overview.netContribution").value(125.0))
            .andExpect(jsonPath("$.data.overview.deliveredOrders").value(1)).andExpect(jsonPath("$.data.overview.totalOrders").value(3))
            .andExpect(jsonPath("$.data.crops[0].totalExpenses").value(125.50)).andExpect(jsonPath("$.data.productSales[0].quantity").value(1.0));
        mvc.perform(get(analytics).session(other)).andExpect(status().isOk()).andExpect(jsonPath("$.data.overview.totalRevenue").value(0));
    }

    @Test void removedCropDoesNotEraseExpenseHistoryAndOwnerMayCorrectLedger() throws Exception {
        MockHttpSession farmer=account("historyfarmer@test.lk","FARMER");
        mvc.perform(post("/api/farmer/farms").session(farmer).with(csrf()).contentType("application/json").content("""
            {"name":"Cost farm","district":"Kandy","city":"Kandy","address":"Street","landSize":1,"landSizeUnit":"Acres"}
            """)).andExpect(status().isCreated());
        UUID farm=farms.findAllByFarmer_IdOrderByCreatedAtDesc(user("historyfarmer@test.lk").getId()).getFirst().getId();
        UUID crop=makeCrop(farmer,farm);
        mvc.perform(post("/api/farmer/expenses").session(farmer).with(csrf()).contentType("application/json")
            .content("{\"cropId\":\""+crop+"\",\"category\":\"Transport & Packaging\",\"amount\":10}")).andExpect(status().isCreated());
        UUID id=expenses.findAll().getFirst().getId();
        mvc.perform(delete("/api/farmer/farms/"+farm).session(farmer).with(csrf())).andExpect(status().isOk());
        assertThat(crops.count()).isZero();
        mvc.perform(get("/api/farmer/analytics").session(farmer)).andExpect(status().isOk()).andExpect(jsonPath("$.data.crops.length()").value(0))
            .andExpect(jsonPath("$.data.expenses[0].cropId").doesNotExist()).andExpect(jsonPath("$.data.expenses[0].cropName").value("Beans"))
            .andExpect(jsonPath("$.data.overview.totalExpenses").value(10.0)).andExpect(jsonPath("$.data.overview.netContribution").value(-10.0))
            .andExpect(jsonPath("$.data.overview.contributionMarginPercent").doesNotExist());
        mvc.perform(delete("/api/farmer/expenses/"+id).session(farmer).with(csrf())).andExpect(status().isOk());
        assertThat(expenses.count()).isZero();
    }
    private UUID makeCrop(MockHttpSession farmer,UUID farm)throws Exception{
        mvc.perform(post("/api/farmer/crops").session(farmer).with(csrf()).contentType("application/json").content("""
            {"farmId":"%s","cropName":"Beans","category":"Vegetables","plantingDate":"2026-01-01","expectedHarvestDate":"2026-02-01","quantity":10,"unit":"kg","status":"GROWING"}
            """.formatted(farm))).andExpect(status().isCreated());
        return crops.findAll().stream().map(Crop::getId).findFirst().orElseThrow();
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
