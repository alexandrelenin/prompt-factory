#!/usr/bin/env bash
# deploy/backup/drill-restore.sh — Restore drill for PocketBase backup verification.
#
# PURPOSE:
#   Proves that the latest prod backup is a valid, restorable PocketBase snapshot.
#   Spins an ephemeral scratch container on localhost:8091, uploads the backup ZIP,
#   restores it, runs PRAGMA integrity_check, and verifies Alex's data is present.
#   Cleans up all scratch resources when done.
#
# USAGE (run from druska or via `ssh druska bash /path/to/drill-restore.sh`):
#   bash deploy/backup/drill-restore.sh
#
# RE-RUNNABLE: Yes — idempotent pre-cleanup at top removes any leftover pb-scratch.
#
# SCRATCH CREDENTIALS:
#   SCRATCH_EMAIL/SCRATCH_PASSWORD below are for an EPHEMERAL container destroyed at the
#   end of this script. They are not a prod credential. Never appear in ~/.secrets.
#   See RUNBOOK.md §"Threat Surface" for rationale.
#
# PROD CREDENTIALS:
#   Prod superuser password is read at runtime from $PB_PASSWORD_FILE (never printed).
#
# EXIT CODES:
#   0  PASS — drill complete; PRAGMA ok; Alex's data present
#   1  FAIL — one of the drill steps failed (see output)

set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

PROD_URL="https://prompt-factory-pb.readclarito.com"
PROD_EMAIL="alexandre.lenin@gmail.com"
PB_PASSWORD_FILE="${HOME}/.secrets/pb-promptfactory-superuser"

SCRATCH_URL="${SCRATCH_URL:-http://localhost:8091}"
SCRATCH_EMAIL="restore-test@example.com"
SCRATCH_PASSWORD="TempRestore2026!"

PB_IMAGE="ghcr.io/coollabsio/pocketbase:0.38.2"

# ---------------------------------------------------------------------------
# SAFETY GUARD — restore must NEVER fire against prod
# ---------------------------------------------------------------------------
if [[ "${SCRATCH_URL}" != *"localhost"* ]]; then
  echo "ABORT: SCRATCH_URL='${SCRATCH_URL}' must contain 'localhost'. Never restore against prod."
  exit 1
fi

echo "=== PocketBase Restore Drill ==="
echo "Prod:    ${PROD_URL}"
echo "Scratch: ${SCRATCH_URL}"
echo ""

# ---------------------------------------------------------------------------
# Idempotent pre-cleanup (allows re-running after a partial failure)
# ---------------------------------------------------------------------------
echo "--- Pre-cleanup (removing any leftover pb-scratch) ---"
docker rm -f pb-scratch 2>/dev/null || true
docker volume rm pb-scratch-restore 2>/dev/null || true

# ---------------------------------------------------------------------------
# Step A — Get latest backup key from prod
# ---------------------------------------------------------------------------
echo ""
echo "--- Step A: Authenticate to prod and get latest backup key ---"

if [ ! -f "$PB_PASSWORD_FILE" ]; then
  echo "ABORT: password file not found at ${PB_PASSWORD_FILE}"
  exit 1
fi

PROD_TOKEN=$(curl -sf -X POST "${PROD_URL}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${PROD_EMAIL}\",\"password\":\"$(cat "${PB_PASSWORD_FILE}")\"}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

if [ -z "$PROD_TOKEN" ]; then
  echo "ABORT: prod authentication failed — check ${PB_PASSWORD_FILE}"
  exit 1
fi

echo "Prod auth: OK (token acquired, not printed)"

BACKUP_LIST=$(curl -sf "${PROD_URL}/api/backups" \
  -H "Authorization: ${PROD_TOKEN}" 2>/dev/null)

# Pick the backup with the most recent 'modified' timestamp using python3.
# JSON is piped via stdin (not interpolated into the -c body) so a key/name
# containing quotes can't break the script (CR-02).
BACKUP_KEY=$(printf '%s' "$BACKUP_LIST" | python3 -c "
import sys, json
data = json.load(sys.stdin)
if not data:
    print('', end='')
    sys.exit(1)
# sort by modified descending, pick most recent
data.sort(key=lambda x: x.get('modified',''), reverse=True)
print(data[0]['key'], end='')
")

if [ -z "$BACKUP_KEY" ]; then
  echo "ABORT: no backups found in prod GET /api/backups"
  exit 1
fi

echo "Using backup: ${BACKUP_KEY}"

# ---------------------------------------------------------------------------
# Step B — Copy backup ZIP from prod container to /tmp/
# ---------------------------------------------------------------------------
echo ""
echo "--- Step B: Copy backup ZIP from prod container ---"

# Name-anchored detection — NEVER use image-ancestor filter (would match pb-scratch too)
# pb-scratch is guaranteed NOT running at this point (pre-cleanup above)
# Note: grep may exit 1 on no-match; use || true to prevent set -e from aborting
PROD_CONTAINER=$(docker ps --filter "name=pocketbase" --format '{{.Names}}' | grep -v pb-scratch | head -1 || true)

# If name-filter finds nothing, try Coolify app UUID in container name
if [ -z "$PROD_CONTAINER" ]; then
  PROD_CONTAINER=$(docker ps --format '{{.Names}}' | grep 's85n1n1l759rw79ochoq813f' | grep -v pb-scratch | head -1 || true)
fi

# Guard: must be non-empty and must not be pb-scratch
[[ -n "$PROD_CONTAINER" && "$PROD_CONTAINER" != "pb-scratch" ]] || {
  echo "ABORT: prod container detection failed. Detected: '${PROD_CONTAINER:-<empty>}'"
  echo "Run 'docker ps' to identify the prod PocketBase container name."
  exit 1
}

echo "Prod container: ${PROD_CONTAINER}"

docker cp "${PROD_CONTAINER}:/app/pb_data/backups/${BACKUP_KEY}" /tmp/drill-restore-test.zip

if [ ! -s /tmp/drill-restore-test.zip ]; then
  echo "ABORT: /tmp/drill-restore-test.zip is missing or zero bytes"
  exit 1
fi

ZIP_SIZE=$(du -sh /tmp/drill-restore-test.zip | cut -f1)
echo "Backup copied: /tmp/drill-restore-test.zip (${ZIP_SIZE})"

# ---------------------------------------------------------------------------
# Step C — Spin scratch container
# ---------------------------------------------------------------------------
echo ""
echo "--- Step C: Spin scratch container (pb-scratch on port 8091) ---"

docker volume create pb-scratch-restore
docker run -d --name pb-scratch \
  -v pb-scratch-restore:/app/pb_data \
  -p 8091:8080 \
  "${PB_IMAGE}"

# Poll /api/health until 200 (up to 30s)
echo "Waiting for scratch container to become healthy..."
DEADLINE=$(( $(date +%s) + 30 ))
HEALTHY=false
while [ "$(date +%s)" -lt "$DEADLINE" ]; do
  if curl --fail --silent --max-time 2 "${SCRATCH_URL}/api/health" >/dev/null 2>&1; then
    HEALTHY=true
    break
  fi
  sleep 1
done

if [ "$HEALTHY" != "true" ]; then
  echo "ABORT: scratch container did not become healthy within 30s"
  docker logs pb-scratch 2>&1 | tail -20
  exit 1
fi

echo "Scratch container healthy at ${SCRATCH_URL}"

# Ensure sqlite3 is available in the scratch container.
# The coollabsio/pocketbase:0.38.2 Alpine image does not always include sqlite3 in the
# base layer; install it now if missing (apk add is idempotent if already present).
if ! docker exec pb-scratch sqlite3 --version >/dev/null 2>&1; then
  echo "Installing sqlite3 in scratch container..."
  docker exec pb-scratch apk add --no-cache sqlite >/dev/null 2>&1
  echo "sqlite3 installed: $(docker exec pb-scratch sqlite3 --version)"
else
  echo "sqlite3 already present: $(docker exec pb-scratch sqlite3 --version)"
fi

# ---------------------------------------------------------------------------
# Step D — Bootstrap scratch superuser
# ---------------------------------------------------------------------------
echo ""
echo "--- Step D: Bootstrap scratch superuser ---"

# Small wait to ensure PB is fully initialized (Pitfall 3)
sleep 3

docker exec pb-scratch /app/pocketbase superuser upsert "${SCRATCH_EMAIL}" "${SCRATCH_PASSWORD}"
echo "Scratch superuser created: ${SCRATCH_EMAIL}"

# ---------------------------------------------------------------------------
# Step E — Get scratch token
# ---------------------------------------------------------------------------
echo ""
echo "--- Step E: Authenticate to scratch ---"

SCRATCH_TOKEN=$(curl -sf -X POST "${SCRATCH_URL}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${SCRATCH_EMAIL}\",\"password\":\"${SCRATCH_PASSWORD}\"}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

if [ -z "$SCRATCH_TOKEN" ]; then
  echo "ABORT: scratch authentication failed — superuser upsert may not have completed"
  exit 1
fi

echo "Scratch auth: OK"

# ---------------------------------------------------------------------------
# Step F — Upload backup to scratch
# ---------------------------------------------------------------------------
echo ""
echo "--- Step F: Upload backup ZIP to scratch ---"

# Note: PocketBase stores the uploaded file using the local filename (not the original key).
# /tmp/drill-restore-test.zip → stored as "drill-restore-test.zip" on scratch.
SCRATCH_BACKUP_KEY="drill-restore-test.zip"

UPLOAD_HTTP=$(curl -s -o /dev/null -w '%{http_code}' \
  -X POST "${SCRATCH_URL}/api/backups/upload" \
  -H "Authorization: ${SCRATCH_TOKEN}" \
  -F "file=@/tmp/drill-restore-test.zip")

if [ "$UPLOAD_HTTP" != "204" ]; then
  echo "ABORT: upload returned HTTP ${UPLOAD_HTTP} (expected 204)"
  exit 1
fi

echo "Upload: OK (204) — stored as ${SCRATCH_BACKUP_KEY}"

# ---------------------------------------------------------------------------
# Step G — Restore
# ---------------------------------------------------------------------------
echo ""
echo "--- Step G: Restore backup on scratch ---"

RESTORE_HTTP=$(curl -s -o /dev/null -w '%{http_code}' \
  -X POST "${SCRATCH_URL}/api/backups/${SCRATCH_BACKUP_KEY}/restore" \
  -H "Authorization: ${SCRATCH_TOKEN}")

if [ "$RESTORE_HTTP" != "204" ]; then
  echo "ABORT: restore returned HTTP ${RESTORE_HTTP} (expected 204)"
  exit 1
fi

echo "Restore triggered (goroutine — waiting 8s for completion)"
# Pitfall 4: restore is fire-and-forget goroutine; 8s is conservative for a ~2MB DB
sleep 8

# Poll /api/health again — PB restarts internally after restore
echo "Waiting for scratch to become healthy after restore..."
DEADLINE=$(( $(date +%s) + 30 ))
HEALTHY=false
while [ "$(date +%s)" -lt "$DEADLINE" ]; do
  if curl --fail --silent --max-time 2 "${SCRATCH_URL}/api/health" >/dev/null 2>&1; then
    HEALTHY=true
    break
  fi
  sleep 1
done

if [ "$HEALTHY" != "true" ]; then
  echo "ABORT: scratch did not become healthy after restore (30s timeout)"
  exit 1
fi

echo "Restore: OK — scratch healthy after restore"

# ---------------------------------------------------------------------------
# Step H — PRAGMA integrity_check
# ---------------------------------------------------------------------------
echo ""
echo "--- Step H: PRAGMA integrity_check ---"

PRAGMA_RESULT=$(docker exec pb-scratch sqlite3 /app/pb_data/data.db "PRAGMA integrity_check;")

if [[ "$PRAGMA_RESULT" != "ok" ]]; then
  echo "FAIL: PRAGMA integrity_check: ${PRAGMA_RESULT}"
  exit 1
fi

echo "PRAGMA integrity_check: ok"

# ---------------------------------------------------------------------------
# Step I — Data check (re-auth after restore restart)
# ---------------------------------------------------------------------------
echo ""
echo "--- Step I: Data check (re-auth + verify Alex's personas) ---"

# IMPORTANT: The restore replaced the DB — it now contains prod's superusers, not our
# scratch superuser. Re-bootstrap the scratch superuser so we can authenticate.
echo "Re-bootstrapping scratch superuser (prod DB replaced our temp superuser)..."
sleep 2
docker exec pb-scratch /app/pocketbase superuser upsert "${SCRATCH_EMAIL}" "${SCRATCH_PASSWORD}"

# PB process restarted after restore — need a fresh token
NEW_TOKEN=""
for attempt in 1 2 3 4 5; do
  NEW_TOKEN=$(curl -sf -X POST "${SCRATCH_URL}/api/collections/_superusers/auth-with-password" \
    -H 'Content-Type: application/json' \
    -d "{\"identity\":\"${SCRATCH_EMAIL}\",\"password\":\"${SCRATCH_PASSWORD}\"}" \
    | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4 2>/dev/null || true)
  if [ -n "$NEW_TOKEN" ]; then
    break
  fi
  echo "  Re-auth attempt ${attempt}/5 failed — waiting 2s"
  sleep 2
done

if [ -z "$NEW_TOKEN" ]; then
  echo "FAIL: could not re-authenticate to scratch after restore"
  exit 1
fi

echo "Re-auth: OK"

PERSONAS_RESP=$(curl -sf "${SCRATCH_URL}/api/collections/personas/records" \
  -H "Authorization: ${NEW_TOKEN}" 2>/dev/null)

# Pipe the API response via stdin (not interpolated) so persona field values
# containing quotes can't throw a SyntaxError and force a false-negative (CR-02).
TOTAL_ITEMS=$(printf '%s' "$PERSONAS_RESP" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(data.get('totalItems', 0), end='')
" 2>/dev/null || echo "0")

if [ "$TOTAL_ITEMS" -eq 0 ]; then
  echo "FAIL: personas.totalItems = 0 — restored DB appears empty or personas collection missing"
  exit 1
fi

echo "personas.totalItems: ${TOTAL_ITEMS} — PASS"

# ---------------------------------------------------------------------------
# Step J — Cleanup
# ---------------------------------------------------------------------------
echo ""
echo "--- Step J: Cleanup ---"

docker rm -f pb-scratch
docker volume rm pb-scratch-restore
rm -f /tmp/drill-restore-test.zip

echo "pb-scratch container removed"
echo "pb-scratch-restore volume removed"
echo "/tmp/drill-restore-test.zip removed"

# ---------------------------------------------------------------------------
# Final: verify prod is still healthy
# ---------------------------------------------------------------------------
echo ""
echo "--- Final: Prod health check ---"

PROD_HEALTH=$(curl -sf "${PROD_URL}/api/health" 2>/dev/null | grep -o '"code":[0-9]*' | cut -d: -f2 || echo "0")
if [ "$PROD_HEALTH" = "200" ]; then
  echo "Prod health: OK (${PROD_URL}/api/health → 200)"
else
  echo "WARN: prod health returned code ${PROD_HEALTH} — check ${PROD_URL}/api/health manually"
fi

echo ""
echo "=== DRILL COMPLETE: PASS ==="
