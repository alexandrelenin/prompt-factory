#!/usr/bin/env bash
# checks/run-all.sh — Phase 1 Deploy gate (D-13 reusable harness).
#
# Runs the five individual checks in order and prints an aggregated
# SUMMARY block. PASS overall only if every check is PASS.
#
# Order rationale:
#   1. 01-health.sh                — cheapest, fails fast on unreachable PB
#   2. 04-superuser-login-page.sh  — no auth required, proves _superusers populated
#   3. 05-schema-snapshot.sh       — auth required; proves 8 collections + shapes
#   4. 02-sse-flush.sh             — proves the routing layer doesn't buffer SSE
#   5. 03-write-restart-read.sh    — restarts container; runs LAST so we don't
#                                    perturb earlier results
#
# Usage:
#   PB_URL=https://prompt-factory-pb.readclarito.com \
#     PB_SUPERUSER_EMAIL='<email>' \
#     PB_SUPERUSER_PASSWORD='<password>' \
#     PB_CONTAINER_ID="$CTR" \
#     bash deploy/pocketbase/checks/run-all.sh [base_url]
#
# Optional env:
#   PB_URL                 Base URL. Default http://localhost:8080.
#   PB_SUPERUSER_EMAIL     Required for checks 03 + 05; missing = SKIP.
#   PB_SUPERUSER_PASSWORD  Required for checks 03 + 05; missing = SKIP.
#   PB_CONTAINER_ID        Required for check 03; missing = SKIP.
#
# Note on -e: this script intentionally does NOT use `set -e` because we
# capture every check's exit code regardless of failure. `set -uo pipefail`
# still catches unset-var bugs.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASE="${1:-${PB_URL:-http://localhost:8080}}"
export PB_URL="$BASE"

names=()
results=()
outputs=()

run_check() {
  local script="$1"
  local skip_if_missing="${2:-}"

  echo "=== running ${script} ==="
  if [ -n "$skip_if_missing" ]; then
    for v in $skip_if_missing; do
      if [ -z "${!v:-}" ]; then
        echo "SKIP: ${script} — env var ${v} not set"
        names+=("$script")
        results+=("SKIP")
        outputs+=("(skipped: ${v} not set)")
        return
      fi
    done
  fi

  local out
  out=$(bash "${SCRIPT_DIR}/${script}" "$BASE" 2>&1)
  local rc=$?
  printf '%s\n' "$out"

  names+=("$script")
  if [ "$rc" -eq 0 ]; then
    results+=("PASS")
  else
    results+=("FAIL")
  fi
  outputs+=("$out")
}

run_check "01-health.sh"
run_check "04-superuser-login-page.sh"
run_check "05-schema-snapshot.sh" "PB_SUPERUSER_EMAIL PB_SUPERUSER_PASSWORD"
run_check "06-backup-exists.sh" "PB_SUPERUSER_EMAIL PB_SUPERUSER_PASSWORD"
run_check "02-sse-flush.sh"
run_check "03-write-restart-read.sh" "PB_SUPERUSER_EMAIL PB_SUPERUSER_PASSWORD PB_CONTAINER_ID"

echo
echo "=== SUMMARY ==="
overall="PASS"
for i in "${!names[@]}"; do
  printf '%-32s %s\n' "${names[$i]}:" "${results[$i]}"
  if [ "${results[$i]}" != "PASS" ]; then
    overall="FAIL"
  fi
done
echo "---"
echo "OVERALL: ${overall}"

[ "$overall" = "PASS" ] && exit 0 || exit 1
