---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 06
subsystem: data-layer
tags: [pocketbase, async, useCollection, form-pages, promise-all, bulk-insert, promptEngine, loading-states]

# Dependency graph
requires:
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 02
    provides: useCollection hook + mapPbError + 4 state components + async storage.js wrapper + canary pattern
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 05
    provides: Dashboard and ProductionCalendar on async useCollection
provides:
  - PromptGenerator.jsx on async useCollection (6 hooks) + await generateRandomPrompt + await addItem('generated_prompts')
  - BulkGenerator.jsx on async useCollection (7 hooks) + Promise.all(addItem('generated_prompts')) bulk write
  - All 13 pages now on async storage — DATA-04 complete
affects: []  # final page-migration plan in phase 03

# Tech tracking
tech-stack:
  added: []  # zero new npm deps
  patterns:
    - "6-hook form page: 6 independent useCollection calls for dropdown collections; allLoading (all six) drives initial loading guard; anyError drives error guard"
    - "Async promptEngine callers: await generateRandomPrompt(pageId) + async checkAlerts via useEffect with cancelled guard"
    - "Promise.all bulk write (generated_prompts): await Promise.all(toSave.map(p => addItem('generated_prompts', p))) in saveAll async handler"
    - "Promise.all bulk write (speeches/AI): await Promise.all(aiSpeeches.map(s => addItem('speeches', s))) in generateBulk"
    - "7th non-blocking hook: useCollection('generated_prompts') for deduplication data inside generateBulk — does not drive loading guard"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx

key-decisions:
  - "PromptGenerator: checkAlerts (async) called via useEffect with cancelled flag, not awaited in render — avoids blocking UI on alert computation"
  - "PromptGenerator: allLoading uses AND across all 6 hooks (only block when ALL are still loading on first paint) — per interfaces spec"
  - "BulkGenerator: 7th useCollection('generated_prompts') added as non-blocking hook for deduplication — avoids async fetch inside generateBulk, removes final getCollection() call"
  - "BulkGenerator: generateId() removed from AI speech objects — PB assigns IDs server-side; speech_code computed from allSpeechesForCode.length"
  - "BulkGenerator: item key in results list changed from item.id (now absent) to composite key pageId+slot+idx — PB IDs are assigned after insert, not before generation"

# Metrics
duration: 18m
completed: 2026-05-27
---

# Phase 3 Plan 06: PromptGenerator and BulkGenerator Async Refactor Summary

**Two heaviest form pages migrated to async useCollection: PromptGenerator (6 hooks, async promptEngine callers, two async save handlers) and BulkGenerator (7 hooks, Promise.all bulk write of ~30-60 generated_prompts records, Promise.all AI speech bulk-add). All 13 pages are now on async PocketBase storage — DATA-04 complete.**

## Performance

- **Duration:** ~18 min
- **Tasks executed:** 2 of 2 (all complete)
- **Files modified:** 2 in `/home/alex/projects/prompt-factory/`
- **Files created:** 0
- **Commits:** 2 atomic (one per page) in prompt-factory

## Accomplishments

### Task 1 — PromptGenerator.jsx (6 collections, 1 write, async promptEngine)

**PromptGenerator.jsx** (commit `ea7482d`):
- Replaced 6 `useMemo(() => getCollection(...))` blocks with 6 independent `useCollection` calls.
- `allLoading` guard: blocks render only when ALL 6 hooks are still loading (`lPages && lPersonas && lScenarios && lSpeeches && lOutfits && lTechSpecs`).
- `anyError` guard: renders `<ErrorState>` with `handleRefetchAll` when any hook has an error.
- `handleSave()` and `handleMarkUsed()` converted to `async` with `setSubmitting + try/catch + finally setSubmitting(false)` and `setError(mapPbError(err).message)`.
- `await addItem('generated_prompts', promptData)` replaces sync `addItem(...)`.
- `generateId()` dropped — PB assigns IDs server-side.
- `handleRandomGenerate()` converted to `async`, `await generateRandomPrompt(selectedPageId)` (now async in promptEngine.js since 03-02).
- `checkAlerts` (async) called via `useEffect` with `cancelled` guard — result applied to state only if not unmounted.
- `Loader2` + `Salvando…` idiom on the Mark as Used button (primary save action).
- Inline error display via `{error && ...}` pattern.

### Task 2 — BulkGenerator.jsx (6 collections, Promise.all bulk write, async promptEngine)

**BulkGenerator.jsx** (commit `74c6a2e`):
- Replaced 6 `useMemo(() => getCollection(...))` blocks with 6 independent `useCollection` calls.
- Added 7th `useCollection('generated_prompts')` (non-blocking — does not drive loading guard) for deduplication data inside `generateBulk`.
- `allLoading` guard and `anyError` guard identical to PromptGenerator pattern.
- AI speech bulk-save at original line 109: `setCollection('speeches', [...existing, ...aiSpeeches])` replaced with `await Promise.all(aiSpeeches.map(s => addItem('speeches', s)))` + `refetchSpeeches()`. TODO (Assumption A2) comment present.
- Generated prompts bulk-save at original line 360: `setCollection('generated_prompts', [...existing, ...toSave])` replaced with `await Promise.all(toSave.map(p => addItem('generated_prompts', p)))`. TODO (Assumption A2) comment present.
- `saveAll()` converted to `async` with `setSubmitting + try/catch + finally` + `setSaveError(mapPbError(err).message)`.
- `generateId()` removed from AI speech objects — `speech_code` computed from `allSpeechesForCode.length`.
- Result item keys in JSX changed from `item.id` (absent before PB insert) to composite `pageId+slot+idx`.
- `Loader2` + `Salvando…` on Salvar Todos button; `Gerando…` on Gerar Todos button during `generateBulk`.
- `saveError` displayed inline in Summary Bar when bulk save fails.

## Task Commits

In `/home/alex/projects/prompt-factory/`:

1. **Task 1 — PromptGenerator.jsx** — `ea7482d` (feat)
2. **Task 2 — BulkGenerator.jsx** — `74c6a2e` (feat)

## Deviations from Plan

### Auto-applied: 7th useCollection hook for generated_prompts deduplication (Rule 2 — correctness)

**Found during:** Task 2

**Issue:** The original `BulkGenerator.jsx` called `getCollection('generated_prompts')` (sync) inside `generateBulk` to fetch existing prompts for deduplication (avoiding speech/scenario reuse across recent days). The async version `await getCollection('generated_prompts')` via the storage wrapper would have left an `import { getCollection }` in the file, failing the plan's acceptance criterion (zero `getCollection` calls).

**Fix:** Added a 7th `useCollection('generated_prompts')` hook at the component top, using its `data` property (as `existingPromptsData ?? []`) inside `generateBulk`. This is a non-blocking hook — it does not drive the loading/error guard. The data is available on the first generate invocation (hook loads in parallel with component mount).

**Files modified:** `src/pages/BulkGenerator.jsx`

**Commit:** `74c6a2e` (included in Task 2 commit)

No Rule 1/3/4 deviations. No architectural changes.

## Phase 03 Completion Status

After this plan, all 13 consuming pages are on async PocketBase storage:

| Wave | Pages | Plan |
|------|-------|------|
| 1 | ProductionQueue (canary), storage.js, useCollection, state components | 03-02 |
| 2a | Personas, Pages, Outfits, TechnicalSpecs | 03-03 |
| 2b | Scenarios, Speeches, GeneratedPrompts | 03-04 |
| 2c | Dashboard, ProductionCalendar | 03-05 |
| 3 | PromptGenerator, BulkGenerator | **03-06 (this plan)** |

`setCollection` — zero matches in all of `src/`. DATA-03 satisfied. DATA-04 satisfied.

## Verification Results

- `grep -E "getCollection\(|setCollection\(|generateId\(" src/pages/PromptGenerator.jsx` — zero matches. PASS.
- `grep -cE "useCollection\(" src/pages/PromptGenerator.jsx` → 6. PASS.
- `<LoadingState>` and `<ErrorState>` in PromptGenerator — present. PASS.
- `await addItem('generated_prompts', ...)` in PromptGenerator — 2 matches (handleSave + handleMarkUsed). PASS.
- `Salvando…` in PromptGenerator — present. PASS.
- `await generateRandomPrompt` in PromptGenerator — present. PASS.
- `grep -E "getCollection\(|setCollection\(|generateId\(" src/pages/BulkGenerator.jsx` — zero matches. PASS.
- `grep -cE "useCollection\(" src/pages/BulkGenerator.jsx` → 7 (≥6). PASS.
- `grep -E "Promise\.all" src/pages/BulkGenerator.jsx` → 2 matches. PASS.
- `addItem('generated_prompts'` inside Promise.all body — present (line 389). PASS.
- TODO (Assumption A2) comment — present on both Promise.all sites. PASS.
- `<LoadingState>` and `<ErrorState>` in BulkGenerator — present. PASS.
- `Salvando…` in BulkGenerator — present. PASS.
- `grep -rn "setCollection\(" src/` — zero matches across entire codebase. PASS.
- `npx vite build` — exit 0, 345kB bundle, 1607 modules. PASS.

## Known Stubs

None. Both pages are fully wired to the live PocketBase via the async storage wrapper.

## Threat Flags

None. No new network endpoints, auth paths, or schema changes introduced. Pure frontend refactors consuming the existing storage wrapper.

## Self-Check: PASSED

Files verified:
- `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — MODIFIED

Commits verified in `git log` (prompt-factory):
- `ea7482d` — FOUND
- `74c6a2e` — FOUND

Build: `npx vite build` exit 0 — CONFIRMED.

---
*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Plan: 06*
*Completed: 2026-05-27*
