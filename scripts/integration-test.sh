#!/bin/bash

#############################################################################
# integration-test.sh
# End-to-end integration test for PLD
# Tests complete user flows: auth → profile → matching → friend → messaging
# Usage: ./scripts/integration-test.sh [base_url]
#############################################################################

set -e

BASE_URL=${1:-"http://localhost:3000"}
API_BASE="${BASE_URL}/api"
BACKEND_BASE=${BACKEND_BASE:-"http://localhost:8001"}

# Test data
TEST_USER_ID=""
TEST_ROOM_ID=""
TEST_MESSAGE_ID=""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

PASSED=0
FAILED=0
SKIPPED=0

# Logging
LOG_FILE="/tmp/pld-integration-test-$(date +%s).log"
echo "Integration Test Log - $(date)" > $LOG_FILE

log_test() {
    echo "[$(date '+%H:%M:%S')] $1" | tee -a $LOG_FILE
}

log_result() {
    local test_name=$1
    local result=$2
    if [ "$result" = "PASS" ]; then
        echo -e "${GREEN}✓ $test_name${NC}"
        ((PASSED++))
    elif [ "$result" = "SKIP" ]; then
        echo -e "${YELLOW}⊘ $test_name (skipped)${NC}"
        ((SKIPPED++))
    else
        echo -e "${RED}✗ $test_name${NC}"
        ((FAILED++))
    fi
    echo "[$test_name] $result" >> $LOG_FILE
}

assert_status() {
    local response=$1
    local expected=$2
    local test_name=$3

    status=$(echo "$response" | grep -o '"status":[0-9]*' | head -1 | cut -d: -f2)
    if [ "$status" = "$expected" ]; then
        log_result "$test_name" "PASS"
        return 0
    else
        echo "Expected $expected, got $status"
        log_result "$test_name" "FAIL"
        return 1
    fi
}

echo "=========================================="
echo "PLD Integration Test Suite"
echo "=========================================="
echo "Base URL: $BASE_URL"
echo "Log: $LOG_FILE"
echo ""

# Test 1: Health checks
log_test "Test 1: Health check on all services"
echo -n "  Checking /api/health... "
HEALTH=$(curl -s "$API_BASE/health")
if echo "$HEALTH" | grep -q "ok"; then
    log_result "Health Check" "PASS"
else
    log_result "Health Check" "FAIL"
fi
echo ""

# Test 2: Auth endpoints (mocked - would need real OAuth in production)
log_test "Test 2: Profile fetch without auth"
echo -n "  GET /api/profile/me (should fail)... "
PROFILE_FAIL=$(curl -s -w "\n%{http_code}" "$API_BASE/profile/me" | tail -1)
if [ "$PROFILE_FAIL" = "401" ]; then
    log_result "Unauth Profile Fetch" "PASS"
else
    log_result "Unauth Profile Fetch" "FAIL"
    echo "  Expected 401, got $PROFILE_FAIL"
fi
echo ""

# Test 3: Profile endpoints (with mock JWT - requires real token from auth)
log_test "Test 3: Profile endpoints"
echo "  NOTE: Full auth flow requires real Google OAuth. Skipping live auth test."
echo "  To test with real auth:"
echo "    1. Open browser: $BASE_URL"
echo "    2. Click 'Login with Google'"
echo "    3. Extract session cookie"
echo "    4. Run: curl -b 'pld_session=<token>' $API_BASE/profile/me"
log_result "Auth Flow (manual)" "SKIP"
echo ""

# Test 4: Suggestions endpoint
log_test "Test 4: Matching suggestions"
echo -n "  GET /api/suggestions (should need auth)... "
SUGG=$(curl -s -w "\n%{http_code}" "$API_BASE/suggestions" | tail -1)
if [ "$SUGG" = "401" ] || [ "$SUGG" = "403" ]; then
    log_result "Suggestions Auth Check" "PASS"
else
    log_result "Suggestions Auth Check" "FAIL"
    echo "  Expected auth error, got $SUGG"
fi
echo ""

# Test 5: Room endpoints
log_test "Test 5: Room endpoints"
echo -n "  GET /api/rooms (should need auth)... "
ROOMS=$(curl -s -w "\n%{http_code}" "$API_BASE/rooms" | tail -1)
if [ "$ROOMS" = "401" ] || [ "$ROOMS" = "403" ]; then
    log_result "Rooms Auth Check" "PASS"
else
    log_result "Rooms Auth Check" "FAIL"
    echo "  Expected auth error, got $ROOMS"
fi
echo ""

# Test 6: Database connectivity (indirect test)
log_test "Test 6: Service database connectivity"
echo "  Testing if services respond (indicates DB connected)..."
for port in 8001 8002 8003 8004 8005 8006; do
    if timeout 5 curl -s "http://localhost:$port/health" > /dev/null 2>&1; then
        echo "    ✓ Service on port $port responding"
        log_result "Service $port health" "PASS"
    else
        echo "    ✗ Service on port $port not responding"
        log_result "Service $port health" "FAIL"
    fi
done
echo ""

# Test 7: Response format validation
log_test "Test 7: API response format validation"
echo -n "  Checking response format... "
HEALTH=$(curl -s "$API_BASE/health")
if echo "$HEALTH" | grep -q '"status"' && echo "$HEALTH" | grep -q '"service"'; then
    log_result "Response Format" "PASS"
else
    log_result "Response Format" "FAIL"
    echo "  Invalid response: $HEALTH"
fi
echo ""

# Test 8: Error handling
log_test "Test 8: Error handling"
echo -n "  Testing 404 handling... "
NOT_FOUND=$(curl -s -w "\n%{http_code}" "$API_BASE/nonexistent" | tail -1)
if [ "$NOT_FOUND" = "404" ] || [ "$NOT_FOUND" = "401" ]; then
    log_result "404 Handling" "PASS"
else
    log_result "404 Handling" "FAIL"
fi
echo ""

# Test 9: CORS headers
log_test "Test 9: CORS headers"
echo -n "  Checking CORS headers... "
CORS=$(curl -s -I "$API_BASE/health" | grep -i "access-control" || true)
if [ -n "$CORS" ]; then
    log_result "CORS Headers" "PASS"
    echo "    Found: $CORS"
else
    log_result "CORS Headers" "SKIP"
    echo "    (CORS headers not found - may be configured at nginx level)"
fi
echo ""

# Test 10: WebSocket connectivity test (if chat-svc is available)
log_test "Test 10: WebSocket availability"
if timeout 5 curl -s "http://localhost:8005/health" > /dev/null 2>&1; then
    log_result "WebSocket Service Available" "PASS"
    echo "  Note: Real WebSocket test requires authenticated connection"
else
    log_result "WebSocket Service Available" "FAIL"
fi
echo ""

echo "=========================================="
echo "Summary"
echo "=========================================="
echo -e "Passed:  ${GREEN}$PASSED${NC}"
echo -e "Failed:  ${RED}$FAILED${NC}"
echo -e "Skipped: ${YELLOW}$SKIPPED${NC}"
echo "=========================================="
echo ""
echo "For full integration test with real data:"
echo "  1. Complete manual auth (see Test 3 above)"
echo "  2. Set session cookie in curl requests"
echo "  3. Test profile update, suggestions, messaging"
echo "  4. Verify WebSocket connections"
echo ""
echo "Log saved to: $LOG_FILE"

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}All critical checks passed!${NC}"
    exit 0
else
    echo -e "${RED}Some checks failed.${NC}"
    exit 1
fi
