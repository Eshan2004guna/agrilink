package lk.agrilink.backend.dto;
import lk.agrilink.backend.entity.ProductStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ProductResponse(UUID id, String name, String description, String category,
    BigDecimal price, BigDecimal availableQuantity, String unit, UUID farmId, String farmName,
    UUID farmerId, String farmerName, String district, String location, List<String> imageUrls,
    ProductStatus status, boolean isFeatured, boolean moderationHidden, Double rating, long reviewCount, Instant createdAt) {}
