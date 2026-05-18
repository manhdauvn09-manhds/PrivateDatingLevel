#!/bin/bash

#############################################################################
# smoke-test.sh
# Post-deployment health check for all PLD services
# Run this after docker-compose up to verify all services are healthy
# Usage: ./scripts/smoke-test.sh [timeout_seconds]
#############################################################################

set -e

TIMEOUT=${1:-30}
BASE_URL=${BASE_URL:-"http://localhost"}
RESULTS_FILE="/tmp/pld-smoke-test-$(date +%s).log"

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Services to check: name:port
declare -a SERVICES=(
    "auth-svc:8001"
    "profile-svc:8002"
    "matching-svc:8003"
    "room-svc:8004"
    "chat-svc:8005"
    "admin-svc:8006"
    "web:3000"
)

# Additional checks
POSTGRES_PORT=${POSTGRES_PORT:-5432}
REDIS_PORT=${REDIS_PORT:-6379}
MINIO_PORT=${MINIO_PORT:-9000}

echo "=========================================="
echo "PLD Smoke Test - $(date)"
echo "=========================================="
echo "Timeout: ${TIMEOUT}s"
echo "Results: ${RESULTS_FILE}"
echo ""

PASSED=0
FAILED=0

# Test function
check_service() {
    local name=$1
    local port=$2
    local expected_status=${3:-200}

    echo -n "Checking $name (port $port)... "

    if timeout $TIMEOUT curl -sf -m 5 "http://localhost:$port/health" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ OK${NC}"
        echo "$(date): $name OK" >> $RESULTS_FILE
        ((PASSED++))
        return 0
    else
        echo -e "${RED}✗ FAILED${NC}"
        echo "$(date): $name FAILED" >> $RESULTS_FILE
        ((FAILED++))
        return 1
    fi
}

# Dependency checks (before microservices)
echo "Checking dependencies..."
echo ""

# PostgreSQL
echo -n "Checking PostgreSQL (port $POSTGRES_PORT)... "
if timeout 5 bash -c "cat < /dev/null > /dev/tcp/localhost/$POSTGRES_PORT" 2>/dev/null; then
    echo -e "${GREEN}✓ Connected${NC}"
    echo "$(date): PostgreSQL OK" >> $RESULTS_FILE
    ((PASSED++))
else
    echo -e "${RED}✗ Cannot connect${NC}"
    echo "$(date): PostgreSQL FAILED" >> $RESULTS_FILE
    ((FAILED++))
fi

# Redis
echo -n "Checking Redis (port $REDIS_PORT)... "
if timeout 5 bash -c "cat < /dev/null > /dev/tcp/localhost/$REDIS_PORT" 2>/dev/null; then
    echo -e "${GREEN}✓ Connected${NC}"
    echo "$(date): Redis OK" >> $RESULTS_FILE
    ((PASSED++))
else
    echo -e "${RED}✗ Cannot connect${NC}"
    echo "$(date): Redis FAILED" >> $RESULTS_FILE
    ((FAILED++))
fi

# MinIO
echo -n "Checking MinIO (port $MINIO_PORT)... "
if timeout 5 bash -c "cat < /dev/null > /dev/tcp/localhost/$MINIO_PORT" 2>/dev/null; then
    echo -e "${GREEN}✓ Connected${NC}"
    echo "$(date): MinIO OK" >> $RESULTS_FILE
    ((PASSED++))
else
    echo -e "${RED}✗ Cannot connect${NC}"
    echo "$(date): MinIO FAILED" >> $RESULTS_FILE
    ((FAILED++))
fi

echo ""
echo "Checking microservices..."
echo ""

# Check all microservices
for service in "${SERVICES[@]}"; do
    name=${service%:*}
    port=${service#*:}
    check_service "$name" "$port"
done

echo ""
echo "=========================================="
echo "Results: $PASSED passed, $FAILED failed"
echo "=========================================="

# Print summary
cat $RESULTS_FILE

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}All checks passed!${NC}"
    exit 0
else
    echo -e "${RED}Some checks failed. Review logs above.${NC}"
    exit 1
fi
