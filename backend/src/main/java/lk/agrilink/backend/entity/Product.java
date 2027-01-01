package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "products")
public class Product {
    @Id @GeneratedValue @UuidGenerator
    @Column(nullable = false, updatable = false)
    private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "farm_id", nullable = false)
    private Farm farm;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;
    @Column(nullable = false, length = 150)
    private String name;
    @Column(nullable = false, length = 2000)
    private String description = "";
    @Column(nullable = false, precision = 13, scale = 2)
    private BigDecimal price;
    @Column(name = "available_quantity", nullable = false, precision = 13, scale = 3)
    private BigDecimal availableQuantity;
    @Column(nullable = false, length = 30)
    private String unit;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30)
    private ProductStatus status;
    @Column(name = "is_featured", nullable = false)
    private boolean featured;
    @Column(name = "moderation_hidden", nullable = false)
    private boolean moderationHidden;
    @ElementCollection
    @CollectionTable(name = "product_images", joinColumns = @JoinColumn(name = "product_id"))
    @OrderColumn(name = "image_position")
    @Column(name = "image_url", nullable = false, length = 2048)
    private List<String> imageUrls = new ArrayList<>();
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Version @Column(nullable = false)
    private long version;
    @PrePersist void onCreate() { createdAt = Instant.now(); updatedAt = createdAt; }
    @PreUpdate void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public Farm getFarm() { return farm; }
    public void setFarm(Farm farm) { this.farm = farm; }
    public Category getCategory() { return category; }
    public void setCategory(Category category) { this.category = category; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public BigDecimal getAvailableQuantity() { return availableQuantity; }
    public void setAvailableQuantity(BigDecimal quantity) { this.availableQuantity = quantity; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public ProductStatus getStatus() { return status; }
    public void setStatus(ProductStatus status) { this.status = status; }
    public boolean isFeatured() { return featured; }
    public void setFeatured(boolean featured) { this.featured = featured; }
    public boolean isModerationHidden() { return moderationHidden; }
    public void setModerationHidden(boolean hidden) { this.moderationHidden = hidden; }
    public List<String> getImageUrls() { return imageUrls; }
    public void setImageUrls(List<String> urls) { this.imageUrls.clear(); this.imageUrls.addAll(urls); }
    public Instant getCreatedAt() { return createdAt; }
}
