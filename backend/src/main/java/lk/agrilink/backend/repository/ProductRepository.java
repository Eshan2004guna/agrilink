package lk.agrilink.backend.repository;

import lk.agrilink.backend.entity.Product;
import lk.agrilink.backend.entity.ProductStatus;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import java.util.UUID;

public interface ProductRepository extends JpaRepository<Product, UUID>, JpaSpecificationExecutor<Product> {
    Optional<Product> findByIdAndFarm_Farmer_Id(UUID id, UUID farmerId);
    long countByFarm_Id(UUID farmId);
    long countByCategory_Id(UUID categoryId);
    @Query("select count(p) from Product p where p.category.id = :id and p.status <> :archived and p.moderationHidden = false and p.farm.farmer.status = :active and p.farm.farmer.role = :farmer")
    long countVisibleByCategory(@Param("id") UUID id, @Param("archived") ProductStatus archived,
        @Param("active") UserStatus active, @Param("farmer") UserRole farmer);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Product e where e.id=:id")
    Optional<Product> lockById(@Param("id") UUID id);
}
