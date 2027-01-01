package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.service.BuyerEngagementService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
public class BuyerEngagementController {
    private final BuyerEngagementService service;
    public BuyerEngagementController(BuyerEngagementService service){this.service=service;}
    @GetMapping("/api/products/{id}/reviews")
    public ApiResponse<List<ReviewResponse>> reviews(@PathVariable("id") String id){return ApiResponse.success("Reviews retrieved",service.publicReviews(OrderController.parse(id)));}
    @GetMapping("/api/buyer/products/{id}/review")
    public ApiResponse<ReviewEligibility> eligibility(Authentication a,@PathVariable("id") String id){return ApiResponse.success("Review eligibility retrieved",service.eligibility(a,OrderController.parse(id)));}
    @PostMapping("/api/buyer/products/{id}/review") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ReviewResponse> create(Authentication a,@PathVariable("id") String id,@Valid @RequestBody ReviewRequest r){return ApiResponse.success("Review created",service.create(a,OrderController.parse(id),r));}
    @PatchMapping("/api/buyer/products/{id}/review")
    public ApiResponse<ReviewResponse> edit(Authentication a,@PathVariable("id") String id,@Valid @RequestBody ReviewRequest r){return ApiResponse.success("Review updated",service.edit(a,OrderController.parse(id),r));}
    @DeleteMapping("/api/buyer/products/{id}/review")
    public ApiResponse<Void> delete(Authentication a,@PathVariable("id") String id){service.deleteOwn(a,OrderController.parse(id));return ApiResponse.success("Review removed",null);}
    @DeleteMapping("/api/admin/reviews/{id}")
    public ApiResponse<Void> moderate(Authentication a,@PathVariable("id") String id){service.moderate(a,OrderController.parse(id));return ApiResponse.success("Review removed",null);}
    @GetMapping("/api/buyer/favorites")
    public ApiResponse<List<UUID>> favorites(Authentication a){return ApiResponse.success("Favorites retrieved",service.favoriteIds(a));}
    @PutMapping("/api/buyer/favorites/{id}")
    public ApiResponse<Void> save(Authentication a,@PathVariable("id") String id){service.saveFavorite(a,OrderController.parse(id));return ApiResponse.success("Favorite saved",null);}
    @DeleteMapping("/api/buyer/favorites/{id}")
    public ApiResponse<Void> remove(Authentication a,@PathVariable("id") String id){service.removeFavorite(a,OrderController.parse(id));return ApiResponse.success("Favorite removed",null);}
}
