package lk.agrilink.backend.entity;
import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="order_notifications")
public class OrderNotification {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="user_id",nullable=false,updatable=false) private User user;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="order_id",nullable=false,updatable=false) private TradeOrder order;
    @Column(nullable=false,length=150) private String title;
    @Column(nullable=false,length=500) private String message;
    @Column(name="is_read",nullable=false) private boolean read;
    @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt;
    protected OrderNotification(){}
    public OrderNotification(User user,TradeOrder order,String title,String message){this.user=user;this.order=order;this.title=title;this.message=message;}
    @PrePersist void created(){createdAt=Instant.now();}
    public UUID getId(){return id;}
    public User getUser(){return user;}
    public TradeOrder getOrder(){return order;}
    public String getTitle(){return title;}
    public String getMessage(){return message;}
    public boolean isRead(){return read;}
    public void setRead(boolean read){this.read=read;}
    public Instant getCreatedAt(){return createdAt;}
}
