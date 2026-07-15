#!/usr/bin/env bash
# checks/04-superuser-login-page.sh — Probe that /_/ would show LOGIN, not CREATE-FIRST-SUPERUSER.
#
# Background: CVE-2024-31218 is the well-known PocketBase "first superuser"
# attack surface — while zero rows exist in the `_superusers` collection,
# any visitor reaching `/_/` can claim superuser access. PocketBase signals
# this state by intentionally allowing an unauthenticated list of
# `/api/collections/_superusers/records` and returning `"totalItems":0`.
# Once a superuser exists, the same list call returns 403/401.
#
# We use that semantic as the proxy for "would /_/ show the dangerous
# create-first-superuser form?" — without needing to render the admin SPA
# or follow JS state.
#
# Usage:
#   bash checks/04-superuser-login-page.sh [base_url]
#
# Arguments:
#   base_url  Optional. Overrides PB_URL and the default.
#             Example: bash checks/04-superuser-login-page.sh http://localhost:8080
#
# Environment:
#   PB_URL    Base URL to probe if no positional arg given.
#             Defaults to http://localhost:8080.
#
# Exit codes:
#   0  PASS  — at least one superuser exists; /_/ would show the login page.
#   1  FAIL  — zero superusers; /_/ would show the create-first-superuser form
#              (CVE-2024-31218 surface).
#   2  UNKNOWN — could not probe (network error, unexpected status). Distinct
#              from FAIL so callers can tell "unsafe" apart from "unknown".
#
# Reusable in Phase 1 (against http://localhost:8080 via docker exec before
# DNS is bound) AND Phase 7's restore drill (against a freshly-restored scratch
# container). Therefore: no hardcoded subdomain, no hardcoded auth — accepts
# positional arg and PB_URL env var only. No jq dependency; grep over the JSON
# body is sufficient since PocketBase emits `"totalItems":<n>` as a stable key.

set -euo pipefail

BASE="${1:-${PB_URL:-http://localhost:8080}}"
URL="${BASE}/api/collections/_superusers/records?perPage=1"

RESPONSE=$(curl \
  --silent \
  --show-error \
  --max-time 5 \
  --write-out '\n%{http_code}' \
  "${URL}" 2>/dev/null || true)

BODY=$(printf '%s' "${RESPONSE}" | sed '$d')
HTTP_CODE=$(printf '%s' "${RESPONSE}" | tail -n1)

case "${HTTP_CODE}" in
  200)
    if printf '%s' "${BODY}" | grep -qE '"totalItems"[[:space:]]*:[[:space:]]*0'; then
      echo "FAIL: zero _superusers — /_/ would show 'create first superuser' page (CVE-2024-31218 surface) at ${BASE}"
      exit 1
    elif printf '%s' "${BODY}" | grep -qE '"totalItems"[[:space:]]*:[[:space:]]*[1-9][0-9]*'; then
      TOTAL=$(printf '%s' "${BODY}" | grep -oE '"totalItems"[[:space:]]*:[[:space:]]*[0-9]+' | head -n1 | grep -oE '[0-9]+$')
      echo "PASS: _superusers list returned totalItems=${TOTAL} — /_/ would show login page at ${BASE}"
      exit 0
    else
      echo "FAIL: could not probe ${URL} (status=200 but totalItems not found in body) — cannot determine safety"
      exit 2
    fi
    ;;
  401|403)
    echo "PASS: superuser exists — /_/ would show login page, not create-first-superuser page at ${BASE}"
    exit 0
    ;;
  *)
    echo "FAIL: could not probe ${URL} (status=${HTTP_CODE:-no-response}) — cannot determine safety"
    exit 2
    ;;
esac
