# Backend Progress — Phase 01

## Implemented functionality

- Spring Boot 4.1.4 application entrypoint
- Spring MVC, JPA, PostgreSQL, Flyway, Security, Validation, Actuator, and OpenAPI foundation
- PostgreSQL `users` migration with UUID, role/status constraints, case-insensitive email uniqueness, timestamps, and optimistic locking
- BCrypt password hashing
- Session persistence using an HTTP-only `AGRILINK_SESSION` cookie
- CSRF token cookie/header flow
- Dedicated unauthenticated logout invalidation endpoint with session-cookie clearing
- Raw Axios CSRF header compatibility while retaining Spring Security's XOR-protected masked-token validation
- Public registration restricted to `FARMER` and `BUYER`
- Login, logout, current-user, password-change, profile read/update
- Suspended-account rejection
- Server-side role rules for future `/api/admin/**`, `/api/farmer/**`, and `/api/buyer/**` resources
- JSON API responses, field validation errors, 401/403 handling, and global exception handling
- Database-aware `/api/health`
- Vite `/api` proxy and frontend Axios session/CSRF integration

## Created and modified files

Backend:

- `backend/src/main/java/lk/agrilink/backend/**`
- `backend/src/main/java/lk/agrilink/backend/security/CompatibleCsrfTokenRequestHandler.java`
- `backend/src/main/java/lk/agrilink/backend/service/AuthService.java`
- `backend/src/main/resources/db/migration/V2__create_users.sql`
- `backend/src/main/resources/application-test.yml`
- `backend/pom.xml`
- `backend/src/main/resources/application.yml`

Frontend:

- `src/services/apiClient.ts`
- `src/services/authService.ts`
- `src/components/common/Navbar.tsx`
- `src/components/common/Sidebar.tsx`
- `vite.config.ts`
- `tests/services.test.ts`
- `tests/run-tests.mjs`
- `backend/src/test/java/lk/agrilink/backend/FrontendAuthenticationFlowIntegrationTest.java`

Documentation:

- `README.md`
- `BACKEND_PROGRESS.md`

## Database architecture

The `users` table stores:

- UUID primary key
- First/last name
- Case-insensitive unique email
- BCrypt password hash
- Phone, district, address, avatar URL
- `ACTIVE` or `SUSPENDED` status
- `FARMER`, `BUYER`, or `ADMIN` role
- Creation/update timestamps
- Optimistic-lock version

Flyway migration `V1` creates the foundation metadata table. `V2` creates the users table.

## API contracts

Successful responses use:

```json
{
  "success": true,
  "message": "Message",
  "data": {},
  "timestamp": "..."
}
```

Errors use a consistent status/error/message/path/timestamp shape and include field errors where applicable.

## Environment configuration

Required variables:

- `DB_URL`
- `DB_USERNAME`
- `DB_PASSWORD`

Optional:

- `SPRING_PROFILES_ACTIVE`
- `SERVER_PORT`
- `CORS_ALLOWED_ORIGINS`
- `SESSION_COOKIE_SECURE`
- `SESSION_COOKIE_SAME_SITE`
- `OPENAPI_ENABLED`

The backend intentionally does not contain a fallback database password.

## Startup commands

Backend:

```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/agrilink"
$env:DB_USERNAME = "agrilink_app"
$env:DB_PASSWORD = "<local password>"
mvn -f backend/pom.xml spring-boot:run
```

Frontend:

```powershell
npm run dev
```

## Test results

- Backend: `mvn -f backend/pom.xml test` — 8 tests passed
- Backend logout regression suite: 10 tests passed
- Frontend: `npm test` — 4 tests passed
- Frontend build: `npm run build` — passed
- Frontend lint: `npm run lint` — passed with existing warnings
- Backend compile: passed
- PostgreSQL startup with Flyway `V1`/`V2`: passed
- PostgreSQL `/api/health`: passed
- PostgreSQL register/login/session restore/logout: passed
- PostgreSQL password hash verification: passed
- Browser UI FARMER/BUYER/ADMIN login/logout and homepage redirect: passed
- Post-logout `/api/auth/me`: 401
- Live frontend registration through Vite proxy: passed
- Live login, page reload/session restoration, and logout: passed
- CORS preflight for `http://localhost:5174` with `X-XSRF-TOKEN`: passed

The backend test profile uses H2 to verify application/authentication behavior. It does not replace PostgreSQL migration/startup verification.

## PostgreSQL status

PostgreSQL 18.7 was verified on port 5432. The local `agrilink` database and dedicated `agrilink_app` role were created and authenticated successfully. Flyway applied `V1` and `V2`, Hibernate schema validation completed, and `/api/health` returned database `UP`. A real PostgreSQL registration/login/session restore/logout flow also passed, and the stored password hash was confirmed to differ from the plaintext password.

## Remaining limitations

- Password reset and email OTP delivery are deferred because no email infrastructure exists.
- Forgot-password UI now reports that reset infrastructure is unavailable instead of silently using localStorage.
- Existing mock farm/product/order data is not migrated to PostgreSQL.
- Real authenticated users may not align with existing mock IDs and localStorage farm/product/order records.
- Role-specific resources are not yet implemented; only role route rules and authentication are established.

## Recommended next phase

Phase 01 is complete. Start Phase 02 with farms/crops/categories after preserving the verified authentication foundation.
