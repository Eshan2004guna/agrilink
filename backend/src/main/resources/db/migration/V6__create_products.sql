-- Real marketplace listings. Farm and category deletion is restricted while any listing refers to them.
CREATE TABLE products (
    id UUID PRIMARY KEY,
    farm_id UUID NOT NULL REFERENCES farms(id),
    category_id UUID NOT NULL REFERENCES categories(id),
    name VARCHAR(150) NOT NULL CHECK (length(trim(name)) > 0),
    description VARCHAR(2000) NOT NULL,
    price NUMERIC(13,2) NOT NULL CHECK (price > 0),
    available_quantity NUMERIC(13,3) NOT NULL CHECK (available_quantity >= 0),
    unit VARCHAR(30) NOT NULL CHECK (unit IN ('kg','Packs','Pieces','Metric Tons','Bundles')),
    status VARCHAR(30) NOT NULL CHECK (status IN ('AVAILABLE','OUT_OF_STOCK','ARCHIVED')),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    moderation_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT products_stock_status_check CHECK (
       status = 'ARCHIVED' OR (status = 'AVAILABLE' AND available_quantity > 0)
       OR (status = 'OUT_OF_STOCK' AND available_quantity = 0))
);
CREATE INDEX products_farm_idx ON products(farm_id);
CREATE INDEX products_category_idx ON products(category_id);
CREATE INDEX products_visibility_idx ON products(status, created_at DESC);
CREATE TABLE product_images (
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    image_position INTEGER NOT NULL,
    image_url VARCHAR(2048) NOT NULL,
    PRIMARY KEY (product_id, image_position)
);
