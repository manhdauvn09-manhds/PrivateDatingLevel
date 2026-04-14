#!/usr/bin/env bash
# =============================================================================
# Private LevelUp Dating App — Initial Setup Script
#
# Run once on a fresh clone to bootstrap the development environment:
#   bash scripts/setup.sh
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Colours
# ---------------------------------------------------------------------------
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RESET='\033[0m'

info()    { printf "${CYAN}[setup]${RESET} %s\n"    "$*"; }
success() { printf "${GREEN}[setup]${RESET} %s\n"   "$*"; }
warn()    { printf "${YELLOW}[setup]${RESET} %s\n"  "$*"; }
error()   { printf "${RED}[setup] ERROR:${RESET} %s\n" "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# Determine script / project root directory
# ---------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

info "Project root: ${PROJECT_ROOT}"
cd "${PROJECT_ROOT}"

# ===========================================================================
# 1. Prerequisite checks
# ===========================================================================
info "Checking prerequisites..."

check_cmd() {
    local cmd="$1"
    local install_hint="$2"
    if ! command -v "${cmd}" &>/dev/null; then
        error "'${cmd}' is not installed or not in PATH. ${install_hint}"
    fi
    success "'${cmd}' found: $(${cmd} --version 2>&1 | head -1)"
}

check_cmd docker      "Install Docker Desktop: https://docs.docker.com/get-docker/"
check_cmd "docker"    "Ensure Docker daemon is running."

# Verify docker compose plugin (v2)
if ! docker compose version &>/dev/null; then
    error "Docker Compose plugin not found. Install Docker Desktop >= 4.x or 'docker-compose-plugin'."
fi
success "docker compose: $(docker compose version --short)"

check_cmd go      "Install Go >= 1.22: https://go.dev/dl/"
check_cmd openssl "Install openssl via your system package manager."

# Optional but nice-to-have
for opt_cmd in flutter air; do
    if command -v "${opt_cmd}" &>/dev/null; then
        success "'${opt_cmd}' found (optional)"
    else
        warn "'${opt_cmd}' not found — you will need it for Flutter / hot-reload features."
    fi
done

# ===========================================================================
# 2. Copy .env
# ===========================================================================
info "Checking .env file..."
if [ ! -f "${PROJECT_ROOT}/.env" ]; then
    cp "${PROJECT_ROOT}/.env.example" "${PROJECT_ROOT}/.env"
    success ".env created from .env.example"
    warn "IMPORTANT: Open .env and replace all placeholder values before continuing."
    warn "           Especially: MYSQL_ROOT_PASSWORD, REDIS_PASSWORD, SERVER_PEPPER, AES_KEY, OIDC_CLIENT_SECRET"
else
    info ".env already exists — skipping copy."
fi

# ===========================================================================
# 3. Create required directories
# ===========================================================================
info "Creating required directories..."
mkdir -p "${PROJECT_ROOT}/secrets"
mkdir -p "${PROJECT_ROOT}/nginx/ssl"
mkdir -p "${PROJECT_ROOT}/database/init"
chmod 700 "${PROJECT_ROOT}/secrets"
success "Directories ready."

# ===========================================================================
# 4. Generate RSA JWT keys (only if they don't already exist)
# ===========================================================================
info "Checking JWT RSA keys..."
if [ ! -f "${PROJECT_ROOT}/secrets/jwt_private.pem" ] || \
   [ ! -f "${PROJECT_ROOT}/secrets/jwt_public.pem" ]; then
    bash "${SCRIPT_DIR}/gen_jwt_keys.sh"
else
    info "JWT keys already exist — skipping generation."
fi

# ===========================================================================
# 5. Pull Docker base images
# ===========================================================================
info "Pulling Docker base images (this may take a minute)..."
docker pull mysql:8.0        &
docker pull redis:7-alpine   &
docker pull minio/minio:latest &
docker pull nginx:1.25-alpine  &
wait
success "Base images pulled."

# ===========================================================================
# 6. Build service images
# ===========================================================================
info "Building service images..."
if docker compose -f "${PROJECT_ROOT}/docker-compose.yml" build --parallel; then
    success "All service images built."
else
    warn "Some service images failed to build (service source directories may not exist yet)."
    warn "Run 'make build' again after scaffolding the service code."
fi

# ===========================================================================
# 7. Start infrastructure services (mysql, redis, minio)
# ===========================================================================
info "Starting infrastructure services (mysql, redis, minio)..."
docker compose -f "${PROJECT_ROOT}/docker-compose.yml" \
    up -d mysql redis minio

info "Waiting for MySQL to be healthy (up to 60 s)..."
for i in $(seq 1 30); do
    if docker compose -f "${PROJECT_ROOT}/docker-compose.yml" \
        exec -T mysql mysqladmin ping -h localhost -u root \
        -p"$(grep MYSQL_ROOT_PASSWORD "${PROJECT_ROOT}/.env" | cut -d= -f2)" \
        --silent 2>/dev/null; then
        success "MySQL is ready."
        break
    fi
    printf "."
    sleep 2
    if [ "${i}" -eq 30 ]; then
        error "MySQL did not become healthy in time. Check logs: docker compose logs mysql"
    fi
done

# ===========================================================================
# 8. Run migrations
# ===========================================================================
info "Running database migrations..."
bash "${SCRIPT_DIR}/migrate.sh"

# ===========================================================================
# 9. Seed reference data
# ===========================================================================
info "Inserting seed / reference data..."
MYSQL_PASS="$(grep MYSQL_ROOT_PASSWORD "${PROJECT_ROOT}/.env" | cut -d= -f2)"
MYSQL_DB="$(grep MYSQL_DATABASE "${PROJECT_ROOT}/.env" | cut -d= -f2)"

docker exec -i dating_mysql \
    mysql -u root -p"${MYSQL_PASS}" "${MYSQL_DB}" \
    < "${PROJECT_ROOT}/database/init/02_seed.sql" && \
    success "Seed data inserted." || \
    warn "Seed data insert failed — the tables may not exist yet."

# ===========================================================================
# Done
# ===========================================================================
printf "\n"
success "=========================================="
success "  Setup complete!"
success "=========================================="
printf "\n"
info "Next steps:"
printf "  1. Review / update ${PROJECT_ROOT}/.env\n"
printf "  2. Start everything:  make up\n"
printf "  3. Or dev mode:       make dev\n"
printf "  4. Tail logs:         make logs\n"
printf "  5. Generate JWT keys: make gen-jwt-keys  (already done if this is a fresh clone)\n"
printf "\n"
