#!/usr/bin/env bash
# =============================================================================
# Private LevelUp Dating App — Database Migration Runner
#
# Executes all SQL files in database/init/ in lexicographic order.
# Waits for MySQL to be healthy before attempting any connection.
#
# Usage:
#   bash scripts/migrate.sh
#   (or: make migrate)
#
# Environment variables (read from .env in the project root):
#   MYSQL_ROOT_PASSWORD
#   MYSQL_DATABASE
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
RESET='\033[0m'

info()    { printf "${CYAN}[migrate]${RESET} %s\n"   "$*"; }
success() { printf "${GREEN}[migrate]${RESET} %s\n"  "$*"; }
warn()    { printf "${YELLOW}[migrate]${RESET} %s\n" "$*"; }
error()   { printf "${RED}[migrate] ERROR:${RESET} %s\n" "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# Load .env (project root)
# ---------------------------------------------------------------------------
ENV_FILE="${PROJECT_ROOT}/.env"
if [ ! -f "${ENV_FILE}" ]; then
    error ".env file not found at ${ENV_FILE}. Run 'make setup' or copy .env.example first."
fi

# Source only safe KEY=VALUE lines (skip comments and empty lines)
set -o allexport
# shellcheck disable=SC1090
source <(grep -E '^[A-Z_]+=.+' "${ENV_FILE}" | grep -v '^#')
set +o allexport

MYSQL_ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD is not set in .env}"
MYSQL_DATABASE="${MYSQL_DATABASE:?MYSQL_DATABASE is not set in .env}"

CONTAINER_NAME="dating_mysql"
MIGRATIONS_DIR="${PROJECT_ROOT}/database/init"
MAX_WAIT_SECONDS=90

# ---------------------------------------------------------------------------
# Wait for MySQL to be healthy
# ---------------------------------------------------------------------------
info "Waiting for MySQL container '${CONTAINER_NAME}' to be healthy..."

wait_start=$(date +%s)
while true; do
    if docker exec "${CONTAINER_NAME}" \
        mysqladmin ping -h localhost -u root \
        -p"${MYSQL_ROOT_PASSWORD}" --silent 2>/dev/null; then
        success "MySQL is ready."
        break
    fi

    elapsed=$(( $(date +%s) - wait_start ))
    if [ "${elapsed}" -ge "${MAX_WAIT_SECONDS}" ]; then
        error "MySQL did not become ready within ${MAX_WAIT_SECONDS} seconds."
    fi

    printf "."
    sleep 2
done

# ---------------------------------------------------------------------------
# Ensure migration tracking table exists
# ---------------------------------------------------------------------------
info "Ensuring migration tracking table exists..."
docker exec -i "${CONTAINER_NAME}" mysql \
    -u root -p"${MYSQL_ROOT_PASSWORD}" \
    "${MYSQL_DATABASE}" <<'SQL'
CREATE TABLE IF NOT EXISTS schema_migrations (
    id          BIGINT       UNSIGNED NOT NULL AUTO_INCREMENT,
    filename    VARCHAR(255) NOT NULL,
    applied_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checksum    VARCHAR(64)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_filename (filename)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SQL
success "Migration tracking table ready."

# ---------------------------------------------------------------------------
# Run each SQL file in order, skip if already applied
# ---------------------------------------------------------------------------
info "Looking for migration files in: ${MIGRATIONS_DIR}"

if [ ! -d "${MIGRATIONS_DIR}" ]; then
    error "Migrations directory not found: ${MIGRATIONS_DIR}"
fi

# Collect SQL files, sorted lexicographically (01_, 02_, etc.)
mapfile -t SQL_FILES < <(find "${MIGRATIONS_DIR}" -maxdepth 1 -name "*.sql" | sort)

if [ ${#SQL_FILES[@]} -eq 0 ]; then
    warn "No SQL files found in ${MIGRATIONS_DIR}. Nothing to migrate."
    exit 0
fi

info "Found ${#SQL_FILES[@]} migration file(s)."

applied_count=0
skipped_count=0
failed_count=0

for sql_file in "${SQL_FILES[@]}"; do
    filename="$(basename "${sql_file}")"
    # Compute SHA-256 checksum of the file
    checksum="$(sha256sum "${sql_file}" | awk '{print $1}')"

    # Check whether this migration has already been applied
    existing_checksum="$(docker exec -i "${CONTAINER_NAME}" mysql \
        -u root -p"${MYSQL_ROOT_PASSWORD}" \
        -N -e "SELECT checksum FROM schema_migrations WHERE filename='${filename}';" \
        "${MYSQL_DATABASE}" 2>/dev/null | tr -d '\r' || true)"

    if [ -n "${existing_checksum}" ]; then
        if [ "${existing_checksum}" == "${checksum}" ]; then
            info "  SKIP  ${filename} (already applied)"
            (( skipped_count++ )) || true
            continue
        else
            warn "  WARN  ${filename} checksum mismatch (file may have changed after being applied)"
            warn "        Expected: ${existing_checksum}"
            warn "        Got:      ${checksum}"
            warn "        Proceeding anyway — verify this is intentional."
        fi
    fi

    info "  RUN   ${filename}..."
    if docker exec -i "${CONTAINER_NAME}" \
        mysql -u root -p"${MYSQL_ROOT_PASSWORD}" "${MYSQL_DATABASE}" \
        < "${sql_file}" 2>&1; then

        # Record migration
        docker exec -i "${CONTAINER_NAME}" mysql \
            -u root -p"${MYSQL_ROOT_PASSWORD}" \
            "${MYSQL_DATABASE}" \
            -e "INSERT INTO schema_migrations (filename, checksum)
                VALUES ('${filename}', '${checksum}')
                ON DUPLICATE KEY UPDATE checksum='${checksum}', applied_at=NOW();" \
            2>/dev/null

        success "  DONE  ${filename}"
        (( applied_count++ )) || true
    else
        error "  FAIL  ${filename} — see above for errors."
        (( failed_count++ )) || true
    fi
done

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
printf "\n"
success "Migration complete: ${applied_count} applied, ${skipped_count} skipped, ${failed_count} failed."
[ "${failed_count}" -eq 0 ] || exit 1
