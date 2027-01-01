package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.dto.FarmerAnalyticsResponse.*;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import lk.agrilink.backend.exception.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.math.*;
import java.time.*;
import java.util.*;

@Service
public class FarmerAnalyticsService {
    private static final Set<String> CATEGORIES=Set.of("Seeds & Fertilizer","Labor & Irrigation","Land Preparation & Machinery","Transport & Packaging");
    private static final ZoneId SRI_LANKA=ZoneId.of("Asia/Colombo");
    private final FarmerExpenseRepository expenses;
    private final CropRepository crops;
    private final TradeOrderRepository orders;
    private final UserRepository users;
    public FarmerAnalyticsService(FarmerExpenseRepository expenses,CropRepository crops,TradeOrderRepository orders,UserRepository users){
        this.expenses=expenses;this.crops=crops;this.orders=orders;this.users=users;
    }
    private User farmer(Authentication auth,boolean lock){
        if(auth==null||!(auth.getPrincipal() instanceof UserPrincipal p))throw new ForbiddenException("Authenticated account required");
        User user=(lock?users.lockById(p.id()):users.findById(p.id())).orElseThrow(()->new ForbiddenException("Account no longer exists"));
        if(user.getRole()!=UserRole.FARMER||user.getStatus()!=UserStatus.ACTIVE)throw new ForbiddenException("Active FARMER account required");
        return user;
    }
    private Expense expense(FarmerExpense e){
        return new Expense(e.getId(),e.getFarmer().getId(),e.getCrop()==null?null:e.getCrop().getId(),e.getCropName(),e.getFarmName(),e.getCategory(),e.getAmount(),e.getExpenseDate(),e.getNotes());
    }
    @Transactional
    public Expense create(Authentication auth,ExpenseRequest in){
        User owner=farmer(auth,true);
        Crop crop=crops.findByIdAndFarm_Farmer_Id(in.cropId(),owner.getId()).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Crop not found"));
        if(!CATEGORIES.contains(in.category()))throw new BadRequestException("Invalid expense category");
        LocalDate today=LocalDate.now(SRI_LANKA),date=in.date()==null?today:in.date();
        if(date.isAfter(today))throw new BadRequestException("Expense date cannot be in the future");
        return expense(expenses.saveAndFlush(new FarmerExpense(owner,crop,in.category(),in.amount(),date,in.notes()==null?"":in.notes().trim())));
    }
    @Transactional
    public void delete(Authentication auth,UUID id){
        User owner=farmer(auth,true);
        expenses.delete(expenses.findByIdAndFarmer_Id(id,owner.getId()).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Expense not found")));
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public FarmerAnalyticsResponse analytics(Authentication auth){
        UUID id=farmer(auth,false).getId();
        List<Expense> allExpenses=expenses.findAllByFarmer_IdOrderByExpenseDateDescCreatedAtDesc(id).stream().map(this::expense).toList();
        List<Crop> ownedCrops=crops.findAllByFarm_Farmer_IdOrderByCreatedAtDesc(id);
        Map<UUID,Map<String,BigDecimal>> grouped=new HashMap<>();
        BigDecimal costs=BigDecimal.ZERO;
        for(Expense e:allExpenses){
            costs=costs.add(e.amount());
            if(e.cropId()!=null)grouped.computeIfAbsent(e.cropId(),k->new TreeMap<>()).merge(e.category(),e.amount(),BigDecimal::add);
        }
        List<CropCosts> cropCosts=ownedCrops.stream().map(c->{
            Map<String,BigDecimal> totals=grouped.getOrDefault(c.getId(),Map.of());
            BigDecimal cost=totals.values().stream().reduce(BigDecimal.ZERO,BigDecimal::add);
            return new CropCosts(c.getId(),c.getCropName(),c.getFarm().getName(),c.getStatus(),c.getQuantity(),c.getUnit(),cost,totals);
        }).toList();
        List<TradeOrder> sellerOrders=orders.findAllByFarmer_IdOrderByCreatedAtDesc(id);
        BigDecimal revenue=BigDecimal.ZERO,pending=BigDecimal.ZERO;long delivered=0;
        Map<UUID,ProductSales> sales=new LinkedHashMap<>();
        for(TradeOrder order:sellerOrders){
            if(order.getStatus()==OrderStatus.DELIVERED){
                delivered++;revenue=revenue.add(order.getTotalAmount());
                for(TradeOrderItem line:order.getItems()){
                    UUID productId=line.getProduct().getId();
                    ProductSales previous=sales.get(productId);
                    sales.put(productId,previous==null?new ProductSales(productId,line.getProductName(),line.getUnit(),line.getQuantity(),line.getLineTotal()):
                        new ProductSales(productId,previous.productName(),previous.unit(),previous.quantity().add(line.getQuantity()),previous.totalRevenue().add(line.getLineTotal())));
                }
            }else if(order.getStatus()!=OrderStatus.CANCELLED)pending=pending.add(order.getTotalAmount());
        }
        BigDecimal net=revenue.subtract(costs);
        BigDecimal margin=revenue.signum()==0?null:net.multiply(BigDecimal.valueOf(100)).divide(revenue,1,RoundingMode.HALF_UP);
        var overview=new Overview(revenue,pending,costs,net,margin,sellerOrders.size(),delivered,ownedCrops.stream().filter(c->c.getStatus()!=CropStatus.HARVESTED).count());
        return new FarmerAnalyticsResponse(id,overview,cropCosts,allExpenses,sales.values().stream().sorted(Comparator.comparing(ProductSales::totalRevenue).reversed()).toList());
    }
}
