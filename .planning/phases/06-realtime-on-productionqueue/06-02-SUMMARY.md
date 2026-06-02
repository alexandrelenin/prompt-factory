---
phase: 06-realtime-on-productionqueue
plan: 2
subsystem: ui
tags: [pocketbase, react, realtime, sse, smoke-test, nodejs]

requires:
  - phase: 06-01
    provides: "useRealtimeCollection hook in src/lib/realtime.js with canonical cleanup pattern"
  - phase: 05-roles-api-rule-hardening
    provides: "API rules filtering realtime SSE frames by owner/role — security boundary for assertions"

provides:
  - "ProductionQueue.jsx wired with useRealtimeCollection — owner-scoped realtime subscription calling refetchPrompts on event + connect (RT-02, RT-03)"
  - "deploy/realtime/smoke-test.js — Node assertion script for RT-02 cross-device sync + funcionário event isolation (criterion #4)"

affects:
  - 06-03-prod-verification

tech-stack:
  added: []
  patterns:
    - "ownerFilter null guard: derive currentUserId from pb.authStore.record?.id; pass null (not empty string) if undefined — avoids server-side filter `owner = \"null\"` (Pitfall 3)"
    - "expectEvent / expectNoEvent helpers in Node smoke scripts: subscribe → trigger → await window → assert received/not-received — pattern for async event assertions without a test framework"
    - "seedRecordIds array + try/finally: collect IDs of all seed records during assertions; delete all in finally block regardless of assertion failure"

key-files:
  created:
    - /home/alex/projects/prompt-factory-db/deploy/realtime/smoke-test.js
    - /home/alex/projects/prompt-factory-db/deploy/realtime/package.json
    - /home/alex/projects/prompt-factory-db/deploy/realtime/.env.example
  modified:
    - /home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx

key-decisions:
  - "onEvent and onConnect both pass refetchPrompts directly (not wrapped in arrow function) — stable reference from useCollection, no re-subscribe on render"
  - "smoke-test.js uses two PB clients (pbAdmin + pbFunc) — no superuser needed because admin can create/delete seed records and func subscribes under own token"
  - "expectNoEvent waits 3s before asserting — matches criterion window; short enough for CI but long enough for SSE delivery through Cloudflare Tunnel"

patterns-established:
  - "expectEvent(label, subscribeSetup, triggerFn, waitMs): subscribe first, trigger second, await window, assert event arrived — canonical async SSE assertion"
  - "expectNoEvent(label, subscribeSetup, triggerFn, waitMs): same shape, inverted assertion — func should NOT receive events for records outside its API rule scope"

requirements-completed:
  - RT-02
  - RT-03

duration: 12min
completed: 2026-06-02
---

# Phase 6 Plan 2: ProductionQueue Wiring + Smoke Script Summary

**ProductionQueue.jsx wired to useRealtimeCollection with owner-scoped filter + refetchPrompts on event/connect (RT-02/RT-03); deploy/realtime/smoke-test.js with expectEvent + expectNoEvent (assertFuncIsolation) assertions**

## Performance

- **Duration:** 12 min
- **Started:** 2026-06-02T16:10:00Z
- **Completed:** 2026-06-02T16:22:00Z
- **Tasks:** 2
- **Files modified:** 4 (1 modified + 3 created)

## Accomplishments

- Wired `useRealtimeCollection` in `ProductionQueue.jsx` with `ownerFilter` guard (Pitfall 3) and both `onEvent: refetchPrompts` + `onConnect: refetchPrompts` callbacks
- Build green in prompt-factory (1610 modules, 361.53 kB, 0 errors)
- Created `deploy/realtime/smoke-test.js` with `expectEvent` (RT-02 cross-device sync) and `expectNoEvent` (`assertFuncIsolation` — criterion #4) using same scaffold pattern as `deploy/roles/smoke-test.js`
- `node smoke-test.js --dry-run` exits 0; npm install clean

## Task Commits

1. **Task 1: Wiring useRealtimeCollection em ProductionQueue.jsx** - `f38ddd8` (feat) — prompt-factory repo
2. **Task 2: Criar deploy/realtime/smoke-test.js e arquivos de suporte** - `2e06feb` (feat) — prompt-factory-db repo

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — added 2 imports + ownerFilter guard + `useRealtimeCollection` call (13 lines total)
- `/home/alex/projects/prompt-factory-db/deploy/realtime/smoke-test.js` — Node assertion script with `expectEvent` + `expectNoEvent`; 2 assertions (RT-02 + isolation); try/finally cleanup
- `/home/alex/projects/prompt-factory-db/deploy/realtime/package.json` — type=module, scripts smoke/smoke-real, pocketbase@^0.27.0
- `/home/alex/projects/prompt-factory-db/deploy/realtime/.env.example` — PB_URL + 4 auth env vars

## Decisions Made

- Passed `refetchPrompts` directly to `onEvent` and `onConnect` (not wrapped in `() => refetchPrompts()`). The reference from `useCollection` is stable; no arrow wrapper needed, and it avoids an extra closure on each render.
- smoke-test.js uses 2 clients (pbAdmin + pbFunc) instead of 3 — no superuser needed since admin creates/deletes seed records and func subscribes with its own token. Simpler setup than the roles smoke script.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Known Stubs

None — ProductionQueue.jsx wiring is complete; smoke-test.js is ready for `smoke-real` execution in plan 06-03.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced beyond what was planned in the threat model (T-06-05, T-06-06, T-06-07, T-06-08, T-06-SC).

## Next Phase Readiness

- Plan 06-03 (prod verification): run `node smoke-test.js` against prod PB with real credentials, then DevTools RT-03 criterion (1 SSE/tab after nav churn)
- Integration point: `cd deploy/realtime && npm install && PB_ADMIN_EMAIL=... PB_FUNC_EMAIL=... node smoke-test.js`
- No blockers

---
*Phase: 06-realtime-on-productionqueue*
*Completed: 2026-06-02*
