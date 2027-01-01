package lk.agrilink.backend.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

@JsonIgnoreProperties({"id","productId","buyerId","userId","userName","purchaseItemId","verifiedPurchase","createdAt","updatedAt"})
public record ReviewRequest(@NotNull @DecimalMin("1") @DecimalMax("5") @Digits(integer=1,fraction=0) BigDecimal rating,@NotBlank @Size(max=1000) String comment) {}
