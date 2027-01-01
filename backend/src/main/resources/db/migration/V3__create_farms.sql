-- Phase 02.1: persisted farm records. Existing authentication migrations remain unchanged.
CREATE TABLE farms (
    id UUID PRIMARY KEY,
    farmer_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(150) NOT NULL CHECK (length(trim(name)) > 0),
    description VARCHAR(2000) NOT NULL,
    district VARCHAR(100) NOT NULL CHECK (length(trim(district)) > 0),
    city VARCHAR(100) NOT NULL CHECK (length(trim(city)) > 0),
    address VARCHAR(500) NOT NULL CHECK (length(trim(address)) > 0),
    land_size NUMERIC(13,3) NOT NULL CHECK (land_size > 0),
    land_size_unit VARCHAR(20) NOT NULL CHECK (land_size_unit IN ('Acres', 'Perches', 'Hectares')),
    image_url VARCHAR(2048) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX farms_farmer_created_idx ON farms (farmer_id, created_at DESC);
