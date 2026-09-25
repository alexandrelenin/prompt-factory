#!/usr/bin/env bash
# deploy/backup/offsite-rsync.sh — Off-host backup transfer druska → artur-1 via rsync+SSH.
#
# PURPOSE:
#   Authenticates to PocketBase, identifies the most-recent backup zip,
#   downloads it via an authenticated file-token URL, rsyncs it off-host
#   to artur-1, then rotates retention (7 daily + 4 weekly).
#   Runs on druska at 04:00 UTC (after cron-backup.sh at 03:30 so the zip exists).
#
# INSTALL (druska — activate ONLY after SSH key is authorised on artur-1):
#   0 4 * * * /home/alex/pb-promptfactory/backup/offsite-rsync.sh >> ~/pb-promptfactory/backups/offsite-rsync.log 2>&1
#
# CREDENTIALS:
#   PB superuser password read at runtime from $PB_PASSWORD_FILE.
#   File lives on druska at ~/.secrets/pb-promptfactory-superuser (chmod 600).
#   NOT committed to git — this script only references the path.
#
# SSH KEY:
#   druska → artur-1 key: ~/.ssh/id_ed25519_artur (already generated).
#   PENDING: public key must be installed in artur-1's ~/.ssh/authorized_keys
#   before this script can run successfully.
#
# ANTI-PATTERNS (do NOT undo):
#   - Do NOT POST /api/backups (would collide with cron-backup.sh — HTTP 400).
#     This script only downloads the EXISTING most-recent zip.
#   - Do NOT snapshot /app/pb_data/data.db directly (live file, may be corrupt).
#     Always use the zip created by PocketBase's own backup mechanism.
#   - Do NOT disable StrictHostKeyChecking (mitigates T-22-02 spoofing).
#
# EXIT CODES:
#   0  PASS — zip downloaded, rsynced off-host, rotation complete
#   1  FAIL — logged, cron will mail the error

set -euo pipefail

# ── Configuration ────────────────────────────────────────────────────────────
PB_URL="https://prompt-factory-pb.readclarito.com"
PB_EMAIL="alexandre.lenin@gmail.com"
PB_PASSWORD_FILE="${HOME}/.secrets/pb-promptfactory-superuser"
LOG_DIR="${HOME}/pb-promptfactory/backups"

# Off-host destination (artur-1 on Tailscale)
ARTUR_HOST="100.117.92.47"
ARTUR_USER="alex"
ARTUR_DEST="~/backups/prompt-factory"
SSH_KEY="${HOME}/.ssh/id_ed25519_artur"

# Retention
DAILY_KEEP=7
WEEKLY_KEEP=4

TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
CURL_UA="Mozilla/5.0 (compatible; pf-backup-offsite/1.0; druska)"

# ── Helpers ───────────────────────────────────────────────────────────────────
log() { echo "${TIMESTAMP} $*" | tee -a "${LOG_DIR}/offsite-rsync.log"; }

# ── Bootstrap ────────────────────────────────────────────────────────────────
mkdir -p "$LOG_DIR"

# ── Rede de segurança contra morte silenciosa ────────────────────────────────
# Em 2026-08-23 descobriu-se que este script vinha morrendo há 32 dias SEM ESCREVER
# UMA LINHA: com `set -euo pipefail`, a atribuição `TOKEN=$(curl -sf ... | ...)` aborta
# o script quando o curl falha — ANTES do `if [ -z "$TOKEN" ]` que existia justamente
# para logar isso. O tratamento estava escrito e era inalcançável.
# Duas defesas: o `|| TOKEN=""` na atribuição (abaixo), e este trap, para que o PRÓXIMO
# motivo de falha, qualquer que seja, deixe rastro em vez de sumir.
trap 'c=$?; if [ $c -ne 0 ]; then echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) FAIL saida inesperada (codigo $c, linha $LINENO) — script abortado por set -e" >> "${LOG_DIR}/offsite-rsync.log"; fi' ERR


# Validate password file
if [ ! -f "$PB_PASSWORD_FILE" ]; then
  log "FAIL password file not found at ${PB_PASSWORD_FILE}"
  exit 1
fi

# Validate SSH key
if [ ! -f "$SSH_KEY" ]; then
  log "FAIL SSH key not found at ${SSH_KEY}"
  exit 1
fi

# ── Authenticate (superuser) ─────────────────────────────────────────────────
# Token kept in shell variable — never echoed, never written to disk.
TOKEN=$(curl -sf -A "$CURL_UA" -X POST \
  "${PB_URL}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${PB_EMAIL}\",\"password\":\"$(cat "${PB_PASSWORD_FILE}")\"}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4) || TOKEN=""

if [ -z "$TOKEN" ]; then
  log "FAIL authentication failed — check ${PB_PASSWORD_FILE}"
  exit 1
fi

# ── Identify most-recent backup key ──────────────────────────────────────────
# GET /api/backups returns an array of {key, size, modified} objects.
# We sort by the `modified` field (ISO-8601) and take the last entry.
BACKUP_LIST_JSON=$(curl -sf -A "$CURL_UA" \
  "${PB_URL}/api/backups" \
  -H "Authorization: ${TOKEN}")

if [ -z "$BACKUP_LIST_JSON" ] || [ "$BACKUP_LIST_JSON" = "[]" ]; then
  log "FAIL GET /api/backups returned empty list"
  exit 1
fi

# Extract the key with the greatest `modified` value.
# Uses python3 (available on druska) to avoid jq dependency.
KEY=$(python3 -c "
import sys, json
data = json.loads(sys.stdin.read())
if not data:
    sys.exit(1)
latest = sorted(data, key=lambda x: x.get('modified',''), reverse=True)[0]
print(latest['key'])
" <<< "$BACKUP_LIST_JSON")

if [ -z "$KEY" ]; then
  log "FAIL could not determine latest backup key from list"
  exit 1
fi

log "INFO latest backup key: ${KEY}"

# ── Obtain a file token for authenticated download ────────────────────────────
# PocketBase 0.38: POST /api/files/token returns a short-lived token that
# authorises GET /api/backups/{key}?token=<filetoken> without the session JWT.
FILETOKEN=$(curl -sf -A "$CURL_UA" -X POST \
  "${PB_URL}/api/files/token" \
  -H "Authorization: ${TOKEN}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

if [ -z "$FILETOKEN" ]; then
  log "FAIL could not obtain file token from POST /api/files/token"
  exit 1
fi

# ── Download the backup zip ───────────────────────────────────────────────────
TMP_ZIP="/tmp/${KEY}"
HTTP=$(curl -sf -A "$CURL_UA" \
  -o "$TMP_ZIP" \
  -w '%{http_code}' \
  "${PB_URL}/api/backups/${KEY}?token=${FILETOKEN}")

if [ "$HTTP" != "200" ] && [ "$HTTP" != "206" ]; then
  log "FAIL download returned HTTP ${HTTP} for key ${KEY}"
  rm -f "$TMP_ZIP"
  exit 1
fi

ZIP_BYTES=$(wc -c < "$TMP_ZIP")
if [ "$ZIP_BYTES" -lt 1024 ]; then
  log "FAIL downloaded file is suspiciously small (${ZIP_BYTES} bytes) — aborting"
  rm -f "$TMP_ZIP"
  exit 1
fi

log "INFO downloaded ${KEY} (${ZIP_BYTES} bytes) to ${TMP_ZIP}"

# ── Ensure destination directory exists on artur-1 ──────────────────────────
ssh -i "$SSH_KEY" \
  -o StrictHostKeyChecking=yes \
  -o BatchMode=yes \
  "${ARTUR_USER}@${ARTUR_HOST}" \
  "mkdir -p ${ARTUR_DEST}/daily ${ARTUR_DEST}/weekly"

# ── rsync to artur-1 ─────────────────────────────────────────────────────────
rsync -a --partial \
  -e "ssh -i ${SSH_KEY} -o StrictHostKeyChecking=yes -o BatchMode=yes" \
  "$TMP_ZIP" \
  "${ARTUR_USER}@${ARTUR_HOST}:${ARTUR_DEST}/daily/"

log "PASS rsynced ${KEY} → ${ARTUR_USER}@${ARTUR_HOST}:${ARTUR_DEST}/daily/"

# Clean up local temp file
rm -f "$TMP_ZIP"

# ── Rotate daily (keep DAILY_KEEP most recent) ───────────────────────────────
ssh -i "$SSH_KEY" \
  -o StrictHostKeyChecking=yes \
  -o BatchMode=yes \
  "${ARTUR_USER}@${ARTUR_HOST}" \
  "ls -1t ${ARTUR_DEST}/daily/*.zip 2>/dev/null | tail -n +$((DAILY_KEEP + 1)) | xargs -r rm --"

# ── Weekly snapshot (every Sunday, keep WEEKLY_KEEP most recent) ─────────────
DOW=$(date -u +%u)  # 1=Monday … 7=Sunday
if [ "$DOW" = "7" ]; then
  WEEKLY_FILE=$(ssh -i "$SSH_KEY" \
    -o StrictHostKeyChecking=yes \
    -o BatchMode=yes \
    "${ARTUR_USER}@${ARTUR_HOST}" \
    "ls -1t ${ARTUR_DEST}/daily/*.zip 2>/dev/null | head -1")

  if [ -n "$WEEKLY_FILE" ]; then
    WEEKLY_BASENAME=$(basename "$WEEKLY_FILE")
    ssh -i "$SSH_KEY" \
      -o StrictHostKeyChecking=yes \
      -o BatchMode=yes \
      "${ARTUR_USER}@${ARTUR_HOST}" \
      "cp ${WEEKLY_FILE} ${ARTUR_DEST}/weekly/${WEEKLY_BASENAME}"
    log "INFO weekly snapshot: ${WEEKLY_BASENAME}"

    # Rotate weeklies
    ssh -i "$SSH_KEY" \
      -o StrictHostKeyChecking=yes \
      -o BatchMode=yes \
      "${ARTUR_USER}@${ARTUR_HOST}" \
      "ls -1t ${ARTUR_DEST}/weekly/*.zip 2>/dev/null | tail -n +$((WEEKLY_KEEP + 1)) | xargs -r rm --"
  fi
fi

log "PASS rotation complete (keep ${DAILY_KEEP} daily, ${WEEKLY_KEEP} weekly)"
exit 0
