package lk.agrilink.backend.repository;

import lk.agrilink.backend.entity.ProductFavorite;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface ProductFavoriteRepository extends JpaRepository<ProductFavorite,UUID> {
    List<ProductFavorite> findAllByBuyer_IdOrderByCreatedAtDesc(UUID buyerId);
    Optional<ProductFavorite> findByBuyer_IdAndProduct_Id(UUID buyerId,UUID productId);
}
