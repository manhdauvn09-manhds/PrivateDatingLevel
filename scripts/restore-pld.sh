#!/bin/bash
# =============================================================================
# restore-pld.sh — Restore PLD from a backup-pld.sh snapshot
# =============================================================================
# This is INTENTIONALLY interactive — restoring overwrites live data, so we
# force the operator to type "RESTORE" before each component runs.
#
# Usage:
#   ./restore-pld.sh /var/backups/pld/20260516-030000 [--mysql] [--minio] [--redis]
#
#   With no component flags, prompts for all three. With one or more flags,
#   only restores the named components.
#
# Safety:
#   • Requires identity_zone + dating_zone to already exist (CREATE manually
#     via Vultr UI before first restore — we don't grant CREATE DATABASE here).
#   • MySQL restore DROPs all tables in both schemas before reloading.
#   • MinIO restore stops pld_minio, replaces the data dir, restarts.
#   • Redis restore stops pld_redis, replaces dump.rdb, restarts.
# =============================================================================
set -euo pipefail

SRC="${1:-}"
[ -d "$SRC" ] || { echo "Usage: $0 <backup-dir> [--mysql] [--minio] [--redis]"; exit 1; }
shift

DO_MYSQL=0 DO_MINIO=0 DO_REDIS=0
if [ $# -eq 0 ]; then
    DO_MYSQL=1; DO_MINIO=1; DO_REDIS=1
else
    for f in "$@"; do
        case "$f" in
            --mysql) DO_MYSQL=1;;
            --minio) DO_MINIO=1;;
            --redis) DO_REDIS=1;;
            *) echo "unknown flag: $f"; exit 1;;
        esac
    done
fi

confirm() {
    echo ">>> $1"
    read -r -p ">>> type RESTORE to proceed: " ans
    [ "$ans" = "RESTORE" ] || { echo "abort."; return 1; }
}

ENV_FILE=/opt/apps/pld/src/.env.prod
set -a
# shellcheck disable=SC1090
source <(grep -E '^(DB_HOST|DB_PORT|DB_USER|DB_PASSWORD)=' "$ENV_FILE")
set +a

# --- MySQL ----------------------------------------------------------------
if [ $DO_MYSQL -eq 1 ] && [ -f "$SRC/mysql.sql.gz" ]; then
    confirm "Restore MySQL from $SRC/mysql.sql.gz (DROPS all tables first)"
    export MYSQL_PWD="$DB_PASSWORD"
    echo "Dropping tables in identity_zone + dating_zone ..."
    for DB in identity_zone dating_zone; do
        mysql --host="$DB_HOST" --port="${DB_PORT:-3306}" --user="$DB_USER" \
              --ssl-mode=REQUIRED -BNe "
            SET FOREIGN_KEY_CHECKS=0;
            SELECT IF(COUNT(*)=0, 'SELECT 1', CONCAT('DROP TABLE IF EXISTS ', GROUP_CONCAT(table_name)))
              INTO @s FROM information_schema.tables WHERE table_schema='$DB';
            PREPARE x FROM @s; EXECUTE x;
            SET FOREIGN_KEY_CHECKS=1;" "$DB"
    done
    echo "Loading dump ..."
    zcat "$SRC/mysql.sql.gz" | mysql --host="$DB_HOST" --port="${DB_PORT:-3306}" \
        --user="$DB_USER" --ssl-mode=REQUIRED
    unset MYSQL_PWD
    echo "MySQL restore: OK"
fi

# --- MinIO ----------------------------------------------------------------
if [ $DO_MINIO -eq 1 ] && [ -f "$SRC/minio.tar.gz" ]; then
    confirm "Restore MinIO from $SRC/minio.tar.gz (stops pld_minio, replaces /var/data/pld/minio)"
    docker stop pld_minio
    rm -rf /var/data/pld/minio.bak
    mv /var/data/pld/minio /var/data/pld/minio.bak
    tar -xzf "$SRC/minio.tar.gz" -C /var/data/pld
    chown -R 10001:10001 /var/data/pld/minio
    docker start pld_minio
    echo "MinIO restore: OK (previous data kept at /var/data/pld/minio.bak — rm when verified)"
fi

# --- Redis ----------------------------------------------------------------
if [ $DO_REDIS -eq 1 ] && [ -f "$SRC/redis-dump.rdb.gz" ]; then
    confirm "Restore Redis from $SRC/redis-dump.rdb.gz (stops pld_redis, replaces dump.rdb)"
    docker stop pld_redis
    gunzip -c "$SRC/redis-dump.rdb.gz" > /var/data/pld/redis/dump.rdb
    chown 10001:10001 /var/data/pld/redis/dump.rdb
    docker start pld_redis
    echo "Redis restore: OK"
fi

echo "=== Restore finished. ==="
