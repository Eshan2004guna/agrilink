package lk.agrilink.backend.dto;
import jakarta.validation.constraints.NotNull;
import lk.agrilink.backend.entity.OrderStatus;
public record OrderStatusRequest(@NotNull OrderStatus status) {}
