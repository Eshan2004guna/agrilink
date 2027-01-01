package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.ApiResponse;
import lk.agrilink.backend.dto.CategoryRequest;
import lk.agrilink.backend.dto.CategoryResponse;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.service.CategoryService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
public class CategoryController {
    private final CategoryService service;
    public CategoryController(CategoryService service) { this.service = service; }

    @GetMapping("/api/categories")
    public ApiResponse<List<CategoryResponse>> list() {
        return ApiResponse.success("Categories retrieved", service.listPublic());
    }
    @GetMapping("/api/categories/{id}")
    public ApiResponse<CategoryResponse> get(@PathVariable("id") String id) {
        return ApiResponse.success("Category retrieved", service.getPublic(parseId(id)));
    }
    @GetMapping("/api/admin/categories")
    public ApiResponse<List<CategoryResponse>> listAdmin(Authentication auth) {
        return ApiResponse.success("Categories retrieved", service.listAdmin(auth));
    }
    @PostMapping("/api/admin/categories") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CategoryResponse> create(Authentication auth, @Valid @RequestBody CategoryRequest request) {
        return ApiResponse.success("Category created", service.create(auth, request));
    }
    @PatchMapping("/api/admin/categories/{id}")
    public ApiResponse<CategoryResponse> update(Authentication auth, @PathVariable("id") String id, @Valid @RequestBody CategoryRequest request) {
        return ApiResponse.success("Category updated", service.update(auth, parseId(id), request));
    }
    @DeleteMapping("/api/admin/categories/{id}")
    public ApiResponse<Void> delete(Authentication auth, @PathVariable("id") String id) {
        service.delete(auth, parseId(id));
        return ApiResponse.success("Category deleted", null);
    }
    private static UUID parseId(String id) {
        try {
            UUID uuid = UUID.fromString(id);
            if (!uuid.toString().equalsIgnoreCase(id)) throw new IllegalArgumentException();
            return uuid;
        } catch (IllegalArgumentException exception) {
            throw new BadRequestException("Invalid category ID");
        }
    }
}
