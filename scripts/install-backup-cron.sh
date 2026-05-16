#!/bin/bash
# =============================================================================
# install-backup-cron.sh — One-shot setup of the daily PLD backup cron
# =============================================================================
# Idempotent — safe to re-run. After install, the host runs backup-pld.sh
# daily at 03:00 UTC (off-peak in VN/SG).
#
# Steps:
#   1. mkdir /var/backups/pld with mode 700
#   2. touch /var/log/pld-backup.log with mode 600 (owned by root)
#   3. chmod +x both scripts in /opt/apps/pld/scripts/
#   4. write /etc/cron.d/pld-backup
#   5. verify cron picked it up (systemctl reload cron)
#
# Logs:  /var/log/pld-backup.log (rotated by logrotate if configured)
# Run a one-shot dry test:  /opt/apps/pld/scripts/backup-pld.sh --dry
# =============================================================================
set -euo pipefail

REPO=/opt/apps/pld

[ -d "$REPO" ] || { echo "ERR: $REPO not found"; exit 1; }
[ "$(id -u)" -eq 0 ] || { echo "ERR: must run as root"; exit 1; }

echo "[1/5] Creating /var/backups/pld ..."
install -d -m 700 -o root -g root /var/backups/pld

echo "[2/5] Creating /var/log/pld-backup.log ..."
install -m 600 -o root -g root /dev/null /var/log/pld-backup.log 2>/dev/null || \
    { [ -f /var/log/pld-backup.log ] || touch /var/log/pld-backup.log; chmod 600 /var/log/pld-backup.log; }

echo "[3/5] Marking scripts executable ..."
chmod +x "$REPO/scripts/backup-pld.sh" "$REPO/scripts/restore-pld.sh"

echo "[4/5] Writing /etc/cron.d/pld-backup ..."
# crontab format: m h dom mon dow user command
# 03:00 UTC daily. Run as root because mysqldump reads .env.prod (mode 600)
# and the script writes to /var/backups/pld (mode 700).
cat > /etc/cron.d/pld-backup <<EOF
# PrivateDatingLevel — daily MySQL + MinIO + Redis snapshot.
# Managed by install-backup-cron.sh; edits will be overwritten on re-run.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
MAILTO=""
0 3 * * * root $REPO/scripts/backup-pld.sh >/dev/null 2>&1
EOF
chmod 644 /etc/cron.d/pld-backup

echo "[5/5] Reloading cron ..."
if systemctl is-active --quiet cron; then
    systemctl reload cron 2>/dev/null || systemctl restart cron
elif systemctl is-active --quiet crond; then
    systemctl reload crond 2>/dev/null || systemctl restart crond
fi

echo
echo "=== DONE ==="
echo "Cron entry:"
cat /etc/cron.d/pld-backup
echo
echo "Next steps (verify):"
echo "  1) Dry run:   $REPO/scripts/backup-pld.sh --dry"
echo "  2) Real run:  $REPO/scripts/backup-pld.sh"
echo "  3) Inspect:   ls -la /var/backups/pld/  &&  tail /var/log/pld-backup.log"
