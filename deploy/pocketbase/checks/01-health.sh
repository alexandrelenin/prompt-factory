#!/usr/bin/env bash
# checks/01-health.sh — PocketBase /api/health probe
#
# Prints a clear PASS or FAIL line based on whether
# GET /api/health returns HTTP 200.
#
# Usage:
#   bash checks/01-health.sh [base_url]
#
# Arguments:
#   base_url  Optional. Overrides PB_URL and the default.
#             Example: bash checks/01-health.sh http://localhost:8080
#
# Environment:
#   PB_URL    Base URL to probe if no positional arg given.
#             Defaults to http://localhost:8080.
#
# Exit codes:
#   0  PASS — /api/health returned 200
#   1  FAIL — /api/health returned any other code
#
# Reusable in Phase 1 (validate local deploy via SSH tunnel
# before DNS is bound) and Phase 7's restore drill (against
# a scratch container). Output is PASS/FAIL lines — no hidden
# grep pipes (per D-13 clarity requirement).

set -euo pipefail

BASE="${1:-${PB_URL:-http://localhost:8080}}"

HTTP_CODE=$(curl \
  --fail-with-body \
  --silent \
  --show-error \
  --output /dev/null \
  --write-out '%{http_code}' \
  --max-time 5 \
  "${BASE}/api/health" 2>/dev/null || true)

if [ "${HTTP_CODE}" = "200" ]; then
  echo "PASS: /api/health returned 200 at ${BASE}"
  exit 0
else
  echo "FAIL: /api/health returned ${HTTP_CODE} at ${BASE}"
  exit 1
fi
