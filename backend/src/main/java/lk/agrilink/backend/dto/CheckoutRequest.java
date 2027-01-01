package lk.agrilink.backend.dto;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@JsonIgnoreProperties({"buyerId","buyerName","buyerEmail","buyerPhone","totalAmount","status","farmerIds"})
public record CheckoutRequest(
    @NotNull UUID requestId,
    @NotBlank @Size(max=150) String deliveryName,
    @NotBlank @Pattern(regexp="^[+0-9 ()-]{7,20}$") String phone,
    @NotBlank @Size(max=100) String district,
    @NotBlank @Size(max=500) String address,
    @NotEmpty @Size(max=50) List<@NotNull @Valid Item> items
) {
    @JsonIgnoreProperties({"price","farmerId","productName","lineTotal","unit"})
    public record Item(@NotNull UUID productId, @NotNull @DecimalMin("0.001") @Digits(integer=10,fraction=3) BigDecimal quantity,
        @NotNull @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal expectedPrice,
        @NotBlank @Size(max=30) String expectedUnit) {}
}
