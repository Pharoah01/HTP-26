#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# HackThePlanet Platform — Backup Script
# Creates timestamped backups of PostgreSQL, Redis, and uploads
# Author: Jaswanth
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

cat << 'BANNER'
  ╔═══════════════════════════════════════╗
  ║   HTP PLATFORM — BACKUP              ║
  ║   Author: Jaswanth                    ║
  ╚═══════════════════════════════════════╝
BANNER

# ─── Configuration ─────────────────────────────────────────────────────────────
BACKUP_DIR="/app/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DB_NAME="hacktheplanet_prod"
DB_USER="htp_user"
RETENTION_DAYS=7

mkdir -p "${BACKUP_DIR}/db" "${BACKUP_DIR}/redis" "${BACKUP_DIR}/uploads"

echo ""
echo "[1/4] Backing up PostgreSQL..."
pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip > "${BACKUP_DIR}/db/db_${TIMESTAMP}.sql.gz"
DB_SIZE=$(du -h "${BACKUP_DIR}/db/db_${TIMESTAMP}.sql.gz" | cut -f1)
echo "  Saved: db_${TIMESTAMP}.sql.gz (${DB_SIZE})"

echo "[2/4] Backing up Redis..."
redis-cli BGSAVE 2>/dev/null || true
sleep 2
if [ -f /var/lib/redis/dump.rdb ]; then
  cp /var/lib/redis/dump.rdb "${BACKUP_DIR}/redis/redis_${TIMESTAMP}.rdb"
  REDIS_SIZE=$(du -h "${BACKUP_DIR}/redis/redis_${TIMESTAMP}.rdb" | cut -f1)
  echo "  Saved: redis_${TIMESTAMP}.rdb (${REDIS_SIZE})"
else
  echo "  Skipped (no dump.rdb found)"
fi

echo "[3/4] Backing up uploads..."
if [ -d /app/backend/uploads ]; then
  tar -czf "${BACKUP_DIR}/uploads/uploads_${TIMESTAMP}.tar.gz" -C /app/backend uploads/ 2>/dev/null || true
  echo "  Saved: uploads_${TIMESTAMP}.tar.gz"
else
  echo "  Skipped (no uploads directory)"
fi

echo "[4/4] Cleaning old backups (>${RETENTION_DAYS} days)..."
find "${BACKUP_DIR}/db" -name "*.sql.gz" -mtime +${RETENTION_DAYS} -delete 2>/dev/null || true
find "${BACKUP_DIR}/redis" -name "*.rdb" -mtime +${RETENTION_DAYS} -delete 2>/dev/null || true
find "${BACKUP_DIR}/uploads" -name "*.tar.gz" -mtime +${RETENTION_DAYS} -delete 2>/dev/null || true

TOTAL_SIZE=$(du -sh "${BACKUP_DIR}" | cut -f1)
echo ""
echo "═══ Backup complete ═══"
echo "  Timestamp: ${TIMESTAMP}"
echo "  Location:  ${BACKUP_DIR}"
echo "  Total size: ${TOTAL_SIZE}"
echo "  Retention: ${RETENTION_DAYS} days"
echo ""
