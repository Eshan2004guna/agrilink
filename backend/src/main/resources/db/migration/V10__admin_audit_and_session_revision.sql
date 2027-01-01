ALTER TABLE users ADD COLUMN session_revision BIGINT NOT NULL DEFAULT 0;

-- Snapshot actor and target IDs: deleting a business record must not erase its audit history.
CREATE TABLE admin_audit_events (
    id UUID PRIMARY KEY,
    actor_id UUID NOT NULL,
    actor_name VARCHAR(201) NOT NULL,
    actor_role VARCHAR(20) NOT NULL,
    category VARCHAR(30) NOT NULL,
    action VARCHAR(100) NOT NULL,
    target_id UUID NOT NULL,
    details VARCHAR(300) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_admin_audit_created ON admin_audit_events (created_at DESC, id);
CREATE INDEX idx_admin_audit_actor ON admin_audit_events (actor_id);
