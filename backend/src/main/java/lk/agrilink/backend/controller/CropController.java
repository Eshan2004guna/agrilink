package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.ApiResponse;
import lk.agrilink.backend.dto.CropRequest;
import lk.agrilink.backend.dto.CropResponse;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.service.CropService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/farmer/crops")
public class CropController {
    private final CropService service;
    public CropController(CropService service) { this.service = service; }

    @GetMapping
    public ApiResponse<List<CropResponse>> list(Authentication auth, @RequestParam(name = "farmId", required = false) String farmId) {
        return ApiResponse.success("Crops retrieved", service.list(auth, farmId == null ? null : parseId(farmId)));
    }
    @GetMapping("/{id}")
    public ApiResponse<CropResponse> get(Authentication auth, @PathVariable("id") String id) {
        return ApiResponse.success("Crop retrieved", service.get(auth, parseId(id)));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CropResponse> create(Authentication auth, @Valid @RequestBody CropRequest request) {
        return ApiResponse.success("Crop created", service.create(auth, request));
    }
    @PatchMapping("/{id}")
    public ApiResponse<CropResponse> update(Authentication auth, @PathVariable("id") String id, @Valid @RequestBody CropRequest request) {
        return ApiResponse.success("Crop updated", service.update(auth, parseId(id), request));
    }
    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(Authentication auth, @PathVariable("id") String id) {
        service.delete(auth, parseId(id));
        return ApiResponse.success("Crop deleted", null);
    }
    private static UUID parseId(String id) {
        try {
            UUID uuid = UUID.fromString(id);
            if (!uuid.toString().equalsIgnoreCase(id)) throw new IllegalArgumentException();
            return uuid;
        } catch (IllegalArgumentException exception) {
            throw new BadRequestException("Invalid record ID");
        }
    }
}
