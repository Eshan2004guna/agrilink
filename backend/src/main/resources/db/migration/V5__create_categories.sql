-- Persist the six existing catalog categories and preserve category labels from V4 crop data.
CREATE TABLE categories (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL CHECK (length(trim(name)) > 0),
    name_key VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(1000) NOT NULL,
    icon_name VARCHAR(60) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);

INSERT INTO categories (id, name, name_key, description, icon_name, created_at, updated_at)
SELECT gen_random_uuid(), name, lower(name), description, icon, now(), now()
FROM (VALUES
    ('Vegetables', 'Fresh upcountry and lowcountry vegetables harvested daily.', 'Carrot'),
    ('Fruits', 'Tropical and highland Sri Lankan fruits.', 'Apple'),
    ('Spices & Herbs', 'Ceylon cinnamon, cardamom, pepper, and curry leaves.', 'Sparkles'),
    ('Grains & Rice', 'Traditional Sri Lankan rice varieties.', 'Wheat'),
    ('Coconut Products', 'Fresh coconuts, coconut oil, and jaggery.', 'TreePalm'),
    ('Tea & Beverage', 'Ceylon tea leaves and herbal infusions.', 'Coffee')
) AS seed(name, description, icon);

-- Recover any existing custom crop labels before changing the column to a foreign key.
INSERT INTO categories (id, name, name_key, description, icon_name, created_at, updated_at)
SELECT gen_random_uuid(), recovered.name, recovered.name_key, 'Recovered from existing crop records.', 'Leaf', now(), now()
FROM (
    SELECT min(trim(category)) AS name, lower(trim(category)) AS name_key
    FROM crops GROUP BY lower(trim(category))
) recovered
ON CONFLICT (name_key) DO NOTHING;

ALTER TABLE crops ADD COLUMN category_id UUID;
UPDATE crops SET category_id = categories.id FROM categories
WHERE categories.name_key = lower(trim(crops.category));
ALTER TABLE crops ALTER COLUMN category_id SET NOT NULL;
ALTER TABLE crops ADD CONSTRAINT crops_category_fk FOREIGN KEY (category_id) REFERENCES categories(id);
CREATE INDEX crops_category_idx ON crops(category_id);
-- All V4 crop records are linked before removing the redundant label column.
ALTER TABLE crops DROP COLUMN category;
