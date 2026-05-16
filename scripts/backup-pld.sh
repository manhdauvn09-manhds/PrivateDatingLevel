#!/bin/bash
# =============================================================================
# backup-pld.sh — Daily snapshot of PLD prod state
# =============================================================================
# Captures three components into /var/backups/pld/YYYYMMDD-HHMMSS/:
#   1. mysql.sql.gz     — both schemas (identity_zone + dating_zone) via
#                          mysqldump TLS to Vultr Managed MySQL. Uses
#                          --single-transaction for a consistent snapshot
#                          without locking other writers.
#   2. minio.tar.gz     — full snapshot of /var/data/pld/minio (avatars +
#                          uploads). Note: tar runs while MinIO writes; we
#                          accept eventual consistency rather than running
#                          MinIO read-only. For higher guarantees, use
#                          `mc mirror` to a remote bucket instead.
#   3. redis-dump.rdb.gz — BGSAVE then `docker cp`. Captures session/cache
#                          state — non-critical (regenerable from MySQL)
#                          but speeds recovery.
#
# Retention: directories >30 days old are deleted automatically.
# Log:       /var/log/pld-backup.log (also stdout).
# Auth:      reads DB_HOST/PORT/USER/PASSWORD from /opt/apps/pld/src/.env.prod.
# TLS:       --ssl-mode=REQUIRED (encrypt without peer-cert verification —
#            matches the Go services' tls=skip-verify config; Vultr CA isn't
#            in the host trust bundle).
#
# Usage:
#   ./backup-pld.sh         # full run
#   ./backup-pld.sh --dry   # show what would happen, don't write
#
# Invoked daily by /etc/cron.d/pld-backup at 03:00 UTC.
# =============================================================================
set -euo pipefail

ENV_FILE=/opt/apps/pld/src/.env.prod
BACKUP_ROOT=/var/backups/pld
LOG=/var/log/pld-backup.log
RETENTION_DAYS=30
DRY_RUN=0

[ "${1:-}" = "--dry" ] && DRY_RUN=1

log() {
    local msg="[$(date '+%F %T')] $*"
    echo "$msg"
    [ $DRY_RUN -eq 0 ] && echo "$msg" >> "$LOG"
}

die() { log "FATAL: $*"; exit 1; }

[ -r "$ENV_FILE" ] || die "cannot read $ENV_FILE"

# Source only the keys we need. `set -a` exports everything we source.
set -a
# shellcheck disable=SC1090
source <(grep -E '^(DB_HOST|DB_PORT|DB_USER|DB_PASSWORD)=' "$ENV_FILE")
set +a

[ -n "${DB_HOST:-}" ] || die "DB_HOST not set in $ENV_FILE"
[ -n "${DB_PASSWORD:-}" ] || die "DB_PASSWORD not set in $ENV_FILE"

DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR="$BACKUP_ROOT/$DATE"

log "=== PLD backup start: $DATE  (dry=$DRY_RUN) ==="

if [ $DRY_RUN -eq 1 ]; then
    log "Would create: $BACKUP_DIR"
    log "Would dump:   identity_zone + dating_zone -> mysql.sql.gz"
    log "Would tar:    /var/data/pld/minio -> minio.tar.gz"
    log "Would copy:   pld_redis:/data/dump.rdb -> redis-dump.rdb.gz"
    log "Would prune:  $BACKUP_ROOT  > $RETENTION_DAYS days"
    exit 0
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# 1) MySQL ----------------------------------------------------------------
log "MySQL dump (TLS) ..."
# MYSQL_PWD env avoids password on argv (visible in `ps`). Unset after use.
export MYSQL_PWD="$DB_PASSWORD"
if mysqldump \
        --host="$DB_HOST" --port="${DB_PORT:-3306}" --user="$DB_USER" \
        --ssl-mode=REQUIRED \
        --single-transaction --quick --routines --triggers --events \
        --no-tablespaces \
        --databases identity_zone dating_zone \
        2>>"$LOG" \
        | gzip -9 > "$BACKUP_DIR/mysql.sql.gz"; then
    log "  mysql.sql.gz: $(du -h "$BACKUP_DIR/mysql.sql.gz" | cut -f1)"
else
    unset MYSQL_PWD
    die "mysqldump failed (see $LOG)"
fi
unset MYSQL_PWD

# 2) MinIO ----------------------------------------------------------------
log "MinIO snapshot (live tar) ..."
if tar -czf "$BACKUP_DIR/minio.tar.gz" \
        -C /var/data/pld minio 2>>"$LOG"; then
    log "  minio.tar.gz: $(du -h "$BACKUP_DIR/minio.tar.gz" | cut -f1)"
else
    log "  WARN: tar minio returned non-zero (probably files-changed-during-read; usually safe)"
fi

# 3) Redis ----------------------------------------------------------------
log "Redis BGSAVE ..."
PRE=$(docker exec pld_redis redis-cli LASTSAVE 2>/dev/null || echo "")
if [ -z "$PRE" ]; then
    log "  WARN: pld_redis not reachable; skipping redis snapshot"
else
    docker exec pld_redis redis-cli BGSAVE >/dev/null
    # Poll up to 60s for LASTSAVE timestamp to advance (= save finished).
    for _ in $(seq 1 60); do
        sleep 1
        POST=$(docker exec pld_redis redis-cli LASTSAVE 2>/dev/null || echo "")
        if [ -n "$POST" ] && [ "$POST" != "$PRE" ]; then break; fi
    done
    docker cp pld_redis:/data/dump.rdb "$BACKUP_DIR/redis-dump.rdb" 2>>"$LOG" || true
    if [ -s "$BACKUP_DIR/redis-dump.rdb" ]; then
        gzip -9 "$BACKUP_DIR/redis-dump.rdb"
        log "  redis-dump.rdb.gz: $(du -h "$BACKUP_DIR/redis-dump.rdb.gz" | cut -f1)"
    else
        rm -f "$BACKUP_DIR/redis-dump.rdb"
        log "  WARN: redis dump.rdb empty or missing"
    fi
fi

# 4) Retention ------------------------------------------------------------
log "Pruning backups older than $RETENTION_DAYS days ..."
PRUNED=$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime "+$RETENTION_DAYS" -print -exec rm -rf {} +)
if [ -n "$PRUNED" ]; then
    log "  removed: $(echo "$PRUNED" | wc -l) dir(s)"
else
    log "  nothing to prune"
fi

# 5) Summary --------------------------------------------------------------
TOTAL=$(du -sh "$BACKUP_DIR" | cut -f1)
log "=== DONE: $BACKUP_DIR  total=$TOTAL ==="
