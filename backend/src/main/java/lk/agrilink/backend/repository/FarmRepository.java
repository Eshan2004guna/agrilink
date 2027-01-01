package lk.agrilink.backend.repository;

import lk.agrilink.backend.entity.Farm;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FarmRepository extends JpaRepository<Farm, UUID> {
    @EntityGraph(attributePaths = "farmer")
    List<Farm> findAllByFarmer_IdOrderByCreatedAtDesc(UUID farmerId);
    @EntityGraph(attributePaths = "farmer")
    List<Farm> findAllByOrderByCreatedAtDesc();
    @EntityGraph(attributePaths = "farmer")
    Optional<Farm> findByIdAndFarmer_Id(UUID id, UUID farmerId);
}
