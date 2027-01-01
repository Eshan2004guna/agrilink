package lk.agrilink.backend.repository;

import lk.agrilink.backend.entity.ProductReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.*;

public interface ProductReviewRepository extends JpaRepository<ProductReview,UUID> {
    List<ProductReview> findAllByProduct_IdOrderByCreatedAtDesc(UUID productId);
    Optional<ProductReview> findByBuyer_IdAndProduct_Id(UUID buyerId,UUID productId);
    interface RatingSummary { Double getAverageRating(); long getReviewCount(); }
    @Query("select avg(r.rating) as averageRating, count(r) as reviewCount from ProductReview r where r.product.id=:id")
    RatingSummary summarize(@Param("id") UUID id);
}
