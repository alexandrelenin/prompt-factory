# Phase 3 — Smoke Gate Log

**Date:** 2026-05-27
**Executor:** claude-sonnet-4-6 (GSD plan 03-07, Task 1)
**Repo (source):** /home/alex/projects/prompt-factory/
**Repo (planning):** /home/alex/projects/prompt-factory-db/

---

## Grep Gates G1–G7

All commands run from `/home/alex/projects/prompt-factory/` (i.e., `cd /home/alex/projects/prompt-factory && ...`).

---

### G1 — Zero `setCollection(` references in `src/`

**Command:**
```
grep -rnE "setCollection\(" src/
```

**Output:**
```
(no output — zero matches)
```

**Exit code:** 1 (grep exits 1 when no matches found)
**Result:** PASS — zero `setCollection` references.

---

### G2 — Zero `seedDatabase|expandDatabase|seedData|expandData` references in `src/`

**Command:**
```
grep -rnE "seedDatabase|expandDatabase|seedData|expandData" src/
```

**Output:**
```
(no output — zero matches)
```

**Exit code:** 1 (grep exits 1 when no matches found)
**Result:** PASS — zero seed/expand module references.

---

### G3 — `new PocketBase` only in `src/lib/pb.js`

**Command:**
```
grep -rn "new PocketBase" src/
```

**Output:**
```
src/lib/pb.js:5:// Single shared client. AUTH-06: never construct `new PocketBase()` outside this module.
src/lib/pb.js:6:const pb = new PocketBase(PB_URL)
```

**Exit code:** 0
**Result:** PASS — only `src/lib/pb.js` constructs `new PocketBase()`.

---

### G4 — Zero sync `getCollection(...).map(` patterns in `src/`

**Command:**
```
grep -rnE "getCollection\([^)]*\)\.map\(" src/
```

**Output:**
```
(no output — zero matches)
```

**Exit code:** 1 (grep exits 1 when no matches found)
**Result:** PASS — no sync-style `getCollection(...).map(` usage.

---

### G5 — Page imports from `../lib/storage` use only allowed exports (no `getCollection`, no `setCollection`)

**Command:**
```
grep -rnE "^import.*from '\.\./lib/storage'" src/pages/
```

**Output:**
```
src/pages/TechnicalSpecs.jsx:2:import { addItem, updateItem, deleteItem } from '../lib/storage'
src/pages/GeneratedPrompts.jsx:2:import { updateItem, deleteItem } from '../lib/storage'
src/pages/BulkGenerator.jsx:2:import { addItem } from '../lib/storage'
src/pages/Scenarios.jsx:2:import { addItem, updateItem, deleteItem } from '../lib/storage'
src/pages/PromptGenerator.jsx:2:import { addItem } from '../lib/storage'
src/pages/Personas.jsx:2:import { addItem, updateItem, deleteItem } from '../lib/storage'
src/pages/Pages.jsx:2:import { addItem, updateItem, deleteItem } from '../lib/storage'
src/pages/Speeches.jsx:2:import { addItem, updateItem, deleteItem } from '../lib/storage'
src/pages/ProductionQueue.jsx:25:import { updateItem } from '../lib/storage'
src/pages/Outfits.jsx:2:import { addItem, updateItem, deleteItem } from '../lib/storage'
```

**Exit code:** 0
**Result:** PASS — 10 pages import from storage; all use only `addItem`, `updateItem`, `deleteItem`. No `getCollection` or `setCollection` imports. The other 2 non-Login pages (Dashboard, ProductionCalendar) do not import from storage at all (they are read-only via `useCollection`).

---

### G6 — All 12 consuming pages import `useCollection`

**Command:**
```
grep -rnE "import.*useCollection.*from '\.\./lib/useCollection'" src/pages/
```

**Output:**
```
src/pages/Dashboard.jsx:2:import { useCollection } from '../lib/useCollection'
src/pages/PromptGenerator.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/Speeches.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/Scenarios.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/ProductionCalendar.jsx:2:import { useCollection } from '../lib/useCollection'
src/pages/TechnicalSpecs.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/Pages.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/Outfits.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/ProductionQueue.jsx:26:import { useCollection } from '../lib/useCollection'
src/pages/BulkGenerator.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/GeneratedPrompts.jsx:3:import { useCollection } from '../lib/useCollection'
src/pages/Personas.jsx:3:import { useCollection } from '../lib/useCollection'
```

**Exit code:** 0
**Match count:** 12 (Login.jsx is excluded per spec — does not use async data layer)
**Result:** PASS — all 12 consuming pages import `useCollection`.

---

### G7 — State component imports per page (≥1 match per page that needs the state)

**Command:**
```
grep -rnE "import.*from '\.\./components/(LoadingState|ErrorState|EmptyState)'" src/pages/
```

**Output:**
```
src/pages/Personas.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/Personas.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Personas.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/TechnicalSpecs.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/TechnicalSpecs.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/TechnicalSpecs.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/Pages.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/Pages.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Pages.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/Speeches.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/Speeches.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Speeches.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/ProductionCalendar.jsx:3:import LoadingState from '../components/LoadingState'
src/pages/ProductionCalendar.jsx:4:import ErrorState from '../components/ErrorState'
src/pages/GeneratedPrompts.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/GeneratedPrompts.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/GeneratedPrompts.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/BulkGenerator.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/BulkGenerator.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Outfits.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/Outfits.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Outfits.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/Dashboard.jsx:3:import LoadingState from '../components/LoadingState'
src/pages/Dashboard.jsx:4:import ErrorState from '../components/ErrorState'
src/pages/PromptGenerator.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/PromptGenerator.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Scenarios.jsx:5:import LoadingState from '../components/LoadingState'
src/pages/Scenarios.jsx:6:import ErrorState from '../components/ErrorState'
src/pages/Scenarios.jsx:7:import EmptyState from '../components/EmptyState'
src/pages/ProductionQueue.jsx:28:import LoadingState from '../components/LoadingState'
src/pages/ProductionQueue.jsx:29:import ErrorState from '../components/ErrorState'
src/pages/ProductionQueue.jsx:30:import EmptyState from '../components/EmptyState'
```

**Exit code:** 0
**Result:** PARTIAL PASS — see note below.

**G7 per-page breakdown:**

| Page | LoadingState | ErrorState | EmptyState | UI-SPEC Empty Required | Status |
|------|:---:|:---:|:---:|:---:|:---:|
| Dashboard | yes | yes | n/a (not imported) | n/a | PASS |
| PromptGenerator | yes | yes | n/a (not imported) | n/a | PASS |
| BulkGenerator | yes | yes | n/a (not imported) | n/a | PASS |
| Pages | yes | yes | yes | required | PASS |
| Personas | yes | yes | yes | required | PASS |
| Scenarios | yes | yes | yes | required | PASS |
| Speeches | yes | yes | yes | required | PASS |
| Outfits | yes | yes | yes | required | PASS |
| TechnicalSpecs | yes | yes | yes | required | PASS |
| GeneratedPrompts | yes | yes | yes | required | PASS |
| ProductionCalendar | yes | yes | **missing** | required | **FLAG** |
| ProductionQueue | yes | yes | yes | required | PASS |

**G7 flag:** `ProductionCalendar.jsx` imports `LoadingState` and `ErrorState` but does NOT import `EmptyState`. Per UI-SPEC §Page-by-Page State Coverage Checklist, `ProductionCalendar.jsx` requires Empty state (calendar with no data should render an empty indicator). This is a documentation flag for Alex to verify during Task 2 smoke walkthrough — the page may handle the empty case via inline JSX rather than the `<EmptyState>` component.

> G7 is informational — it does not block Task 1 or Task 2. G1–G6 are the hard gates; G7 flags are reviewed during the live smoke in Task 2.

---

## Vite Build Output

**Command:**
```
cd /home/alex/projects/prompt-factory && npx vite build
```

**Last 10 lines of output:**
```
vite v6.4.2 building for production...
transforming...
✓ 1607 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.56 kB │ gzip:  0.37 kB
dist/assets/index-dsp8NRJ9.css   24.08 kB │ gzip:  4.75 kB
dist/assets/index-D2ciCthS.js   345.58 kB │ gzip: 95.40 kB
✓ built in 2.40s
```

**Exit code:** 0
**Result:** PASS — build clean, 1607 modules, 345kB JS bundle.

---

## Per-Page Smoke Matrix

> Observed columns are blank — Alex fills these during Task 2 checkpoint walkthrough.
> Instructions: visit each page in Chrome with DevTools open. Use Slow 3G to observe loading states. Go offline to observe error states. For list pages, verify empty state with no records. For CRUD pages, create/edit/delete and verify in PB admin UI.

| Page | Loading observed | Error observed | Empty observed | CRUD verified | Notes |
|------|:---:|:---:|:---:|:---:|-------|
| Dashboard | | | n/a | n/a | Slow 3G → "Carregando dashboard…"; offline → ErrorState |
| ProductionCalendar | | | | n/a | Slow 3G → "Carregando calendário…"; offline → ErrorState; **G7 flag: EmptyState not imported — check if empty calendar renders gracefully** |
| PromptGenerator | | | n/a | | Slow 3G → "Carregando gerador…"; offline → ErrorState; CRUD = submit → new generated_prompts row with owner |
| BulkGenerator | | | n/a | | Slow 3G → "Carregando gerador…"; offline → ErrorState; CRUD = bulk-generate week, verify Salvando… + owner in PB |
| Pages | | | | | Slow 3G → "Carregando páginas…"; offline → ErrorState; empty PB → EmptyState; create + edit + delete |
| Personas | | | | | Slow 3G → "Carregando personas…"; offline → ErrorState; empty → EmptyState; create + edit + delete |
| Scenarios | | | | | Slow 3G → "Carregando cenários…"; offline → ErrorState; empty → EmptyState; create → verify owner is EMPTY (shared catalog) |
| Speeches | | | | | Slow 3G → "Carregando falas…"; offline → ErrorState; empty → EmptyState; single CRUD + AI bulk-add ≥3 |
| Outfits | | | | | Slow 3G → "Carregando outfits…"; offline → ErrorState; empty → EmptyState; create + edit + delete |
| TechnicalSpecs | | | | | Slow 3G → "Carregando especificações…"; offline → ErrorState; empty → EmptyState; create + edit + delete |
| GeneratedPrompts | | | | | Slow 3G → "Carregando prompts gerados…"; offline → ErrorState; empty → EmptyState; edit + delete a prompt |
| ProductionQueue | | | | | Re-confirm D-09 canary: status pill click, markDayPosted; was verified in 03-02 |

---

## Phase-Level Checks (ROADMAP Success Criteria — filled by Alex in Task 2)

| Check | Command / Action | Result |
|-------|-----------------|--------|
| SC1: storage.js exports (async only, no setCollection) | `grep -E "^export" src/lib/storage.js \| grep -v "setCollection"` shows 5 async + 3 legacy exports | |
| SC2: All pages loading/error matrix | All 12 rows in table above | |
| SC3: ProductionQueue D-09 canary — no regression | Status pill + markDayPosted work as in 03-02 | |
| SC4: owner injection verified | Create one record in each owned collection → owner = Alex's user id in PB admin; create Scenario → owner EMPTY | |
| SC5: ErrorBoundary fallback | Add `throw new Error('phase-smoke')` to any page render → sidebar visible + fallback shown; remove before approve | |
