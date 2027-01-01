package lk.agrilink.backend.dto;
import java.time.Instant;
import java.util.UUID;
public record OrderNotificationResponse(UUID id,UUID userId,String title,String message,String type,boolean isRead,Instant createdAt,UUID orderId) {}
