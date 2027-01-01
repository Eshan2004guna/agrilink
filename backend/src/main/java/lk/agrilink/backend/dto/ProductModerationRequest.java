package lk.agrilink.backend.dto;
import lk.agrilink.backend.entity.ProductStatus;

public record ProductModerationRequest(Boolean isFeatured, ProductStatus status) {}
