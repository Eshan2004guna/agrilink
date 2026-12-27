package lk.agrilink.backend.controller;

import lk.agrilink.backend.dto.ApiResponse;
import lk.agrilink.backend.dto.HealthResponse;
import lk.agrilink.backend.exception.ServiceUnavailableException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final JdbcTemplate jdbcTemplate;

    public HealthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping
    public ApiResponse<HealthResponse> health() {
        try {
            jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return ApiResponse.success("Service is healthy", new HealthResponse("UP", "UP"));
        } catch (Exception exception) {
            throw new ServiceUnavailableException("Database connectivity check failed");
        }
    }
}
