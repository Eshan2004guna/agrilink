CREATE TABLE product_reviews (
    id UUID PRIMARY KEY,
    product_id UUID NOT NULL REFERENCES products(id),
    buyer_id UUID NOT NULL REFERENCES users(id),
    purchase_item_id UUID NOT NULL REFERENCES order_items(id),
    display_name VARCHAR(103) NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE(buyer_id,product_id)
);
CREATE INDEX product_reviews_product_idx ON product_reviews(product_id,created_at DESC);
CREATE TABLE product_favorites (
    id UUID PRIMARY KEY,
    buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE(buyer_id,product_id)
);
CREATE INDEX product_favorites_product_idx ON product_favorites(product_id);
