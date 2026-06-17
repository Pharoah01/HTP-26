#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# HackThePlanet Platform — Restore Script
# Restores PostgreSQL from a backup file
# Author: Jaswanth
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

cat << 'BANNER'
  ╔═══════════════════════════════════════╗
  ║   HTP PLATFORM — RESTORE             ║
  ║   Author: Jaswanth                    ║
  ╚═══════════════════════════════════════╝
BANNER

BACKUP_DIR="/app/backups/db"
DB_NAME="hacktheplanet_prod"
DB_USER="htp_user"

echo ""
echo "Available backups:"
echo "─────────────────────────────────────"
ls -lh "${BACKUP_DIR}"/*.sql.gz 2>/dev/null || { echo "  No backups found."; exit 1; }
echo ""

read -p "Enter backup filename (e.g. db_20260520_020000.sql.gz): " BACKUP_FILE

if [ ! -f "${BACKUP_DIR}/${BACKUP_FILE}" ]; then
  echo "Error: File not found: ${BACKUP_DIR}/${BACKUP_FILE}"
  exit 1
fi

echo ""
echo "WARNING: This will DROP and recreate the database."
echo "  Database: ${DB_NAME}"
echo "  Backup:   ${BACKUP_FILE}"
echo ""
read -p "Type 'RESTORE' to confirm: " CONFIRM

if [ "$CONFIRM" != "RESTORE" ]; then
  echo "Restore cancelled."
  exit 0
fi

echo ""
echo "[1/4] Stopping application..."
pm2 stop all 2>/dev/null || true

echo "[2/4] Dropping and recreating database..."
sudo -u postgres psql -c "DROP DATABASE IF EXISTS ${DB_NAME};"
sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"

echo "[3/4] Restoring from backup..."
gunzip -c "${BACKUP_DIR}/${BACKUP_FILE}" | psql -U "${DB_USER}" "${DB_NAME}"

echo "[4/4] Restarting application..."
pm2 reload ecosystem.config.cjs --env production

echo ""
echo "═══ Restore complete ═══"
echo "  Restored from: ${BACKUP_FILE}"
echo "  Database: ${DB_NAME}"
echo ""
