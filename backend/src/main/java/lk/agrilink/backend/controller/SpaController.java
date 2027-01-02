package lk.agrilink.backend.controller;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serve the packaged React app for known client-side routes in production.
 * API, actuator and missing static assets must never receive the HTML fallback.
 * Authentication and authorization remain enforced by the existing API security.
 */
@Controller
@Profile("prod")
public class SpaController {

    @GetMapping({
        "/about", "/market-prices", "/marketplace", "/marketplace/{id}",
        "/login", "/register", "/cart", "/checkout", "/notifications",
        "/profile", "/profile/change-password", "/403", "/500",
        "/farmer/dashboard", "/farmer/farms", "/farmer/farms/new",
        "/farmer/farms/{id}", "/farmer/farms/{id}/edit",
        "/farmer/crops", "/farmer/crops/new",
        "/farmer/products", "/farmer/products/new", "/farmer/products/{id}/edit",
        "/farmer/analytics", "/farmer/orders", "/farmer/orders/{id}",
        "/buyer/dashboard", "/buyer/orders", "/buyer/orders/{id}",
        "/admin/dashboard", "/admin/users", "/admin/products",
        "/admin/categories", "/admin/orders", "/admin/market-prices", "/admin/activity"
    })
    public String index() {
        return "forward:/index.html";
    }
}
