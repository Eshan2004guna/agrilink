package lk.agrilink.backend.controller;
import jakarta.validation.Valid;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.dto.FarmerAnalyticsResponse.Expense;
import lk.agrilink.backend.service.FarmerAnalyticsService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/farmer")
public class FarmerAnalyticsController {
    private final FarmerAnalyticsService service;
    public FarmerAnalyticsController(FarmerAnalyticsService service){this.service=service;}
    @GetMapping("/analytics")
    public ApiResponse<FarmerAnalyticsResponse> analytics(Authentication a){return ApiResponse.success("Analytics retrieved",service.analytics(a));}
    @PostMapping("/expenses") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Expense> create(Authentication a,@Valid @RequestBody ExpenseRequest r){return ApiResponse.success("Expense recorded",service.create(a,r));}
    @DeleteMapping("/expenses/{id}")
    public ApiResponse<Void> delete(Authentication a,@PathVariable("id") String id){service.delete(a,OrderController.parse(id));return ApiResponse.success("Expense removed",null);}
}
