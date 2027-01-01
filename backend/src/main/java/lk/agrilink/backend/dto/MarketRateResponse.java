package lk.agrilink.backend.dto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

public record MarketRateResponse(UUID id,String cropName,String cropCategory,String economicCentre,String district,String unit,String imageUrl,
    BigDecimal wholesalePrice,BigDecimal retailMarketPrice,BigDecimal agriLinkDirectPrice,BigDecimal priceChange,String trend,
    String source,Instant updatedAt,List<Point> history) {
    public record Point(Instant date,BigDecimal price){}
}
