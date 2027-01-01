package lk.agrilink.backend.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Null fields are omitted on PATCH; required fields are checked by the service on creation. */
@JsonIgnoreProperties({"id", "farmerId", "farmerName", "cropCount", "createdAt"})
public record FarmRequest(
        @Size(max = 150) String name,
        @Size(max = 2000) String description,
        @Size(max = 100) String district,
        @Size(max = 100) String city,
        @Size(max = 500) String address,
        @Positive @Digits(integer = 10, fraction = 3) BigDecimal landSize,
        @Pattern(regexp = "Acres|Perches|Hectares") String landSizeUnit,
        @Size(max = 2048) String imageUrl
) {}
