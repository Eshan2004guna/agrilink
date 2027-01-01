package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.ApiResponse;
import lk.agrilink.backend.dto.FarmRequest;
import lk.agrilink.backend.dto.FarmResponse;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.service.FarmService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/farmer/farms")
public class FarmController {
    private final FarmService service;

    public FarmController(FarmService service) { this.service = service; }

    @GetMapping
    public ApiResponse<List<FarmResponse>> list(Authentication authentication) {
        return ApiResponse.success("Farms retrieved", service.list(authentication));
    }

    @GetMapping("/{id}")
    public ApiResponse<FarmResponse> get(Authentication authentication, @PathVariable String id) {
        return ApiResponse.success("Farm retrieved", service.get(authentication, parseId(id)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<FarmResponse> create(Authentication authentication, @Valid @RequestBody FarmRequest request) {
        return ApiResponse.success("Farm created", service.create(authentication, request));
    }

    @PatchMapping("/{id}")
    public ApiResponse<FarmResponse> update(Authentication authentication, @PathVariable String id,
                                            @Valid @RequestBody FarmRequest request) {
        return ApiResponse.success("Farm updated", service.update(authentication, parseId(id), request));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(Authentication authentication, @PathVariable String id) {
        service.delete(authentication, parseId(id));
        return ApiResponse.success("Farm deleted", null);
    }

    private static UUID parseId(String id) {
        try {
            UUID uuid = UUID.fromString(id);
            if (!uuid.toString().equalsIgnoreCase(id)) throw new IllegalArgumentException();
            return uuid;
        } catch (IllegalArgumentException exception) {
            throw new BadRequestException("Invalid farm ID");
        }
    }
}
