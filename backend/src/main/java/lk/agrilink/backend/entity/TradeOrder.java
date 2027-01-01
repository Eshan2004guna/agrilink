package lk.agrilink.backend.entity;
import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Entity
@Table(name="orders", uniqueConstraints=@UniqueConstraint(columnNames={"buyer_id","checkout_key","farmer_id"}))
public class TradeOrder {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @Column(name="order_number",nullable=false,unique=true,length=60) private String orderNumber;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="buyer_id",nullable=false,updatable=false) private User buyer;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="farmer_id",nullable=false,updatable=false) private User farmer;
    @Column(name="checkout_key",nullable=false,updatable=false) private UUID checkoutKey;
    @Column(name="request_fingerprint",nullable=false,length=64,updatable=false) private String requestFingerprint;
    @Column(name="buyer_name",nullable=false,length=201) private String buyerName;
    @Column(name="buyer_email",nullable=false,length=255) private String buyerEmail;
    @Column(name="buyer_phone",nullable=false,length=20) private String buyerPhone;
    @Column(name="delivery_name",nullable=false,length=150) private String deliveryName;
    @Column(nullable=false,length=20) private String phone;
    @Column(nullable=false,length=100) private String district;
    @Column(nullable=false,length=500) private String address;
    @Column(name="total_amount",nullable=false,precision=15,scale=2) private BigDecimal totalAmount=BigDecimal.ZERO;
    @Enumerated(EnumType.STRING) @Column(nullable=false,length=30) private OrderStatus status=OrderStatus.PENDING;
    @OneToMany(mappedBy="order",cascade=CascadeType.ALL,orphanRemoval=true)
    @OrderBy("id ASC")
    private List<TradeOrderItem> items=new ArrayList<>();
    @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt;
    @Column(name="updated_at",nullable=false) private Instant updatedAt;
    @Version @Column(nullable=false) private long version;
    protected TradeOrder() {}
    public TradeOrder(User buyer,User farmer,UUID key,String fingerprint,String deliveryName,String phone,String district,String address) {
        this.buyer=buyer; this.farmer=farmer; this.checkoutKey=key; this.requestFingerprint=fingerprint;
        this.buyerName=buyer.getFirstName()+" "+buyer.getLastName(); this.buyerEmail=buyer.getEmail(); this.buyerPhone=buyer.getPhone();
        this.deliveryName=deliveryName; this.phone=phone; this.district=district; this.address=address;
        this.orderNumber="AGRI-"+UUID.randomUUID().toString().toUpperCase(Locale.ROOT);
    }
    @PrePersist void onCreate(){createdAt=Instant.now();updatedAt=createdAt;}
    @PreUpdate void onUpdate(){updatedAt=Instant.now();}
    public void addItem(TradeOrderItem item){items.add(item);totalAmount=totalAmount.add(item.getLineTotal());}
    public UUID getId(){return id;}
    public String getOrderNumber(){return orderNumber;}
    public User getBuyer(){return buyer;}
    public User getFarmer(){return farmer;}
    public UUID getCheckoutKey(){return checkoutKey;}
    public String getRequestFingerprint(){return requestFingerprint;}
    public String getBuyerName(){return buyerName;}
    public String getBuyerEmail(){return buyerEmail;}
    public String getBuyerPhone(){return buyerPhone;}
    public String getDeliveryName(){return deliveryName;}
    public String getPhone(){return phone;}
    public String getDistrict(){return district;}
    public String getAddress(){return address;}
    public BigDecimal getTotalAmount(){return totalAmount;}
    public OrderStatus getStatus(){return status;}
    public void setStatus(OrderStatus status){this.status=status;}
    public List<TradeOrderItem> getItems(){return items;}
    public Instant getCreatedAt(){return createdAt;}
    public Instant getUpdatedAt(){return updatedAt;}
}
