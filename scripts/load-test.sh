#!/bin/bash

#############################################################################
# load-test.sh
# Performance baseline testing for PLD services
# Establishes baseline metrics for regression detection
# Usage: ./scripts/load-test.sh [num_concurrent] [num_requests]
#############################################################################

set -e

CONCURRENT=${1:-50}
REQUESTS=${2:-1000}
BASE_URL=${BASE_URL:-"http://localhost"}

# Results tracking
BASELINE_FILE="/tmp/pld-baseline-$(date +%Y%m%d).txt"
RESULTS_FILE="/tmp/pld-load-test-$(date +%s).txt"

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=========================================="
echo "PLD Load Test & Performance Baseline"
echo "=========================================="
echo "Concurrent: $CONCURRENT"
echo "Total Requests: $REQUESTS"
echo "Base URL: $BASE_URL"
echo ""

# Function to run load test
run_load_test() {
    local endpoint=$1
    local method=${2:-GET}
    local name=$3
    local port=$4

    echo -n "Testing $name... "

    # Use Apache Bench (ab) if available, otherwise curl loop
    if command -v ab &> /dev/null; then
        # Using Apache Bench
        if [ "$method" = "GET" ]; then
            ab -n $REQUESTS -c $CONCURRENT -q "$BASE_URL:$port$endpoint" 2>&1 | \
                grep -E "Requests per second|Time per request|Failed requests" >> $RESULTS_FILE
        fi
        echo -e "${GREEN}Done${NC}"
    else
        # Fallback: using curl in parallel
        echo -e "${YELLOW}(using curl fallback)${NC}"

        for i in $(seq 1 $REQUESTS); do
            (curl -s -w "%{time_total}\n" "$BASE_URL:$port$endpoint" -o /dev/null) &
            if [ $((i % CONCURRENT)) -eq 0 ]; then
                wait
            fi
        done
        wait
    fi
}

# Test 1: Health endpoint baseline (no auth required)
echo "=== Health Check Endpoints ==="
echo ""
echo "Testing endpoint: /health (port 8001)"
run_load_test "/health" "GET" "auth-svc health" "8001"
echo ""

# Test 2: Profile endpoint baseline (would need auth in production)
echo "=== Profile Endpoints (unauthenticated) ==="
echo ""
echo "Testing endpoint: /api/profile/me (port 3000)"
run_load_test "/api/profile/me" "GET" "profile GET" "3000"
echo ""

# Test 3: Suggestions endpoint baseline
echo "=== Matching Endpoints (unauthenticated) ==="
echo ""
echo "Testing endpoint: /api/suggestions (port 3000)"
run_load_test "/api/suggestions" "GET" "suggestions GET" "3000"
echo ""

# Test 4: Manual metrics collection
echo "=== Detailed Metrics ==="
echo ""

collect_metrics() {
    local endpoint=$1
    local port=$2
    local name=$3
    local num_samples=100

    echo "Collecting $num_samples samples for $name..."

    local total_time=0
    local min_time=999
    local max_time=0
    local failed=0

    for i in $(seq 1 $num_samples); do
        response=$(curl -s -w "%{time_total}|%{http_code}" -o /dev/null "http://localhost:$port$endpoint")
        time=$(echo "$response" | cut -d'|' -f1)
        status=$(echo "$response" | cut -d'|' -f2)

        # Convert to milliseconds
        time_ms=$(echo "$time * 1000" | bc)

        if [ "$status" != "200" ] && [ "$status" != "401" ]; then
            ((failed++))
        fi

        total_time=$(echo "$total_time + $time_ms" | bc)

        # Find min
        if (( $(echo "$time_ms < $min_time" | bc -l) )); then
            min_time=$time_ms
        fi

        # Find max
        if (( $(echo "$time_ms > $max_time" | bc -l) )); then
            max_time=$time_ms
        fi
    done

    avg_time=$(echo "scale=2; $total_time / $num_samples" | bc)

    echo "  Results for $name:"
    echo "    Samples: $num_samples"
    echo "    Avg: ${avg_time}ms"
    echo "    Min: ${min_time}ms"
    echo "    Max: ${max_time}ms"
    echo "    Failed: $failed"
    echo ""

    # Save to baseline if it doesn't exist
    if [ ! -f "$BASELINE_FILE" ]; then
        echo "$name|$avg_time|$min_time|$max_time|$failed" >> "$BASELINE_FILE"
    fi
}

echo "Collecting response time metrics..."
echo ""
collect_metrics "/health" "8001" "auth-svc /health"
collect_metrics "/health" "8002" "profile-svc /health"
collect_metrics "/health" "8003" "matching-svc /health"
echo ""

# Test 5: Database query performance
echo "=== Database Query Performance ==="
echo ""
echo "Note: These are indirect tests via service health endpoints"
echo "(which may query the database)"
echo ""

# Test 6: Baseline comparison
if [ -f "$BASELINE_FILE" ]; then
    echo "=== Baseline Comparison ==="
    echo ""
    echo "Comparing against baseline from: $BASELINE_FILE"

    while IFS='|' read -r endpoint baseline_avg baseline_min baseline_max baseline_failed; do
        echo "  $endpoint: baseline avg=${baseline_avg}ms"
    done < "$BASELINE_FILE"

    echo ""
    echo -e "${YELLOW}NOTE: To compare with previous runs, save baseline with:${NC}"
    echo "  cp $BASELINE_FILE $BASELINE_FILE.saved"
else
    echo "=== Baseline Establishment ==="
    echo ""
    echo "Baseline created at: $BASELINE_FILE"
    echo "This is the first run - save this as reference:"
    echo "  cp $BASELINE_FILE $BASELINE_FILE.reference"
    echo ""
    echo "Run this test regularly to detect performance regressions"
fi

echo ""
echo "=========================================="
echo "Load Test Complete"
echo "=========================================="
echo ""
echo "Artifacts:"
echo "  - Baseline: $BASELINE_FILE"
echo "  - Results: $RESULTS_FILE"
echo ""
echo "Interpretation:"
echo "  - If avg response time increases >20%: investigate"
echo "  - If p99 latency spikes: check database/cache load"
echo "  - If failed requests increase: check service health"
echo ""
echo "Next steps:"
echo "  1. Save baseline for regression comparison"
echo "  2. Re-run after deploying changes"
echo "  3. Compare metrics (expect <10% variance)"
echo "  4. Alert if regression detected"
