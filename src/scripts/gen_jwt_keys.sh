#!/usr/bin/env bash
# =============================================================================
# Private LevelUp Dating App — Generate RSA-4096 JWT Key Pair
#
# Generates:
#   secrets/jwt_private.pem   — RSA private key (kept secret, never committed)
#   secrets/jwt_public.pem    — RSA public key  (safe to share with verifiers)
#
# Usage:
#   bash scripts/gen_jwt_keys.sh
#   (or: make gen-jwt-keys)
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SECRETS_DIR="${PROJECT_ROOT}/secrets"

GREEN='\033[0;32m'
CYAN='\033[0;36m'
RED='\033[0;31m'
RESET='\033[0m'

info()    { printf "${CYAN}[gen-jwt-keys]${RESET} %s\n" "$*"; }
success() { printf "${GREEN}[gen-jwt-keys]${RESET} %s\n" "$*"; }
error()   { printf "${RED}[gen-jwt-keys] ERROR:${RESET} %s\n" "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# Pre-flight checks
# ---------------------------------------------------------------------------
command -v openssl &>/dev/null || error "openssl is not installed."

# ---------------------------------------------------------------------------
# Ensure secrets/ directory exists with restricted permissions
# ---------------------------------------------------------------------------
mkdir -p "${SECRETS_DIR}"
chmod 700 "${SECRETS_DIR}"

PRIVATE_KEY="${SECRETS_DIR}/jwt_private.pem"
PUBLIC_KEY="${SECRETS_DIR}/jwt_public.pem"

# ---------------------------------------------------------------------------
# Guard: don't overwrite existing keys unless forced
# ---------------------------------------------------------------------------
if [ -f "${PRIVATE_KEY}" ] && [ -f "${PUBLIC_KEY}" ]; then
    if [ "${FORCE:-0}" != "1" ]; then
        info "Keys already exist:"
        info "  ${PRIVATE_KEY}"
        info "  ${PUBLIC_KEY}"
        info "To regenerate, set FORCE=1:"
        info "  FORCE=1 bash scripts/gen_jwt_keys.sh"
        exit 0
    fi
    info "FORCE=1 — overwriting existing keys."
fi

# ---------------------------------------------------------------------------
# Generate RSA-4096 private key
# ---------------------------------------------------------------------------
info "Generating RSA-4096 private key..."
openssl genrsa -out "${PRIVATE_KEY}" 4096 2>/dev/null
chmod 600 "${PRIVATE_KEY}"
success "Private key written: ${PRIVATE_KEY}"

# ---------------------------------------------------------------------------
# Extract public key
# ---------------------------------------------------------------------------
info "Extracting public key..."
openssl rsa -in "${PRIVATE_KEY}" -pubout -out "${PUBLIC_KEY}" 2>/dev/null
chmod 644 "${PUBLIC_KEY}"
success "Public key written:  ${PUBLIC_KEY}"

# ---------------------------------------------------------------------------
# Verify the key pair
# ---------------------------------------------------------------------------
info "Verifying key pair consistency..."
# Create a test message, sign it, then verify
TEST_MSG="$(mktemp)"
TEST_SIG="$(mktemp)"
echo "private-levelup-dating-jwt-key-check" > "${TEST_MSG}"

openssl dgst -sha256 -sign   "${PRIVATE_KEY}" -out "${TEST_SIG}" "${TEST_MSG}" 2>/dev/null
openssl dgst -sha256 -verify "${PUBLIC_KEY}"  -signature "${TEST_SIG}" "${TEST_MSG}" > /dev/null 2>&1 \
    || error "Key pair verification FAILED — generated keys are inconsistent."

rm -f "${TEST_MSG}" "${TEST_SIG}"
success "Key pair verification passed."

# ---------------------------------------------------------------------------
# Print fingerprint for auditing
# ---------------------------------------------------------------------------
FINGERPRINT="$(openssl rsa -in "${PRIVATE_KEY}" -pubout 2>/dev/null \
               | openssl dgst -sha256 -c \
               | awk '{print $2}')"
success "Key fingerprint (SHA-256): ${FINGERPRINT}"

# ---------------------------------------------------------------------------
# Remind the user about .env
# ---------------------------------------------------------------------------
printf "\n"
info "Add the following to your .env (already set to defaults):"
printf "  JWT_PRIVATE_KEY_PATH=/secrets/jwt_private.pem\n"
printf "  JWT_PUBLIC_KEY_PATH=/secrets/jwt_public.pem\n"
printf "\n"
info "Mount secrets/ as a read-only volume in Docker Compose:"
printf "  volumes:\n"
printf "    - ./secrets:/secrets:ro\n"
printf "\n"
info "IMPORTANT: Never commit secrets/ to version control."
printf "  Make sure secrets/ is listed in .gitignore.\n"
