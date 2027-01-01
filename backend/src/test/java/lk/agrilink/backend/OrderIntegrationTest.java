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
class OrderIntegrationTest {
    static final String BUY="/api/buyer/orders", FARM="/api/farmer/orders";
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired FarmRepository farms;
    @Autowired CategoryRepository categories;
    @Autowired CropRepository crops;
    @Autowired ProductRepository products;
    @Autowired TradeOrderRepository orders;
    @Autowired OrderNotificationRepository notifications;

    @BeforeEach void seed(){
        clean();
        Category c=new Category();c.setName("Vegetables");c.setDescription("");c.setIconName("Leaf");categories.saveAndFlush(c);
    }
    @AfterEach void clean(){
        notifications.deleteAll();orders.deleteAll();products.deleteAll();crops.deleteAll();farms.deleteAll();categories.deleteAll();users.deleteAll();
    }
    @Test void checkoutSplitsFarmersAndReservesStockOnceWithServerSnapshots() throws Exception {
        MockHttpSession a=account("ordera@test.lk","FARMER"), b=account("orderb@test.lk","FARMER"), buyer=account("orderbuyer@test.lk","BUYER");
        UUID p=product(a,"ordera@test.lk","Beans"), q=product(b,"orderb@test.lk","Carrots"), key=UUID.randomUUID();
        String body=checkout(key,item(p,"2","250.50")+","+item(q,"3","250.50"));
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(body))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.data.length()").value(2));
        assertThat(orders.count()).isEqualTo(2);
        assertThat(stock(p)).isEqualByComparingTo("8");
        assertThat(stock(q)).isEqualByComparingTo("7");
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(body))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.data.length()").value(2));
        assertThat(stock(p)).isEqualByComparingTo("8");
        assertThat(orders.count()).isEqualTo(2);
        assertThat(notifications.count()).isEqualTo(4);
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(body.replace("Delivery street","Different street"))).andExpect(status().isConflict());
        TradeOrder first=orders.findAllByFarmer_IdOrderByCreatedAtDesc(user("ordera@test.lk").getId()).getFirst();
        mvc.perform(get(FARM).session(a)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
            .andExpect(jsonPath("$.data[0].items.length()").value(1)).andExpect(jsonPath("$.data[0].totalAmount").value(501.0));
        mvc.perform(get(FARM+"/"+first.getId()).session(b)).andExpect(status().isNotFound());
        mvc.perform(get(BUY+"/"+first.getId()).session(buyer)).andExpect(status().isOk()).andExpect(jsonPath("$.data.buyerId").value(user("orderbuyer@test.lk").getId().toString()))
            .andExpect(jsonPath("$.data.items[0].price").value(250.50));
        mvc.perform(get("/api/notifications").session(a)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        UUID foreign=notifications.findAllByUser_IdOrderByCreatedAtDesc(user("ordera@test.lk").getId()).getFirst().getId();
        mvc.perform(patch("/api/notifications/"+foreign+"/read").session(b).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(patch("/api/notifications/"+foreign+"/read").session(a).with(csrf())).andExpect(status().isOk());
        mvc.perform(get("/api/notifications").session(a)).andExpect(status().isOk()).andExpect(jsonPath("$.data[0].isRead").value(true));
    }

    @Test void failedCheckoutRollsBackAllStockAndRejectsStalePriceAndDuplicateItems() throws Exception {
        MockHttpSession a=account("rollback@test.lk","FARMER"), buyer=account("rollbackbuyer@test.lk","BUYER");
        UUID p=product(a,"rollback@test.lk","Beans"),q=product(a,"rollback@test.lk","Carrots");
        UUID low=p.compareTo(q)<0?p:q, high=low.equals(p)?q:p;
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(low,"2","250.50")+","+item(high,"11","250.50")))).andExpect(status().isConflict());
        assertThat(stock(p)).isEqualByComparingTo("10");assertThat(stock(q)).isEqualByComparingTo("10");assertThat(orders.count()).isZero();
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"1","1")))).andExpect(status().isConflict());
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"7","250.50")+","+item(p,"7","250.50")))).andExpect(status().isBadRequest());
        mvc.perform(post(BUY).session(buyer).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"1","250.50")))).andExpect(status().isForbidden());
        mvc.perform(post(BUY).session(a).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"1","250.50")))).andExpect(status().isForbidden());
        assertThat(orders.count()).isZero();assertThat(notifications.count()).isZero();
    }

    @Test void cancellationRestoresExactlyOnceAndOrderHistoryProtectsProduct() throws Exception {
        MockHttpSession farmer=account("cancel@test.lk","FARMER"),buyer=account("cancelbuyer@test.lk","BUYER"),other=account("cancelother@test.lk","BUYER");
        UUID p=product(farmer,"cancel@test.lk","Beans");
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"10","250.50")))).andExpect(status().isCreated());
        UUID id=orders.findAll().getFirst().getId();
        assertThat(stock(p)).isEqualByComparingTo("0");
        assertThat(products.findById(p).orElseThrow().getStatus()).isEqualTo(ProductStatus.OUT_OF_STOCK);
        mvc.perform(get(BUY+"/"+id).session(other)).andExpect(status().isNotFound());
        mvc.perform(patch(BUY+"/"+id+"/status").session(other).with(csrf()).contentType("application/json").content("{\"status\":\"CANCELLED\"}")).andExpect(status().isNotFound());
        mvc.perform(patch(BUY+"/"+id+"/status").session(buyer).with(csrf()).contentType("application/json").content("{\"status\":\"DELIVERED\"}")).andExpect(status().isConflict());
        mvc.perform(delete("/api/farmer/products/"+p).session(farmer).with(csrf())).andExpect(status().isConflict());
        mvc.perform(patch("/api/farmer/products/"+p).session(farmer).with(csrf()).contentType("application/json").content("{\"unit\":\"Pieces\"}")).andExpect(status().isConflict());
        for(int i=0;i<2;i++)mvc.perform(patch(BUY+"/"+id+"/status").session(buyer).with(csrf()).contentType("application/json").content("{\"status\":\"CANCELLED\"}")).andExpect(status().isOk());
        assertThat(stock(p)).isEqualByComparingTo("10");
        assertThat(products.findById(p).orElseThrow().getStatus()).isEqualTo(ProductStatus.AVAILABLE);
        assertThat(notifications.count()).isEqualTo(4);
        mvc.perform(patch(FARM+"/"+id+"/status").session(farmer).with(csrf()).contentType("application/json").content("{\"status\":\"CONFIRMED\"}")).andExpect(status().isConflict());
    }

    @Test void fulfillmentRequiresSequentialTransitionsAndNeverReleasesDeliveredStock() throws Exception {
        MockHttpSession farmer=account("fulfill@test.lk","FARMER"),buyer=account("fulfillbuyer@test.lk","BUYER"),admin=admin("fulfilladmin@test.lk");
        UUID p=product(farmer,"fulfill@test.lk","Beans");
        mvc.perform(post(BUY).session(buyer).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"2","250.50")))).andExpect(status().isCreated());
        UUID id=orders.findAll().getFirst().getId();
        mvc.perform(patch(FARM+"/"+id+"/status").session(farmer).with(csrf()).contentType("application/json").content("{\"status\":\"DELIVERED\"}")).andExpect(status().isConflict());
        for(String target:List.of("CONFIRMED","PROCESSING","READY_FOR_DELIVERY","DELIVERED")){
            mvc.perform(patch(FARM+"/"+id+"/status").session(farmer).with(csrf()).contentType("application/json").content("{\"status\":\""+target+"\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value(target));
        }
        mvc.perform(get("/api/admin/orders").session(admin)).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
        mvc.perform(patch("/api/admin/orders/"+id+"/status").session(admin).with(csrf()).contentType("application/json").content("{\"status\":\"CANCELLED\"}")).andExpect(status().isConflict());
        assertThat(stock(p)).isEqualByComparingTo("8");
    }

    @Test void competingBuyersCannotOversellLastStock() throws Exception {
        MockHttpSession farmer=account("race@test.lk","FARMER"),a=account("racea@test.lk","BUYER"),b=account("raceb@test.lk","BUYER");
        UUID p=product(farmer,"race@test.lk","Beans");
        CountDownLatch gate=new CountDownLatch(1);
        try(ExecutorService pool=Executors.newFixedThreadPool(2)){
            Callable<Integer> first=()->{gate.await();return mvc.perform(post(BUY).session(a).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"7","250.50")))).andReturn().getResponse().getStatus();};
            Callable<Integer> second=()->{gate.await();return mvc.perform(post(BUY).session(b).with(csrf()).contentType("application/json").content(checkout(UUID.randomUUID(),item(p,"7","250.50")))).andReturn().getResponse().getStatus();};
            Future<Integer> left=pool.submit(first),right=pool.submit(second);gate.countDown();
            assertThat(List.of(left.get(20,TimeUnit.SECONDS),right.get(20,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
        }
        assertThat(orders.count()).isEqualTo(1);assertThat(stock(p)).isEqualByComparingTo("3");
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
