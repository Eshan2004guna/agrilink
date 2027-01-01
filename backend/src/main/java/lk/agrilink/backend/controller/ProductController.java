package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.service.ProductService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
public class ProductController {
    private final ProductService service;
    public ProductController(ProductService service) { this.service = service; }
    @GetMapping("/api/products")
    public ApiResponse<List<ProductResponse>> publicList(
            @RequestParam(name="search",required=false) String search,
            @RequestParam(name="category",required=false) String category,
            @RequestParam(name="district",required=false) String district,
            @RequestParam(name="minPrice",required=false) BigDecimal min,
            @RequestParam(name="maxPrice",required=false) BigDecimal max,
            @RequestParam(name="isFeatured",required=false) Boolean featured,
            @RequestParam(name="sort",required=false) String sort) {
        return ApiResponse.success("Products retrieved",service.listPublic(search,category,district,min,max,featured,sort));
    }
    @GetMapping("/api/products/{id}")
    public ApiResponse<ProductResponse> publicDetail(@PathVariable("id") String id) { return ApiResponse.success("Product retrieved",service.getPublic(parse(id))); }
    @GetMapping("/api/farmer/products")
    public ApiResponse<List<ProductResponse>> farmerList(Authentication auth) { return ApiResponse.success("Products retrieved",service.listFarmer(auth)); }
    @GetMapping("/api/farmer/products/{id}")
    public ApiResponse<ProductResponse> farmerDetail(Authentication auth,@PathVariable("id") String id) { return ApiResponse.success("Product retrieved",service.getFarmer(auth,parse(id))); }
    @PostMapping("/api/farmer/products") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ProductResponse> create(Authentication auth,@Valid @RequestBody ProductRequest body) { return ApiResponse.success("Product created",service.create(auth,body)); }
    @PatchMapping("/api/farmer/products/{id}")
    public ApiResponse<ProductResponse> update(Authentication auth,@PathVariable("id") String id,@Valid @RequestBody ProductRequest body) {
        return ApiResponse.success("Product updated",service.update(auth,parse(id),body));
    }
    @DeleteMapping("/api/farmer/products/{id}")
    public ApiResponse<Void> delete(Authentication auth,@PathVariable("id") String id) { service.deleteFarmer(auth,parse(id)); return ApiResponse.success("Product deleted",null); }
    @GetMapping("/api/admin/products")
    public ApiResponse<List<ProductResponse>> adminList(Authentication auth) { return ApiResponse.success("Products retrieved",service.listAdmin(auth)); }
    @PatchMapping("/api/admin/products/{id}")
    public ApiResponse<ProductResponse> moderate(Authentication auth,@PathVariable("id") String id,@Valid @RequestBody ProductModerationRequest body) {
        return ApiResponse.success("Product moderated",service.moderate(auth,parse(id),body));
    }
    @DeleteMapping("/api/admin/products/{id}")
    public ApiResponse<Void> adminDelete(Authentication auth,@PathVariable("id") String id) { service.deleteAdmin(auth,parse(id)); return ApiResponse.success("Product deleted",null); }

    private static UUID parse(String id) {
        try {
            UUID uuid = UUID.fromString(id);
            if (!uuid.toString().equalsIgnoreCase(id)) throw new IllegalArgumentException();
            return uuid;
        } catch (IllegalArgumentException ex) { throw new BadRequestException("Invalid product ID"); }
    }
}
