-- Crop records derive farmer ownership through their associated persisted farm.
CREATE TABLE crops (
    id UUID PRIMARY KEY,
    farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    crop_name VARCHAR(150) NOT NULL CHECK (length(trim(crop_name)) > 0),
    category VARCHAR(100) NOT NULL CHECK (length(trim(category)) > 0),
    planting_date DATE NOT NULL,
    expected_harvest_date DATE NOT NULL CHECK (expected_harvest_date >= planting_date),
    quantity NUMERIC(13,3) NOT NULL CHECK (quantity > 0),
    unit VARCHAR(30) NOT NULL CHECK (unit IN ('kg', 'Packs', 'Pieces', 'Metric Tons', 'Bundles')),
    status VARCHAR(30) NOT NULL CHECK (status IN ('PLANNED', 'PLANTED', 'GROWING', 'READY_FOR_HARVEST', 'HARVESTED')),
    notes VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX crops_farm_created_idx ON crops (farm_id, created_at DESC);
