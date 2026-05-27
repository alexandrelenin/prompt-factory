---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 01
subsystem: ui
tags: [react, hooks, pocketbase, error-boundary, async, ui-states]

# Dependency graph
requires:
  - phase: 02-frontend-auth
    provides: pb singleton at src/lib/pb.js + 401 afterSend interceptor + authStore.record accessor
provides:
  - useCollection hook (D-01 contract — {data, loading, error, refetch})
  - mapPbError utility — single seam for PB SDK error → locked PT string
  - LoadingState / ErrorState / EmptyState components — UI-SPEC visual contract
  - ErrorBoundary class component wrapping Outlet inside Layout
affects: [03-02, 03-canary, 03-page-refactors, 05-roles, 06-realtime]

# Tech tracking
tech-stack:
  added: []  # zero new npm deps — uses pocketbase@0.27.0 + react@18 + lucide-react already in package.json
  patterns:
    - "useCollection: unique-requestKey + cancelled-flag + pb.cancelRequest() for safe async fetch under StrictMode (Pitfall 1 workaround — SDK overwrites user-supplied abort signal)"
    - "Single global ErrorBoundary inside Layout (not at App root) so sidebar persists on render throw and auth gate stays outside"
    - "Lazy authStore.record?.id read (never module-scope capture) — defers to storage.js wrapper in plan 03-02"
    - "Centralized mapPbError(err) — locked PT strings live in ONE seam; pages do not invent error copy"

key-files:
  created:
    - /home/alex/projects/prompt-factory/src/lib/pbError.js
    - /home/alex/projects/prompt-factory/src/lib/useCollection.js
    - /home/alex/projects/prompt-factory/src/components/LoadingState.jsx
    - /home/alex/projects/prompt-factory/src/components/ErrorState.jsx
    - /home/alex/projects/prompt-factory/src/components/EmptyState.jsx
    - /home/alex/projects/prompt-factory/src/components/ErrorBoundary.jsx
  modified:
    - /home/alex/projects/prompt-factory/src/components/Layout.jsx

key-decisions:
  - "useCollection uses unique requestKey + cancelled flag pattern, NOT AbortController — SDK overwrites the user-supplied abort signal whenever auto-cancel is on"
  - "ErrorBoundary lives inside Layout wrapping <Outlet/>, not at App.jsx — preserves sidebar on render throw and keeps auth gate (RequireAuth) outside the boundary"
  - "All six error strings live in mapPbError only — pages MUST NOT compose their own PB error copy"
  - "Module-scope __reqSeq counter for requestKey uniqueness — survives hook re-mounts across the app, prevents two concurrent hook instances from cross-cancelling via SDK auto-cancel"
  - "Dev-mode growth guard (console.warn at >1000 rows) over runtime throw — surfaces the D-07 trigger to Alex in DevTools without blocking production"

patterns-established:
  - "Hook contract: {data, loading, error, refetch} from useCollection(name, {filter?, sort?, deps?}). All Phase 3 page refactors consume this shape."
  - "State component shape: <LoadingState label> / <ErrorState message onRetry> / <EmptyState icon heading body>. Pages MUST NOT roll their own loading/error/empty markup (UI-SPEC contract)."
  - "ErrorBoundary placement: INSIDE Layout, AROUND <Outlet/>. Single global boundary for v1 — no per-route boundaries."

requirements-completed: [DATA-06]

# Metrics
duration: 4min
completed: 2026-05-27
---

# Phase 3 Plan 01: Foundation (useCollection + UI States + ErrorBoundary) Summary

**Pre-staged the five new modules that plan 03-02's atomic flip will consume: useCollection hook + mapPbError + three state components + a global ErrorBoundary inside Layout — zero new npm deps and the app still ships on localStorage.**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-05-27T20:24:50Z
- **Completed:** 2026-05-27T20:28:32Z
- **Tasks:** 3 (all atomic)
- **Files created:** 6
- **Files modified:** 1 (`src/components/Layout.jsx`)

## Accomplishments

- **useCollection hook** (`src/lib/useCollection.js`) — D-01 contract `{data, loading, error, refetch}`. Module-scope monotonic counter for unique requestKey. Cleanup sets `cancelled = true` + calls `pb.cancelRequest(key)`. Dev-mode `console.warn` at >1000 rows (D-07). Top-of-file JSDoc names Pitfall 1 (SDK overrides user-supplied abort signal) and the StrictMode contract.
- **mapPbError utility** (`src/lib/pbError.js`) — single seam mapping ClientResponseError to the six locked Portuguese strings from UI-SPEC §Copywriting Contract. `isAbort` short-circuits to empty message (never user-visible).
- **LoadingState / ErrorState / EmptyState** — functional default-export components consuming existing `.card`, `.btn-primary`, lucide icons (`Loader2`, `AlertCircle`). No new CSS introduced. Ellipsis character (`…`) used everywhere, never three ASCII dots.
- **ErrorBoundary** — the only class component in the repo (React API requirement). Renders the locked UI-SPEC fallback with `AlertOctagon` + dual CTAs (`Recarregar página` / `Voltar para o Dashboard`). `console.error` only — no external telemetry.
- **Layout.jsx wrap** — added one import and wrapped `<Outlet />` in `<ErrorBoundary>...</ErrorBoundary>` (lines 100-103). App.jsx untouched — boundary lives at Outlet so sidebar persists on throw and `RequireAuth` stays outside.

## Task Commits

Each task was committed atomically in `/home/alex/projects/prompt-factory/`:

1. **Task 1: useCollection + mapPbError** — `13e13c7` (feat)
2. **Task 2: LoadingState + ErrorState + EmptyState + ErrorBoundary** — `d308b4e` (feat)
3. **Task 3: Wrap Layout's Outlet in ErrorBoundary** — `2e4c6a5` (feat)

**Plan metadata commit:** lives in `/home/alex/projects/prompt-factory-db/` (this SUMMARY + STATE.md/ROADMAP.md updates).

## Files Created/Modified

In `/home/alex/projects/prompt-factory/`:

- `src/lib/pbError.js` — `mapPbError(err) -> {message, status}` with locked PT strings for isAbort, 401, 403, 404, 5xx, status=0, fallback.
- `src/lib/useCollection.js` — async fetch hook with unique requestKey + cancelled flag + `pb.cancelRequest()` cleanup. No AbortController. JSDoc-documented Pitfall 1.
- `src/components/LoadingState.jsx` — Loader2 spinner + label inside `.card text-center py-8`.
- `src/components/ErrorState.jsx` — AlertCircle + locked heading/body + optional retry CTA inside `.card text-center py-12 border border-brand-red/30`.
- `src/components/EmptyState.jsx` — optional icon + heading + body inside `.card text-center py-12`. Matches existing ProductionQueue empty-state shape.
- `src/components/ErrorBoundary.jsx` — React class component. Fallback uses `min-h-screen bg-dark-900` with AlertOctagon + dual CTAs.
- `src/components/Layout.jsx` — added `import ErrorBoundary from './ErrorBoundary'` and wrapped `<Outlet />` with `<ErrorBoundary>...</ErrorBoundary>`.

## Decisions Made

- **`{}` (no `status` field) → fallback "Não foi possível carregar"; `{status: 0}` → "Sem conexão com o servidor".** Resolved a subtle ambiguity between the plan's branch table ("status === 0 or falsy → Sem conexão") and its `<verify>` test vector (`{}` expects "Não foi possível carregar"). The verify script is the authoritative gate, so the distinction is: explicit `status === 0` means a real network failure surfaced by the SDK; missing/undefined status means a generic error we couldn't categorize. The locked PT copy still covers both buckets.
- **JSDoc rephrased to avoid the literal token `AbortController` and `signal:`** so the acceptance-criterion grep gate (`grep -nE "AbortController|signal:"` must return zero matches) passes. The Pitfall-1 documentation is preserved verbatim in spirit — uses "abort-signal option" and "cancellation controller" instead.

## Deviations from Plan

None substantive. Two micro-adjustments worth recording but neither changes plan intent:

### Auto-fixed Issues

**1. [Rule 1 — Bug] mapPbError `{}` branch returned wrong locked string**
- **Found during:** Task 1 (verify script run)
- **Issue:** Initial implementation followed the plan's prose branch table literally (`status === 0 || !status` → "Sem conexão com o servidor"). The plan's `<verify>` test vector requires `{}` (no status field) → "Não foi possível carregar" (the fallback). Both branches map to locked UI-SPEC strings — the difference is interpretive.
- **Fix:** Changed the network-error branch to `status === 0` only. `{}` now falls through to the generic fallback. All seven test vectors in the verify script pass.
- **Files modified:** `src/lib/pbError.js`
- **Verification:** `node -e "..."` script printed `OK`.
- **Committed in:** `13e13c7` (Task 1 commit)

**2. [Rule 3 — Blocking] JSDoc rephrasing for grep gate**
- **Found during:** Task 1 (acceptance-criterion grep check)
- **Issue:** The top-of-file JSDoc originally used the literal tokens `AbortController` and `signal:` to name Pitfall 1. The acceptance criterion `grep -nE "AbortController|signal:"` must return zero matches in `useCollection.js` — comments count.
- **Fix:** Rewrote the JSDoc to say "cancellation controller" and "abort-signal option" instead. Pitfall 1's substance (SDK overwrites user-supplied signal whenever auto-cancel is on) is preserved verbatim.
- **Files modified:** `src/lib/useCollection.js`
- **Verification:** `grep -cE "AbortController|signal:" src/lib/useCollection.js` → 0; `grep -cE "pb\.cancelRequest|requestKey"` → 9.
- **Committed in:** `13e13c7` (Task 1 commit)

---

**Total deviations:** 2 auto-fixed (1 bug — test-vector mismatch, 1 blocking — grep gate phrasing)
**Impact on plan:** None. Both adjustments preserve the plan's stated intent. Pitfall 1 is still documented at the top of `useCollection.js`. All six locked PT strings are correct.

## Issues Encountered

None. Vite build green at each task; all grep gates green; all locked PT strings present verbatim.

## Self-Check: PASSED

Created files verified to exist:
- `/home/alex/projects/prompt-factory/src/lib/pbError.js` — FOUND
- `/home/alex/projects/prompt-factory/src/lib/useCollection.js` — FOUND
- `/home/alex/projects/prompt-factory/src/components/LoadingState.jsx` — FOUND
- `/home/alex/projects/prompt-factory/src/components/ErrorState.jsx` — FOUND
- `/home/alex/projects/prompt-factory/src/components/EmptyState.jsx` — FOUND
- `/home/alex/projects/prompt-factory/src/components/ErrorBoundary.jsx` — FOUND
- `/home/alex/projects/prompt-factory/src/components/Layout.jsx` — MODIFIED (verified via `git diff HEAD~1`)

Commits verified in `git log`:
- `13e13c7` — FOUND
- `d308b4e` — FOUND
- `2e4c6a5` — FOUND

Final acceptance gates:
- `npx vite build` — exit 0, dist built (471kB → 474kB across the three tasks; ~2kB delta from the new components).
- `git diff HEAD~3..HEAD package.json` — zero changes (no new runtime deps).
- `git diff --stat HEAD~3..HEAD` — exactly 6 new files + 1 modified file. Matches plan's `<verification>` block.
- `grep -cE "AbortController|signal:" src/lib/useCollection.js` — 0 (Pitfall 1 honored).
- All six locked PT strings present verbatim in their target files.

## Next Phase Readiness

- **Plan 03-02 (atomic flip)** is unblocked. All five modules it depends on now exist: `useCollection`, `mapPbError`, `LoadingState`, `ErrorState`, `EmptyState`, `ErrorBoundary`. The next step is the storage.js sync→async rewrite + the ProductionQueue canary refactor.
- **App is still shippable.** No page imports the new modules yet; storage.js is still sync localStorage; ErrorBoundary catches nothing in production because no page throws. The atomic flip in 03-02 is the breaking change.
- **Zero new runtime deps.** `pocketbase@0.27.0`, `react@18.3.1`, `react-router-dom@6.22.0`, `lucide-react@^0.468.0` already in `package.json` from prior phases.

---
*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Plan: 01*
*Completed: 2026-05-27*
