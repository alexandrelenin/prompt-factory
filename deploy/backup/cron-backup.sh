#!/usr/bin/env bash
# deploy/backup/cron-backup.sh — Host-side secondary backup trigger for PocketBase.
#
# PURPOSE:
#   Authenticates to PocketBase, creates a named daily backup zip,
#   verifies it appears in GET /api/backups, and logs PASS/FAIL.
#   Runs on druska at 03:30 UTC (30 min after PB native cron at 03:00
#   to avoid collision — PB returns 400 if a backup is already in progress).
#
# INSTALL (druska crontab entry):
#   30 3 * * * /path/to/repo/deploy/backup/cron-backup.sh >> ~/pb-promptfactory/backups/backup-pb.log 2>&1
#
# CREDENTIALS:
#   PB superuser password is read at runtime from $PB_PASSWORD_FILE.
#   This file lives on druska at ~/.secrets/pb-promptfactory-superuser (chmod 600).
#   It is NOT committed to git — this script only references the path.
#
# NOTE ON BACKUP STORAGE:
#   Manual backups triggered by this script land on the PocketBase named volume
#   at /app/pb_data/backups/ inside the container. They are accessible via
#   GET /api/backups/{key}?token=<filetoken> if a download is needed.
#   The rotation line below (find $LOG_DIR -name "pb_daily_*.zip" ...) documents
#   intent but these ZIPs live on the volume, not in $LOG_DIR — no actual ZIP
#   files are downloaded to the host by this script. If off-host copies are ever
#   needed, add a `curl ... -o $LOG_DIR/$BACKUP_NAME` step (deferred to next milestone).
#   PB's own cronMaxKeep=7 handles rotation of @auto_pb_backup_* files; manual
#   pb_daily_* files on the volume are NOT auto-rotated — they accumulate.
#   For v1 this is acceptable (pb_data is ~17 MB; 7 daily backups ≈ 120 MB).
#
# EXIT CODES:
#   0  PASS — backup created and verified
#   1  FAIL — backup failed (cron will mail the error)

set -euo pipefail

PB_URL="https://prompt-factory-pb.readclarito.com"
PB_EMAIL="alexandre.lenin@gmail.com"
PB_PASSWORD_FILE="${HOME}/.secrets/pb-promptfactory-superuser"
LOG_DIR="${HOME}/pb-promptfactory/backups"
BACKUP_NAME="pb_daily_$(date -u +%Y%m%d_%H%M%S).zip"
TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Ensure log dir exists
mkdir -p "$LOG_DIR"

# ── Rede de segurança contra morte silenciosa ────────────────────────────────
# Em 2026-08-23 descobriu-se que este script vinha morrendo há 32 dias SEM ESCREVER
# UMA LINHA: com `set -euo pipefail`, a atribuição `TOKEN=$(curl -sf ... | ...)` aborta
# o script quando o curl falha — ANTES do `if [ -z "$TOKEN" ]` que existia justamente
# para logar isso. O tratamento estava escrito e era inalcançável.
# Duas defesas: o `|| TOKEN=""` na atribuição (abaixo), e este trap, para que o PRÓXIMO
# motivo de falha, qualquer que seja, deixe rastro em vez de sumir.
trap 'c=$?; if [ $c -ne 0 ]; then echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) FAIL saida inesperada (codigo $c, linha $LINENO) — script abortado por set -e" >> "${LOG_DIR}/backup-pb.log"; fi' ERR


# Validate password file exists
if [ ! -f "$PB_PASSWORD_FILE" ]; then
  echo "${TIMESTAMP} FAIL password file not found at ${PB_PASSWORD_FILE}" | tee -a "${LOG_DIR}/backup-pb.log"
  exit 1
fi

# Authenticate — token is kept in a shell variable, never echoed
TOKEN=$(curl -sf -X POST "${PB_URL}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${PB_EMAIL}\",\"password\":\"$(cat "${PB_PASSWORD_FILE}")\"}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4) || TOKEN=""

if [ -z "$TOKEN" ]; then
  echo "${TIMESTAMP} FAIL authentication failed — check ${PB_PASSWORD_FILE}" | tee -a "${LOG_DIR}/backup-pb.log"
  exit 1
fi

# Trigger backup
HTTP=$(curl -s -o /dev/null -w '%{http_code}' -X POST "${PB_URL}/api/backups" \
  -H "Authorization: ${TOKEN}" \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"${BACKUP_NAME}\"}")

if [ "$HTTP" = "204" ]; then
  echo "${TIMESTAMP} PASS backup created: ${BACKUP_NAME}" | tee -a "${LOG_DIR}/backup-pb.log"
else
  echo "${TIMESTAMP} FAIL POST /api/backups returned HTTP ${HTTP} (backup name: ${BACKUP_NAME})" | tee -a "${LOG_DIR}/backup-pb.log"
  exit 1
fi

# Verify backup appears in list
sleep 2
BACKUP_LIST=$(curl -sf "${PB_URL}/api/backups" \
  -H "Authorization: ${TOKEN}" 2>/dev/null || echo "[]")

if printf '%s' "$BACKUP_LIST" | grep -q "\"${BACKUP_NAME}\""; then
  echo "${TIMESTAMP} VERIFIED backup visible in GET /api/backups: ${BACKUP_NAME}" | tee -a "${LOG_DIR}/backup-pb.log"
else
  echo "${TIMESTAMP} MISSING backup ${BACKUP_NAME} not found in GET /api/backups after creation" | tee -a "${LOG_DIR}/backup-pb.log"
  exit 1
fi

# Rotate old host-log entries (log file stays; ZIPs live on the volume, not here)
# If off-host ZIP downloads are ever added, rotate them with:
#   find "$LOG_DIR" -name "pb_daily_*.zip" -mtime +7 -delete

exit 0
