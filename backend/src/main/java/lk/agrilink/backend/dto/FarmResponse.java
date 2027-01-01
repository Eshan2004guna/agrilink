package lk.agrilink.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record FarmResponse(
        UUID id, String name, String description, String district, String city,
        String address, BigDecimal landSize, String landSizeUnit, String imageUrl,
        UUID farmerId, String farmerName, int cropCount, LocalDate createdAt
) {}
