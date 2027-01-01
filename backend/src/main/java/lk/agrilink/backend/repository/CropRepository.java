package lk.agrilink.backend.repository;

import lk.agrilink.backend.entity.Crop;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CropRepository extends JpaRepository<Crop, UUID> {
    @EntityGraph(attributePaths = {"farm", "farm.farmer", "category"})
    List<Crop> findAllByFarm_Farmer_IdOrderByCreatedAtDesc(UUID farmerId);
    @EntityGraph(attributePaths = {"farm", "farm.farmer", "category"})
    List<Crop> findAllByFarm_IdAndFarm_Farmer_IdOrderByCreatedAtDesc(UUID farmId, UUID farmerId);
    @EntityGraph(attributePaths = {"farm", "farm.farmer", "category"})
    Optional<Crop> findByIdAndFarm_Farmer_Id(UUID id, UUID farmerId);
    long countByFarm_Id(UUID farmId);
    long countByCategory_Id(UUID categoryId);

    @Query("select c.farm.id, count(c) from Crop c where c.farm.id in :farmIds group by c.farm.id")
    List<Object[]> countByFarmIds(@Param("farmIds") Collection<UUID> farmIds);
}
