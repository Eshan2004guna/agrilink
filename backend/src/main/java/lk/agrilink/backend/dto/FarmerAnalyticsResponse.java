package lk.agrilink.backend.dto;
import lk.agrilink.backend.entity.CropStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

public record FarmerAnalyticsResponse(UUID farmerId,Overview overview,List<CropCosts> crops,List<Expense> expenses,List<ProductSales> productSales){
    public record Overview(BigDecimal totalRevenue,BigDecimal pendingOrderValue,BigDecimal totalExpenses,BigDecimal netContribution,
        BigDecimal contributionMarginPercent,long totalOrders,long deliveredOrders,long activeCropsCount){}
    public record CropCosts(UUID cropId,String cropName,String farmName,CropStatus status,BigDecimal recordedQuantity,String unit,
        BigDecimal totalExpenses,Map<String,BigDecimal> expensesByCategory){}
    public record Expense(UUID id,UUID farmerId,UUID cropId,String cropName,String farmName,String category,BigDecimal amount,LocalDate date,String notes){}
    public record ProductSales(UUID productId,String productName,String unit,BigDecimal quantity,BigDecimal totalRevenue){}
}
