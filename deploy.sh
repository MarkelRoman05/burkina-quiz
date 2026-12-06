#!/bin/bash
# Auto-deploy script for Burkina Quiz
# Called by webhook receiver on GitHub push events (and cron fallback)
set -e

PROJECT_DIR="/home/ubuntu/infraestructura/DESARROLLO/burkina-quiz"
INFRA_DIR="/home/ubuntu/infraestructura"
LOG_DIR="/home/ubuntu/scripts"
LOG_FILE="$LOG_DIR/burkinaquiz-deploy.log"
LOCK_FILE="/tmp/burkinaquiz-deploy.lock"

mkdir -p "$LOG_DIR"

# Prevent concurrent deploys
if [ -f "$LOCK_FILE" ]; then
  echo "[$(date)] Deploy already in progress, skipping" >> "$LOG_FILE"
  exit 0
fi
touch "$LOCK_FILE"
trap 'rm -f "$LOCK_FILE"' EXIT

echo "[$(date)] === Starting Burkina Quiz deploy ===" >> "$LOG_FILE"

cd "$PROJECT_DIR"
echo "[$(date)] Pulling latest changes..." >> "$LOG_FILE"
git pull --ff-only origin main >> "$LOG_FILE" 2>&1

echo "[$(date)] Rebuilding Docker image..." >> "$LOG_FILE"
cd "$INFRA_DIR"
docker compose build burkina-quiz >> "$LOG_FILE" 2>&1

echo "[$(date)] Restarting container..." >> "$LOG_FILE"
docker compose up -d burkina-quiz >> "$LOG_FILE" 2>&1

echo "[$(date)] Waiting for health check..." >> "$LOG_FILE"
sleep 5

if curl -sf "https://burkinaquiz.markel05.me/healthz" >/dev/null 2>&1; then
  echo "[$(date)] OK: Deploy successful - health check passed" >> "$LOG_FILE"
else
  echo "[$(date)] WARN: Deploy finished - health check failed" >> "$LOG_FILE"
fi

echo "[$(date)] === Deploy complete ===" >> "$LOG_FILE"
