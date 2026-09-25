#!/usr/bin/env bash
# checks/06-backup-exists.sh — Verify a recent backup exists in /api/backups.
#
# Asserts that GET /api/backups returns at least one entry and that the
# most recently modified backup is younger than MAX_BACKUP_AGE_DAYS days.
# Default threshold: 2 days (allows 1 day of cron + tolerance).
#
# Usage:
#   PB_URL=https://prompt-factory-pb.readclarito.com \
#     PB_SUPERUSER_EMAIL='<email>' \
#     PB_SUPERUSER_PASSWORD='<password>' \
#     bash checks/06-backup-exists.sh [base_url]
#
# Optional env:
#   MAX_BACKUP_AGE_DAYS  Maximum age in days for the newest backup. Default 2.
#
# Environment (required — SKIP if missing, consistent with run-all.sh behavior):
#   PB_SUPERUSER_EMAIL     Superuser identity.
#   PB_SUPERUSER_PASSWORD  Superuser password (read from env, not from a file here —
#                          for CI/smoke use; pull-offsite.sh on artur-1 uses rrsync, no PB auth).
#   PB_URL                 Base URL. Default http://localhost:8080.
#
# Exit codes:
#   0  PASS — a recent backup was found (age < MAX_BACKUP_AGE_DAYS)
#   1  FAIL — no backup found or newest backup is too old
#   2  ERROR — auth or network failure

set -uo pipefail

BASE="${1:-${PB_URL:-http://localhost:8080}}"
MAX_AGE_DAYS="${MAX_BACKUP_AGE_DAYS:-2}"

# SKIP if required env vars are missing (consistent with run-all.sh skip behavior)
if [ -z "${PB_SUPERUSER_EMAIL:-}" ]; then
  echo "SKIP: 06-backup-exists.sh — env var PB_SUPERUSER_EMAIL not set"
  exit 0
fi
if [ -z "${PB_SUPERUSER_PASSWORD:-}" ]; then
  echo "SKIP: 06-backup-exists.sh — env var PB_SUPERUSER_PASSWORD not set"
  exit 0
fi

# Authenticate — token kept in a variable, never echoed
RESP=$(curl -sf -X POST "${BASE}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${PB_SUPERUSER_EMAIL}\",\"password\":\"${PB_SUPERUSER_PASSWORD}\"}" 2>/dev/null || true)
TOKEN=$(printf '%s' "$RESP" | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo "ERROR: 06-backup-exists.sh — authentication failed at ${BASE}"
  exit 2
fi

# Fetch backup list
BACKUP_JSON=$(curl -sf "${BASE}/api/backups" \
  -H "Authorization: ${TOKEN}" 2>/dev/null || true)

if [ -z "$BACKUP_JSON" ] || [ "$BACKUP_JSON" = "[]" ] || [ "$BACKUP_JSON" = "null" ]; then
  echo "FAIL: no backups found at ${BASE}"
  exit 1
fi

# Parse: find the most recently modified backup and compute its age in hours
# Uses python3 (available on the Ubuntu PB hosts; no jq required)
RESULT=$(printf '%s' "$BACKUP_JSON" | python3 -c "
import sys, json
from datetime import datetime, timezone

data = json.load(sys.stdin)
if not data:
    print('EMPTY')
    sys.exit(0)

# Sort by modified descending, take newest
def parse_ts(s):
    # PocketBase returns: '2026-05-30 02:47:53.218Z'
    s = s.replace(' ', 'T')
    if not s.endswith('Z'):
        s += 'Z'
    # strip sub-seconds if present (fromisoformat needs <=6 digits)
    if '.' in s:
        base, frac = s.split('.', 1)
        frac = frac.rstrip('Z')[:6]
        s = base + '.' + frac + '+00:00'
    else:
        s = s.rstrip('Z') + '+00:00'
    return datetime.fromisoformat(s)

newest = max(data, key=lambda x: parse_ts(x['modified']))
key = newest['key']
modified = parse_ts(newest['modified'])
now = datetime.now(timezone.utc)
age_seconds = (now - modified).total_seconds()
age_hours = age_seconds / 3600
age_days = age_seconds / 86400

print(f'KEY={key}')
print(f'AGE_HOURS={age_hours:.1f}')
print(f'AGE_DAYS={age_days:.2f}')
" 2>/dev/null)

if [ -z "$RESULT" ]; then
  echo "FAIL: could not parse backup list response at ${BASE}"
  exit 1
fi

if printf '%s' "$RESULT" | grep -q '^EMPTY$'; then
  echo "FAIL: no backups found at ${BASE}"
  exit 1
fi

NEWEST_KEY=$(printf '%s' "$RESULT" | grep '^KEY=' | cut -d= -f2-)
AGE_HOURS=$(printf '%s' "$RESULT" | grep '^AGE_HOURS=' | cut -d= -f2-)
AGE_DAYS=$(printf '%s' "$RESULT" | grep '^AGE_DAYS=' | cut -d= -f2-)

# Check age threshold — pass values as argv (not interpolated into the body)
if python3 -c "import sys; sys.exit(0 if float(sys.argv[1]) < float(sys.argv[2]) else 1)" "${AGE_DAYS}" "${MAX_AGE_DAYS}"; then
  echo "PASS: backup found — key=${NEWEST_KEY} age=${AGE_HOURS}h at ${BASE}"
  exit 0
else
  echo "FAIL: newest backup is ${AGE_HOURS}h old (>${MAX_AGE_DAYS} days threshold) — key=${NEWEST_KEY} at ${BASE}"
  exit 1
fi
