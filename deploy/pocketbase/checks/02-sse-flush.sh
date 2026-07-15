#!/usr/bin/env bash
# checks/02-sse-flush.sh — Probe that GET /api/realtime flushes SSE chunks fast.
#
# Background: phase 1 success criterion #3 requires that PocketBase's SSE
# stream (`/api/realtime`) flushes `id:`/`event:`/`data:` markers within
# ~2 seconds. Cloudflare's regular proxy CDN (orange-cloud) buffers SSE
# until ~100KB or ~30s — see PITFALLS Pitfall 3. Grey-cloud DNS bypasses
# that. Cloudflare Tunnel (cloudflared) does NOT buffer streamed responses,
# so this check also passes through a tunneled hostname.
#
# Auth: this script intentionally makes an UNAUTHENTICATED request.
# PocketBase allows anonymous clients to open the SSE stream and emits the
# `PB_CONNECT` event immediately on connection — sufficient to prove flush
# behavior without needing a superuser token. (Subscribing to a specific
# record/collection requires auth; opening the stream does not.)
#
# Usage:
#   bash checks/02-sse-flush.sh [base_url]
#
# Arguments:
#   base_url  Optional. Overrides PB_URL and the default.
#
# Environment:
#   PB_URL        Base URL to probe. Default: http://localhost:8080.
#   SSE_TIMEOUT   Seconds to wait for SSE markers. Default: 3 (one round
#                 of jitter above the 2s SLA so transient delays don't
#                 trigger a false FAIL).
#
# Exit codes:
#   0  PASS  — at least one SSE marker arrived within SSE_TIMEOUT seconds.
#   1  FAIL  — empty/no markers within the window (likely buffering — Pitfall 3).
#   2  ERROR — curl returned non-zero before the timeout (network/4xx/5xx).
#
# Reusable in Phase 7 restore drill against a scratch container (D-13).

set -uo pipefail

BASE="${1:-${PB_URL:-http://localhost:8080}}"
SSE_TIMEOUT="${SSE_TIMEOUT:-3}"
URL="${BASE}/api/realtime"

# curl -N disables curl's own output buffering so we see chunks as they arrive.
# --max-time bounds the read window so the long-lived SSE stream eventually
# returns. We discard stderr to keep the FAIL-line clean.
RESPONSE=$(curl -N \
  --silent \
  --show-error \
  --max-time "${SSE_TIMEOUT}" \
  --header 'Accept: text/event-stream' \
  "${URL}" 2>/dev/null)
CURL_EXIT=$?

# curl exit 28 = timeout, expected for a long-lived SSE stream. Treat as OK
# for the protocol-marker check; the body content is what matters.
if [ "${CURL_EXIT}" -ne 0 ] && [ "${CURL_EXIT}" -ne 28 ]; then
  echo "FAIL: SSE probe error at ${URL} — curl exit ${CURL_EXIT}"
  exit 2
fi

if printf '%s' "${RESPONSE}" | grep -qE 'PB_CONNECT|^id:|^event:|^data:'; then
  echo "PASS: SSE flushed id/event/data within ${SSE_TIMEOUT}s at ${URL}"
  exit 0
fi

if [ -z "${RESPONSE}" ]; then
  echo "FAIL: no SSE chunks within ${SSE_TIMEOUT}s at ${URL} — likely Cloudflare orange-cloud buffering (PITFALLS Pitfall 3)"
  exit 1
fi

# Got bytes but no SSE markers — surface what we got (first 120 chars) for diagnosis.
PREVIEW=$(printf '%s' "${RESPONSE}" | head -c 120 | tr -d '\n')
echo "FAIL: response within ${SSE_TIMEOUT}s but no SSE markers at ${URL} (preview: ${PREVIEW}) — likely Cloudflare orange-cloud buffering (PITFALLS Pitfall 3)"
exit 1
