package lk.agrilink.backend.repository;
import lk.agrilink.backend.entity.MarketRateObservation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface MarketRateObservationRepository extends JpaRepository<MarketRateObservation,UUID>{
    List<MarketRateObservation> findTop7ByRate_IdOrderBySequenceNoDesc(UUID id);
}
