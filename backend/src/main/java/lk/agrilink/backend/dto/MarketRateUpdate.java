package lk.agrilink.backend.dto;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

@JsonIgnoreProperties({"id","source","trend","priceChange","history7Days","history","updatedAt","recordedBy"})
public record MarketRateUpdate(
    @Size(max=150) String cropName,
    @Size(max=50) String cropCategory,
    @Size(max=50) String economicCentre,
    @Size(max=100) String district,
    @Size(max=30) String unit,
    @Size(max=2048) String imageUrl,
    @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal wholesalePrice,
    @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal retailMarketPrice,
    @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal agriLinkDirectPrice
) {}
