package lk.agrilink.backend.controller;

import lk.agrilink.backend.dto.ApiResponse;
import lk.agrilink.backend.dto.FarmResponse;
import lk.agrilink.backend.service.FarmService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;

@RestController
@RequestMapping("/api/admin/farms")
public class AdminFarmController {
    private final FarmService service;
    public AdminFarmController(FarmService service) { this.service = service; }

    @GetMapping
    public ApiResponse<List<FarmResponse>> list(Authentication authentication) {
        return ApiResponse.success("Farms retrieved", service.listAdmin(authentication));
    }
}
