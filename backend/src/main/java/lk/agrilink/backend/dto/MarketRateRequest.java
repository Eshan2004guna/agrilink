package lk.agrilink.backend.dto;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

@JsonIgnoreProperties({"id","source","trend","priceChange","history7Days","history","updatedAt","recordedBy"})
public record MarketRateRequest(
    @NotBlank @Size(max=150) String cropName,
    @NotBlank @Size(max=50) String cropCategory,
    @NotBlank @Size(max=50) String economicCentre,
    @NotBlank @Size(max=100) String district,
    @NotBlank @Size(max=30) String unit,
    @Size(max=2048) String imageUrl,
    @NotNull @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal wholesalePrice,
    @NotNull @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal retailMarketPrice,
    @NotNull @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal agriLinkDirectPrice
) {}
