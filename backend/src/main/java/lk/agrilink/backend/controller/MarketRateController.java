package lk.agrilink.backend.controller;
import jakarta.validation.Valid;
import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.service.MarketRateService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
public class MarketRateController{
    private final MarketRateService service;
    public MarketRateController(MarketRateService service){this.service=service;}
    @GetMapping("/api/market-prices")
    public ApiResponse<List<MarketRateResponse>> list(@RequestParam(name="economicCentre",required=false) String centre,@RequestParam(name="category",required=false) String category,@RequestParam(name="search",required=false) String search){return ApiResponse.success("Market rates retrieved",service.list(centre,category,search));}
    @GetMapping("/api/market-prices/{id}")
    public ApiResponse<MarketRateResponse> get(@PathVariable("id") String id){return ApiResponse.success("Market rate retrieved",service.get(OrderController.parse(id)));}
    @PostMapping("/api/admin/market-prices") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MarketRateResponse> create(Authentication a,@Valid @RequestBody MarketRateRequest r){return ApiResponse.success("Market rate created",service.create(a,r));}
    @PatchMapping("/api/admin/market-prices/{id}")
    public ApiResponse<MarketRateResponse> update(Authentication a,@PathVariable("id") String id,@Valid @RequestBody MarketRateUpdate r){return ApiResponse.success("Market rate updated",service.update(a,OrderController.parse(id),r));}
    @DeleteMapping("/api/admin/market-prices/{id}")
    public ApiResponse<Void> delete(Authentication a,@PathVariable("id") String id){service.delete(a,OrderController.parse(id));return ApiResponse.success("Market rate removed",null);}
}
