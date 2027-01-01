package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@Entity
@Table(name = "categories")
public class Category {
    @Id @GeneratedValue @UuidGenerator
    @Column(nullable = false, updatable = false)
    private UUID id;
    @Column(nullable = false, length = 100)
    private String name;
    @Column(name = "name_key", nullable = false, unique = true, length = 100)
    private String nameKey;
    @Column(nullable = false, length = 1000)
    private String description;
    @Column(name = "icon_name", nullable = false, length = 60)
    private String iconName;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Version @Column(nullable = false)
    private long version;

    @PrePersist void createTime() { createdAt = Instant.now(); updatedAt = createdAt; }
    @PreUpdate void updateTime() { updatedAt = Instant.now(); }
    public static String key(String name) { return name.trim().toLowerCase(Locale.ROOT); }

    public UUID getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name.trim(); this.nameKey = key(name); }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getIconName() { return iconName; }
    public void setIconName(String iconName) { this.iconName = iconName; }
}
