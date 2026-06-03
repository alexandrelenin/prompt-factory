---
status: passed
note: "Phase 8 work (CF Access removal on the app subdomain) was executed across plans 08-01..08-04 (see 08-CFA-REMOVAL-LOG.md) but the formal complete-phase step was never run. Re-confirmed live 2026-06-03; closing now."
---

# Phase 08 — Verification: Cloudflare Access Cleanup

**Date:** 2026-06-03 (re-confirmation; original removal executed 2026-05-26)
**Evidence:** `08-CFA-REMOVAL-LOG.md` (BEFORE/AFTER curl diff + snapshots) + live re-probe below.

## Goal

The legacy Cloudflare Access layer on the **app** subdomain is cleanly removed (verified non-looping redirects), while the PB admin UI / API posture stays intact.

## Live re-confirmation (2026-06-03)

| Probe | Expected | Actual | Result |
|-------|----------|--------|--------|
| `GET prompt-factory.institutosintonia.com.br/prompt-factory/` (follow redirects) | 200, no CF Access intercept | `HTTP/2 200`, no `cf-access-*` / `CF_Authorization`, final URL on the app host | **PASS** |
| App response headers | no Cloudflare Access challenge | only `server: cloudflare` (proxy), app served directly | **PASS** |
| `GET pb.institutosintonia.com.br/_/` | 200, served by PB (no external redirect) | 200 | **PASS** |
| `GET pb.institutosintonia.com.br/api/health` | 200 | `{"message":"API is healthy.","code":200}` | **PASS** |

Matches the original removal-log assertions (redirects ≤3 = 1; no CF Access host in chain; PB subdomain intact). CFA-01/02/03 satisfied.

## Outcome

Single PB-native auth gate on the app; the legacy Cloudflare Access application on the app subdomain is removed. PB admin UI (`/_/`) and API remain reachable behind the Cloudflare Tunnel (Phase 1 deviation D1), unaffected.

**Verdict: PASS.** Phase 8 complete. (Note: the SSE/realtime issue from Phase 6 — BACKLOG B-05 — lives on this same Cloudflare layer and is the natural next infra touch if/when realtime-in-browser is wanted.)
