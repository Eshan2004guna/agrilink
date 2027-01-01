package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="market_rate_observations",uniqueConstraints=@UniqueConstraint(columnNames={"rate_id","sequence_no"}))
public class MarketRateObservation {
    @Id @GeneratedValue @UuidGenerator private UUID id;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="rate_id",nullable=false,updatable=false)
    @OnDelete(action=OnDeleteAction.CASCADE) private MarketRate rate;
    @Column(name="sequence_no",nullable=false,updatable=false) private long sequenceNo;
    @Column(name="wholesale_price",nullable=false,precision=13,scale=2) private BigDecimal wholesalePrice;
    @Column(name="retail_price",nullable=false,precision=13,scale=2) private BigDecimal retailPrice;
    @Column(name="direct_reference_price",nullable=false,precision=13,scale=2) private BigDecimal directPrice;
    @Column(name="recorded_by",nullable=false,updatable=false) private UUID recordedBy;
    @Column(name="recorded_at",nullable=false,updatable=false) private Instant recordedAt;
    protected MarketRateObservation(){}
    public MarketRateObservation(MarketRate rate,long sequence,BigDecimal wholesale,BigDecimal retail,BigDecimal direct,UUID recordedBy){
        this.rate=rate;this.sequenceNo=sequence;this.wholesalePrice=wholesale;this.retailPrice=retail;this.directPrice=direct;this.recordedBy=recordedBy;
    }
    @PrePersist void create(){recordedAt=Instant.now();}
    public long getSequenceNo(){return sequenceNo;}
    public BigDecimal getWholesalePrice(){return wholesalePrice;}
    public BigDecimal getRetailPrice(){return retailPrice;}
    public BigDecimal getDirectPrice(){return directPrice;}
    public Instant getRecordedAt(){return recordedAt;}
}
