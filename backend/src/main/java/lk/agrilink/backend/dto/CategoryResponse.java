package lk.agrilink.backend.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CategoryResponse(UUID id, String name, String description, String iconName, Long cropCount, long productCount) {}
