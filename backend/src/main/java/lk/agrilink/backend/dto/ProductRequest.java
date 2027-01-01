package lk.agrilink.backend.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.*;
import lk.agrilink.backend.entity.ProductStatus;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

// Server-derived owner, farm metadata, rating and featured flag cannot be written by farmers.
@JsonIgnoreProperties({"id","farmerId","farmerName","farmName","district","location","rating","isFeatured","moderationHidden","createdAt"})
public record ProductRequest(
    UUID farmId,
    @Size(max=150) String name,
    @Size(max=2000) String description,
    @Size(max=100) String category,
    @DecimalMin("0.01") @Digits(integer=11, fraction=2) BigDecimal price,
    @DecimalMin("0") @Digits(integer=10, fraction=3) BigDecimal availableQuantity,
    @Size(max=30) String unit,
    @Size(max=5) List<@NotNull @Size(max=2048) String> imageUrls,
    ProductStatus status
) {}
