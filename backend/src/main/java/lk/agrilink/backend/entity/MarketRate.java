package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.util.UUID;

@Entity @Table(name="market_rates",uniqueConstraints=@UniqueConstraint(columnNames={"name_key","crop_category","economic_centre","district","unit"}))
public class MarketRate {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @Column(name="crop_name",nullable=false,length=150) private String cropName;
    @Column(name="name_key",nullable=false,length=150) private String nameKey;
    @Column(name="crop_category",nullable=false,length=50) private String cropCategory;
    @Column(name="economic_centre",nullable=false,length=50) private String economicCentre;
    @Column(nullable=false,length=100) private String district;
    @Column(nullable=false,length=30) private String unit;
    @Column(name="image_url",nullable=false,length=2048) private String imageUrl;
    protected MarketRate(){}
    public MarketRate(String name,String key,String category,String centre,String district,String unit,String imageUrl){
        this.cropName=name;this.nameKey=key;this.cropCategory=category;this.economicCentre=centre;this.district=district;this.unit=unit;this.imageUrl=imageUrl;
    }
    public UUID getId(){return id;}
    public String getCropName(){return cropName;}
    public String getCropCategory(){return cropCategory;}
    public String getEconomicCentre(){return economicCentre;}
    public String getDistrict(){return district;}
    public String getUnit(){return unit;}
    public String getImageUrl(){return imageUrl;}
    public void setImageUrl(String value){imageUrl=value;}
}
