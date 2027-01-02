# AgriLink Sri Lanka

React/TypeScript frontend with a Spring Boot/PostgreSQL backend.

## Current integrated application (Phase 08)

AgriLink uses the Spring Boot API and PostgreSQL for authentication, profiles, farms,
crops, categories, marketplace products, orders and stock, reviews, favorites, notifications,
market reference rates, farmer expenses and analytics, admin users and administrative audit history.
The only intentional browser persistence in active application code is the buyer-scoped shopping
cart; it is a non-authoritative quote, and checkout is revalidated by the server. Historical browser
demo records are neither imported nor automatically deleted.

### Run locally on Windows

Requirements: Java 25, Maven, Node 24, PostgreSQL, and your existing `backend/.env`.
Never commit real .env values. Use `backend/.env.example` only as a configuration template.
Ensure PostgreSQL is running. In one PowerShell window at the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\StartBackend.ps1"
```

In a separate terminal:

```powershell
npm install
npm run dev
```

Open the Vite URL printed in the terminal (usually http://localhost:5173).
The development proxy expects backend port 8080. Use the configured local database, not a
production connection. Register a FARMER or BUYER, then sign in with your actual credentials.
No built-in admin password or demo sign-in button is provided; an existing administrator must
have been provisioned by the database operator. Account recovery by email and verified email
changes are not implemented. Password change requires your current password and a fresh login.

### Verification

With the backend stopped:

```powershell
mvn -f backend/pom.xml test
npm test
npm run build
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckSecurityLive.ps1"
```

Phase 07 baseline supplied by the developer: 40 backend tests, 15 frontend tests,
successful production build and live PostgreSQL V10 PASS. Phase 08 expects
47 backend tests, 17 frontend tests, and a PASS from the new live script.
There is no new Flyway migration. CI checks Maven/H2 and frontend builds on main/feature
branches and pull requests; it does not use your local PostgreSQL or deploy automatically.

### Deployment checklist (not a completed deployment)

- Build frontend with `npm ci && npm run build`; package backend with
  `mvn -B -f backend/pom.xml package`. Serve the frontend dist directory with SPA
  fallback and forward `/api` to the backend, ideally behind the same HTTPS domain.
- Provide private environment variables: `SPRING_PROFILES_ACTIVE=prod`, `DB_URL`,
  `DB_USERNAME`, `DB_PASSWORD`, and the exact HTTPS public
  origin in `CORS_ALLOWED_ORIGINS` (including the public origin behind a TLS reverse proxy).
  Do not reuse the local HTTP-origin list in production. Secure session and CSRF cookies
  and disabled OpenAPI UI are production defaults. No public database exposure.
- Start with a trusted V1–V10 schema history or an empty PostgreSQL database; do not enable
  Flyway clean or baseline arbitrary existing tables. Back up the database and verify migration
  and restore procedures before deployment.
- Configure a trusted HTTPS reverse proxy with its own client-aware rate limiting, request-size
  limits, logging/monitoring and backups. The in-process auth limiter is bounded, per
  observed remote IP and endpoint, fixed-window, not distributed and resets on process restart.
  Forwarded headers are ignored by default; behind a proxy the application quota can be shared
  by clients. Use one backend instance until shared sessions and distributed limits are designed.
- Use real credentials and email infrastructure before enabling password recovery. Run a
  deployment-specific security review and browser end-to-end acceptance checks before release.

The sections below are historical phase-by-phase notes; their transitional limitations describe
those earlier phases, not the current integration.

## Phase 02.1 — Farm management (verified on Windows/PostgreSQL)

- Flyway V3 creates the farms table with a user foreign key and validation constraints.
- Farmer CRUD uses real API endpoints and server-derived ownership; the admin dashboard has a read-only farm list.
- Farm pages use the existing session/CSRF API client. Existing browser-only crops/products are not migrated yet.
- Never reset the database. Flyway applies V3 on the next normal backend startup.
- Verification supplied by the developer: 14/14 backend tests, 5/5 frontend tests, successful Vite production build and live PostgreSQL V3 CRUD smoke test.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET, POST | `/api/farmer/farms` | Active farmer (own farms only) |
| GET, PATCH, DELETE | `/api/farmer/farms/{id}` | Active owner only |
| GET | `/api/admin/farms` | Active admin, read only |

See the Phase 02.1 section in BACKEND_PROGRESS.md for migration boundaries and local verification steps.

## Phase 02.2 — Crop management (verified on Windows/PostgreSQL)

- Flyway V4 creates a crop table linked to persisted farms; ownership is derived from the farm and current active farmer.
- Full farmer Crop CRUD and optional farm filtering: `/api/farmer/crops` and `/api/farmer/crops/{id}`.
- Farm responses (farmer and administrator) include actual persisted crop counts. Farm renames are reflected dynamically; deleting a farm cascades to its database crop rows.
- Crop tracking pages use the real session/CSRF API with no localStorage fallback. Existing legacy browser records are not imported or deleted automatically.
- Category labels, products, orders and financial analytics are still transitional modules; crop categories are stored as text until Phase 02.3.

Windows verification: 18/18 backend tests, 6/6 frontend tests, Vite build and automated live PostgreSQL V4 CRUD/cascade/cleanup passed.

```powershell
mvn -f backend/pom.xml test
npm test
npm run build
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckCropLive.ps1"
```

The live script starts a temporary local backend if needed, asks for an existing Farmer login, checks V4 and actual database CRUD/cascade, and removes only its own disposable test data.


## Phase 02.3 — Category management (verified on Windows/PostgreSQL)

Flyway V5 creates a PostgreSQL catalog, seeds six standard categories, preserves existing persisted crop labels, and links crops to categories with a non-null foreign key. Existing browser-only custom categories and product data are retained locally, not automatically imported. Product counts and rename compatibility for listings are current-browser-only until Product Management is migrated.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/categories`, `/api/categories/{id}` | Public catalog |
| GET, POST | `/api/admin/categories` | Active administrator |
| PATCH, DELETE | `/api/admin/categories/{id}` | Active administrator |

Category rename preserves crop relationships. In-use categories cannot be deleted. Case-insensitive duplicates are rejected. Farmer crop and product forms load catalog categories from the API.

Windows verification: 21/21 Java integration tests, 7/7 frontend tests, production build and real PostgreSQL V5 category/crop integrity and cleanup passed. Stop any manually running backend before the automated test:

```powershell
mvn -f backend/pom.xml test
npm test
npm run build
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckCategoryLive.ps1"
```

The local-dev-only smoke script uses normal registration and temporarily promotes its own uniquely identified disposable buyer to ADMIN in PostgreSQL, then removes its generated records. It never modifies existing account roles or credentials.

## Phase 03 — Product management backend (implementation prepared)

V6 adds real PostgreSQL listings and ordered image URLs; products are linked to existing farms and categories. The server derives owner, location, farm name and active stock status. Farmers manage only their listings. Administrators can feature, hide, restore or delete listings. An administrator-hidden listing cannot be restored by its farmer. Public search/filter/sort uses database rows; archived listings, administrator-hidden listings and listings of suspended farmers are excluded. A farm or category cannot be deleted while referenced by products, including archived ones.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/products`, `/api/products/{id}` | Public visible listings only |
| GET, POST | `/api/farmer/products` | Active farmer, own listings |
| GET, PATCH, DELETE | `/api/farmer/products/{id}` | Active owner only |
| GET | `/api/admin/products` | Active admin |
| PATCH, DELETE | `/api/admin/products/{id}` | Active admin, moderation |

Existing browser demo product records are retained but not imported or offered by the real marketplace. Category product counts come from PostgreSQL (public visible listings vs all admin listings). Cart is an estimated local preview. **New checkout and reviews are temporarily unavailable** rather than placing simulated orders or writing fake reviews for real products. Historical demo orders, favorites and financial analytics are still transitional until their own migration. Product listings are not seeded with fake data; register a farm and list a real product. No existing database rows are removed by V6.

Verification in the patch environment: TypeScript compile and 8/8 frontend mock HTTP tests. Full Java tests (25 expected), Vite build and live V6 must be executed on Windows:

```powershell
mvn -f backend/pom.xml test
npm test
npm run build
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckProductLive.ps1"
```

The script starts a temporary local backend, creates disposable users and temporarily promotes only its own generated buyer to admin, tests the real APIs and PostgreSQL, then cleans up the generated records. Next: transactional Order and Inventory Management.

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
- Farm, crop, product, inventory, order, review, notification, or market-price APIs (Phase 01 scope; farm implementation is now prepared in Phase 02.1 above)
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
| GET | `/api/{buyer,farmer,admin}/orders` | Corresponding role; scoped |
| POST | `/api/buyer/orders` | BUYER; atomic checkout |
| GET | `/api/{buyer,farmer,admin}/orders/{id}` | Corresponding role; scoped |
| PATCH | `/api/{buyer,farmer,admin}/orders/{id}/status` | Corresponding role; permitted transitions |
| GET | `/api/notifications` | Authenticated; own records |
| PATCH | `/api/notifications/{id}/read` | Notification owner |
| PATCH | `/api/notifications/read-all` | Authenticated; own records |
| DELETE | `/api/notifications/{id}` | Notification owner |
| GET | `/api/products/{id}/reviews` | Public, visible product |
| GET | `/api/buyer/products/{id}/review` | BUYER; own eligibility and review |
| POST | `/api/buyer/products/{id}/review` | BUYER; verified delivered purchase |
| PATCH/DELETE | `/api/buyer/products/{id}/review` | Review owner |
| DELETE | `/api/admin/reviews/{id}` | ADMIN |
| GET | `/api/buyer/favorites` | BUYER; own visible saved product IDs |
| PUT/DELETE | `/api/buyer/favorites/{id}` | BUYER; idempotent save/remove |
| GET | `/api/market-prices`, `/api/market-prices/{id}` | Public; manual reference prices |
| POST | `/api/admin/market-prices` | ADMIN |
| PATCH/DELETE | `/api/admin/market-prices/{id}` | ADMIN |
| GET | `/api/farmer/analytics` | FARMER; own database-backed snapshot |
| POST | `/api/farmer/expenses` | FARMER; owned crop required |
| DELETE | `/api/farmer/expenses/{id}` | Expense owner |

OpenAPI UI is available in development at `/swagger-ui.html`.

## Verification

```powershell
mvn -f backend/pom.xml test
npm test
npm run lint
npm run build
```

Foundation verified results (earlier milestone; see BACKEND_PROGRESS.md for newer phases):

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

### Phase 04 local verification

After running the tests and production build above, stop any existing local backend
and run from the project root:

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckOrderLive.ps1"
```

The local-only test provisions unique disposable users and catalog records, then
verifies PostgreSQL order transactions, stock restoration, status and notification
permissions, idempotent retries, and cleanup. No online payments are taken.
Existing browser-only orders are not imported. Do not commit until all checks pass.

### Phase 05 local verification

Run the Maven tests, frontend tests and production build, then stop any running
backend and execute from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckEngagementLive.ps1"
```

The local dev test checks PostgreSQL V8, verified-delivery review ownership and
ratings, favorite persistence and visibility, permissions, and fixture cleanup.
Browser-only legacy reviews and favorites are not imported into the database.

### Phase 06 local verification

Run Maven, frontend tests and the production build, stop any running local backend,
then execute:

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckAnalyticsLive.ps1"
```

The local-only V9 test checks real market history, transaction-backed seller
analytics, expense ownership and preservation after crop deletion, and cleanup.
Market references start empty until an administrator enters them. Analytics use
delivered order value and logged costs; no payment confirmation or unsupported
yield/crop revenue estimates are claimed.

### Database-backed admin and audit (Phase 07)

The administrator dashboard and user management read PostgreSQL through authenticated APIs. Admins can suspend or reactivate non-admin accounts; older sessions are revoked. The admin activity view shows the latest 500 server-generated events from supported administrative mutations. No mock audit records, client-written audit history, password reset bypass, role promotion or account deletion are exposed. Run `powershell -ExecutionPolicy Bypass -File ".\scripts\CheckAdminLive.ps1"` from the repository root against the local development database after applying V10 (stop any running backend first).

### Phase 09 browser acceptance (local Windows / Microsoft Edge)

After the Phase 08 tests pass, stop local services listening on ports 8080
and 5173. Install the optional browser runner into a temporary directory
(not into the application dependency tree), then execute:

```powershell
npm install --prefix "$env:TEMP\AgriLinkBrowserTools" playwright-core
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckBrowserLive.ps1"
```

Microsoft Edge, Node/npm, Maven/JDK, PostgreSQL/psql and the local dev
`backend/.env` are required. The runner starts both temporary servers,
uses isolated browser profiles and real API calls through Vite, and checks
registration, role guards, farm/crop/product creation, buyer checkout,
farmer confirmation, admin suspension/reactivation, session revocation,
order history and audit records. Test identities are randomly generated;
the admin is provisioned in local PostgreSQL only. The runner removes its
own disposable records, then shuts down its servers. Existing users and
orders are not test targets. Do not run on a production database or
interrupt the script during cleanup. No passwords are requested or printed.

A full pass is required before release. External image/font requests are
blocked by this runner; separately inspect real images, accessibility,
responsive layouts and major workflows visually before public deployment.

### Phase 11 — Cloud demo deployment

The multi-stage Dockerfile builds the existing React application and embeds
its Vite output in the Spring Boot jar. The prod-only route controller handles
known client deep links; API permissions, CSRF, and Secure session cookies are
unchanged. The Render Blueprint creates a single free web demo service in
Singapore. A separate **new** Neon PostgreSQL database is required; no local
accounts, orders, or passwords are transferred. The database is initialized
by Flyway V1–V10. Review the free-plan limits and capacity before using real
customer data or considering paid production hosting.

1. Run the existing Maven and npm tests and build; GitHub Actions also builds
   the Linux container and runs the production smoke test using a disposable
   PostgreSQL container. The script can run locally in Bash with Docker if
   installed: `bash scripts/CheckContainerLive.sh`.
2. Commit this configuration on a feature branch, merge after CI passes, and
   push to GitHub.
3. Create a dedicated Neon project/branch/database in a nearby region. In
   Neon Console choose a **direct** connection (pooling off) for Flyway.
   Keep all DB credentials private. Set Render's three secret variables
   using the JDBC host, database, username, and password from Neon:
   - DB_URL: `jdbc:postgresql://YOUR-DIRECT-HOST/YOUR-DATABASE?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory`
   - DB_USERNAME: the database role name from Neon.
   - DB_PASSWORD: the corresponding password, entered only in Render.
   The JDBC URL does not contain a username or password. The Java SSL factory
   uses the JVM trust store and verify-full checks the host certificate.
4. Create the Render Blueprint from the merged repository; review the plan,
   region, and service identity before approving creation. Auto-deploy is
   disabled until you intentionally change it. Render supplies PORT and the
   public HTTPS URL. The prod CORS allowlist defaults to that URL if no
   explicit CORS_ALLOWED_ORIGINS is supplied. Forwarded IP headers remain
   untrusted. Do not add a wildcard origin.
5. After deploy, check /api/health, /login, refresh a protected page and verify
   signup/login/logout on the actual HTTPS origin. Provision any permanent
   administrator separately using a controlled, owner-authorized database
   operation; public registration cannot create one. Never promote arbitrary
   existing users. Do not run the local destructive-fixture smoke tests on
   the cloud database.

Render Free is appropriate for a portfolio/demo, not production SLA:
cold starts, resource/usage limits and in-process sessions mean sign-in may
be lost after a restart or deploy. Rate limiting remains process-local and
may see the shared reverse-proxy address. Real production would require a
review of capacity, rate limits, origin setup, backup/restore, admin
provisioning, and monitoring.
