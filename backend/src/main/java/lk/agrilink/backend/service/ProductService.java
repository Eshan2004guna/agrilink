package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.exception.*;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.net.URI;
import java.util.*;

@Service
public class ProductService {
    private static final Set<String> UNITS = Set.of("kg", "Packs", "Pieces", "Metric Tons", "Bundles");
    private static final String DEFAULT_IMAGE = "https://images.unsplash.com/photo-1598170845058-12ef4a457939?auto=format&fit=crop&q=80&w=800";
    private final ProductRepository products;
    private final FarmRepository farms;
    private final CategoryRepository categories;
    private final UserRepository users;
    private final TradeOrderItemRepository orderItems;
    private final ProductReviewRepository reviews;
    private final AdminAuditService audit;
    public ProductService(ProductRepository products, FarmRepository farms, CategoryRepository categories, UserRepository users, TradeOrderItemRepository orderItems, ProductReviewRepository reviews, AdminAuditService audit) {
        this.audit=audit;
        this.products = products; this.farms = farms; this.categories = categories; this.users = users; this.orderItems = orderItems; this.reviews = reviews;
    }
    private UUID active(Authentication auth, UserRole role) {
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal principal))
            throw new ForbiddenException("Authenticated account required");
        User account = users.findById(principal.id()).orElseThrow(() -> new ForbiddenException("Account no longer exists"));
        if (account.getRole() != role || account.getStatus() != UserStatus.ACTIVE)
            throw new ForbiddenException("Active " + role + " account required");
        return account.getId();
    }
    private Product find(UUID id) {
        return products.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
    }
    private Product owned(UUID id, UUID owner) {
        return products.findByIdAndFarm_Farmer_Id(id,owner).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
    }
    private Product lock(UUID id) {
        return products.lockById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,"Product not found"));
    }
    private Product lockOwned(UUID id, UUID owner) {
        Product p=lock(id);
        if(!p.getFarm().getFarmer().getId().equals(owner)) throw new ApiException(HttpStatus.NOT_FOUND,"Product not found");
        return p;
    }
    private Farm farm(UUID id, UUID owner) {
        if (id == null) throw new BadRequestException("Farm is required");
        return farms.findByIdAndFarmer_Id(id,owner).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,"Farm not found"));
    }
    static boolean visible(Product p) {
        return !p.isModerationHidden() && p.getStatus() != ProductStatus.ARCHIVED && p.getFarm().getFarmer().getStatus() == UserStatus.ACTIVE
            && p.getFarm().getFarmer().getRole() == UserRole.FARMER;
    }
    private static Specification<Product> publicScope() {
        return (root, query, cb) -> cb.and(cb.notEqual(root.get("status"),ProductStatus.ARCHIVED), cb.isFalse(root.get("moderationHidden")),
            cb.equal(root.get("farm").get("farmer").get("status"),UserStatus.ACTIVE),
            cb.equal(root.get("farm").get("farmer").get("role"),UserRole.FARMER));
    }
    @Transactional(readOnly=true)
    public List<ProductResponse> listPublic(String search, String category, String district, BigDecimal minPrice,
            BigDecimal maxPrice, Boolean featured, String sort) {
        if ((minPrice != null && minPrice.signum() < 0) || (maxPrice != null && maxPrice.signum() < 0)
                || (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0))
            throw new BadRequestException("Invalid price range");
        Specification<Product> spec = publicScope();
        if (category != null && !category.isBlank() && !category.equalsIgnoreCase("All"))
            spec = spec.and((root,q,cb) -> cb.equal(root.get("category").get("nameKey"),Category.key(category)));
        if (district != null && !district.isBlank() && !district.equalsIgnoreCase("All") && !district.equalsIgnoreCase("All Districts"))
            spec = spec.and((root,q,cb) -> cb.equal(cb.lower(root.get("farm").get("district")),district.trim().toLowerCase(Locale.ROOT)));
        if (minPrice != null) spec = spec.and((root,q,cb) -> cb.ge(root.get("price"),minPrice));
        if (maxPrice != null) spec = spec.and((root,q,cb) -> cb.le(root.get("price"),maxPrice));
        if (Boolean.TRUE.equals(featured)) spec = spec.and((root,q,cb) -> cb.isTrue(root.get("featured")));
        if (search != null && !search.isBlank()) {
            if (search.length() > 200) throw new BadRequestException("Search term is too long");
            String like = "%" + search.trim().toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_") + "%";
            spec = spec.and((root,q,cb) -> cb.or(
                cb.like(cb.lower(root.get("name")),like,'!'), cb.like(cb.lower(root.get("description")),like,'!'),
                cb.like(cb.lower(root.get("category").get("name")),like,'!'),
                cb.like(cb.lower(root.get("farm").get("district")),like,'!'),
                cb.like(cb.lower(cb.concat(cb.concat(root.get("farm").get("farmer").<String>get("firstName")," "),root.get("farm").get("farmer").<String>get("lastName"))),like,'!')));
        }
        Sort order = switch (sort == null ? "newest" : sort) {
            case "price-low" -> Sort.by("price").ascending();
            case "price-high" -> Sort.by("price").descending();
            case "name" -> Sort.by("name").ascending();
            case "newest" -> Sort.by("createdAt").descending();
            default -> throw new BadRequestException("Invalid product sort");
        };
        return products.findAll(spec, order.and(Sort.by("id"))).stream().map(this::response).toList();
    }
    @Transactional(readOnly=true)
    public ProductResponse getPublic(UUID id) {
        Product p = find(id);
        if (!visible(p)) throw new ApiException(HttpStatus.NOT_FOUND,"Product not found");
        return response(p);
    }
    @Transactional(readOnly=true)
    public List<ProductResponse> listFarmer(Authentication auth) {
        UUID owner = active(auth,UserRole.FARMER);
        Specification<Product> spec = (root,q,cb) -> cb.equal(root.get("farm").get("farmer").get("id"),owner);
        return products.findAll(spec,Sort.by("createdAt").descending()).stream().map(this::response).toList();
    }
    @Transactional(readOnly=true)
    public ProductResponse getFarmer(Authentication auth, UUID id) { return response(owned(id,active(auth,UserRole.FARMER))); }
    @Transactional(readOnly=true)
    public List<ProductResponse> listAdmin(Authentication auth) {
        active(auth,UserRole.ADMIN);
        return products.findAll(Sort.by("createdAt").descending()).stream().map(this::response).toList();
    }
    @Transactional
    public ProductResponse create(Authentication auth, ProductRequest r) {
        UUID owner = active(auth,UserRole.FARMER);
        Product p = new Product();
        p.setFarm(farm(r.farmId(),owner));
        p.setImageUrls(List.of(DEFAULT_IMAGE));
        apply(p,r,owner);
        return response(products.saveAndFlush(p));
    }
    @Transactional
    public ProductResponse update(Authentication auth, UUID id, ProductRequest r) {
        UUID owner = active(auth,UserRole.FARMER);
        Product p = lockOwned(id,owner);
        apply(p,r,owner);
        return response(products.saveAndFlush(p));
    }
    @Transactional
    public ProductResponse moderate(Authentication auth, UUID id, ProductModerationRequest r) {
        active(auth,UserRole.ADMIN);
        Product p = lock(id);
        if (r.isFeatured() != null) p.setFeatured(r.isFeatured());
        if (r.status() != null) {
            p.setModerationHidden(r.status() == ProductStatus.ARCHIVED);
            if (r.status() != ProductStatus.ARCHIVED) p.setStatus(statusFor(p,r.status()));
        }
        products.saveAndFlush(p);
        audit.record(auth,"PRODUCT","Moderated product",id,"Requested status: "+r.status()+"; featured: "+r.isFeatured());
        return response(p);
    }
    @Transactional
    public void deleteFarmer(Authentication auth,UUID id) { deleteListing(lockOwned(id,active(auth,UserRole.FARMER))); }
    @Transactional
    public void deleteAdmin(Authentication auth,UUID id) { active(auth,UserRole.ADMIN); deleteListing(lock(id)); audit.record(auth,"PRODUCT","Deleted product",id,"Listing deleted"); }
    private void deleteListing(Product product) {
        if(orderItems.existsByProduct_Id(product.getId())) throw new ConflictException("Product has order history; archive it instead");
        products.delete(product);products.flush();
    }

    private void apply(Product p, ProductRequest r, UUID owner) {
        if (r.farmId() != null) p.setFarm(farm(r.farmId(),owner));
        if (r.category() != null) p.setCategory(categories.findByNameKey(Category.key(required(r.category(),"Category")))
            .orElseThrow(() -> new BadRequestException("Unknown category")));
        if (p.getCategory() == null) throw new BadRequestException("Category is required");
        p.setName(required(r.name() == null ? p.getName() : r.name(),"Product name"));
        if (r.description() != null) p.setDescription(r.description().trim());
        if (r.price() != null) p.setPrice(r.price());
        if (p.getPrice() == null || p.getPrice().signum() <= 0) throw new BadRequestException("Price must be greater than zero");
        if (r.availableQuantity() != null) p.setAvailableQuantity(r.availableQuantity());
        if (p.getAvailableQuantity() == null || p.getAvailableQuantity().signum() < 0)
            throw new BadRequestException("Stock must be zero or greater");
        String unit=required(r.unit() == null ? p.getUnit() : r.unit(),"Unit");
        if(p.getId()!=null && !unit.equals(p.getUnit()) && orderItems.existsByProduct_Id(p.getId()))
            throw new ConflictException("Product has order history; create a new listing to change its unit");
        p.setUnit(unit);
        if (!UNITS.contains(p.getUnit())) throw new BadRequestException("Invalid product unit");
        if (r.imageUrls() != null) {
            List<String> images = r.imageUrls().stream().filter(url -> !url.isBlank()).map(ProductService::image).toList();
            p.setImageUrls(images.isEmpty() ? List.of(DEFAULT_IMAGE) : images);
        }
        p.setStatus(statusFor(p,r.status() == null ? p.getStatus() : r.status()));
    }
    private static ProductStatus statusFor(Product p, ProductStatus requested) {
        if (requested == ProductStatus.ARCHIVED) return ProductStatus.ARCHIVED;
        return p.getAvailableQuantity().signum() == 0 ? ProductStatus.OUT_OF_STOCK : ProductStatus.AVAILABLE;
    }
    private static String required(String v,String label) {
        if (v == null || v.isBlank()) throw new BadRequestException(label + " is required");
        return v.trim();
    }
    private static String image(String raw) {
        try {
            URI uri = URI.create(raw.trim());
            if (uri.getHost() != null && uri.getUserInfo() == null && ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme())))
                return uri.toString();
        } catch (IllegalArgumentException ignored) {}
        throw new BadRequestException("Product images must use HTTP or HTTPS URLs");
    }
    private ProductResponse response(Product p) {
        Farm f = p.getFarm(); User owner = f.getFarmer();
        var summary=reviews.summarize(p.getId());
        Double rating=summary.getAverageRating()==null?null:Math.round(summary.getAverageRating()*10.0)/10.0;
        return new ProductResponse(p.getId(),p.getName(),p.getDescription(),p.getCategory().getName(),p.getPrice(),p.getAvailableQuantity(),
            p.getUnit(),f.getId(),f.getName(),owner.getId(),owner.getFirstName()+" "+owner.getLastName(),f.getDistrict(),
            f.getCity()+", "+f.getDistrict(),List.copyOf(p.getImageUrls()),p.isModerationHidden() ? ProductStatus.ARCHIVED : p.getStatus(),p.isFeatured(),p.isModerationHidden(),rating,summary.getReviewCount(),p.getCreatedAt());
    }
}
