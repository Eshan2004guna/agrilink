-- One seller-specific order per checkout and farmer. An entire cart is reserved atomically.
CREATE TABLE orders (
    id UUID PRIMARY KEY,
    order_number VARCHAR(60) NOT NULL UNIQUE,
    buyer_id UUID NOT NULL REFERENCES users(id),
    farmer_id UUID NOT NULL REFERENCES users(id),
    checkout_key UUID NOT NULL,
    request_fingerprint VARCHAR(64) NOT NULL,
    buyer_name VARCHAR(201) NOT NULL,
    buyer_email VARCHAR(255) NOT NULL,
    buyer_phone VARCHAR(20) NOT NULL,
    delivery_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    district VARCHAR(100) NOT NULL,
    address VARCHAR(500) NOT NULL,
    total_amount NUMERIC(15,2) NOT NULL CHECK (total_amount > 0),
    status VARCHAR(30) NOT NULL CHECK(status IN ('PENDING','CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED','CANCELLED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE(buyer_id,checkout_key,farmer_id)
);
CREATE INDEX orders_buyer_idx ON orders(buyer_id,created_at DESC);
CREATE INDEX orders_farmer_idx ON orders(farmer_id,created_at DESC);
CREATE TABLE order_items (
    id UUID PRIMARY KEY,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    product_name VARCHAR(150) NOT NULL,
    image_url VARCHAR(2048) NOT NULL,
    unit VARCHAR(30) NOT NULL,
    price NUMERIC(13,2) NOT NULL CHECK(price > 0),
    quantity NUMERIC(13,3) NOT NULL CHECK(quantity > 0),
    line_total NUMERIC(15,2) NOT NULL CHECK(line_total > 0),
    farmer_name VARCHAR(201) NOT NULL,
    UNIQUE(order_id,product_id)
);
CREATE INDEX order_items_product_idx ON order_items(product_id);
CREATE TABLE order_notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    message VARCHAR(500) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX order_notifications_user_idx ON order_notifications(user_id,created_at DESC);
