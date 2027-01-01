package lk.agrilink.backend.controller;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.service.OrderNotificationService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;
@RestController
@RequestMapping("/api/notifications")
public class OrderNotificationController {
    private final OrderNotificationService service;
    public OrderNotificationController(OrderNotificationService service){this.service=service;}
    @GetMapping public ApiResponse<List<OrderNotificationResponse>> list(Authentication a){return ApiResponse.success("Notifications retrieved",service.list(a));}
    @PatchMapping("/{id}/read") public ApiResponse<Void> read(Authentication a,@PathVariable("id") String id){service.read(a,OrderController.parse(id));return ApiResponse.success("Notification read",null);}
    @PatchMapping("/read-all") public ApiResponse<Void> readAll(Authentication a){service.readAll(a);return ApiResponse.success("Notifications read",null);}
    @DeleteMapping("/{id}") public ApiResponse<Void> delete(Authentication a,@PathVariable("id") String id){service.delete(a,OrderController.parse(id));return ApiResponse.success("Notification deleted",null);}
}
