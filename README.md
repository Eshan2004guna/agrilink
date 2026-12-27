# AgriLink Sri Lanka

React/TypeScript frontend with a Spring Boot/PostgreSQL authentication backend.

## Phase 01 status

Implemented:

- Spring Boot application entrypoint and package architecture
- PostgreSQL/JPA/Flyway foundation
- User database table and repository
- BCrypt password hashing
- Session-cookie authentication with CSRF protection
- Registration, login, logout, current user, password change, profile update
- Server-side authentication and role rules
- Consistent JSON responses and global exception handling
- OpenAPI and CORS configuration
- Database-aware `GET /api/health`
- Frontend authentication API integration through the existing service interfaces

Not implemented in Phase 01:

- Password reset/email OTP delivery
- Farm, crop, product, inventory, order, review, notification, or market-price APIs
- Database migration of existing mock farm/product/order data

## Local requirements

- Java 25
- Maven 3.10+
- PostgreSQL 18
- Node.js 22+
- npm

## Database configuration

The backend requires environment variables:

```text
DB_URL=jdbc:postgresql://localhost:5432/agrilink
DB_USERNAME=agrilink_app
DB_PASSWORD=<local application database password>
```

Do not commit real passwords. For PowerShell:

```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/agrilink"
$env:DB_USERNAME = "agrilink_app"
$env:DB_PASSWORD = "<local application database password>"
$env:SPRING_PROFILES_ACTIVE = "dev"
```

The local PostgreSQL 18 `agrilink` database and dedicated `agrilink_app` role were created and verified. Database passwords are not stored in the repository. The application intentionally has no fallback database password.

Create a dedicated database/user with PostgreSQL administrator access:

```sql
CREATE DATABASE agrilink;
CREATE ROLE agrilink_app WITH LOGIN PASSWORD '<replace-with-local-password>';
\c agrilink
GRANT USAGE, CREATE ON SCHEMA public TO agrilink_app;
```

Run this only in your local PostgreSQL instance. Do not use a production database or destructive reset commands.

## Start the backend

```powershell
mvn -f backend/pom.xml spring-boot:run
```

The backend runs on `http://localhost:8080`.

## Start the frontend

```powershell
npm install
npm run dev
```

The Vite development server proxies `/api` to `http://localhost:8080`.

## API endpoints

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/health` | Public |
| GET | `/api/auth/csrf` | Public |
| POST | `/api/auth/register` | Public, non-admin roles |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Authenticated |
| GET | `/api/auth/me` | Authenticated |
| POST | `/api/auth/change-password` | Authenticated |
| GET | `/api/users/me` | Authenticated |
| PATCH | `/api/users/me` | Authenticated |

OpenAPI UI is available in development at `/swagger-ui.html`.

## Verification

```powershell
mvn -f backend/pom.xml test
npm test
npm run lint
npm run build
```

Current verified results:

- Backend integration tests: 8 passed
- Frontend service tests: 4 passed
- Frontend production build: passed
- Frontend lint: passed with existing warnings
- PostgreSQL-backed startup/migration verification: passed
- PostgreSQL auth API flow: register/login/session restore/logout passed
- Logout session invalidation: passed
- Browser UI logout for FARMER, BUYER, and ADMIN: passed
- Raw Axios CSRF header compatibility: passed

See [BACKEND_PROGRESS.md](BACKEND_PROGRESS.md) for architecture, files, limitations, and the next phase.
