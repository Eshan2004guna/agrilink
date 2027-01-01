CREATE TABLE market_rates (
    id UUID PRIMARY KEY,
    crop_name VARCHAR(150) NOT NULL,
    name_key VARCHAR(150) NOT NULL,
    crop_category VARCHAR(50) NOT NULL,
    economic_centre VARCHAR(50) NOT NULL,
    district VARCHAR(100) NOT NULL,
    unit VARCHAR(30) NOT NULL,
    image_url VARCHAR(2048) NOT NULL,
    CONSTRAINT uq_market_rate_identity UNIQUE(name_key,crop_category,economic_centre,district,unit)
);
CREATE TABLE market_rate_observations (
    id UUID PRIMARY KEY,
    rate_id UUID NOT NULL REFERENCES market_rates(id) ON DELETE CASCADE,
    sequence_no BIGINT NOT NULL,
    wholesale_price NUMERIC(13,2) NOT NULL CHECK(wholesale_price > 0),
    retail_price NUMERIC(13,2) NOT NULL CHECK(retail_price > 0),
    direct_reference_price NUMERIC(13,2) NOT NULL CHECK(direct_reference_price > 0),
    recorded_by UUID NOT NULL,
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE(rate_id,sequence_no)
);
CREATE TABLE farmer_expenses (
    id UUID PRIMARY KEY,
    farmer_id UUID NOT NULL REFERENCES users(id),
    crop_id UUID REFERENCES crops(id) ON DELETE SET NULL,
    crop_name VARCHAR(150) NOT NULL,
    farm_name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK(category IN ('Seeds & Fertilizer','Labor & Irrigation','Land Preparation & Machinery','Transport & Packaging')),
    amount NUMERIC(13,2) NOT NULL CHECK(amount > 0),
    expense_date DATE NOT NULL,
    notes VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX farmer_expenses_owner_idx ON farmer_expenses(farmer_id,expense_date DESC);
CREATE INDEX farmer_expenses_crop_idx ON farmer_expenses(crop_id);
