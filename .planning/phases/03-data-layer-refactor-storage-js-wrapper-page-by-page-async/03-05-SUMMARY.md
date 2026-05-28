---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 05
subsystem: data-layer
tags: [pocketbase, async, useCollection, computed-pages, read-only, useMemo, loading-states, error-states]

# Dependency graph
requires:
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 02
    provides: useCollection hook + mapPbError + 4 state components + async storage.js wrapper + canary pattern
provides:
  - Dashboard.jsx on async useCollection('generated_prompts') + useCollection('pages') — computed stats page
  - ProductionCalendar.jsx on async useCollection('generated_prompts') + useCollection('pages') — read-only calendar grid
affects: [03-06]

# Tech tracking
tech-stack:
  added: []  # zero new npm deps
  patterns:
    - "Dual-hook computed page: two useCollection calls; combined loading guard (lPrompts || lPages); primary error guard only; auxiliary error degrades silently"
    - "useMemo over hook data: stats useMemo dep array [prompts, pages] — was [] with inline getCollection; null-safe via (arr ?? [])"
    - "No EmptyState on dashboard/calendar: per UI-SPEC line 172 both pages always render (show zeros/empty cells when no data)"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Dashboard.jsx
    - /home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx

key-decisions:
  - "ePages on Dashboard degrades silently — byPage section renders empty array; not a fatal error since prompts (primary) loaded fine"
  - "ProductionCalendar hooks placed before all other logic (currentDate still useState at top); state guards fire before year/month/days computation"
  - "Null-safe guards (prompts ?? []) and (pages ?? []) used inside useMemo and helper functions even though LoadingState fires before these; defensive belt-and-suspenders coding"

# Metrics
duration: 8m
completed: 2026-05-27
---

# Phase 3 Plan 05: Dashboard and ProductionCalendar Async Refactor Summary

**Two read-only computed pages migrated to async useCollection: Dashboard (useMemo stats over two hooks, silent auxiliary degradation) and ProductionCalendar (read-only calendar grid with dual-hook loading guard).**

## Performance

- **Duration:** ~8 min
- **Tasks executed:** 2 of 2 (all complete)
- **Files modified:** 2 in `/home/alex/projects/prompt-factory/`
- **Files created:** 0
- **Commits:** 2 atomic (one per page)

## Accomplishments

### Task 1 — Dashboard.jsx (computed stats page)

**Dashboard.jsx** (commit `557f7fc`):
- Replaced `getCollection('generated_prompts')` and `getCollection('pages')` called inline inside the stats `useMemo` with two `useCollection` hooks at component top.
- Combined loading guard: `if (lPrompts || lPages) return <LoadingState label="Carregando dashboard…" />` — both must be ready before any stats compute.
- Primary error guard: `if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />`.
- `ePages` degrades silently — `byPage` section renders empty array if pages failed (non-fatal auxiliary).
- `useMemo` dep array changed from `[]` to `[prompts, pages]`.
- No `<EmptyState>` — Dashboard always renders numeric KPI view per UI-SPEC line 172 (shows zeros when no data).
- All CSS classes, `byPage` aggregation logic, Quick Stats, Slots do Dia section preserved verbatim.

### Task 2 — ProductionCalendar.jsx (read-only calendar grid)

**ProductionCalendar.jsx** (commit `58e57d1`):
- Replaced `pages = useMemo(() => getCollection('pages'), [])` and `prompts = useMemo(() => getCollection('generated_prompts'), [])` with two `useCollection` hooks at component top (after `useState(new Date())`).
- State guards placed before all calendar math/rendering.
- `totalGoal` and cell rendering use `(pages ?? [])` and `(prompts ?? [])` for null-safety.
- All navigation (prevMonth/nextMonth), day grid, progress bars, status badges, legend preserved verbatim.
- No `<EmptyState>` — calendar always renders grid; days without prompts show empty/Clock icon per existing logic.
- D-09-03 not applicable: `production_date` is a date-only string (`2026-05-27`) used for direct string comparison, not passed to `new Date()`.

## Task Commits

In `/home/alex/projects/prompt-factory/`:

1. **Task 1 — Dashboard.jsx** — `557f7fc` (feat)
2. **Task 2 — ProductionCalendar.jsx** — `58e57d1` (feat)

## Deviations from Plan

None — plan executed exactly as written. Both pages follow the dual-hook pattern from PATTERNS.md §18 and §20 verbatim.

## Verification Results

All acceptance gates from the plan body:

**Dashboard.jsx:**
- `grep -E "getCollection\(|setCollection\(" src/pages/Dashboard.jsx` — zero matches. PASS.
- `grep -cE "useCollection\(" src/pages/Dashboard.jsx` → 2. PASS.
- `useCollection('generated_prompts')` present — PASS.
- `useCollection('pages')` present — PASS.
- `<LoadingState` and `<ErrorState` present — PASS.
- No `<EmptyState>` — PASS.
- `useMemo` dep array `[prompts, pages]` — PASS (line 42).

**ProductionCalendar.jsx:**
- `grep -E "getCollection\(|setCollection\(" src/pages/ProductionCalendar.jsx` — zero matches. PASS.
- `grep -cE "useCollection\(" src/pages/ProductionCalendar.jsx` → 2. PASS.
- `useCollection('generated_prompts')` present — PASS.
- `useCollection('pages')` present — PASS.
- `<LoadingState` and `<ErrorState` present — PASS.
- No `<EmptyState>` — PASS.

**Build:**
- `npx vite build` — exit 0, 344kB bundle, 1607 modules transformed. PASS.

## Known Stubs

None. Both pages are fully wired to the live PocketBase via the async storage wrapper.

## Threat Flags

None. No new network endpoints, auth paths, or schema changes introduced. Pure frontend refactors consuming the existing storage wrapper.

## Self-Check: PASSED

Files verified:
- `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx` — MODIFIED

Commits verified in `git log`:
- `557f7fc` — FOUND
- `58e57d1` — FOUND

Build: `npx vite build` exit 0 — CONFIRMED.

---
*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Plan: 05*
*Completed: 2026-05-27*
