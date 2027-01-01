package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.math.BigDecimal;
import java.time.*;
import java.util.UUID;

@Entity @Table(name="farmer_expenses")
public class FarmerExpense {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="farmer_id",nullable=false,updatable=false) private User farmer;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="crop_id") @OnDelete(action=OnDeleteAction.SET_NULL) private Crop crop;
    @Column(name="crop_name",nullable=false,length=150) private String cropName;
    @Column(name="farm_name",nullable=false,length=150) private String farmName;
    @Column(nullable=false,length=50) private String category;
    @Column(nullable=false,precision=13,scale=2) private BigDecimal amount;
    @Column(name="expense_date",nullable=false) private LocalDate expenseDate;
    @Column(nullable=false,length=1000) private String notes;
    @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt;
    protected FarmerExpense(){}
    public FarmerExpense(User farmer,Crop crop,String category,BigDecimal amount,LocalDate date,String notes){
        this.farmer=farmer;this.crop=crop;this.cropName=crop.getCropName();this.farmName=crop.getFarm().getName();
        this.category=category;this.amount=amount;this.expenseDate=date;this.notes=notes;
    }
    @PrePersist void create(){createdAt=Instant.now();}
    public UUID getId(){return id;}
    public User getFarmer(){return farmer;}
    public Crop getCrop(){return crop;}
    public String getCropName(){return cropName;}
    public String getFarmName(){return farmName;}
    public String getCategory(){return category;}
    public BigDecimal getAmount(){return amount;}
    public LocalDate getExpenseDate(){return expenseDate;}
    public String getNotes(){return notes;}
}
