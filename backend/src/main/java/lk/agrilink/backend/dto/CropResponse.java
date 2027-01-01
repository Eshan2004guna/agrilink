package lk.agrilink.backend.dto;

import lk.agrilink.backend.entity.CropStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CropResponse(
        UUID id, String cropName, UUID farmId, String farmName, UUID farmerId,
        String category, LocalDate plantingDate, LocalDate expectedHarvestDate,
        BigDecimal quantity, String unit, CropStatus status, String notes
) {}
