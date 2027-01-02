#!/usr/bin/env bash
# Dedicated disposable Docker network, DB, and application.
# Do not use real database credentials or any existing DB.
set -euo pipefail
cd "$(dirname "$0")/.."
suffix="$(date +%s)-$$"
network="agrilink-ci-$suffix"
database="agrilink-db-$suffix"
app="agrilink-app-$suffix"
image="agrilink-ci:$suffix"
cleanup() {
    docker rm -f "$app" "$database" >/dev/null 2>&1 || true
    docker network rm "$network" >/dev/null 2>&1 || true
    docker image rm "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker build -t "$image" .
docker network create "$network" >/dev/null
docker run -d --name "$database" --network "$network" \
    -e POSTGRES_DB=agrilink_ci -e POSTGRES_USER=agrilink_ci \
    -e POSTGRES_PASSWORD=disposable-local-ci-password postgres:18 >/dev/null
for attempt in {1..60}; do
    if docker exec "$database" pg_isready -h 127.0.0.1 -U agrilink_ci -d agrilink_ci >/dev/null 2>&1; then
        break
    fi
    sleep 2
done
docker exec "$database" pg_isready -h 127.0.0.1 -U agrilink_ci -d agrilink_ci
docker run -d --name "$app" --network "$network" \
    -p 127.0.0.1::10000 \
    -e "DB_URL=jdbc:postgresql://$database:5432/agrilink_ci" \
    -e DB_USERNAME=agrilink_ci -e DB_PASSWORD=disposable-local-ci-password \
    -e RENDER_EXTERNAL_URL=https://agrilink.example.invalid \
    "$image" >/dev/null
port="$(docker port "$app" 10000/tcp | head -n 1 | awk -F: '{print $NF}')"
base="http://127.0.0.1:$port"
for attempt in {1..90}; do
    if curl -fsS --max-time 5 "$base/api/health" 2>/dev/null | grep -q '"database":"UP"'; then
        break
    fi
    if [[ "$(docker inspect -f '{{.State.Running}}' "$app")" != true ]]; then
        docker logs "$app"
        exit 1
    fi
    sleep 2
done
curl -fsS "$base/api/health" | grep -q '"database":"UP"' || {
    docker logs "$app"
    exit 1
}
echo "PASS: Packaged application and PostgreSQL health"
for path in / /login /farmer/farms/new /buyer/orders/123 /admin/users; do
    curl -fsS "$base$path" | grep -q 'id="root"'
done
echo "PASS: React root and protected client deep links serve HTML"
asset="$(curl -fsS "$base/" | grep -oE '/assets/[^"]+\.js' | head -n 1)"
test -n "$asset"
curl -fsS "$base$asset" -o /dev/null
echo "PASS: Compiled frontend assets load"
status() { curl -sS -o /dev/null -w '%{http_code}' "$base$1"; }
test "$(status /api/auth/me)" = 401
test "$(status /assets/missing.js)" = 404
test "$(status /not-a-route)" = 404
echo "PASS: Protected APIs and missing resources are not HTML fallbacks"
curl -fsS -D - "$base/api/auth/csrf" -o /dev/null | grep -qiE '^set-cookie: XSRF-TOKEN=.*; *Secure'
echo "PASS: Production CSRF cookie is Secure"
curl -fsS -D - -X OPTIONS "$base/api/auth/login" \
    -H 'Origin: https://agrilink.example.invalid' \
    -H 'Access-Control-Request-Method: POST' \
    -H 'Access-Control-Request-Headers: content-type,x-xsrf-token' -o /dev/null |
    grep -i 'access-control-allow-origin: https://agrilink.example.invalid'
test "$(curl -sS -o /dev/null -w '%{http_code}' -X OPTIONS "$base/api/auth/login" \
    -H 'Origin: https://unapproved.example.invalid' -H 'Access-Control-Request-Method: POST')" = 403
echo "PASS: Explicit deployed origin allowed, unknown origin rejected"
echo "RESULT: PASS - Packaged frontend, API, PostgreSQL and production security smoke"
