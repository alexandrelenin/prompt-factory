---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 04
subsystem: data-layer
tags: [pocketbase, async, useCollection, list-pages, bulk-insert, promise-all, error-states, empty-states]

# Dependency graph
requires:
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 02
    provides: useCollection hook + mapPbError + 4 state components + async storage.js wrapper + canary pattern
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 03
    provides: Personas/Pages/Outfits/TechnicalSpecs on async useCollection — template for dual-collection shape
provides:
  - Scenarios.jsx on async useCollection('scenarios') + useCollection('personas') — shared catalog, no owner
  - Speeches.jsx on async useCollection('speeches') + useCollection('personas') — AI bulk-add via Promise.all
  - GeneratedPrompts.jsx on async useCollection('generated_prompts') + useCollection('pages') + useCollection('personas') — edit+delete async, display label lookups
affects: [03-05, 03-06]

# Tech tracking
tech-stack:
  added: []  # zero new npm deps
  patterns:
    - "Promise.all bulk-insert: await Promise.all(items.map(s => addItem(collection, s))) + refetch() — replaces setCollection union for AI bulk-add"
    - "Three-hook page shape: useCollection(primary) drives guards; useCollection(aux1) + useCollection(aux2) provide display labels with optional-chaining fallback (?.find(...)?.field ?? id)"
    - "D-09-03 date normalization: formatDatePb() replaces ' ' with 'T' in PB date strings before passing to new Date()"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Scenarios.jsx
    - /home/alex/projects/prompt-factory/src/pages/Speeches.jsx
    - /home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx

key-decisions:
  - "Speeches AI bulk-add: outer fetch error goes to setAiResult({error}) (pre-existing UX); inner Promise.all failure goes to setInlineError(mapPbError(err).message) + refetch() to reconcile partial successes"
  - "GeneratedPrompts date field: PB stores dates as 'created' (PB-standard field name); code checks both 'created' and 'created_at' for forward compatibility with legacy-shaped records"
  - "formatDatePb() added inline in GeneratedPrompts.jsx (not a shared utility) — consistent with D-09-03 fix scope; future plans may extract if pattern recurs"

# Metrics
duration: 12m
completed: 2026-05-27
---

# Phase 3 Plan 04: Scenarios, Speeches, GeneratedPrompts Async Refactor Summary

**Three structurally distinct list pages migrated to async useCollection: Scenarios (shared catalog without owner), Speeches (AI bulk-add via Promise.all of addItem calls), and GeneratedPrompts (3 hooks with display-label lookups and inline date normalization for D-09-03).**

## Performance

- **Duration:** ~12 min
- **Tasks executed:** 3 of 3 (all complete)
- **Files modified:** 3 in `/home/alex/projects/prompt-factory/`
- **Files created:** 0
- **Commits:** 3 atomic (one per page)

## Accomplishments

### Task 1 — Scenarios.jsx (shared catalog, no owner)

**Scenarios.jsx** (commit `75e7fd0`):
- Replaced `useState([]) + useEffect(() => setScenarios(getCollection('scenarios')))` with `useCollection('scenarios')`.
- Auxiliary `useCollection('personas')` for the dropdown (non-fatal — `(personas ?? []).map(...)`).
- State guards (loading/error/empty) placed after both hook calls.
- `save()` async; `handleDelete()` async. Dropped `generateId()`.
- Comment near save handler: `// scenarios is a shared catalog (Phase 1 D-08) — storage.js wrapper intentionally does NOT inject owner`
- No `owner` property in payload — `storage.js` OWNED set excludes `'scenarios'` per plan 03-02.
- EmptyState: heading `"Nenhum cenário ainda"` / body per interfaces table.
- All modal markup, pagination, category labels preserved verbatim.

### Task 2 — Speeches.jsx (Promise.all AI bulk-add)

**Speeches.jsx** (commit `291e86c`):
- Primary `useCollection('speeches')` drives loading/error/empty guards.
- Auxiliary `useCollection('personas')` — not used for display in this page (dropdown only).
- `save()` and `handleDelete()` follow standard async pattern with inlineError.
- AI bulk-add: `setCollection('speeches', [...existing, ...aiSpeeches])` replaced with `await Promise.all(aiSpeeches.map(s => addItem('speeches', s)))`.
- On Promise.all success: `refetch()` + `setAiResult({ count, cost })`.
- On Promise.all failure: `setInlineError(mapPbError(err).message)` + `refetch()` (reconcile partial successes) + `setAiResult({ error })`.
- TODO comment for rate-limiter fallback (chunked sequential).
- Outer fetch error (network/API) still goes to `setAiResult({ error })` — unchanged UX.
- Dropped `generateId()` from AI speech objects (PB assigns IDs).
- EmptyState: heading `"Nenhuma fala ainda"` / body per interfaces table.

### Task 3 — GeneratedPrompts.jsx (3 hooks, edit+delete, date fix)

**GeneratedPrompts.jsx** (commit `b8deb8a`):
- Three hooks: primary `useCollection('generated_prompts')` drives guards; `useCollection('pages')` and `useCollection('personas')` auxiliary for display labels.
- `updateStatus()` → `await updateItem('generated_prompts', id, patch)` with try/catch + inlineError + refetch.
- `handleDelete()` → `await deleteItem('generated_prompts', id)` with try/catch + inlineError + refetch.
- Display labels: `pages?.find(p => p.id === prompt.page_id)?.page_name ?? prompt.page_id` (optional chaining + fallback).
- D-09-03 fix: `formatDatePb()` normalizes PB's space-separated date strings (`"2026-05-27 00:00:00.000Z"`) to ISO format before passing to `new Date()`. Applied to `created` / `created_at` field.
- EmptyState: heading `"Nenhum prompt gerado ainda"` / body `"Gere prompts no Bulk Generator ou no Prompt Generator."`.
- View modal, export, copy, status select dropdown preserved verbatim.

## Task Commits

In `/home/alex/projects/prompt-factory/`:

1. **Task 1 — Scenarios.jsx** — `75e7fd0` (feat)
2. **Task 2 — Speeches.jsx** — `291e86c` (feat)
3. **Task 3 — GeneratedPrompts.jsx** — `b8deb8a` (feat)

## Deviations from Plan

### Auto-applied (D-09-03 date normalization)

The plan notes D-09-03 in the reference material: PB SDK returns dates as `2026-05-27 00:00:00.000Z` (space-separated). GeneratedPrompts.jsx rendered `prompt.created_at` directly via `new Date(...)` on line 112 of the original file.

**Fix applied (Rule 2 — missing correctness):**
- Added `formatDatePb()` helper inline in GeneratedPrompts.jsx.
- Normalizes PB date strings by replacing space with `T` before `new Date()`.
- Also handles `created` vs `created_at` field name variation (PB uses `created` for its standard field; legacy records may have `created_at`).

This is the same D-09-03 class of fix called out in the reference material, applied as Rule 2 (correctness requirement, not a new feature).

No Rule 1/3/4 deviations. No architectural changes.

## Verification Results

All acceptance gates from the plan body:

- `grep -rnE "setCollection\(" src/pages/Scenarios.jsx src/pages/Speeches.jsx src/pages/GeneratedPrompts.jsx` — zero matches. PASS.
- `grep -cE "useCollection\(" src/pages/Scenarios.jsx` → 2. PASS.
- `grep -cE "useCollection\(" src/pages/Speeches.jsx` → 2. PASS.
- `grep -cE "useCollection\(" src/pages/GeneratedPrompts.jsx` → 3. PASS.
- All three files: `<LoadingState`, `<ErrorState`, `<EmptyState` — present. PASS.
- `grep -nE "Promise\.all" src/pages/Speeches.jsx` → line 83. PASS.
- Promise.all maps over `addItem('speeches', s)` — verified. PASS.
- `await updateItem('generated_prompts', ...)` and `await deleteItem('generated_prompts', ...)` — present. PASS.
- Optional chaining + fallback `?.find(...)?.field ?? id` — present in GeneratedPrompts lines 129-130. PASS.
- `npx vite build` — exit 0, 343kB bundle, 1607 modules transformed. PASS.

## Known Stubs

None. All three pages are fully wired to the live PocketBase via the async storage wrapper.

## Threat Flags

None. No new network endpoints, auth paths, or schema changes introduced. Pure frontend refactors consuming the existing storage wrapper.

## Self-Check: PASSED

Files verified:
- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` — MODIFIED

Commits verified in `git log`:
- `75e7fd0` — FOUND
- `291e86c` — FOUND
- `b8deb8a` — FOUND

Build: `npx vite build` exit 0 — CONFIRMED.

---
*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Plan: 04*
*Completed: 2026-05-27*
