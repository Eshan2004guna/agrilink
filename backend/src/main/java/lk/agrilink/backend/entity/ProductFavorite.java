package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="product_favorites",uniqueConstraints=@UniqueConstraint(columnNames={"buyer_id","product_id"}))
public class ProductFavorite {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @OnDelete(action=OnDeleteAction.CASCADE) @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="buyer_id",nullable=false,updatable=false) private User buyer;
    @OnDelete(action=OnDeleteAction.CASCADE) @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="product_id",nullable=false,updatable=false) private Product product;
    @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt;
    protected ProductFavorite(){}
    public ProductFavorite(User buyer,Product product){this.buyer=buyer;this.product=product;}
    @PrePersist void created(){createdAt=Instant.now();}
    public Product getProduct(){return product;}
}
