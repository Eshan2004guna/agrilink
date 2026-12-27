-- AgriLink Sri Lanka - Foundation Baseline Migration
-- Safe, non-destructive initial schema marker table for verifying Flyway & PostgreSQL connectivity.
-- Domain tables (users, farms, crops, products, orders, etc.) will be added in subsequent migrations.

CREATE TABLE IF NOT EXISTS system_metadata (
    meta_key     VARCHAR(100) PRIMARY KEY,
    meta_value   VARCHAR(255) NOT NULL,
    updated_at   TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO system_metadata (meta_key, meta_value)
VALUES
    ('platform.name', 'AgriLink Sri Lanka'),
    ('schema.phase', 'foundation-v1')
ON CONFLICT (meta_key) DO NOTHING;
