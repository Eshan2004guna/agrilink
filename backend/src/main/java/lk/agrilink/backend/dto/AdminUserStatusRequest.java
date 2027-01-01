package lk.agrilink.backend.dto;

import jakarta.validation.constraints.NotNull;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lk.agrilink.backend.entity.UserStatus;

@JsonIgnoreProperties(ignoreUnknown = true)
public record AdminUserStatusRequest(@NotNull UserStatus status) {}
