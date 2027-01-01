package lk.agrilink.backend.dto;
import java.time.Instant;
import java.util.UUID;

public record ReviewResponse(UUID id,UUID productId,String userName,int rating,String comment,boolean verifiedPurchase,Instant createdAt,Instant updatedAt) {}
