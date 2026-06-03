# 06-03 — Summary: Phase verification against prod

**Plan:** 06-03 (autonomous: false — checkpoint plan, executed inline by orchestrator with Alex approval)
**Status:** Complete (with RT-02-visual deferred to infra)

## What was done

- **Task 1 (smoke vs prod):** ran `deploy/realtime/smoke-test.js` against prod PB. Both assertions **PASS** — RT-02 server-side cross-device sync (≤3s) + funcionário isolation. Fixed a blocker first (Deviation D-06-03-1): added the `eventsource` polyfill so the script runs realtime subs under Node (commit `2cb1c62`).
- **Deploy:** pushed the Phase-6 app commits to `origin/main` and confirmed the Coolify rebuild (prod container `eb3387d`→`f38ddd8`), with Alex's approval.
- **Task 2 (DevTools, Claude-driven):**
  - **RT-03 — PASS:** instrumented `EventSource`; after 5× nav churn the open `/api/realtime` count stayed exactly `[1,1,1,1,1]` (1 SSE/tab, clean cleanup).
  - **RT-01 — PASS:** 1 subscribe POST per mount; correct `owner`-scoped filter registered.
  - **RT-02 in-browser — FAIL (infra, not code):** browser SSE doesn't receive record events via the Cloudflare Tunnel edge (`gzip` on `text/event-stream` + `ERR_QUIC_PROTOCOL_ERROR`); node client with the same subscription gets events <4s. Root-caused from the `GET /api/realtime` response headers.

## Decisions / deviations

- **Upstream defect found & corrected:** `06-RESEARCH.md` claimed "grey-cloud bypass confirmed" — false for a Tunnel CNAME; corrected. The RT-02 ~2s criterion rested on this unverified premise.
- **Alex's decision (2026-06-02):** close Phase 6 code-complete; defer RT-02-visual to infra. Tracked as **BACKLOG B-05** (ride with Phase 8 / Cloudflare). App works without it (manual refresh, as before realtime); nothing regressed.

## Key files

- `deploy/realtime/smoke-test.js`, `deploy/realtime/package.json` (eventsource polyfill)
- `06-VERIFICATION.md` (full evidence, `status: passed` with RT-02-visual deferred)

## Self-Check: PASSED (in-scope criteria); RT-02-visual deferred per decision

No prod test records remain (all RT02-* seed records deleted and verified).
