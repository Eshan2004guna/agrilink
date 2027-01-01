package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.FarmRequest;
import lk.agrilink.backend.dto.FarmResponse;
import lk.agrilink.backend.entity.Farm;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.exception.ApiException;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.exception.ForbiddenException;
import lk.agrilink.backend.repository.CropRepository;
import lk.agrilink.backend.repository.ProductRepository;
import lk.agrilink.backend.exception.ConflictException;
import lk.agrilink.backend.repository.FarmRepository;
import lk.agrilink.backend.repository.UserRepository;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.net.URI;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;

@Service
public class FarmService {
    private static final String DEFAULT_IMAGE = "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=800";
    private final FarmRepository farms;
    private final UserRepository users;
    private final CropRepository crops;
    private final ProductRepository products;

    public FarmService(FarmRepository farms, UserRepository users, CropRepository crops, ProductRepository products) {
        this.farms = farms;
        this.users = users;
        this.crops = crops;
        this.products = products;
    }

    private User activeUser(Authentication authentication, UserRole role) {
        if (authentication == null || !(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            throw new ForbiddenException("Authenticated account required");
        }
        User user = users.findById(principal.id())
                .orElseThrow(() -> new ForbiddenException("Authenticated account no longer exists"));
        if (user.getStatus() != UserStatus.ACTIVE || user.getRole() != role) {
            throw new ForbiddenException("Active " + role.name() + " account required");
        }
        return user;
    }

    private Farm ownedFarm(UUID id, UUID owner) {
        return farms.findByIdAndFarmer_Id(id, owner)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Farm not found"));
    }

    @Transactional(readOnly = true)
    public List<FarmResponse> list(Authentication authentication) {
        UUID owner = activeUser(authentication, UserRole.FARMER).getId();
        return responses(farms.findAllByFarmer_IdOrderByCreatedAtDesc(owner));
    }

    @Transactional(readOnly = true)
    public List<FarmResponse> listAdmin(Authentication authentication) {
        activeUser(authentication, UserRole.ADMIN);
        return responses(farms.findAllByOrderByCreatedAtDesc());
    }

    @Transactional(readOnly = true)
    public FarmResponse get(Authentication authentication, UUID id) {
        return response(ownedFarm(id, activeUser(authentication, UserRole.FARMER).getId()));
    }

    @Transactional
    public FarmResponse create(Authentication authentication, FarmRequest request) {
        Farm farm = new Farm();
        farm.setFarmer(activeUser(authentication, UserRole.FARMER));
        farm.setDescription("");
        farm.setImageUrl(DEFAULT_IMAGE);
        apply(farm, request);
        return response(farms.saveAndFlush(farm));
    }

    @Transactional
    public FarmResponse update(Authentication authentication, UUID id, FarmRequest request) {
        Farm farm = ownedFarm(id, activeUser(authentication, UserRole.FARMER).getId());
        apply(farm, request);
        return response(farms.saveAndFlush(farm));
    }

    @Transactional
    public void delete(Authentication authentication, UUID id) {
        Farm farm = ownedFarm(id, activeUser(authentication, UserRole.FARMER).getId());
        if (products.countByFarm_Id(id) > 0) throw new ConflictException("Remove product listings linked to this farm before deleting it");
        farms.delete(farm);
        farms.flush();
    }

    private static String required(String value, String label) {
        if (value == null || value.isBlank()) {
            throw new BadRequestException(label + " is required");
        }
        return value.trim();
    }

    private static String image(String value) {
        if (value.isBlank()) return DEFAULT_IMAGE;
        try {
            URI uri = URI.create(value.trim());
            if (uri.getHost() != null && uri.getUserInfo() == null &&
                    ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
                return uri.toString();
            }
        } catch (IllegalArgumentException ignored) { }
        throw new BadRequestException("Farm image must be an HTTP or HTTPS URL");
    }

    private static void apply(Farm farm, FarmRequest request) {
        farm.setName(required(request.name() == null ? farm.getName() : request.name(), "Farm name"));
        farm.setDistrict(required(request.district() == null ? farm.getDistrict() : request.district(), "District"));
        farm.setCity(required(request.city() == null ? farm.getCity() : request.city(), "City"));
        farm.setAddress(required(request.address() == null ? farm.getAddress() : request.address(), "Address"));
        if (request.landSize() != null) farm.setLandSize(request.landSize());
        if (farm.getLandSize() == null || farm.getLandSize().signum() <= 0) {
            throw new BadRequestException("Land size must be greater than zero");
        }
        farm.setLandSizeUnit(required(request.landSizeUnit() == null ? farm.getLandSizeUnit() : request.landSizeUnit(), "Land size unit"));
        if (request.description() != null) farm.setDescription(request.description().trim());
        if (request.imageUrl() != null) farm.setImageUrl(image(request.imageUrl()));
    }

    private List<FarmResponse> responses(List<Farm> records) {
        if (records.isEmpty()) return List.of();
        Map<UUID, Integer> counts = new HashMap<>();
        for (Object[] row : crops.countByFarmIds(records.stream().map(Farm::getId).toList())) {
            counts.put((UUID) row[0], Math.toIntExact(((Number) row[1]).longValue()));
        }
        return records.stream().map(farm -> response(farm, counts.getOrDefault(farm.getId(), 0))).toList();
    }

    private FarmResponse response(Farm farm) {
        return response(farm, Math.toIntExact(crops.countByFarm_Id(farm.getId())));
    }

    private FarmResponse response(Farm farm, int cropCount) {
        User owner = farm.getFarmer();
        return new FarmResponse(farm.getId(), farm.getName(), farm.getDescription(),
                farm.getDistrict(), farm.getCity(), farm.getAddress(), farm.getLandSize(),
                farm.getLandSizeUnit(), farm.getImageUrl(), owner.getId(),
                owner.getFirstName() + " " + owner.getLastName(), cropCount,
                farm.getCreatedAt().atOffset(ZoneOffset.UTC).toLocalDate());
    }
}
