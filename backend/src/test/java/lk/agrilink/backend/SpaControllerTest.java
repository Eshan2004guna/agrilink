package lk.agrilink.backend;

import lk.agrilink.backend.controller.SpaController;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SpaControllerTest {

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new SpaController()).build();

    @Test
    void knownClientRoutesForwardToPackagedFrontend() throws Exception {
        for (String path : new String[] {
            "/login", "/register", "/marketplace/123", "/farmer/farms/new",
            "/farmer/farms/123/edit", "/farmer/crops/new", "/farmer/products/123/edit",
            "/buyer/orders/123", "/admin/users", "/profile/change-password"
        }) {
            mvc.perform(get(path)).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
        }
    }

    @Test
    void nonexistentApiAssetsAndUnknownRoutesDoNotReturnFrontend() throws Exception {
        for (String path : new String[] {
            "/api/not-a-route", "/actuator/not-a-route", "/assets/missing.js", "/not-a-route"
        }) {
            mvc.perform(get(path)).andExpect(status().isNotFound());
        }
        mvc.perform(post("/login")).andExpect(status().isMethodNotAllowed());
    }
}
