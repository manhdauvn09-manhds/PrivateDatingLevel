#!/usr/bin/env bash
# =============================================================================
# it-test.sh — Authenticated integration test for PLD (runs ON the VPS).
# =============================================================================
# Why a separate script from smoke-test.ps1:
#   smoke-test runs from a Windows operator's PC over public HTTPS. It can
#   only probe UNAUTHENTICATED contract (do routes exist? does the gate
#   return 401 instead of 502?). Anything behind JWT auth is opaque from
#   the outside without a real Gmail login.
#
#   This script runs INSIDE the docker bridge `pld-internal` on the VPS,
#   mints a real RS256 JWT using the same /secrets/jwt-private.pem that
#   auth-svc uses, and exercises every authenticated endpoint end-to-end.
#   That covers regressions the public smoke can't see — e.g. the empty
#   `interests` table that made the profile-setup step 2 throw
#   "Không tải được danh mục sở thích" on 2026-05-17, which the smoke test
#   passed cleanly because all routes still returned 401.
#
# Usage (on the VPS, as root):
#   bash /opt/apps/pld/scripts/it-test.sh                # full suite
#   bash /opt/apps/pld/scripts/it-test.sh --only catalog # just catalog tests
#   bash /opt/apps/pld/scripts/it-test.sh --keep         # don't clean test user
#
# Or from a Windows operator via scripts/run-it.ps1 (handles the SSH bit).
#
# Exit code: 0 = all PASS, 1 = at least one FAIL.
# =============================================================================
set -uo pipefail

# ─── Config ─────────────────────────────────────────────────────────────────
NETWORK="${NETWORK:-pld-internal}"
NGINX_HOST="${NGINX_HOST:-pld_nginx}"   # internal DNS alias inside pld-internal
NGINX_PORT="${NGINX_PORT:-80}"
AUTH_CONTAINER="${AUTH_CONTAINER:-pld_auth}"
KEY_HOST_PATH="${KEY_HOST_PATH:-/tmp/pld-it-jwt-private.pem}"

# Stable test user UUID — same value each run so we can clean it idempotently.
TEST_USER_ID="${TEST_USER_ID:-00000000-1111-2222-3333-444444444444}"
TEST_PEER_ID="${TEST_PEER_ID:-00000000-aaaa-bbbb-cccc-dddddddddddd}"

KEEP_TEST_USER=0
ONLY=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --keep)  KEEP_TEST_USER=1 ;;
    --only)  ONLY="$2"; shift ;;
    -h|--help)
      sed -n '1,30p' "$0"; exit 0 ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done

# ─── Output helpers ─────────────────────────────────────────────────────────
RED=$'\033[31m'; GREEN=$'\033[32m'; YELLOW=$'\033[33m'; CYAN=$'\033[36m'; DIM=$'\033[2m'; RESET=$'\033[0m'
PASS=0; FAIL=0; FAILURES=()

section() { printf '\n%s=== %s ===%s\n' "$CYAN" "$1" "$RESET"; }
ok()      { printf '  %s[PASS]%s %s %s%s%s\n' "$GREEN" "$RESET" "$1" "$DIM" "${2:-}" "$RESET"; PASS=$((PASS+1)); }
bad()     { printf '  %s[FAIL]%s %s\n         %sreason:%s %s\n' "$RED" "$RESET" "$1" "$DIM" "$RESET" "$2"; FAIL=$((FAIL+1)); FAILURES+=("$1 :: $2"); }

# ─── Prerequisites ──────────────────────────────────────────────────────────
section "0. Prerequisites"

if ! command -v docker >/dev/null; then
  bad "docker available" "docker CLI not on PATH"; exit 1
fi
if ! docker network inspect "$NETWORK" >/dev/null 2>&1; then
  bad "network $NETWORK exists" "create the pld compose stack first"; exit 1
fi
ok "docker + network $NETWORK"

# Pull priv key out of the running auth-svc container. Same key auth-svc
# signs real JWTs with, so the tokens we mint will validate everywhere.
if ! docker cp "$AUTH_CONTAINER:/secrets/jwt-private.pem" "$KEY_HOST_PATH" 2>/dev/null; then
  bad "extract jwt-private.pem" "docker cp $AUTH_CONTAINER:/secrets/jwt-private.pem failed"; exit 1
fi
chmod 600 "$KEY_HOST_PATH"
ok "extracted jwt-private.pem to $KEY_HOST_PATH"

# Build a runner image command — alpine + openssl + curl + jq.
# We DON'T need to install on every run; the alpine image is small and the
# apk add takes ~3s on a warm cache.
RUNNER="docker run --rm --network $NETWORK -v $KEY_HOST_PATH:/key.pem:ro alpine"

# Cache: install deps in one warm-up container so subsequent runs are fast.
$RUNNER sh -c 'apk add --no-cache openssl curl jq >/dev/null 2>&1 && echo deps-ok' >/dev/null \
  || { bad "alpine deps install" "apk add failed inside runner"; exit 1; }
ok "runner image ready"

# ─── DB seed sanity (catches the 2026-05-17 regression) ─────────────────────
section "1. Database seed sanity"

# Without seeds the wizard renders empty. profile-svc returns 200 + null, so
# only an authenticated DEEP check catches it. We run a one-shot mysql probe
# via the same dockerized client the smoke tests use.
DB_HOST="$(docker inspect "$AUTH_CONTAINER" -f '{{range .Config.Env}}{{println .}}{{end}}' | awk -F= '/^DB_HOST=/{print $2}')"
DB_PORT="$(docker inspect "$AUTH_CONTAINER" -f '{{range .Config.Env}}{{println .}}{{end}}' | awk -F= '/^DB_PORT=/{print $2}')"
DB_USER="$(docker inspect "$AUTH_CONTAINER" -f '{{range .Config.Env}}{{println .}}{{end}}' | awk -F= '/^DB_USER=/{print $2}')"
DB_PASS="$(docker inspect "$AUTH_CONTAINER" -f '{{range .Config.Env}}{{println .}}{{end}}' | awk -F= '/^DB_PASSWORD=/{print $2}')"

# Use single-line -e statements; the dockerized mysql client doesn't like
# stdin redirection through ssh well.
mysql_query() {
  docker run --rm mysql:8.0 mysql \
      -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" \
      --ssl-mode=REQUIRED -N -B -e "$1" 2>/dev/null
}

INTEREST_CNT=$(mysql_query "SELECT COUNT(*) FROM dating_zone.interests" | tail -1)
VALUE_CNT=$(mysql_query    "SELECT COUNT(*) FROM dating_zone.value_options" | tail -1)
DB_CNT=$(mysql_query       "SELECT COUNT(*) FROM dating_zone.deal_breaker_options" | tail -1)
IB_CNT=$(mysql_query       "SELECT COUNT(*) FROM dating_zone.icebreaker_questions" | tail -1)
LVL_CNT=$(mysql_query      "SELECT COUNT(*) FROM dating_zone.level_config" | tail -1)

[[ "${INTEREST_CNT:-0}" -ge 20 ]] && ok "interests catalog ($INTEREST_CNT rows)" \
    || bad "interests catalog" "count=$INTEREST_CNT, expected >=20  FIX: load src/database/init/02_seed.sql"
[[ "${VALUE_CNT:-0}"    -ge 8  ]] && ok "value_options catalog ($VALUE_CNT rows)" \
    || bad "value_options catalog" "count=$VALUE_CNT, expected >=8  FIX: load 02_seed.sql"
[[ "${DB_CNT:-0}"       -ge 6  ]] && ok "deal_breaker_options catalog ($DB_CNT rows)" \
    || bad "deal_breaker_options catalog" "count=$DB_CNT, expected >=6  FIX: load 02_seed.sql"
[[ "${IB_CNT:-0}"       -ge 10 ]] && ok "icebreaker_questions catalog ($IB_CNT rows)" \
    || bad "icebreaker_questions catalog" "count=$IB_CNT, expected >=10  FIX: load 02_seed.sql"
[[ "${LVL_CNT:-0}"      -ge 5  ]] && ok "level_config ($LVL_CNT rows)" \
    || bad "level_config" "count=$LVL_CNT, expected >=5  FIX: load 02_seed.sql"

# ─── Bootstrap test user (idempotent) ───────────────────────────────────────
section "2. Test user bootstrap"

# Create the test user directly in DB. We bypass auth-svc /dev-login because
# in prod ENABLE_DEV_LOGIN=false (correct), and we don't want to flip env
# vars for a test. Direct DB insert is faster + keeps blast radius zero.
mysql_query "
  INSERT IGNORE INTO identity_zone.identity_records
    (id, email_fingerprint, user_pseudo_id, verification_status,
     last_verified_at, next_verification_due_at, is_active, created_at, updated_at)
  VALUES
    (UUID(), 'it-test-fingerprint-fixed-value', '$TEST_USER_ID',
     'verified', NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), 1, NOW(), NOW());
  INSERT IGNORE INTO dating_zone.users (user_id, status, created_at, updated_at)
    VALUES ('$TEST_USER_ID', 'new', NOW(), NOW());
  INSERT IGNORE INTO dating_zone.users (user_id, status, created_at, updated_at)
    VALUES ('$TEST_PEER_ID', 'new', NOW(), NOW());
" >/dev/null
ok "test users seeded ($TEST_USER_ID, $TEST_PEER_ID)"

# ─── Mint a JWT ─────────────────────────────────────────────────────────────
# The minting script is embedded into the runner sh. Same algo as auth-svc.
MINT_SCRIPT='
b64url(){ openssl base64 -e -A | tr -d = | tr /+ _-; }
USER_ID="$1"; STATUS="${2:-new}"
NOW=$(date +%s); EXP=$((NOW+900))
JTI=$(cat /proc/sys/kernel/random/uuid)
HDR=$(printf "%s" "{\"alg\":\"RS256\",\"typ\":\"JWT\"}" | b64url)
PLD=$(printf "%s" "{\"user_id\":\"$USER_ID\",\"status\":\"$STATUS\",\"sub\":\"$USER_ID\",\"iat\":$NOW,\"exp\":$EXP,\"jti\":\"$JTI\"}" | b64url)
SIG=$(printf "%s.%s" "$HDR" "$PLD" | openssl dgst -sha256 -sign /key.pem -binary | b64url)
printf "%s.%s.%s" "$HDR" "$PLD" "$SIG"
'

# Helper: run a curl inside the runner and emit "<http_code>|<body>"
api_call() {
  local method="$1" path="$2" data="${3:-}" token="$4"
  local data_arg=""
  [[ -n "$data" ]] && data_arg="--data-raw '$data'"
  $RUNNER sh -c "
    apk add --no-cache openssl curl jq >/dev/null 2>&1
    code=\$(curl -sS -o /tmp/b -w '%{http_code}' -X $method \
      -H 'Authorization: Bearer $token' \
      -H 'Content-Type: application/json' \
      $data_arg \
      http://$NGINX_HOST:$NGINX_PORT$path)
    echo \"\$code|\$(cat /tmp/b | tr '\n' ' ')\"
  "
}

mint() {
  $RUNNER sh -c "apk add --no-cache openssl >/dev/null 2>&1; $MINT_SCRIPT" -- "$1" "${2:-new}"
}

TOKEN=$(mint "$TEST_USER_ID" "new")
[[ -n "$TOKEN" && "${#TOKEN}" -gt 200 ]] && ok "minted JWT (${#TOKEN} bytes)" \
    || { bad "JWT mint" "token empty or too short"; exit 1; }

# ─── 3. Catalog endpoints ───────────────────────────────────────────────────
if [[ -z "$ONLY" || "$ONLY" == "catalog" ]]; then
section "3. Catalog endpoints (authenticated GET)"

R=$(api_call GET /api/v1/profile/interests "" "$TOKEN")
CODE="${R%%|*}"; BODY="${R#*|}"
# Count occurrences of `"interest_id":` in body — robust against locale + jq absence.
LEN=$(echo "$BODY" | grep -o '"interest_id":' | wc -l | tr -d ' ')
[[ "$CODE" == "200" && "${LEN:-0}" -ge 20 ]] && ok "GET /profile/interests" "200, $LEN items" \
    || bad "GET /profile/interests" "code=$CODE len=$LEN body=${BODY:0:120}"

R=$(api_call GET /api/v1/profile/me "" "$TOKEN")
CODE="${R%%|*}"
[[ "$CODE" == "200" || "$CODE" == "404" ]] && ok "GET /profile/me" "$CODE" \
    || bad "GET /profile/me" "code=$CODE body=${R#*|}"
fi

# ─── 4. Profile setup wizard ────────────────────────────────────────────────
if [[ -z "$ONLY" || "$ONLY" == "profile" ]]; then
section "4. Profile setup wizard"

# Step 1: basic profile
BODY='{"nickname":"IT-Test","gender_identity":"male","age_bucket":"25-29"}'
R=$(api_call PUT /api/v1/profile/me "$BODY" "$TOKEN")
CODE="${R%%|*}"
[[ "$CODE" == "200" ]] && ok "PUT /profile/me (basic)" "$CODE" \
    || bad "PUT /profile/me" "code=$CODE body=${R#*|}"

# Step 2: interests (5 IDs)
BODY='{"interest_ids":[1,2,3,12,21]}'
R=$(api_call PUT /api/v1/profile/interests "$BODY" "$TOKEN")
CODE="${R%%|*}"
[[ "$CODE" == "200" ]] && ok "PUT /profile/interests (5 IDs)" "$CODE" \
    || bad "PUT /profile/interests" "code=$CODE body=${R#*|}"

# Re-fetch /me and confirm nickname persisted
R=$(api_call GET /api/v1/profile/me "" "$TOKEN")
echo "$R" | grep -q "IT-Test" && ok "GET /profile/me reflects PUT" "round-trip OK" \
    || bad "GET /profile/me after PUT" "nickname not persisted; body=${R#*|}"
fi

# ─── 5. Block API ───────────────────────────────────────────────────────────
if [[ -z "$ONLY" || "$ONLY" == "block" ]]; then
section "5. Block API (trust/safety)"

# NOTE: API contract uses `userId` (camelCase) per model.CreateBlockRequest —
# not `blocked_user_id`. First version of this test used the wrong field
# name and every block POST returned 400 missing_user_id. Keep this in sync
# with src/backend/profile-svc/internal/model/block.go.

# Clean any leftover from a previous run
R=$(api_call DELETE /api/v1/profile/blocks "{\"userId\":\"$TEST_PEER_ID\"}" "$TOKEN")

# Create block
R=$(api_call POST /api/v1/profile/blocks "{\"userId\":\"$TEST_PEER_ID\",\"source\":\"manual\"}" "$TOKEN")
CODE="${R%%|*}"
[[ "$CODE" == "200" || "$CODE" == "201" ]] && ok "POST /profile/blocks" "$CODE" \
    || bad "POST /profile/blocks" "code=$CODE body=${R#*|}"

# List blocks → expect >=1
R=$(api_call GET /api/v1/profile/blocks "" "$TOKEN")
CODE="${R%%|*}"; BODY="${R#*|}"
echo "$BODY" | grep -q "$TEST_PEER_ID" && ok "GET /profile/blocks lists created" "$CODE" \
    || bad "GET /profile/blocks" "peer not in list; code=$CODE body=${BODY:0:160}"

# Delete block
R=$(api_call DELETE /api/v1/profile/blocks "{\"userId\":\"$TEST_PEER_ID\"}" "$TOKEN")
CODE="${R%%|*}"
[[ "$CODE" == "200" || "$CODE" == "204" ]] && ok "DELETE /profile/blocks" "$CODE" \
    || bad "DELETE /profile/blocks" "code=$CODE body=${R#*|}"

# List again → empty (or no peer)
R=$(api_call GET /api/v1/profile/blocks "" "$TOKEN")
echo "${R#*|}" | grep -q "$TEST_PEER_ID" \
    && bad "GET /profile/blocks after delete" "peer still present; body=${R#*|}" \
    || ok "GET /profile/blocks empty after delete" "OK"
fi

# ─── 6. Negative tests ──────────────────────────────────────────────────────
if [[ -z "$ONLY" || "$ONLY" == "neg" ]]; then
section "6. Negative tests"

# Missing token → 401
R=$($RUNNER sh -c "
  apk add --no-cache curl >/dev/null 2>&1
  curl -sS -o /dev/null -w '%{http_code}' http://$NGINX_HOST:$NGINX_PORT/api/v1/profile/me
")
[[ "$R" == "401" ]] && ok "no token → 401" "" || bad "no token" "expected 401, got $R"

# Garbage token → 401
R=$($RUNNER sh -c "
  apk add --no-cache curl >/dev/null 2>&1
  curl -sS -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer not-a-jwt' http://$NGINX_HOST:$NGINX_PORT/api/v1/profile/me
")
[[ "$R" == "401" ]] && ok "garbage token → 401" "" || bad "garbage token" "expected 401, got $R"

# Block self → 400 or 403 (must NOT 200)
R=$(api_call POST /api/v1/profile/blocks "{\"userId\":\"$TEST_USER_ID\",\"source\":\"manual\"}" "$TOKEN")
CODE="${R%%|*}"
[[ "$CODE" != "200" && "$CODE" != "201" ]] && ok "block self rejected" "$CODE" \
    || bad "block self" "200/201 — should reject self-block; body=${R#*|}"
fi

# ─── Cleanup ────────────────────────────────────────────────────────────────
section "7. Cleanup"

if [[ "$KEEP_TEST_USER" == "1" ]]; then
  ok "cleanup skipped" "--keep flag"
else
  mysql_query "
    DELETE FROM dating_zone.blocks WHERE user_id IN ('$TEST_USER_ID','$TEST_PEER_ID') OR blocked_user_id IN ('$TEST_USER_ID','$TEST_PEER_ID');
    DELETE FROM dating_zone.user_interests WHERE user_id IN ('$TEST_USER_ID','$TEST_PEER_ID');
    DELETE FROM dating_zone.users WHERE user_id IN ('$TEST_USER_ID','$TEST_PEER_ID');
    DELETE FROM identity_zone.identity_records WHERE user_pseudo_id IN ('$TEST_USER_ID','$TEST_PEER_ID');
  " >/dev/null
  ok "test users removed"
fi

rm -f "$KEY_HOST_PATH"
ok "JWT key file wiped"

# ─── Summary ────────────────────────────────────────────────────────────────
echo
printf '%s===========================================================%s\n' "$CYAN" "$RESET"
printf '  PASS: %s%d%s   FAIL: %s%d%s\n' "$GREEN" "$PASS" "$RESET" \
       "$([[ $FAIL -gt 0 ]] && echo "$RED" || echo "$DIM")" "$FAIL" "$RESET"
printf '%s===========================================================%s\n' "$CYAN" "$RESET"

if [[ $FAIL -gt 0 ]]; then
  echo "Failing tests:"
  for f in "${FAILURES[@]}"; do echo "  - $f"; done
  exit 1
fi
exit 0
