---
phase: 06-realtime-on-productionqueue
plan: 1
subsystem: ui
tags: [pocketbase, react, realtime, sse, websocket, hooks]

requires:
  - phase: 05-roles-api-rule-hardening
    provides: "API rules that filter realtime SSE frames by owner/role — security boundary for realtime events"
  - phase: 02-auth-login-wall
    provides: "pb singleton with autoCancellation(false) and authStore"

provides:
  - "useRealtimeCollection hook in src/lib/realtime.js — canonical leak-proof realtime subscription for PocketBase SDK"

affects:
  - 06-02-productionqueue-wiring
  - any future realtime subscription in prompt-factory

tech-stack:
  added: []
  patterns:
    - "Promise-chain unsubscribe: subPromise.then(unsub => unsub()).catch(() => {}) for fast-unmount safety"
    - "cancelled flag + PB_CONNECT subscription dual-teardown pattern"
    - "Hook is void (no state) — event/connect callbacks delegated to caller"

key-files:
  created:
    - /home/alex/projects/prompt-factory/src/lib/realtime.js
  modified: []

key-decisions:
  - "Hook does NOT maintain data state — caller owns data (useCollection + refetch); hook only wraps lifecycle"
  - "Dep array [name, filter] excludes callbacks intentionally — avoids infinite re-subscribe on each render"
  - "Both unsub Promises (topics '*' and PB_CONNECT) torn down in cleanup — prevents listener accumulation on remount"

patterns-established:
  - "Promise-chain cleanup: store the Promise in a ref, chain .then(unsub => unsub()).catch(() => {}) in cleanup return — safe even when React Strict Mode cleanup fires before the subscribe Promise resolves"
  - "PB_CONNECT subscription must always be cleaned up alongside the data subscription — never clean up one without the other"

requirements-completed:
  - RT-01

duration: 8min
completed: 2026-06-02
---

# Phase 6 Plan 1: Realtime Hook Summary

**Leak-proof useRealtimeCollection hook (RT-01) with cancelled-flag + Promise-chain unsub for both '*' and PB_CONNECT topics, surviving React Strict Mode double-mount and Vite HMR**

## Performance

- **Duration:** 8 min
- **Started:** 2026-06-02T16:00:00Z
- **Completed:** 2026-06-02T16:08:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Created `src/lib/realtime.js` in prompt-factory repo exporting `useRealtimeCollection`
- Hook uses `cancelled` flag + dual Promise-chain teardown (`subPromise` for `'*'` topic, `connectPromise` for `PB_CONNECT`) — pattern derived from `useCollection.js` analog
- Build green (1609 modules, 360.99 kB, 0 errors)
- Atomic commit `436e940` in prompt-factory repo

## Task Commits

1. **Task 1: Criar src/lib/realtime.js com useRealtimeCollection** - `436e940` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/realtime.js` — exports `useRealtimeCollection(name, {filter, onEvent, onConnect})`, void hook, 77 lines

## Decisions Made

- Hook is void (returns nothing) — state ownership stays in `useCollection` + `refetch`. This keeps the hook focused on lifecycle correctness.
- `onEvent` and `onConnect` callbacks intentionally excluded from dep array with `eslint-disable react-hooks/exhaustive-deps` — identical reasoning to `useCollection`'s exclusion of `deps` array handling.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Known Stubs

None — the hook is a pure lifecycle wrapper with no data state to stub.

## Threat Flags

None — file introduces no new network endpoints, auth paths, or trust boundaries beyond what was planned and documented in the threat model (T-06-01..T-06-SC).

## Next Phase Readiness

- `useRealtimeCollection` is ready for consumption in Plan 06-02 (ProductionQueue.jsx wiring)
- Integration point: `import { useRealtimeCollection } from '../lib/realtime'` + `pb.authStore.record?.id` for ownerFilter
- No blockers

---
*Phase: 06-realtime-on-productionqueue*
*Completed: 2026-06-02*
