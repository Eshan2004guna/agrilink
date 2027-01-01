package lk.agrilink.backend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.UuidGenerator;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "admin_audit_events")
public class AdminAuditEvent {
    @Id @GeneratedValue @UuidGenerator
    private UUID id;
    @Column(name="actor_id", nullable=false, updatable=false)
    private UUID actorId;
    @Column(name="actor_name", nullable=false, updatable=false, length=201)
    private String actorName;
    @Enumerated(EnumType.STRING)
    @Column(name="actor_role", nullable=false, updatable=false, length=20)
    private UserRole actorRole;
    @Column(nullable=false, updatable=false, length=30)
    private String category;
    @Column(nullable=false, updatable=false, length=100)
    private String action;
    @Column(name="target_id", nullable=false, updatable=false)
    private UUID targetId;
    @Column(nullable=false, updatable=false, length=300)
    private String details;
    @Column(name="created_at", nullable=false, updatable=false)
    private Instant createdAt;

    protected AdminAuditEvent() {}
    public AdminAuditEvent(User actor, String category, String action, UUID targetId, String details) {
        this.actorId=actor.getId();
        this.actorName=actor.getFirstName()+" "+actor.getLastName();
        this.actorRole=actor.getRole();
        this.category=category;
        this.action=action;
        this.targetId=targetId;
        this.details=details;
        this.createdAt=Instant.now();
    }
    public UUID getId(){return id;}
    public UUID getActorId(){return actorId;}
    public String getActorName(){return actorName;}
    public UserRole getActorRole(){return actorRole;}
    public String getCategory(){return category;}
    public String getAction(){return action;}
    public UUID getTargetId(){return targetId;}
    public String getDetails(){return details;}
    public Instant getCreatedAt(){return createdAt;}
}
