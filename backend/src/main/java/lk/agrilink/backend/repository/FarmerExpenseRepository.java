package lk.agrilink.backend.repository;
import lk.agrilink.backend.entity.FarmerExpense;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface FarmerExpenseRepository extends JpaRepository<FarmerExpense,UUID>{
    List<FarmerExpense> findAllByFarmer_IdOrderByExpenseDateDescCreatedAtDesc(UUID farmerId);
    Optional<FarmerExpense> findByIdAndFarmer_Id(UUID id,UUID farmerId);
}
