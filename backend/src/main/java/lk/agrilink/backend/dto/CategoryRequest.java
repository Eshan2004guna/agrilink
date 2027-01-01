package lk.agrilink.backend.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties({"id", "cropCount", "productCount", "createdAt"})
public record CategoryRequest(
        @Size(max = 100) String name,
        @Size(max = 1000) String description,
        @Size(max = 60) @Pattern(regexp = "[A-Za-z][A-Za-z0-9-]*") String iconName
) {}
