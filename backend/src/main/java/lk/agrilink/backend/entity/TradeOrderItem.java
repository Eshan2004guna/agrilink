package lk.agrilink.backend.entity;
import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.math.*;
import java.util.UUID;

@Entity
@Table(name="order_items",uniqueConstraints=@UniqueConstraint(columnNames={"order_id","product_id"}))
public class TradeOrderItem {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="order_id",nullable=false,updatable=false) private TradeOrder order;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="product_id",nullable=false,updatable=false) private Product product;
    @Column(name="product_name",nullable=false,length=150) private String productName;
    @Column(name="image_url",nullable=false,length=2048) private String imageUrl;
    @Column(nullable=false,length=30) private String unit;
    @Column(nullable=false,precision=13,scale=2) private BigDecimal price;
    @Column(nullable=false,precision=13,scale=3) private BigDecimal quantity;
    @Column(name="line_total",nullable=false,precision=15,scale=2) private BigDecimal lineTotal;
    @Column(name="farmer_name",nullable=false,length=201) private String farmerName;
    protected TradeOrderItem(){}
    public TradeOrderItem(TradeOrder order,Product product,BigDecimal quantity){
        this.order=order;this.product=product;this.quantity=quantity;this.productName=product.getName();
        this.imageUrl=product.getImageUrls().isEmpty()?"":product.getImageUrls().getFirst();this.unit=product.getUnit();
        this.price=product.getPrice();this.lineTotal=price.multiply(quantity).setScale(2,RoundingMode.HALF_UP);
        User farmer=order.getFarmer();this.farmerName=farmer.getFirstName()+" "+farmer.getLastName();
    }
    public UUID getId(){return id;}
    public Product getProduct(){return product;}
    public String getProductName(){return productName;}
    public String getImageUrl(){return imageUrl;}
    public String getUnit(){return unit;}
    public BigDecimal getPrice(){return price;}
    public BigDecimal getQuantity(){return quantity;}
    public BigDecimal getLineTotal(){return lineTotal;}
    public String getFarmerName(){return farmerName;}
}
