package lk.agrilink.backend.controller;

import jakarta.validation.Valid;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.service.OrderService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
public class OrderController {
    private final OrderService service;
    public OrderController(OrderService service){this.service=service;}
    @GetMapping("/api/buyer/orders")
    public ApiResponse<List<OrderResponse>> buyerList(Authentication a){return ApiResponse.success("Orders retrieved",service.list(a,UserRole.BUYER));}
    @GetMapping("/api/farmer/orders")
    public ApiResponse<List<OrderResponse>> farmerList(Authentication a){return ApiResponse.success("Orders retrieved",service.list(a,UserRole.FARMER));}
    @GetMapping("/api/admin/orders")
    public ApiResponse<List<OrderResponse>> adminList(Authentication a){return ApiResponse.success("Orders retrieved",service.list(a,UserRole.ADMIN));}
    @PostMapping("/api/buyer/orders") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<List<OrderResponse>> checkout(Authentication a,@Valid @RequestBody CheckoutRequest r){return ApiResponse.success("Order placed",service.checkout(a,r));}
    @GetMapping("/api/buyer/orders/{id}")
    public ApiResponse<OrderResponse> buyerDetail(Authentication a,@PathVariable("id") String id){return ApiResponse.success("Order retrieved",service.get(a,UserRole.BUYER,parse(id)));}
    @GetMapping("/api/farmer/orders/{id}")
    public ApiResponse<OrderResponse> farmerDetail(Authentication a,@PathVariable("id") String id){return ApiResponse.success("Order retrieved",service.get(a,UserRole.FARMER,parse(id)));}
    @GetMapping("/api/admin/orders/{id}")
    public ApiResponse<OrderResponse> adminDetail(Authentication a,@PathVariable("id") String id){return ApiResponse.success("Order retrieved",service.get(a,UserRole.ADMIN,parse(id)));}
    @PatchMapping("/api/buyer/orders/{id}/status")
    public ApiResponse<OrderResponse> buyerTransition(Authentication a,@PathVariable("id") String id,@Valid @RequestBody OrderStatusRequest r){return ApiResponse.success("Order updated",service.transition(a,UserRole.BUYER,parse(id),r.status()));}
    @PatchMapping("/api/farmer/orders/{id}/status")
    public ApiResponse<OrderResponse> farmerTransition(Authentication a,@PathVariable("id") String id,@Valid @RequestBody OrderStatusRequest r){return ApiResponse.success("Order updated",service.transition(a,UserRole.FARMER,parse(id),r.status()));}
    @PatchMapping("/api/admin/orders/{id}/status")
    public ApiResponse<OrderResponse> adminTransition(Authentication a,@PathVariable("id") String id,@Valid @RequestBody OrderStatusRequest r){return ApiResponse.success("Order updated",service.transition(a,UserRole.ADMIN,parse(id),r.status()));}
    static UUID parse(String id){
        try{UUID uuid=UUID.fromString(id);if(!uuid.toString().equalsIgnoreCase(id))throw new IllegalArgumentException();return uuid;}
        catch(IllegalArgumentException ex){throw new BadRequestException("Invalid order or notification ID");}
    }
}
