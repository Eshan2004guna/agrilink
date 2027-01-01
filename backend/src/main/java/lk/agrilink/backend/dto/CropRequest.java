package lk.agrilink.backend.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lk.agrilink.backend.entity.CropStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@JsonIgnoreProperties({"id", "farmerId", "farmName", "farmerName", "createdAt"})
public record CropRequest(
        UUID farmId,
        @Size(max = 150) String cropName,
        @Size(max = 100) String category,
        LocalDate plantingDate,
        LocalDate expectedHarvestDate,
        @Positive @Digits(integer = 10, fraction = 3) BigDecimal quantity,
        @Pattern(regexp = "kg|Packs|Pieces|Metric Tons|Bundles") String unit,
        CropStatus status,
        @Size(max = 2000) String notes
) {}
