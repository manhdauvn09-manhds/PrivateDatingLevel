#!/bin/bash

#############################################################################
# deployment-verify.sh
# Automated post-deployment verification
# Runs smoke tests, integration tests, and health checks
# Exit code: 0 if all pass, 1 if any fail
# Usage: ./scripts/deployment-verify.sh [base_url]
#############################################################################

set -e

BASE_URL=${1:-"http://localhost:3000"}
DEPLOY_LOG="/opt/apps/pld/test-results.log"
START_TIME=$(date +%s)

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Results tracking
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# Ensure directories exist
mkdir -p /opt/apps/pld
touch $DEPLOY_LOG

log_header() {
    echo "=========================================="
    echo "$1"
    echo "=========================================="
    echo ""
    echo "[$1] - $(date)" >> $DEPLOY_LOG
}

log_message() {
    echo "$1"
    echo "[$(date '+%H:%M:%S')] $1" >> $DEPLOY_LOG
}

log_result() {
    local test_name=$1
    local result=$2

    ((TOTAL_TESTS++))

    if [ "$result" = "PASS" ]; then
        echo -e "${GREEN}✓ $test_name${NC}"
        ((PASSED_TESTS++))
        echo "[PASS] $test_name" >> $DEPLOY_LOG
    else
        echo -e "${RED}✗ $test_name${NC}"
        ((FAILED_TESTS++))
        echo "[FAIL] $test_name" >> $DEPLOY_LOG
    fi
}

log_header "PLD Deployment Verification Suite"
log_message "Start Time: $(date)"
log_message "Base URL: $BASE_URL"
log_message "Log: $DEPLOY_LOG"
echo ""

# Phase 1: Pre-deployment checks
log_header "Phase 1: Pre-Deployment Checks"

log_message "Checking Docker connectivity..."
if docker ps > /dev/null 2>&1; then
    log_result "Docker daemon accessible" "PASS"
else
    log_result "Docker daemon accessible" "FAIL"
    log_message "Error: Cannot connect to Docker daemon"
    exit 1
fi

log_message "Checking required commands..."
for cmd in curl docker docker-compose; do
    if command -v $cmd &> /dev/null; then
        log_result "Command '$cmd' available" "PASS"
    else
        log_result "Command '$cmd' available" "FAIL"
    fi
done
echo ""

# Phase 2: Smoke tests
log_header "Phase 2: Smoke Tests (Service Health)"

log_message "Running smoke test suite..."

# Wait for services to be healthy
MAX_RETRIES=30
RETRY_DELAY=2
SERVICES_HEALTHY=false

for attempt in $(seq 1 $MAX_RETRIES); do
    log_message "Health check attempt $attempt/$MAX_RETRIES..."

    if timeout 10 curl -sf "http://localhost:8001/health" > /dev/null 2>&1; then
        log_message "Services responding, proceeding..."
        SERVICES_HEALTHY=true
        break
    fi

    if [ $attempt -lt $MAX_RETRIES ]; then
        sleep $RETRY_DELAY
    fi
done

if [ "$SERVICES_HEALTHY" = false ]; then
    log_result "Services Healthy" "FAIL"
    log_message "ERROR: Services not responding after ${MAX_RETRIES}x${RETRY_DELAY}s"
    exit 1
else
    log_result "Services Healthy" "PASS"
fi

# Test individual services
SERVICES=(
    "auth-svc:8001"
    "profile-svc:8002"
    "matching-svc:8003"
    "room-svc:8004"
    "chat-svc:8005"
    "admin-svc:8006"
)

for service in "${SERVICES[@]}"; do
    name=${service%:*}
    port=${service#*:}

    if timeout 5 curl -sf "http://localhost:$port/health" > /dev/null 2>&1; then
        log_result "Service: $name" "PASS"
    else
        log_result "Service: $name" "FAIL"
    fi
done

# Test dependencies
log_message "Testing infrastructure dependencies..."
if timeout 5 bash -c "cat < /dev/null > /dev/tcp/localhost/5432" 2>/dev/null; then
    log_result "PostgreSQL accessible" "PASS"
else
    log_result "PostgreSQL accessible" "FAIL"
fi

if timeout 5 bash -c "cat < /dev/null > /dev/tcp/localhost/6379" 2>/dev/null; then
    log_result "Redis accessible" "PASS"
else
    log_result "Redis accessible" "FAIL"
fi

if timeout 5 bash -c "cat < /dev/null > /dev/tcp/localhost/9000" 2>/dev/null; then
    log_result "MinIO accessible" "PASS"
else
    log_result "MinIO accessible" "FAIL"
fi

echo ""

# Phase 3: API endpoint tests
log_header "Phase 3: API Endpoint Tests"

log_message "Testing frontend health endpoint..."
if timeout 5 curl -sf "http://localhost:3000/api/health" > /dev/null 2>&1; then
    log_result "Frontend /api/health" "PASS"
else
    log_result "Frontend /api/health" "FAIL"
fi

log_message "Testing authentication endpoint..."
HEALTH_RESPONSE=$(curl -s "http://localhost:8001/health")
if echo "$HEALTH_RESPONSE" | grep -q '"status":"ok"'; then
    log_result "Auth service responding JSON" "PASS"
else
    log_result "Auth service responding JSON" "FAIL"
fi

log_message "Testing unauth profile rejection..."
UNAUTH_CODE=$(curl -s -w "%{http_code}" -o /dev/null "http://localhost:3000/api/profile/me")
if [ "$UNAUTH_CODE" = "401" ] || [ "$UNAUTH_CODE" = "403" ]; then
    log_result "Unauth profile rejection" "PASS"
else
    log_result "Unauth profile rejection" "FAIL"
    log_message "Expected 401/403, got $UNAUTH_CODE"
fi

echo ""

# Phase 4: Database tests
log_header "Phase 4: Database & Schema Tests"

log_message "Checking database schema..."
if docker exec pld-postgres psql -U postgres -d dating_zone -c '\dt' > /dev/null 2>&1; then
    log_result "Dating zone schema accessible" "PASS"
else
    log_result "Dating zone schema accessible" "FAIL"
fi

if docker exec pld-postgres psql -U postgres -d identity_zone -c '\dt' > /dev/null 2>&1; then
    log_result "Identity zone schema accessible" "PASS"
else
    log_result "Identity zone schema accessible" "FAIL"
fi

echo ""

# Phase 5: Container status
log_header "Phase 5: Docker Container Status"

log_message "Checking container statuses..."

# Get expected containers
CONTAINERS=$(docker ps --format "table {{.Names}}" | grep -E "pld|dating" || true)

if [ -z "$CONTAINERS" ]; then
    log_result "Containers running" "FAIL"
    log_message "No PLD containers found"
else
    log_result "Containers running" "PASS"
    log_message "Active containers:"
    echo "$CONTAINERS" | while read container; do
        status=$(docker inspect -f '{{.State.Status}}' "$container" 2>/dev/null || echo "unknown")
        log_message "  $container: $status"
    done
fi

# Check for restart loops
log_message "Checking for container restart loops..."
RESTART_COUNT=$(docker ps -a --format "table {{.Names}}\t{{.Status}}" | grep -E "pld|dating" | grep -c "Restarting" || true)

if [ "$RESTART_COUNT" -eq 0 ]; then
    log_result "No container restart loops" "PASS"
else
    log_result "No container restart loops" "FAIL"
    log_message "Found $RESTART_COUNT containers in restart loop"
fi

echo ""

# Phase 6: Log inspection
log_header "Phase 6: Error Log Inspection"

log_message "Checking logs for errors..."

# Check for critical errors in recent logs
ERROR_COUNT=$(docker logs pld-web 2>&1 | grep -i "error\|panic\|fatal" | wc -l || echo 0)

if [ "$ERROR_COUNT" -lt 5 ]; then
    log_result "Reasonable error count in logs" "PASS"
    log_message "Found $ERROR_COUNT recent errors"
else
    log_result "Reasonable error count in logs" "FAIL"
    log_message "Found $ERROR_COUNT recent errors - investigate"
    docker logs pld-web 2>&1 | grep -i "error\|panic\|fatal" | head -5 >> $DEPLOY_LOG
fi

echo ""

# Final summary
END_TIME=$(date +%s)
ELAPSED=$((END_TIME - START_TIME))

log_header "Deployment Verification Summary"

echo -e "Elapsed Time: ${ELAPSED}s"
echo -e "Total Tests: $TOTAL_TESTS"
echo -e "Passed: ${GREEN}$PASSED_TESTS${NC}"
echo -e "Failed: ${RED}$FAILED_TESTS${NC}"
echo ""
echo "Log saved to: $DEPLOY_LOG"
echo ""

# Exit status
if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "${GREEN}✓ Deployment verification PASSED${NC}"
    echo "[SUCCESS] Deployment verification completed successfully" >> $DEPLOY_LOG
    exit 0
else
    echo -e "${RED}✗ Deployment verification FAILED${NC}"
    echo "[FAILURE] Deployment verification failed with $FAILED_TESTS errors" >> $DEPLOY_LOG
    echo ""
    echo "Failed tests:"
    grep "\[FAIL\]" $DEPLOY_LOG | sed 's/^/  /'
    exit 1
fi
