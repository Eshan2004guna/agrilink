-- AgriLink Sri Lanka - Authentication users

CREATE TABLE users (
    id          UUID PRIMARY KEY,
    first_name  VARCHAR(100) NOT NULL,
    last_name   VARCHAR(100) NOT NULL,
    email       VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone       VARCHAR(20) NOT NULL,
    district    VARCHAR(100) NOT NULL,
    address     VARCHAR(500) NOT NULL,
    avatar_url  VARCHAR(2048),
    status      VARCHAR(20) NOT NULL,
    role        VARCHAR(20) NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    version     BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT users_email_unique UNIQUE (email),
    CONSTRAINT users_status_check CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    CONSTRAINT users_role_check CHECK (role IN ('FARMER', 'BUYER', 'ADMIN'))
);

CREATE INDEX users_role_status_idx ON users (role, status);
CREATE INDEX users_created_at_idx ON users (created_at);
CREATE UNIQUE INDEX users_email_lower_unique ON users (LOWER(email));
