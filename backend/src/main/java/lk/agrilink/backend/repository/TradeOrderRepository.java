package lk.agrilink.backend.repository;
import jakarta.persistence.LockModeType;
import lk.agrilink.backend.entity.TradeOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface TradeOrderRepository extends JpaRepository<TradeOrder,UUID> {
    List<TradeOrder> findAllByBuyer_IdOrderByCreatedAtDesc(UUID id);
    List<TradeOrder> findAllByFarmer_IdOrderByCreatedAtDesc(UUID id);
    List<TradeOrder> findAllByOrderByCreatedAtDesc();
    List<TradeOrder> findAllByBuyer_IdAndCheckoutKeyOrderByCreatedAtAscIdAsc(UUID id,UUID key);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from TradeOrder o where o.id=:id")
    Optional<TradeOrder> lockById(@Param("id") UUID id);
}
