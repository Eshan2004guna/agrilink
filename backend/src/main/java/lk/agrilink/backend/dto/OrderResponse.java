package lk.agrilink.backend.dto;
import lk.agrilink.backend.entity.OrderStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
public record OrderResponse(UUID id,String orderNumber,UUID buyerId,String buyerName,String buyerEmail,String buyerPhone,
    List<UUID> farmerIds,String deliveryName,String phone,String district,String address,List<Item> items,
    BigDecimal totalAmount,OrderStatus status,Instant createdAt,Instant updatedAt) {
    public record Item(UUID id,UUID productId,String productName,String imageUrl,BigDecimal price,BigDecimal quantity,
        String unit,UUID farmerId,String farmerName,BigDecimal lineTotal) {}
}
