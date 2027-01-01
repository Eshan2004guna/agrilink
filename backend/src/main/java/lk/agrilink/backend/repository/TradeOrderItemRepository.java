package lk.agrilink.backend.repository;
import lk.agrilink.backend.entity.TradeOrderItem;
import lk.agrilink.backend.entity.OrderStatus;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface TradeOrderItemRepository extends JpaRepository<TradeOrderItem,UUID> {
    boolean existsByProduct_Id(UUID id);
    Optional<TradeOrderItem> findFirstByProduct_IdAndOrder_Buyer_IdAndOrder_StatusOrderByIdAsc(UUID productId,UUID buyerId,OrderStatus status);
}
