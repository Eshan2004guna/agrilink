package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="product_reviews",uniqueConstraints=@UniqueConstraint(columnNames={"buyer_id","product_id"}))
public class ProductReview {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="product_id",nullable=false,updatable=false) private Product product;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="buyer_id",nullable=false,updatable=false) private User buyer;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="purchase_item_id",nullable=false,updatable=false) private TradeOrderItem purchaseItem;
    @Column(name="display_name",nullable=false,length=103) private String displayName;
    @Column(nullable=false) private int rating;
    @Column(name="review_text",nullable=false,length=1000) private String comment;
    @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt;
    @Column(name="updated_at",nullable=false) private Instant updatedAt;
    protected ProductReview(){}
    public ProductReview(Product product,User buyer,TradeOrderItem proof,int rating,String comment){
        this.product=product;this.buyer=buyer;this.purchaseItem=proof;
        String last=buyer.getLastName();
        this.displayName=buyer.getFirstName()+(last.isBlank()?"":" "+last.substring(0,1)+".");
        update(rating,comment);
    }
    @PrePersist void created(){createdAt=Instant.now();updatedAt=createdAt;}
    @PreUpdate void updated(){updatedAt=Instant.now();}
    public void update(int rating,String comment){this.rating=rating;this.comment=comment;}
    public UUID getId(){return id;}
    public Product getProduct(){return product;}
    public String getDisplayName(){return displayName;}
    public int getRating(){return rating;}
    public String getComment(){return comment;}
    public Instant getCreatedAt(){return createdAt;}
    public Instant getUpdatedAt(){return updatedAt;}
}
