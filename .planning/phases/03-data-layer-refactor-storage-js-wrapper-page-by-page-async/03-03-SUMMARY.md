---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 03
subsystem: data-layer
tags: [pocketbase, async, useCollection, list-pages, error-states, empty-states]

# Dependency graph
requires:
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 02
    provides: useCollection hook + mapPbError + 4 state components + async storage.js wrapper + canary pattern
provides:
  - Personas.jsx on async useCollection('personas') — full CRUD + state guards
  - TechnicalSpecs.jsx on async useCollection('technical_specs') — full CRUD + state guards
  - Pages.jsx on async useCollection('pages') + auxiliary useCollection('personas') — full CRUD + state guards + non-fatal dropdown
  - Outfits.jsx on async useCollection('outfits') + auxiliary useCollection('personas') — full CRUD + state guards + non-fatal dropdown
affects: [03-04, 03-05, 03-06]

# Tech tracking
tech-stack:
  added: []  # zero new npm deps
  patterns:
    - "Single-collection page shape: useCollection(primary) → 3 state guards → handlers → inlineError display → render — identical to canary"
    - "Dual-collection page shape: useCollection(primary) + useCollection(auxiliary) — primary drives loading/error guards; auxiliary degrades gracefully via (personas ?? []).map(...) fallback"
    - "inlineError placed directly below the header section, above the list grid — rule: first visible element in the content area"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Personas.jsx
    - /home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx
    - /home/alex/projects/prompt-factory/src/pages/Pages.jsx
    - /home/alex/projects/prompt-factory/src/pages/Outfits.jsx

key-decisions:
  - "TechnicalSpecs empty-state body uses 'Nova Spec' (the page's verbatim button label), not 'Nova Especificação' from the plan's interface table — per plan instruction: CTA button label inside the body must match the page's existing button label verbatim"
  - "Outfits empty-state body uses 'Nova Roupa' (the page's verbatim button label), not 'Novo Outfit' from the plan's interface table — same verbatim-matching rule"
  - "Auxiliary persona dropdown uses (personas ?? []).map(...) fallback in both Pages and Outfits — auxiliary load failure renders empty select, not a blocked page"

# Metrics
duration: 8m
completed: 2026-05-27
---

# Phase 3 Plan 03: Personas, Pages, Outfits, TechnicalSpecs Async Refactor Summary

**Mechanical application of the canary pattern (plan 03-02) to four list+modal pages: Personas, TechnicalSpecs, Pages, Outfits. Each page now reads via `useCollection`, guards with LoadingState/ErrorState/EmptyState, and writes via async `addItem`/`updateItem`/`deleteItem` with `refetch()` on success.**

## Performance

- **Duration:** ~8 min
- **Tasks executed:** 2 of 2 (all complete)
- **Files modified:** 4 in `/home/alex/projects/prompt-factory/`
- **Files created:** 0
- **Commits:** 4 atomic (one per page)

## Accomplishments

### Task 1 — Personas.jsx + TechnicalSpecs.jsx (single-collection pages)

**Personas.jsx** (commit `bfe309b`):
- Replaced `useState([]) + useEffect(() => setPersonas(getCollection('personas')))` with `useCollection('personas')`.
- State guards (loading/error/empty) placed after hook call, before handlers.
- `save()` → async; `handleDelete()` → async. Drop `generateId()`. `inlineError` state added.
- Modal markup, form fields, CSS classes, button copy: preserved verbatim.

**TechnicalSpecs.jsx** (commit `847d2fc`):
- Same recipe on `useCollection('technical_specs')`.
- Loading label: `"Carregando especificações…"`.
- Empty-state body uses verbatim button label `"Nova Spec"`.

### Task 2 — Pages.jsx + Outfits.jsx (dual-collection pages)

**Pages.jsx** (commit `6c81eb2`):
- Primary: `useCollection('pages')` drives loading/error/empty guards.
- Auxiliary: `useCollection('personas')` — non-fatal; dropdown uses `(personas ?? []).map(...)`.
- `save()` / `handleDelete()` async. `inlineError` display above the grid.
- Persona `<select>` markup preserved verbatim (option rendering loop, className).

**Outfits.jsx** (commit `4841b45`):
- Identical dual-collection shape to Pages.jsx on `outfits` + `personas`.
- Empty-state body uses verbatim button label `"Nova Roupa"`.
- Persona display in card (`{persona && <p>...`)  preserved verbatim.

## Task Commits

In `/home/alex/projects/prompt-factory/`:

1. **Task 1 — Personas.jsx** — `bfe309b` (feat)
2. **Task 1 — TechnicalSpecs.jsx** — `847d2fc` (feat)
3. **Task 2 — Pages.jsx** — `6c81eb2` (feat)
4. **Task 2 — Outfits.jsx** — `4841b45` (feat)

## Deviations from Plan

### Auto-applied label differences (not deviations — plan instructs verbatim match)

The plan's `<interfaces>` table listed:

- TechnicalSpecs empty-state body: `"Nova Especificação"` → actual button: `"Nova Spec"` → used `"Nova Spec"` per verbatim rule.
- Outfits empty-state heading: `"Nenhum outfit ainda"` → body CTA: plan says `"Novo Outfit"` → actual button: `"Nova Roupa"` → used `"Nova Roupa"` per verbatim rule.

These are correct applications of the verbatim-CTA rule, not deviations. No plan intent was violated.

No Rule 1/2/3/4 deviations. Plan executed exactly as specified.

## Verification Results

All acceptance gates from the plan body:

- `grep -rnE "getCollection\(|setCollection\(" src/pages/{Personas,Pages,Outfits,TechnicalSpecs}.jsx` — zero matches. PASS.
- `grep -cE "useCollection\(" src/pages/Personas.jsx` → 1. PASS.
- `grep -cE "useCollection\(" src/pages/TechnicalSpecs.jsx` → 1. PASS.
- `grep -cE "useCollection\(" src/pages/Pages.jsx` → 2. PASS.
- `grep -cE "useCollection\(" src/pages/Outfits.jsx` → 2. PASS.
- `grep -E "useCollection\('personas'\)" src/pages/Pages.jsx` — present. PASS.
- `grep -E "useCollection\('personas'\)" src/pages/Outfits.jsx` — present. PASS.
- All four files: `<LoadingState`, `<ErrorState`, `<EmptyState` — present. PASS.
- All four files: `await addItem`, `await updateItem`, `await deleteItem` — present. PASS.
- All four files: `confirm(` — present. PASS.
- `npx vite build` — exit 0, 342kB bundle, 1607 modules transformed. PASS.

## Known Stubs

None. All four pages are fully wired to the live PocketBase via the async storage wrapper.

## Threat Flags

None. No new network endpoints, auth paths, or schema changes introduced. These are pure frontend refactors consuming the existing storage wrapper from plan 03-02.

## Self-Check: PASSED

Files verified:
- `/home/alex/projects/prompt-factory/src/pages/Personas.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/Pages.jsx` — MODIFIED
- `/home/alex/projects/prompt-factory/src/pages/Outfits.jsx` — MODIFIED

Commits verified in `git log`:
- `bfe309b` — FOUND
- `847d2fc` — FOUND
- `6c81eb2` — FOUND
- `4841b45` — FOUND

Build: `npx vite build` exit 0 — CONFIRMED.

---
*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Plan: 03*
*Completed: 2026-05-27*
