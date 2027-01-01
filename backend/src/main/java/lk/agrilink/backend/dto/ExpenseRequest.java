package lk.agrilink.backend.dto;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@JsonIgnoreProperties({"id","farmerId","cropName","farmName","createdAt"})
public record ExpenseRequest(@NotNull UUID cropId,@NotBlank @Size(max=50) String category,
    @NotNull @DecimalMin("0.01") @Digits(integer=11,fraction=2) BigDecimal amount,
    @Size(max=1000) String notes,LocalDate date) {}
