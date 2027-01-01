package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.CropRequest;
import lk.agrilink.backend.dto.CropResponse;
import lk.agrilink.backend.entity.Crop;
import lk.agrilink.backend.entity.Category;
import lk.agrilink.backend.entity.Farm;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.exception.ApiException;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.exception.ForbiddenException;
import lk.agrilink.backend.repository.CropRepository;
import lk.agrilink.backend.repository.CategoryRepository;
import lk.agrilink.backend.repository.FarmRepository;
import lk.agrilink.backend.repository.UserRepository;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;

@Service
public class CropService {
    private final CropRepository crops;
    private final FarmRepository farms;
    private final UserRepository users;
    private final CategoryRepository categories;
    public CropService(CropRepository crops, FarmRepository farms, UserRepository users, CategoryRepository categories) {
        this.crops = crops;
        this.farms = farms;
        this.users = users;
        this.categories = categories;
    }

    private UUID activeFarmer(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal principal)) {
            throw new ForbiddenException("Authenticated account required");
        }
        User user = users.findById(principal.id())
                .orElseThrow(() -> new ForbiddenException("Authenticated account no longer exists"));
        if (user.getRole() != UserRole.FARMER || user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Active FARMER account required");
        }
        return user.getId();
    }

    private Farm ownedFarm(UUID id, UUID owner) {
        if (id == null) throw new BadRequestException("Farm is required");
        return farms.findByIdAndFarmer_Id(id, owner)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Farm not found"));
    }

    private Crop ownedCrop(UUID id, UUID owner) {
        return crops.findByIdAndFarm_Farmer_Id(id, owner)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Crop not found"));
    }

    @Transactional(readOnly = true)
    public List<CropResponse> list(Authentication auth, UUID farmId) {
        UUID owner = activeFarmer(auth);
        // Filtering by an absent or foreign farm yields an empty list, without revealing ownership.
        List<Crop> rows = farmId == null ? crops.findAllByFarm_Farmer_IdOrderByCreatedAtDesc(owner)
                : crops.findAllByFarm_IdAndFarm_Farmer_IdOrderByCreatedAtDesc(farmId, owner);
        return rows.stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public CropResponse get(Authentication auth, UUID id) {
        return response(ownedCrop(id, activeFarmer(auth)));
    }

    @Transactional
    public CropResponse create(Authentication auth, CropRequest request) {
        UUID owner = activeFarmer(auth);
        Crop crop = new Crop();
        crop.setFarm(ownedFarm(request.farmId(), owner));
        crop.setNotes("");
        apply(crop, request);
        return response(crops.saveAndFlush(crop));
    }

    @Transactional
    public CropResponse update(Authentication auth, UUID id, CropRequest request) {
        UUID owner = activeFarmer(auth);
        Crop crop = ownedCrop(id, owner);
        if (request.farmId() != null) crop.setFarm(ownedFarm(request.farmId(), owner));
        apply(crop, request);
        return response(crops.saveAndFlush(crop));
    }

    @Transactional
    public void delete(Authentication auth, UUID id) {
        crops.delete(ownedCrop(id, activeFarmer(auth)));
        crops.flush();
    }

    private static String required(String value, String name) {
        if (value == null || value.isBlank()) throw new BadRequestException(name + " is required");
        return value.trim();
    }

    private void apply(Crop crop, CropRequest request) {
        crop.setCropName(required(request.cropName() == null ? crop.getCropName() : request.cropName(), "Crop name"));
        if (request.category() != null) {
            String key = Category.key(required(request.category(), "Category"));
            crop.setCategory(categories.findByNameKey(key)
                    .orElseThrow(() -> new BadRequestException("Unknown category; select an existing catalog category")));
        }
        if (crop.getCategory() == null) throw new BadRequestException("Category is required");
        if (request.plantingDate() != null) crop.setPlantingDate(request.plantingDate());
        if (request.expectedHarvestDate() != null) crop.setExpectedHarvestDate(request.expectedHarvestDate());
        if (crop.getPlantingDate() == null || crop.getExpectedHarvestDate() == null) {
            throw new BadRequestException("Planting and expected harvest dates are required");
        }
        if (crop.getExpectedHarvestDate().isBefore(crop.getPlantingDate())) {
            throw new BadRequestException("Expected harvest date cannot be before planting date");
        }
        if (request.quantity() != null) crop.setQuantity(request.quantity());
        if (crop.getQuantity() == null || crop.getQuantity().signum() <= 0) {
            throw new BadRequestException("Quantity must be greater than zero");
        }
        crop.setUnit(required(request.unit() == null ? crop.getUnit() : request.unit(), "Unit"));
        if (request.status() != null) crop.setStatus(request.status());
        if (crop.getStatus() == null) throw new BadRequestException("Crop status is required");
        if (request.notes() != null) crop.setNotes(request.notes().trim());
    }

    private CropResponse response(Crop crop) {
        Farm farm = crop.getFarm();
        return new CropResponse(crop.getId(), crop.getCropName(), farm.getId(), farm.getName(),
                farm.getFarmer().getId(), crop.getCategory().getName(), crop.getPlantingDate(),
                crop.getExpectedHarvestDate(), crop.getQuantity(), crop.getUnit(), crop.getStatus(), crop.getNotes());
    }
}
