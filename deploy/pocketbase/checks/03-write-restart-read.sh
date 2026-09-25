#!/usr/bin/env bash
# checks/03-write-restart-read.sh — Phase 1 success criterion #5.
#
# Writes a sentinel record, restarts the container, reads the record back.
# PASS proves: volume mounted correctly, volume permissions allow writes,
# SQLite is persisted, container restart does not corrupt state.
#
# FAIL on read indicates a volume-permission / mount-path issue — see
# PITFALLS Pitfall 9 (the very issue that bit plan 01 with the wrong
# /pb/pb_data mount, surfaced in 01-02-SUMMARY D1).
#
# Approach (per plan 01-04 <interfaces>):
#   1. superuser auth-with-password
#   2. create a transient user (role=funcionario) — needed because every
#      data row requires owner=relation→users (D-06)
#   3. create a sentinel personas row owned by that user
#   4. `docker restart $PB_CONTAINER_ID`
#   5. wait until /api/health returns 200 (≤30s)
#   6. re-auth (token may not survive a restart)
#   7. GET /api/collections/personas/records?filter=legacy_id="<sentinel>"
#      assert totalItems=1 and the persona_name matches
#   8. DELETE persona, DELETE user (best-effort cleanup)
#
# Usage:
#   PB_URL=https://prompt-factory-pb.readclarito.com \
#     PB_SUPERUSER_EMAIL='<email>' \
#     PB_SUPERUSER_PASSWORD='<password>' \
#     PB_CONTAINER_ID="$CTR" \
#     bash checks/03-write-restart-read.sh [base_url]
#
# Environment (all required):
#   PB_URL                 Base URL. Default http://localhost:8080.
#   PB_SUPERUSER_EMAIL     Superuser identity (from 1Password per D-11).
#   PB_SUPERUSER_PASSWORD  Superuser password.
#   PB_CONTAINER_ID        Docker container ID — `docker restart` target.
#                          MUST be runnable from this script's shell (i.e.,
#                          run this from the PB host's shell (prod: Contabo), not from inside
#                          the container).
#
# Exit codes:
#   0  PASS — write→restart→read survived
#   1  FAIL — sentinel did NOT survive the restart (Pitfall 9)
#   2  ERROR — auth or HTTP errors before the restart
#   3  CONFIG — required env var missing
#   4  RESTART — docker restart failed
#   5  TIMEOUT — container did not become healthy within 30s
#
# Reusable in Phase 7 restore drill against a scratch container (D-13) —
# pass PB_CONTAINER_ID + PB_URL for the restored instance and the same
# probe proves restore integrity.

set -uo pipefail

BASE="${1:-${PB_URL:-http://localhost:8080}}"

require_env() {
  local name="$1"
  if [ -z "${!name:-}" ]; then
    echo "FAIL: env var ${name} unset — cannot run write-restart-read healthcheck"
    exit 3
  fi
}
require_env PB_SUPERUSER_EMAIL
require_env PB_SUPERUSER_PASSWORD
require_env PB_CONTAINER_ID

TS=$(date +%s)
SENTINEL_LEGACY_ID="__phase1_healthcheck_${TS}__"
SENTINEL_NAME="__phase1_healthcheck_persona__"
SENTINEL_USER_EMAIL="phase1.healthcheck.${TS}@example.invalid"
SENTINEL_USER_PASSWORD=$(head -c 24 /dev/urandom | base64 | tr -d '\n=' | head -c 24)

json_escape() {
  printf '%s' "$1" | awk '
    BEGIN { for (i=0;i<256;i++) ord[sprintf("%c",i)]=i }
    {
      n=length($0); out=""
      for (i=1;i<=n;i++) {
        c=substr($0,i,1)
        if (c=="\\") out=out "\\\\"
        else if (c=="\"") out=out "\\\""
        else if (ord[c] < 32) out=out sprintf("\\u%04x", ord[c])
        else out=out c
      }
      printf "%s", out
    }'
}

extract_json_str() {
  # extract_json_str <body> <key>
  # naive grep — PocketBase JSON keys are simple ASCII so this is sufficient
  printf '%s' "$1" | grep -oE "\"$2\"[[:space:]]*:[[:space:]]*\"[^\"]+\"" | head -n1 | sed "s/.*\"$2\"[[:space:]]*:[[:space:]]*\"//" | sed 's/"$//'
}

auth_superuser() {
  local email_esc pass_esc body url resp code body_resp tok
  email_esc=$(json_escape "$PB_SUPERUSER_EMAIL")
  pass_esc=$(json_escape "$PB_SUPERUSER_PASSWORD")
  body="{\"identity\":\"${email_esc}\",\"password\":\"${pass_esc}\"}"
  url="${BASE}/api/collections/_superusers/auth-with-password"
  resp=$(curl --silent --show-error --max-time 10 --write-out '\n%{http_code}' \
    --header 'Content-Type: application/json' --data "$body" "$url" 2>/dev/null || true)
  body_resp=$(printf '%s' "$resp" | sed '$d')
  code=$(printf '%s' "$resp" | tail -n1)
  if [ "$code" != "200" ]; then
    echo "ERROR: superuser auth at $url returned $code" >&2
    return 1
  fi
  tok=$(extract_json_str "$body_resp" "token")
  if [ -z "$tok" ]; then
    echo "ERROR: auth response missing token field" >&2
    return 1
  fi
  printf '%s' "$tok"
}

echo "INFO: ${BASE} — authenticating superuser"
TOKEN=$(auth_superuser) || { echo "FAIL: pre-restart auth failed"; exit 2; }

# Create transient funcionario user owning the sentinel persona.
USER_BODY=$(printf '{"email":"%s","password":"%s","passwordConfirm":"%s","role":"funcionario","active":true,"legacy_id":"%s-user"}' \
  "$SENTINEL_USER_EMAIL" "$SENTINEL_USER_PASSWORD" "$SENTINEL_USER_PASSWORD" "$SENTINEL_LEGACY_ID")
USER_RESP=$(curl --silent --show-error --max-time 10 --write-out '\n%{http_code}' \
  --header "Authorization: $TOKEN" --header 'Content-Type: application/json' \
  --data "$USER_BODY" "${BASE}/api/collections/users/records" 2>/dev/null || true)
USER_BODY_RESP=$(printf '%s' "$USER_RESP" | sed '$d')
USER_CODE=$(printf '%s' "$USER_RESP" | tail -n1)
if [ "$USER_CODE" != "200" ]; then
  echo "FAIL: could not create transient user (HTTP $USER_CODE): $(printf '%s' "$USER_BODY_RESP" | head -c 200)"
  exit 2
fi
USER_ID=$(extract_json_str "$USER_BODY_RESP" "id")

# Create sentinel persona owned by that user.
PERSONA_BODY=$(printf '{"persona_name":"%s","status":"active","owner":"%s","legacy_id":"%s"}' \
  "$SENTINEL_NAME" "$USER_ID" "$SENTINEL_LEGACY_ID")
PERSONA_RESP=$(curl --silent --show-error --max-time 10 --write-out '\n%{http_code}' \
  --header "Authorization: $TOKEN" --header 'Content-Type: application/json' \
  --data "$PERSONA_BODY" "${BASE}/api/collections/personas/records" 2>/dev/null || true)
PERSONA_BODY_RESP=$(printf '%s' "$PERSONA_RESP" | sed '$d')
PERSONA_CODE=$(printf '%s' "$PERSONA_RESP" | tail -n1)
if [ "$PERSONA_CODE" != "200" ]; then
  echo "FAIL: could not create sentinel persona (HTTP $PERSONA_CODE): $(printf '%s' "$PERSONA_BODY_RESP" | head -c 200)"
  # try to roll back the user
  curl --silent --max-time 5 --header "Authorization: $TOKEN" -X DELETE "${BASE}/api/collections/users/records/${USER_ID}" >/dev/null 2>&1 || true
  exit 2
fi
PERSONA_ID=$(extract_json_str "$PERSONA_BODY_RESP" "id")

echo "INFO: wrote sentinel records (user=${USER_ID} persona=${PERSONA_ID} legacy_id=${SENTINEL_LEGACY_ID}) — restarting container..."

if ! docker restart "$PB_CONTAINER_ID" >/dev/null 2>&1; then
  echo "FAIL: docker restart failed — cannot complete healthcheck"
  echo "WARN: sentinel records left in DB (user=${USER_ID} persona=${PERSONA_ID})"
  exit 4
fi

echo "INFO: container restarted; waiting for /api/health to return 200 (≤30s)..."
DEADLINE=$(( $(date +%s) + 30 ))
HEALTHY=false
while [ "$(date +%s)" -lt "$DEADLINE" ]; do
  if curl --fail --silent --max-time 2 "${BASE}/api/health" >/dev/null 2>&1; then
    HEALTHY=true
    break
  fi
  sleep 1
done
if [ "$HEALTHY" != "true" ]; then
  echo "FAIL: container did not become healthy within 30s after restart"
  exit 5
fi

echo "INFO: container healthy; re-authenticating (with retry — Coolify Traefik can return 503 briefly while upstream re-registers)"
TOKEN=""
for attempt in 1 2 3 4 5; do
  if TOKEN=$(auth_superuser 2>/dev/null); then
    break
  fi
  TOKEN=""
  sleep 2
done
if [ -z "$TOKEN" ]; then
  echo "FAIL: post-restart auth failed after 5 retries (Traefik never returned 200 from /auth-with-password)"
  exit 2
fi

# Read back via filter.
FILTER_URL="${BASE}/api/collections/personas/records?filter=legacy_id%3D%22${SENTINEL_LEGACY_ID}%22"
READ_RESP=$(curl --silent --show-error --max-time 10 --write-out '\n%{http_code}' \
  --header "Authorization: $TOKEN" "$FILTER_URL" 2>/dev/null || true)
READ_BODY=$(printf '%s' "$READ_RESP" | sed '$d')
READ_CODE=$(printf '%s' "$READ_RESP" | tail -n1)

if [ "$READ_CODE" != "200" ]; then
  echo "FAIL: read-back returned HTTP $READ_CODE: $(printf '%s' "$READ_BODY" | head -c 200)"
  exit 2
fi

if printf '%s' "$READ_BODY" | grep -qE '"totalItems"[[:space:]]*:[[:space:]]*1' \
   && printf '%s' "$READ_BODY" | grep -q "\"persona_name\":\"$SENTINEL_NAME\""; then
  # Cleanup — best-effort, warnings only.
  curl --silent --max-time 5 --header "Authorization: $TOKEN" -X DELETE \
    "${BASE}/api/collections/personas/records/${PERSONA_ID}" >/dev/null 2>&1 \
    || echo "WARN: could not delete sentinel persona ${PERSONA_ID} — clean up manually"
  curl --silent --max-time 5 --header "Authorization: $TOKEN" -X DELETE \
    "${BASE}/api/collections/users/records/${USER_ID}" >/dev/null 2>&1 \
    || echo "WARN: could not delete sentinel user ${USER_ID} — clean up manually"
  echo "PASS: write→restart→read survived; sentinel persona and user cleaned up at ${BASE}"
  exit 0
fi

echo "FAIL: sentinel persona legacy_id=${SENTINEL_LEGACY_ID} NOT found after restart — volume did not persist (PITFALLS Pitfall 9 — volume permission or mount path issue)"
echo "WARN: sentinel records may still exist (user=${USER_ID} persona=${PERSONA_ID}) — clean up manually"
exit 1
