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


# Phase 02.1 — Farm Management Backend

Status: verified. User supplied results: backend 14/14, frontend 5/5, production build passed; live PostgreSQL V3 farm creation/read/update/delete and repeat-session persistence all passed.

- New additive Flyway V3 migration: UUID farm records, user FK, validation constraints, owner/creation index.
- Farmer CRUD API and administrator read-only farm list, using the existing session and CSRF protection.
- Ownership is derived from the current session principal ID and active database account, never from request IDs.
- DTO validation, positive decimal land size, allowed land units and HTTP(S) image URL validation.
- Farm React pages now read and mutate API data; failed requests do not fall back to simulated farm records.
- Frontend errors shown on farm list, detail and edit views.
- Four backend integration tests added for CRUD persistence, authorization, input validation, CSRF and admin access.

## Transitional data limitations

At Phase 02.1, crops, products, orders and category management used browser-only services and farm counts were temporary. Phase 02.2 below replaces the crop and count behavior. A local compatibility snapshot is retained for existing crop/product workflows. Rename/delete sync of linked demo records occurs in the current browser only after a successful farm API mutation. No cross-device integrity or automatic migration of legacy localStorage records is claimed. Existing legacy farm-* records are retained for a later explicit migration; they no longer appear in the persisted farm list. Do not delete legacy browser data before planning its migration.

## Verification

- TypeScript forced compilation: passed.
- Frontend service tests: 5/5 passed using a temporary Node TypeScript loader (mock HTTP adapter).
- Standard Vite test runner and full production build not verified here: the uploaded node_modules contains Windows-native binaries, not Linux binaries.
- Windows verification completed: 14 backend tests, 5 frontend tests, Vite build and live V3 PostgreSQL CRUD smoke test passed.

From the repository root on the existing Windows environment:

```powershell
mvn -f backend/pom.xml test
npm test
npm run build
npm run lint
```

Start the backend with the existing dev environment variables and PostgreSQL database; Flyway applies V3 automatically. Start Vite separately, log in as an actual FARMER, create a farm, refresh and sign out/in, update and delete it. Verify an unrelated farmer cannot read or modify the original farm, and that an ADMIN can view the persisted farm count. Do not commit until verification succeeds. Next phase: Crop Management.


# Phase 02.2 — Crop Management Backend

Status: verified on Windows. User supplied 18/18 backend tests, 6/6 frontend tests, successful Vite build and automated PostgreSQL V4 crop CRUD, counts, cascade and test cleanup.

V4 adds persisted crop rows with UUID IDs, farm FK and ON DELETE CASCADE, date ordering, positive quantity, unit/status constraints and timestamps/version. Crop ownership is derived from the farm, never from caller-supplied farmerId. Create/update validate current active Farmer access to any selected farm; read, update and delete are owner-scoped. Optional farm filtering returns an empty list for absent/foreign farms. Farm list/count routes use grouped database counts instead of localStorage.

The existing crop UI uses the real API; statuses are editable using the existing UI. Category strings remain transitional until category migration. Legacy browser-only crop data is retained but is not listed by the persisted API, imported or deleted automatically. Existing product LocalStorage compatibility remains; financial analytics, products, categories, orders and their data migration remain later phases.

## Verification

- Phase 02.2 TypeScript forced compilation: passed.
- Frontend service/mock HTTP tests: 6/6 passed with temporary Node TypeScript loader (Windows-native Vite dependencies unavailable on the Linux patch preparation environment).
- Four new Java integration tests cover CRUD, count and farm rename, ownership, validation/CSRF, and cascade/admin count. These plus the existing 14 backend tests must be run locally.
- Full Vite build, actual Flyway V4, new Java integration tests and PowerShell live test not executed in this environment.
- On the existing Windows environment run:

```powershell
mvn -f backend/pom.xml test
npm test
npm run build
powershell -ExecutionPolicy Bypass -File ".\scripts\CheckCropLive.ps1"
```

The smoke test uses the existing PostgreSQL dev instance, an existing Farmer account, and one uniquely named disposable farm. It verifies migration, real crop creation/update/deletion and the cascade, and cleans up its own records. It does not reset the database or modify existing farm/crop records.

Next: Phase 02.3 Category Management; do not commit until local verification succeeds.


# Phase 02.3 — Category Management Backend

Status: verified on Windows. 21/21 backend tests, 7/7 frontend tests, Vite production build and PostgreSQL V5 live category integrity/cleanup passed.

- New V5 migration seeds six catalog categories and recovers old persisted crop labels before converting crop category text into a non-null foreign key.
- Public read catalog and administrator-only CRUD use the existing session and CSRF security; current account role/status checked on admin writes and reads.
- Admin counts come from persisted crops. Case-insensitive duplicates and deletion of referenced categories are rejected. Rename preserves the category ID and related crops.
- React category management and selection use the live API, not localStorage category fallback.
- Three additional backend integration tests, one new frontend service workflow, and a local-only automated live verification script.
- Browser-only custom category records are retained but not imported; existing product listings are still localStorage, so their counts and rename synchronization are browser-local only.
- The live smoke script intentionally provisions a temporary ADMIN by updating only its own newly registered unique BUYER identity in the local development database. It attempts to revoke that role and remove all disposable records even on failure. No existing account is changed.

Run `mvn -f backend/pom.xml test`, `npm test`, `npm run build`, then `powershell -ExecutionPolicy Bypass -File ".\scripts\CheckCategoryLive.ps1"` from the project root. Do not commit until all pass. Next planned phase: persisted Product Management.


# Phase 03 — Product Management Backend

Status: verified on Windows. 25/25 backend tests, 8/8 frontend tests, Vite production build and real PostgreSQL V6 product smoke test passed.

- V6 creates persisted products + ordered image URLs and restrictive farm/category foreign keys. It leaves legacy data intact.
- Farmer listing CRUD is session-scoped with server-derived farm/owner metadata; public catalog filters on actual database rows (search/category/district/price/featured/sort).
- Admin moderation independently hides a listing so a farmer cannot reactivate it. Suspended farmer listings are not public. Stock status is derived; pricing/quantity/unit and HTTP(S) image inputs are validated.
- Real category product counts and farm/category deletion protection. No localStorage product fallback; retained legacy browser catalog is not imported.
- Checkout is deliberately disabled until server-side transaction/stock reservation is implemented in Phase 04. Local cart is preview only; no new local orders or reviews for the persisted catalog. Existing demo order history and analytics remain transitional.
- Automated local-only live script checks registration, temporary admin fixture provision, image and product persistence, public filtering, price/stock and moderation rules, FK protection, rename and cleanup.

Run the commands in README.md before committing. The next phase will restore checkout using transactional PostgreSQL order creation, stock reservation, cancellation and role-scoped order APIs.

# Phase 04 — Order & Inventory Management

Status: verified on Windows. 30/30 backend tests, 10/10 frontend tests, production build and PostgreSQL V7 transactional order smoke tests (including cleanup) passed. The smoke-script reserved variable name was corrected from $pId to $productAId.

- V7 adds orders, immutable order-line price/name/unit snapshots, and order notifications. One checkout transaction creates one order per farmer; product row locks serialize stock reservations and prevent competing buyers from overselling. Unique buyer checkout keys and a request fingerprint prevent duplicate retries. Quotes must match server pricing and units.
- Buyer, farmer and admin order histories and details are role-scoped; status changes enforce sequential fulfillment and eligible cancellation. Cancellation restores reserved stock once. Referenced products cannot be deleted or change unit, preserving order history; listing moderation and archiving remain independent.
- Checkout and cart use real endpoints with no browser order fallback. Order notifications are generated and persisted on the server, with owner-scoped read/delete APIs, polling and focus refresh. Legacy browser-only orders and notifications are retained but not imported. Reviews, favorites and other business analytics remain transitional.
- This phase uses direct farmer/buyer settlement; it does not charge cards or process online payments.
- The live script requires the existing local dev PostgreSQL configuration and an unused backend port; it creates only disposable accounts, a category, farms and products, temporarily promotes a generated test account to ADMIN, verifies quote rejection/transaction rollback, split orders, stock, retry, role scope, notification state, fulfillment/cancellation, fresh login persistence, and cleans up its generated fixtures.

Run from the root: `mvn -f backend/pom.xml test`, `npm test`, `npm run build`, then `powershell -ExecutionPolicy Bypass -File ".\scripts\CheckOrderLive.ps1"`. Verify all before committing. Suggested next phase: verified-purchase Reviews & Favorites.

# Phase 05 — Reviews & Favorites

Status: verified on Windows. 33/33 backend tests, 12/12 frontend tests, full Vite build and PostgreSQL V8 live Reviews & Favorites tests (including cleanup) passed. Browser workflow remains for manual verification.

- V8 persists product reviews and buyer favorites. Reviews require a delivered order line belonging to the authenticated buyer and matching the product. A foreign key retains the evidence; unique buyer/product pairs prevent duplicate reviews. Rating must be an integer from 1 to 5 and comment must be nonblank and at most 1000 characters.
- Public product responses derive average rating and review count from persisted reviews (unrated = null, count = 0). Public review response shows buyer first name and last initial, not account ID, email, mobile or order details. Creation/edit uses the authenticated buyer; owner and admin can delete via their separate role-scoped endpoints.
- Favorites are buyer-scoped, idempotent save/delete, hidden products excluded, and product deletion cascades to favorites. Favorites context shares API-backed state across product cards, details and dashboard. The review form checks delivered-purchase eligibility; server enforces it independently.
- Existing browser-only reviews/favorites remain untouched but are no longer read/imported. No review is inferred from local demo orders. The current review moderation action is on visible product details (admin API also supports removal by review ID); no separate moderation queue or pagination yet.
- Market prices, expenses and some user/analytics features are still transitional.
- Local smoke test creates unique disposable accounts, category, farms/products and order; temporarily promotes only its generated account to ADMIN; verifies permissions, delivered-order evidence, rating recalculation, duplicate prevention, account isolation, hidden product handling and cleanup.

Run `mvn -f backend/pom.xml test`, `npm test`, `npm run build`, then `powershell -ExecutionPolicy Bypass -File ".\scripts\CheckEngagementLive.ps1"` with existing backend stopped. Do not commit until verification succeeds. Suggested next phase: persisted Market Prices & Farmer Analytics.

# Phase 06 — Market Prices & Farmer Analytics

Status: prepared; 14/14 frontend service tests passed with the Node TypeScript test loader and forced TypeScript compilation passed. Three Java integration tests added (36 total expected). Actual Java/Maven, PostgreSQL V9, Windows smoke script, production bundle and browser interaction verification remain for local execution.

- V9 persists market reference identities, actual admin-published price observations and farmer expenses. No prerecorded or fabricated rates/history are seeded. Public list/detail filtering is available; only active ADMIN users can create, change prices or delete a rate. Commodity, hub, district and unit identity is immutable; unique normalized identity prevents duplicates. Each price change appends an observation containing all three prices and the server-derived author and timestamp. Latest seven recorded observations are returned, not a fictional seven-day trend. Unchanged price saves do not duplicate observations. Deleting a rate cascades to its observations.
- Wholesale, retail and direct reference prices are manually entered comparison figures, not live government quotes or actual marketplace selling prices. Public displays and ticker now say so explicitly; no hardcoded savings claim remains.
- Farmer expense entry uses an owned crop and server-derived owner/crop/farm labels, validated cost category and decimal amount. Farmers can remove their own recorded expenses. Crop/farm deletion sets expense crop_id to null and retains the recorded names and costs; accounts cannot see or delete another farmer's expense.
- The farmer analytics API returns a consistent owner-scoped snapshot: delivered order value, non-cancelled pending order value, recorded expenses, contribution (delivered value minus logged costs), margin when available, product-level delivered quantities and sales, and costs by existing crop. Delivered order value is not payment confirmation. No per-crop sales allocation, invented yield or district benchmark is displayed because no verified crop-to-product allocation exists.
- Legacy browser market prices/expenses/summaries remain untouched but are not imported or used. Admin user management, activity log and some account recovery operations still need backend consolidation; the market observation author is persisted but there is no complete server audit log yet.
- Local smoke script checks role permission, reference history, price filters and validation, expense ownership, pending/delivered/cancelled order reconciliation, crop deletion retention and fixture cleanup.

Run `mvn -f backend/pom.xml test`, `npm test`, `npm run build`, then `powershell -ExecutionPolicy Bypass -File ".\scripts\CheckAnalyticsLive.ps1"` with the backend stopped. Verify before committing. Suggested next phase: database-backed administration, user management and audit activity.

## Phase 07 — Administration and audit (V10)

- `GET /api/admin/users` returns persisted user profiles without password hashes. `PATCH /api/admin/users/{id}/status` accepts only an ACTIVE/SUSPENDED status; administrators cannot be suspended by this endpoint. No public administrator registration, user deletion or role promotion was added.
- V10 adds a persistent account session revision: a suspension invalidates prior sessions on their next request, and reactivation does not restore them. Subsequent requests check current account role, email, status and revision. Existing in-flight operations are not retroactively cancelled.
- `GET /api/admin/activity-logs` returns the latest 500 persisted administrative events. User status transitions, category create/update/delete, product moderation/deletion, review moderation, order status changes by admins and market-rate mutations are recorded transactionally. Rejected operations do not produce successful events. User-status retries produce no duplicate event. Actor and target UUIDs are captured from the server and history survives target deletion. No passwords, hashes, tokens or request payloads are logged. This is an application audit trail, not a tamper-proof external ledger.
- Admin dashboard, user management and activity pages no longer use localStorage or browser-written audit activity; load errors are visible. Older browser demo records are not imported. The admin list is currently unpaginated on the server and the recent audit UI is bounded to 500 entries; earlier database events remain persisted.
- The Phase 07 live smoke script uses only unique local disposable accounts and category, verifies database status/revision and audit rows, and cleans precisely its own audit and test fixtures. Earlier phase smoke scripts may produce retained audit events when rerun on a V10 database. Existing user data is not changed by the smoke script.
- Password recovery still requires actual email infrastructure and is intentionally unavailable; no mock reset or admin password bypass is provided.

Run `mvn -f backend/pom.xml test`, `npm test`, `npm run build`, then `powershell -ExecutionPolicy Bypass -File ".\scripts\CheckAdminLive.ps1"` with the backend stopped. Expected 40 backend tests, 15 frontend tests and live PASS. Do not claim live verification until the local script completes.


## Phase 08 — Final backend integration and security hardening

Baseline: developer-provided logs verified Phase 07 with 40/40 Java tests, 15/15
frontend tests, production build and PostgreSQL V10 live admin audit/session checks.

- Runtime login no longer displays or pre-fills demo credentials, no fake OTP/recovery
  flow, and unused demo fixture initializers moved out of application source into tests.
  Registration creates an account but does not authenticate it; frontend redirects to login.
- Current account session is rechecked by the API and protected-request 401s clear
  the matching frontend auth state. Old in-flight 401 responses cannot clear a newly
  signed-in session. Password changes increment the persisted V10 session revision,
  revoking all prior sessions on their next request. Password hashes are excluded from
  the new session principal. BCrypt byte limits are checked for multibyte passwords.
- Login email updates through generic profile are blocked until a verified account
  change/recovery flow exists. Other profile edits remain supported. The app does not
  provide real email recovery or verification, nor bypass credentials.
- Cart is scoped to a buyer account on this browser, hidden when signed out or when
  another role/account is active. Old unscoped browser cart records are left untouched;
  quantities/prices are still estimates that are checked at checkout.
- Auth endpoints use a configurable bounded fixed window per observed remote address
  and endpoint with HTTP 429/Retry-After. Defaults per 60s: 30 login, 10 registration,
  10 password-change requests. It is process-local, ignores forwarded headers by default,
  and does not replace a trusted edge limiter or distributed session/abuse controls.
- CORS validates explicit origins (HTTPS in prod), prod profile uses secure session
  and CSRF cookie defaults, disables docs, requires normal Flyway history and exposes
  only health by default through actuator. Servlet session timeout is configurable.
  Error envelopes distinguish invalid parameters and unsupported methods/media types.
- Added local startup and V10-compatible security smoke scripts, plus CI workflow.
  No existing database records are migrated or deleted by Phase 08 itself.
- Latest 500 admin audit records remain available through UI; server user list is
  still unpaginated. Production deployment, TLS, email, distributed sessions/limits,
  backup/restore, full browser acceptance and security assessment remain separate tasks.

Verification prepared: 17 frontend service tests pass using the direct TypeScript
test loader and forced TypeScript project check; expected 47 Maven tests, locally pending.
Run Maven + npm test/build and then CheckSecurityLive.ps1 from Windows against your
dev database. The smoke script creates one disposable buyer and uses process-local
test quotas before checking revocation, CORS, 429 and cleanup. No secrets are printed.

### Phase 09: local browser acceptance preparation

Phase 08 verification supplied by the developer: 47 backend tests passed,
17 frontend service tests passed, production build passed and local V10
security smoke passed. The browser runner adds real UI coverage across
roles without replacing those tests. It uses temporary local Edge profiles,
disposable accounts and database assertions. Application logic and SQL
migrations are unchanged. Browser execution is pending on Windows;
the runner is not a production security assessment. See README for startup.

### Phase 11: single-origin deployment preparation

Phase 09 was verified by the developer on Windows: every real-browser
Farmer, Buyer and Admin acceptance check passed, including PostgreSQL
persistence, role guards, suspension/reactivation and fixture cleanup.
The merged local release candidate tag is v1.0.0-rc.1.

Phase 11 adds a Docker build, a prod-only explicit React route forwarder,
a Render demo Blueprint (external Neon DB), and a Docker/PostgreSQL CI
smoke test. The existing API paths, DB schema and dev startup remain
unchanged. The cloud configuration is prepared; the Java 25 container build,
GitHub Actions and actual cloud deployment still require verification.
