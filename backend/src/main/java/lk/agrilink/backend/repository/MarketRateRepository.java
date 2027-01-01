package lk.agrilink.backend.repository;
import lk.agrilink.backend.entity.MarketRate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;

public interface MarketRateRepository extends JpaRepository<MarketRate,UUID>{
    boolean existsByNameKeyAndCropCategoryAndEconomicCentreAndDistrictAndUnit(String name,String category,String centre,String district,String unit);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from MarketRate r where r.id=:id")
    Optional<MarketRate> lockById(@Param("id") UUID id);
}
