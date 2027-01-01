package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.exception.*;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;

@Service
public class OrderService {
    private static final BigDecimal MAX_TOTAL=new BigDecimal("999999999999.99");
    private static final BigDecimal MAX_STOCK=new BigDecimal("9999999999.999");
    private static final Set<String> DISTRICTS=Set.of("Ampara","Anuradhapura","Badulla","Batticaloa","Colombo","Galle","Gampaha","Hambantota","Jaffna","Kalutara","Kandy","Kegalle","Kilinochchi","Kurunegala","Mannar","Matale","Matara","Monaragala","Mullaitivu","Nuwara Eliya","Polonnaruwa","Puttalam","Ratnapura","Trincomalee","Vavuniya");
    private final TradeOrderRepository orders;
    private final ProductRepository products;
    private final UserRepository users;
    private final OrderNotificationRepository notifications;
    private final AdminAuditService audit;
    public OrderService(TradeOrderRepository orders,ProductRepository products,UserRepository users,OrderNotificationRepository notifications,AdminAuditService audit){
        this.audit=audit;
        this.orders=orders;this.products=products;this.users=users;this.notifications=notifications;
    }
    private User active(Authentication auth,UserRole role,boolean lock){
        if(auth==null || !(auth.getPrincipal() instanceof UserPrincipal principal)) throw new ForbiddenException("Authenticated account required");
        User user=(lock?users.lockById(principal.id()):users.findById(principal.id())).orElseThrow(()->new ForbiddenException("Account no longer exists"));
        if(user.getRole()!=role||user.getStatus()!=UserStatus.ACTIVE) throw new ForbiddenException("Active "+role+" account required");
        return user;
    }
    private TradeOrder scoped(TradeOrder order,User user){
        if(user.getRole()==UserRole.ADMIN || (user.getRole()==UserRole.BUYER && order.getBuyer().getId().equals(user.getId())) ||
            (user.getRole()==UserRole.FARMER && order.getFarmer().getId().equals(user.getId()))) return order;
        throw new ApiException(HttpStatus.NOT_FOUND,"Order not found");
    }
    private static ApiException missing(){return new ApiException(HttpStatus.NOT_FOUND,"Order not found");}

    @Transactional(readOnly=true)
    public List<OrderResponse> list(Authentication auth,UserRole role){
        User user=active(auth,role,false);
        List<TradeOrder> rows=switch(role){
            case BUYER -> orders.findAllByBuyer_IdOrderByCreatedAtDesc(user.getId());
            case FARMER -> orders.findAllByFarmer_IdOrderByCreatedAtDesc(user.getId());
            case ADMIN -> orders.findAllByOrderByCreatedAtDesc();
        };
        return rows.stream().map(this::response).toList();
    }
    @Transactional(readOnly=true)
    public OrderResponse get(Authentication auth,UserRole role,UUID id){
        return response(scoped(orders.findById(id).orElseThrow(OrderService::missing),active(auth,role,false)));
    }

    @Transactional
    public List<OrderResponse> checkout(Authentication auth,CheckoutRequest request){
        // Serialize a buyer's checkouts so concurrent retries of the same key see the committed order(s).
        User buyer=active(auth,UserRole.BUYER,true);
        String district=request.district().trim();
        if(!DISTRICTS.contains(district)) throw new BadRequestException("Choose a valid Sri Lankan district");
        // Reject repeated IDs instead of allowing each duplicate line to bypass stock checks.
        Map<UUID,CheckoutRequest.Item> items=new TreeMap<>();
        for(CheckoutRequest.Item item:request.items()){
            if(items.putIfAbsent(item.productId(),item)!=null) throw new BadRequestException("Duplicate product in cart");
        }
        String fingerprint=hash(request,items);
        List<TradeOrder> existing=orders.findAllByBuyer_IdAndCheckoutKeyOrderByCreatedAtAscIdAsc(buyer.getId(),request.requestId());
        if(!existing.isEmpty()){
            if(existing.stream().anyMatch(o->!o.getRequestFingerprint().equals(fingerprint)))
                throw new ConflictException("Checkout request already used with different details; check your order history before trying again");
            return existing.stream().map(this::response).toList();
        }
        // TreeMap order establishes a global stock-lock order across competing checkouts.
        Map<UUID,TradeOrder> byFarmer=new LinkedHashMap<>();
        BigDecimal checkoutTotal=BigDecimal.ZERO;
        for(CheckoutRequest.Item item:items.values()){
            Product product=products.lockById(item.productId()).orElseThrow(()->new ConflictException("A product is no longer available"));
            User farmer=product.getFarm().getFarmer();
            if(product.isModerationHidden()||product.getStatus()!=ProductStatus.AVAILABLE||farmer.getStatus()!=UserStatus.ACTIVE||farmer.getRole()!=UserRole.FARMER)
                throw new ConflictException("Product no longer available: "+product.getName());
            if(product.getPrice().compareTo(item.expectedPrice())!=0||!product.getUnit().equals(item.expectedUnit()))
                throw new ConflictException("Price or unit changed for "+product.getName()+". Review your cart before placing the order.");
            if(product.getAvailableQuantity().compareTo(item.quantity())<0)
                throw new ConflictException("Insufficient stock for "+product.getName());
            TradeOrder order=byFarmer.computeIfAbsent(farmer.getId(),key->new TradeOrder(buyer,farmer,request.requestId(),fingerprint,
                request.deliveryName().trim(),request.phone().trim(),district,request.address().trim()));
            TradeOrderItem line=new TradeOrderItem(order,product,item.quantity());
            if(line.getLineTotal().signum()<=0) throw new BadRequestException("Order line total is below one cent");
            checkoutTotal=checkoutTotal.add(line.getLineTotal());
            if(checkoutTotal.compareTo(MAX_TOTAL)>0) throw new BadRequestException("Checkout total exceeds allowed maximum");
            order.addItem(line);
            product.setAvailableQuantity(product.getAvailableQuantity().subtract(item.quantity()));
            if(product.getAvailableQuantity().signum()==0) product.setStatus(ProductStatus.OUT_OF_STOCK);
        }
        List<TradeOrder> saved=new ArrayList<>();
        for(TradeOrder order:byFarmer.values()){
            TradeOrder persisted=orders.saveAndFlush(order);
            notifications.save(new OrderNotification(persisted.getFarmer(),persisted,"New order received","Order "+persisted.getOrderNumber()+" is ready for confirmation."));
            notifications.save(new OrderNotification(buyer,persisted,"Order placed","Order "+persisted.getOrderNumber()+" has been placed."));
            saved.add(persisted);
        }
        return saved.stream().map(this::response).toList();
    }

    @Transactional
    public OrderResponse transition(Authentication auth,UserRole role,UUID id,OrderStatus target){
        User actor=active(auth,role,false);
        TradeOrder order=scoped(orders.lockById(id).orElseThrow(OrderService::missing),actor);
        OrderStatus previous=order.getStatus();
        if(previous==target) return response(order); // retries never restore the same stock twice
        boolean allowed=role==UserRole.BUYER
            ? target==OrderStatus.CANCELLED && (previous==OrderStatus.PENDING||previous==OrderStatus.CONFIRMED)
            : switch(previous){
                case PENDING -> target==OrderStatus.CONFIRMED||target==OrderStatus.CANCELLED;
                case CONFIRMED -> target==OrderStatus.PROCESSING||target==OrderStatus.CANCELLED;
                case PROCESSING -> target==OrderStatus.READY_FOR_DELIVERY||target==OrderStatus.CANCELLED;
                case READY_FOR_DELIVERY -> target==OrderStatus.DELIVERED;
                case DELIVERED,CANCELLED -> false;
            };
        if(!allowed) throw new ConflictException("Cannot change status from "+previous+" to "+target);
        if(target==OrderStatus.CANCELLED){
            List<TradeOrderItem> lines=new ArrayList<>(order.getItems());
            lines.sort(Comparator.comparing(line->line.getProduct().getId()));
            for(TradeOrderItem line:lines){
                Product product=products.lockById(line.getProduct().getId()).orElseThrow(()->new ConflictException("Referenced listing no longer exists"));
                BigDecimal restored=product.getAvailableQuantity().add(line.getQuantity());
                if(restored.compareTo(MAX_STOCK)>0) throw new ConflictException("Stock limit exceeded; lower listing stock before cancellation");
                product.setAvailableQuantity(restored);
                if(product.getStatus()!=ProductStatus.ARCHIVED) product.setStatus(ProductStatus.AVAILABLE);
            }
        }
        order.setStatus(target);
        TradeOrder updated=orders.saveAndFlush(order);
        String message="Order "+updated.getOrderNumber()+" is now "+target+".";
        notifications.save(new OrderNotification(updated.getBuyer(),updated,"Order status updated",message));
        if(role!=UserRole.FARMER) notifications.save(new OrderNotification(updated.getFarmer(),updated,"Order status updated",message));
        if(role==UserRole.ADMIN) audit.record(auth,"ORDER","Updated order status",id,previous.name()+" → "+target.name());
        return response(updated);
    }
    private OrderResponse response(TradeOrder o){
        UUID farmer=o.getFarmer().getId();
        List<OrderResponse.Item> lines=o.getItems().stream().map(i->new OrderResponse.Item(i.getId(),i.getProduct().getId(),i.getProductName(),i.getImageUrl(),i.getPrice(),i.getQuantity(),i.getUnit(),farmer,i.getFarmerName(),i.getLineTotal())).toList();
        return new OrderResponse(o.getId(),o.getOrderNumber(),o.getBuyer().getId(),o.getBuyerName(),o.getBuyerEmail(),o.getBuyerPhone(),List.of(farmer),o.getDeliveryName(),o.getPhone(),o.getDistrict(),o.getAddress(),lines,o.getTotalAmount(),o.getStatus(),o.getCreatedAt(),o.getUpdatedAt());
    }
    private static String hash(CheckoutRequest r,Map<UUID,CheckoutRequest.Item> items){
        StringBuilder value=new StringBuilder();
        for(String field:List.of(r.deliveryName().trim(),r.phone().trim(),r.district().trim(),r.address().trim())) value.append(field.length()).append(':').append(field);
        for(CheckoutRequest.Item i:items.values()) value.append('|').append(i.productId()).append(':').append(i.quantity().stripTrailingZeros().toPlainString()).append(':').append(i.expectedPrice().stripTrailingZeros().toPlainString()).append(':').append(i.expectedUnit().length()).append(':').append(i.expectedUnit());
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.toString().getBytes(StandardCharsets.UTF_8)));}
        catch(NoSuchAlgorithmException ex){throw new IllegalStateException(ex);}
    }
}
