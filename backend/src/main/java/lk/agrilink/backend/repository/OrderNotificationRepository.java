package lk.agrilink.backend.repository;
import lk.agrilink.backend.entity.OrderNotification;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface OrderNotificationRepository extends JpaRepository<OrderNotification,UUID> {
    List<OrderNotification> findAllByUser_IdOrderByCreatedAtDesc(UUID id);
    Optional<OrderNotification> findByIdAndUser_Id(UUID id,UUID userId);
}
