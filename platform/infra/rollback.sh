#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# HackThePlanet Platform — Rollback Script
# Reverts to the previous deployment state
# Author: Jaswanth
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

cat << 'BANNER'
  ╔═══════════════════════════════════════╗
  ║   HTP PLATFORM — ROLLBACK            ║
  ║   Author: Jaswanth                    ║
  ╚═══════════════════════════════════════╝
BANNER

APP_DIR="/app"
BACKUP_DIR="/app/backups/deployments"

cd "${APP_DIR}"

echo ""
echo "[1/4] Finding previous deployment..."

# Get the commit before current
CURRENT_COMMIT=$(git rev-parse HEAD)
PREVIOUS_COMMIT=$(git rev-parse HEAD~1)

echo "  Current:  ${CURRENT_COMMIT:0:8}"
echo "  Rolling back to: ${PREVIOUS_COMMIT:0:8}"
echo ""

read -p "Proceed with rollback? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
  echo "Rollback cancelled."
  exit 0
fi

echo "[2/4] Reverting to previous commit..."
git checkout "${PREVIOUS_COMMIT}" -- .

echo "[3/4] Reinstalling dependencies..."
cd backend
npm ci --omit=dev
cd ..

echo "[4/4] Restarting application..."
pm2 reload ecosystem.config.cjs --env production

echo ""
echo "═══ Rollback complete ═══"
echo "  Reverted to: ${PREVIOUS_COMMIT:0:8}"
echo "  Note: Database migrations are NOT rolled back automatically."
echo "  If the migration caused the issue, restore from backup."
echo ""
