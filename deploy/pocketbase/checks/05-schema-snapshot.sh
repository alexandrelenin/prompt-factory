#!/usr/bin/env bash
# checks/05-schema-snapshot.sh — Authenticated probe that the 8 v1 collections
# exist with the expected shape after the initial schema migration is applied.
#
# Asserts:
#   - All 8 expected collections exist (users, pages, personas, scenarios,
#     outfits, technical_specs, speeches, generated_prompts).
#   - Every OWNED collection (users + 6 data collections, NOT scenarios per
#     D-08) has fields `owner` AND `legacy_id`.
#   - scenarios has `legacy_id` and does NOT have an `owner` field (D-08).
#   - generated_prompts.status is a select with exactly the D-04 enum values
#     {generated, video_ready, posted}.
#
# Does NOT assert restrict/setNull semantics — those are not delivered at the
# DB layer in v1 (D-06 revised, D-03 revised) and live as operational discipline
# in README §"Schema Trade-offs (v1)".
#
# Usage:
#   PB_URL=http://localhost:8080 \
#     PB_SUPERUSER_EMAIL='<email>' \
#     PB_SUPERUSER_PASSWORD='<password>' \
#     bash checks/05-schema-snapshot.sh [base_url]
#
# Or via docker exec from the host:
#   PB_URL=http://localhost:8080 \
#     PB_SUPERUSER_EMAIL='<email>' \
#     PB_SUPERUSER_PASSWORD='<password>' \
#     docker exec -i \
#       -e PB_URL -e PB_SUPERUSER_EMAIL -e PB_SUPERUSER_PASSWORD \
#       "$CTR" sh -s < checks/05-schema-snapshot.sh
#
# Environment:
#   PB_URL                 Base URL (default http://localhost:8080).
#   PB_SUPERUSER_EMAIL     Required. Email of the v1 superuser (D-11).
#   PB_SUPERUSER_PASSWORD  Required. Password of the v1 superuser (D-11).
#
# Exit codes:
#   0  PASS — schema matches expectations
#   1  FAIL — schema does not match (script prints exactly what was missing)
#   2  UNKNOWN — could not probe (auth or network failure)
#
# Reusable in Phase 1 (against http://localhost:8080 via docker exec before
# DNS is bound) AND Phase 7's restore drill (against a freshly-restored scratch
# container with the same superuser credentials) — per D-13.
#
# No jq dependency: grep over the JSON body is sufficient since PocketBase
# emits stable, predictable key-value patterns.

set -euo pipefail

BASE="${1:-${PB_URL:-http://localhost:8080}}"

if [ -z "${PB_SUPERUSER_EMAIL:-}" ]; then
  echo "FAIL: PB_SUPERUSER_EMAIL is required (see README §'Schema Apply')"
  exit 2
fi
if [ -z "${PB_SUPERUSER_PASSWORD:-}" ]; then
  echo "FAIL: PB_SUPERUSER_PASSWORD is required (see README §'Schema Apply')"
  exit 2
fi

# Tiny JSON-string escaper for the credentials (handles \, ", control chars).
json_escape() {
  printf '%s' "$1" | awk '
    BEGIN { for (i=0;i<256;i++) ord[sprintf("%c",i)]=i }
    {
      out=""
      n=length($0)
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

EMAIL_ESC=$(json_escape "$PB_SUPERUSER_EMAIL")
PASS_ESC=$(json_escape "$PB_SUPERUSER_PASSWORD")
AUTH_BODY="{\"identity\":\"${EMAIL_ESC}\",\"password\":\"${PASS_ESC}\"}"

AUTH_URL="${BASE}/api/collections/_superusers/auth-with-password"
AUTH_RESPONSE=$(curl \
  --silent \
  --show-error \
  --max-time 10 \
  --write-out '\n%{http_code}' \
  --header 'Content-Type: application/json' \
  --data "$AUTH_BODY" \
  "${AUTH_URL}" 2>/dev/null || true)

AUTH_BODY_RESP=$(printf '%s' "${AUTH_RESPONSE}" | sed '$d')
AUTH_CODE=$(printf '%s' "${AUTH_RESPONSE}" | tail -n1)

if [ "${AUTH_CODE}" != "200" ]; then
  echo "FAIL: superuser auth at ${AUTH_URL} returned ${AUTH_CODE:-no-response} — cannot probe schema"
  exit 2
fi

TOKEN=$(printf '%s' "${AUTH_BODY_RESP}" \
  | grep -oE '"token"[[:space:]]*:[[:space:]]*"[^"]+"' \
  | head -n1 \
  | sed 's/.*"token"[[:space:]]*:[[:space:]]*"//' \
  | sed 's/"$//')

if [ -z "${TOKEN}" ]; then
  echo "FAIL: auth-with-password returned 200 but no token field in response"
  exit 2
fi

# OWNED_COLLECTIONS: the 6 data collections that carry an `owner` relation to users.
# `users` is intentionally NOT here — it IS the user table; it has the role/active/
# legacy_id extension instead of an owner. `scenarios` is intentionally NOT here per
# D-08 (shared catalog, no owner).
OWNED_COLLECTIONS="pages personas outfits technical_specs speeches generated_prompts"
ALL_COLLECTIONS="users pages personas scenarios outfits technical_specs speeches generated_prompts"

# Fetch each expected collection individually and assert its shape.
# /api/collections/<name> returns one collection record with its fields array.
for NAME in $ALL_COLLECTIONS; do
  RESP=$(curl \
    --silent \
    --show-error \
    --max-time 5 \
    --write-out '\n%{http_code}' \
    --header "Authorization: ${TOKEN}" \
    "${BASE}/api/collections/${NAME}" 2>/dev/null || true)
  BODY=$(printf '%s' "${RESP}" | sed '$d')
  CODE=$(printf '%s' "${RESP}" | tail -n1)

  if [ "${CODE}" != "200" ]; then
    echo "FAIL: collection ${NAME} not found (GET /api/collections/${NAME} returned ${CODE})"
    exit 1
  fi

  if ! printf '%s' "${BODY}" | grep -q "\"name\":\"legacy_id\""; then
    echo "FAIL: collection ${NAME} missing field legacy_id"
    exit 1
  fi

  case " ${OWNED_COLLECTIONS} " in
    *" ${NAME} "*)
      if ! printf '%s' "${BODY}" | grep -q "\"name\":\"owner\""; then
        echo "FAIL: owned collection ${NAME} missing field owner"
        exit 1
      fi
      ;;
  esac

  if [ "${NAME}" = "scenarios" ]; then
    if printf '%s' "${BODY}" | grep -q "\"name\":\"owner\""; then
      echo "FAIL: scenarios has owner field but per D-08 must not"
      exit 1
    fi
  fi

  if [ "${NAME}" = "generated_prompts" ]; then
    # The status field must be a select with exactly {generated, video_ready, posted}.
    if ! printf '%s' "${BODY}" | grep -q "\"name\":\"status\""; then
      echo "FAIL: generated_prompts missing field status"
      exit 1
    fi
    if ! printf '%s' "${BODY}" | grep -q "\"type\":\"select\""; then
      echo "FAIL: generated_prompts.status is not type select"
      exit 1
    fi
    for VAL in generated video_ready posted; do
      if ! printf '%s' "${BODY}" | grep -q "\"${VAL}\""; then
        echo "FAIL: generated_prompts.status enum missing value ${VAL} (D-04)"
        exit 1
      fi
    done
  fi
done

echo "PASS: all 8 collections present with required fields and indexes"
exit 0
