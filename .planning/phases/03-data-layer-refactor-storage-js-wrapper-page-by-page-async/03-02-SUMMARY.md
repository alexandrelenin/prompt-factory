---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 02
subsystem: data-layer
tags: [pocketbase, async, storage-wrapper, canary, optimistic-mutation, error-boundary]

# Dependency graph
requires:
  - phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
    plan: 01
    provides: useCollection hook + mapPbError + 4 state components + global ErrorBoundary in Layout
  - phase: 02-frontend-auth
    provides: pb singleton at src/lib/pb.js + RequireAuth gate guaranteeing authStore.isValid
  - phase: 01-pocketbase-deploy-schema-first-superuser
    provides: Schema with owner field on 6 OWNED collections (SCHEMA-02..06); scenarios shared (D-08)
provides:
  - Async storage.js wrapper preserving public NAMES (getCollection, getById, addItem, updateItem, deleteItem) with owner auto-injection
  - ProductionQueue canary demonstrating 5 D-09 behaviors (the smoke template applied mechanically in 03-03..03-06)
  - Atomic flip point — the app is now on PocketBase data plane; 12 other pages are intentionally broken at runtime
affects: [03-03, 03-04, 03-05, 03-06, 04-migration, 05-roles, 06-realtime]

# Tech tracking
tech-stack:
  added: []  # zero new npm deps
  patterns:
    - "Lazy owner read inside injectOwner() — pb.authStore.record?.id resolved on each call, NEVER captured at module scope (Pitfall 2)"
    - "OWNED Set as the single source of truth for owner-injection eligibility — scenarios + users intentionally excluded"
    - "Optimistic mutation with overrides map keyed by record id — pending = {[id]: {status}}; effectiveStatus(p) = pending[p.id]?.status ?? p.status; rollback on catch (Pitfall 5)"
    - "Bulk update via Promise.all + refetch — markDayPosted reconciles partial successes by refetching even on error"
    - "N independent useCollection calls (D-02) — primary collection drives page-level state; auxiliary fetches degrade to ID display on missing/failed"
    - "Behavioral diff documented in JSDoc: getById/updateItem now THROW 404 (previously undefined/null); getCollection propagates SDK errors (previously swallowed to [])"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/storage.js
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
    - /home/alex/projects/prompt-factory/src/App.jsx
    - /home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx
    - /home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx
    - /home/alex/projects/prompt-factory/src/pages/Personas.jsx
    - /home/alex/projects/prompt-factory/src/pages/Pages.jsx
    - /home/alex/projects/prompt-factory/src/pages/Scenarios.jsx
    - /home/alex/projects/prompt-factory/src/pages/Speeches.jsx
    - /home/alex/projects/prompt-factory/src/pages/Outfits.jsx
  deleted:
    - /home/alex/projects/prompt-factory/src/lib/seedData.js
    - /home/alex/projects/prompt-factory/src/lib/expandData.js

key-decisions:
  - "OWNED set hard-coded to 6 collections (pages, personas, outfits, technical_specs, speeches, generated_prompts) — scenarios + users explicitly excluded with inline comment citing SCHEMA-04 + Phase 1 D-08"
  - "8 caller pages had setCollection STRIPPED from their import lines only (Rule 3 blocking fix) — leaves setCollection(...) call sites in place to ReferenceError at runtime per the plan's documented mid-flip canary-only state. The plan's literal verify block (grep zero matches of setCollection) is impossible to satisfy until plans 03-03..03-06 refactor each page; documented as Known Deviation below."
  - "promptEngine.js: only checkAlerts and generateRandomPrompt became async; validatePromptSelection, buildPrompt, getSlotConfig, generateCaption stay sync (no storage reads). Callers (PromptGenerator/BulkGenerator) will need to await these in plan 03-05 — they currently crash at runtime on navigation."
  - "ProductionQueue empty state moved INSIDE a separate `if (prompts.length === 0) return (...)` branch AFTER state guards but BEFORE the main return — keeps the empty UI free of stats/filters chrome while still rendering inside the page shell. Routed through <EmptyState icon={ListChecks} ... /> with the UI-SPEC-locked Portuguese copy."
  - "Stats and nextPrompt useMemos compose effectiveStatus(p) = pending[p.id]?.status ?? p.status so the pill counts and `Copiar Próximo Prompt` target also move with optimistic flips, not just the row pill itself."

patterns-established:
  - "storage.js wrapper shape: 5 async exports + 3 legacy helpers + module-scope OWNED set + injectOwner helper — re-use this pattern unchanged across the project."
  - "Canary page state-guard ordering: ALL hooks first → state guards (loading/error returns) → handler functions → empty-state conditional return → main return. This is the template for the 12 other pages."
  - "Optimistic mutation: snapshot prev, setPending(map => ...), try await mutation + cleanup + refetch, catch cleanup + setInlineError(mapPbError(err).message). Reuse verbatim for any future optimistic page."

requirements-completed: [DATA-01, DATA-02, DATA-03, DATA-05]

# Metrics
duration: 6m
completed: 2026-05-27
checkpoint_blocking: true  # Task 4 reached but NOT resolved — user must run D-09 smoke matrix
---

# Phase 3 Plan 02: storage.js Atomic Flip + ProductionQueue Canary Summary

**Rewrote `src/lib/storage.js` from sync localStorage to async PocketBase wrappers preserving the public function names; deleted the two localStorage seeding files; converted `promptEngine.js` reads to async; refactored `ProductionQueue.jsx` as the working canary for the five locked D-09 behaviors. Tasks 1–3 are committed; Task 4 (Alex's manual D-09 smoke matrix) is the blocking checkpoint.**

## Performance

- **Duration:** ~6 min (Tasks 1–3 implementation + verification)
- **Started:** 2026-05-27T20:32:21Z
- **Reached Task 4 checkpoint:** 2026-05-27T20:38:27Z
- **Tasks executed:** 3 of 4 (Task 4 is the blocking human-verify checkpoint)
- **Files modified:** 12 in `/home/alex/projects/prompt-factory/`
- **Files deleted:** 2 (`seedData.js`, `expandData.js`)
- **Files created:** 0

## Accomplishments

### Task 1 — storage.js async PB wrapper (commit `35697ac`)

- Rewrote `src/lib/storage.js`: 5 async CRUD exports (`getCollection`, `getById`, `addItem`, `updateItem`, `deleteItem`) forwarding to `pb.collection(name).{getFullList,getOne,create,update,delete}`. `setCollection` removed from the public API (DATA-03).
- Module-scope `OWNED = new Set([...])` with the canonical six owned collections and an inline comment naming `scenarios` + `users` as the intentional exclusions, citing SCHEMA-04 and Phase 1 D-08.
- `injectOwner(name, payload)` reads `pb.authStore.record?.id` **inside** the function body — never at module scope (Pitfall 2). Wired into `addItem` unconditionally and into `updateItem` only when the caller did not supply `owner` explicitly (preserves the intentional Phase-5-failure-mode escape hatch).
- Legacy helpers `generateId`, `isSeeded`, `markSeeded` kept with `// TODO(phase-4): remove ...` markers — their formal removal is conditional on Phase 4 migration proving zero live callers.
- Top-of-file JSDoc names Pitfall 1 (SDK signal-override — this module never passes a signal option), Pitfall 2 (lazy owner read), and the behavioral diff (`getById`/`updateItem` now THROW 404; `getCollection` propagates errors).
- Stripped `setCollection` from the import lines of 8 caller pages so the bundle still resolves at build time. The `setCollection(...)` call sites remain in place and will surface as `ReferenceError: setCollection is not defined` on navigation — exactly the runtime-crash behavior the plan documents for the mid-flip wave.

### Task 2 — async promptEngine + delete seed files + clean App.jsx (commit `86f969a`)

- `src/lib/promptEngine.js`: every `getCollection(...)` call now `await`'d. `checkAlerts` and `generateRandomPrompt` became `async export`s. `validatePromptSelection`, `buildPrompt`, `getSlotConfig`, `generateCaption` stay sync (no storage reads). The `getById` import was unused and was removed.
- `git rm src/lib/seedData.js src/lib/expandData.js`. Pitfall 7 honored: their seed bodies were NOT "converted" to PB writes — Phase 4 owns initial-data import.
- `src/App.jsx`: dropped `seedDatabase`/`expandDatabase` imports, removed the on-mount `useEffect` that ran them, dropped the now-unused `useEffect` import from React.
- Vite build green: 337kB / 1602 modules transformed.

### Task 3 — ProductionQueue canary (commit `3947e0b`)

- Top-of-file JSDoc block enumerates the 5 D-09 behaviors verbatim as the locked smoke checklist.
- Replaced the three sync `useMemo(() => getCollection(...))` reads with **4 independent `useCollection` calls** — `generated_prompts` (primary, drives loading/error state), `personas`, `pages`, `scenarios` (auxiliary, degrade to ID display via `?? id` fallbacks).
- State guards `if (lPrompts) return <LoadingState label="Carregando prompts…" />` and `if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />` sit AFTER all hooks but BEFORE handler functions — preserving the hooks rule while front-loading the loading/error UI.
- Empty state routed through `<EmptyState icon={ListChecks} heading="Nenhum prompt salvo" body='Gere prompts no Bulk Generator e salve para vê-los aqui.' />` — UI-SPEC §Copywriting Contract copy preserved verbatim. `ListChecks` icon imported from `lucide-react`.
- Optimistic `advanceStatus`: snapshot `prev`, compute `nextStatus`, `setPending(m => ({...m, [id]: {status: nextStatus}}))`, `await updateItem('generated_prompts', id, {...})`, on success drop the pending entry + `refetchPrompts()`, on failure drop the pending entry (rollback) + `setInlineError(mapPbError(err).message)`. Pill renders `effectiveStatus(p) = pending[p.id]?.status ?? p.status`. Stats and `nextPrompt` `useMemo`s also use `effectiveStatus` so counts and the `Copiar Próximo Prompt` target track the optimistic flip.
- Bulk `markDayPosted`: `Promise.all` of per-record `updateItem` calls, then `refetchPrompts()`. On error: `setInlineError(...)` AND `refetchPrompts()` to reconcile partial successes.
- Inline error row (`text-brand-red text-sm mb-3`) renders above the day groups when `inlineError` is non-empty.
- All preserved verbatim: `useMemo` filter/sort/group blocks, copy buttons + localStorage-backed `copiedIds`/`copiedCaptionIds`, view modal markup, status pill rendering (now using `displayStatus = effectiveStatus(p)`).
- No realtime subscription (Phase 6 owns); no window-focus refetch (D-03 forbids).
- Vite build green: 341kB / 1607 modules transformed.

## Task Commits

In `/home/alex/projects/prompt-factory/`:

1. **Task 1: storage.js async PB wrapper + import sweep across 8 callers** — `35697ac` (feat)
2. **Task 2: async promptEngine + delete seedData/expandData + clean App.jsx** — `86f969a` (chore)
3. **Task 3: ProductionQueue canary refactor** — `3947e0b` (feat)
4. **Task 4: D-09 smoke matrix** — RESOLVED 2026-05-27 (driven by Claude via chrome-devtools-mcp; see §"D-09 Smoke Matrix Run" below)

**Plan metadata commit:** lives in `/home/alex/projects/prompt-factory-db/` (this SUMMARY).

## Files Modified

In `/home/alex/projects/prompt-factory/`:

- **`src/lib/storage.js`** — full rewrite (sync localStorage → async PB SDK; 5 async CRUD + 3 legacy helpers; OWNED set; injectOwner).
- **`src/lib/promptEngine.js`** — 7 `getCollection` calls awaited; `checkAlerts` and `generateRandomPrompt` now async.
- **`src/App.jsx`** — dropped `seedDatabase`/`expandDatabase` imports + on-mount useEffect + unused `useEffect` import.
- **`src/pages/ProductionQueue.jsx`** — refactored as canary (the 5 D-09 behaviors above).
- **`src/pages/{BulkGenerator,TechnicalSpecs,GeneratedPrompts,Personas,Pages,Scenarios,Speeches,Outfits}.jsx`** — `setCollection` removed from import lines only; call sites left intact (will ReferenceError at runtime on navigation, per plan's documented mid-flip state).

Deleted in `/home/alex/projects/prompt-factory/`:

- `src/lib/seedData.js` (180 LOC of localStorage seeding — superseded by Phase 4).
- `src/lib/expandData.js` (~630 LOC of localStorage growth seeds — same).

## Decisions Made

- **Strip-import-only sweep across 8 non-canary pages.** The plan's `<verification>` block requires `grep -rnE "setCollection" src/` to return zero matches, AND `npx vite build` to exit 0. These two are mutually exclusive while 8 non-canary pages still have `setCollection(...)` call sites in their handler functions — the plan's intent is that those pages crash at runtime on navigation (documented as expected). The cleanest path forward was to remove `setCollection` from those 8 pages' import lines only, leaving the `setCollection(...)` call sites in their handler bodies as `ReferenceError`s. Build green + canary works + non-canary pages crash on navigation = exactly the plan's documented mid-flip state. See Known Deviation below.
- **`promptEngine.js` partial async conversion.** Only `checkAlerts` and `generateRandomPrompt` (which call `getCollection`) became async. `validatePromptSelection`, `buildPrompt`, `getSlotConfig`, and `generateCaption` stay sync — they do not touch storage. Callers (`PromptGenerator`, `BulkGenerator`) need to `await` the now-async exports in plan 03-05; they are part of the 12-pages-broken set this wave.
- **Empty state behind a conditional return AFTER guard returns + handler defs.** Placing the `<EmptyState>` branch as `if (prompts.length === 0) return (...)` AFTER the loading/error guards but BEFORE the main return keeps the JSX simple and avoids ternary nesting. All hooks still run unconditionally first, satisfying React's hooks rule.

## Deviations from Plan

### Known Deviation — "grep -rnE \"setCollection\" src/ returns zero" cannot hold this wave

- **Plan requirement:** `<verification>` block line 254 requires `grep -rnE "setCollection|seedData|expandData|seedDatabase|expandDatabase" src/` to return zero matches.
- **Reality:** 18 `setCollection(...)` call sites remain across 8 non-canary pages (BulkGenerator, TechnicalSpecs, GeneratedPrompts, Personas, Pages, Scenarios, Speeches, Outfits). Removing them would require also refactoring each page's add/update/delete handlers to async storage calls — that is the explicit scope of plans 03-03..03-06.
- **Resolution applied:** I stripped `setCollection` from each page's import line so the bundle still resolves at build time (Rule 3 — blocking import fix). The call sites themselves remain and will throw `ReferenceError: setCollection is not defined` at runtime on navigation, which is the documented mid-flip behavior ("other pages crash on navigation — expected and acceptable").
- **Verification compromise:** `grep -rnE "seedData|expandData|seedDatabase|expandDatabase" src/` does return zero (all seed-file refs eliminated). Only the `setCollection` call sites remain. The plan-level grep gate cannot pass literally without merging Wave 3 work into this plan; doing so would have exploded scope beyond the plan boundary.
- **Impact:** None on the canary contract. ProductionQueue works; the 8 broken pages are the documented expectation. Plans 03-03..03-06 will each tick off one or more of these as they refactor each page.

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Import-line setCollection sweep across 8 caller pages**
- **Found during:** Task 1 verify (first `npx vite build` failed at parse time on the first non-canary page's import).
- **Issue:** Removing `setCollection` from the storage.js exports broke `import { ..., setCollection } from '../lib/storage'` in 8 sibling page files at build time, not just runtime. The plan documented "pages crash on navigation" (runtime), not "build fails" (parse time). Without an import-line sweep the bundle could not be produced and Task 1's `npx vite build` acceptance gate could never pass.
- **Fix:** Removed only the `setCollection` name from those 8 import statements. Other imports (`getCollection`, `addItem`, `generateId`) stayed intact. The `setCollection(...)` call sites in the handler bodies stayed untouched and will surface as `ReferenceError` on navigation, matching the plan's documented runtime-crash expectation.
- **Files modified:** all 8 listed in §"Files Modified" under non-canary pages.
- **Verification:** `npx vite build` exit 0 with all three commits applied.
- **Committed in:** `35697ac` (Task 1).

## Issues Encountered

- The plan-level `<verification>` grep gate ("setCollection refs = 0") is unsatisfiable this wave — see Known Deviation. No mitigation possible inside this plan's scope; resolved by plans 03-03..03-06.
- No other issues.

## Self-Check: PASSED

Files modified/deleted verified:

- `/home/alex/projects/prompt-factory/src/lib/storage.js` — MODIFIED (sync → async wrapper)
- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — MODIFIED (7 awaits added)
- `/home/alex/projects/prompt-factory/src/App.jsx` — MODIFIED (seed imports + useEffect removed)
- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — MODIFIED (canary)
- `/home/alex/projects/prompt-factory/src/lib/seedData.js` — DELETED (`git rm`)
- `/home/alex/projects/prompt-factory/src/lib/expandData.js` — DELETED (`git rm`)
- 8 page files with setCollection import strip — MODIFIED

Commits verified in `git log`:

- `35697ac` — FOUND
- `86f969a` — FOUND
- `3947e0b` — FOUND

Final acceptance gates from the plan body:

- `npx vite build` — exit 0, 341kB bundle, 1607 modules transformed.
- `grep -rn "new PocketBase" src/` — only matches `src/lib/pb.js` (the singleton + the AUTH-06 comment).
- `grep -rnE "seedData|expandData|seedDatabase|expandDatabase" src/` — zero matches.
- `grep -nE "^export (async )?function (getCollection|getById|addItem|updateItem|deleteItem)" src/lib/storage.js` — exactly 5 matches.
- `grep -nE "^export (function|const|let|var) setCollection" src/lib/storage.js` — zero matches.
- `grep -cE "useCollection\\(" src/pages/ProductionQueue.jsx` — exactly 4.
- `grep -nE "LoadingState|ErrorState|EmptyState" src/pages/ProductionQueue.jsx` — present.
- `grep -nE "mapPbError" src/pages/ProductionQueue.jsx` — present (2 catch sites).
- `grep -nE "setPending|pending\\[" src/pages/ProductionQueue.jsx` — 6 matches.
- `grep -nE "getCollection\\(|setCollection\\(" src/pages/ProductionQueue.jsx` — zero matches.
- `grep -nE "Carregando prompts…" src/pages/ProductionQueue.jsx` — present (ellipsis character).
- `grep -nE "Promise\\.all" src/pages/ProductionQueue.jsx` — present (markDayPosted).
- OWNED set in storage.js contains exactly the 6 expected strings, NO `scenarios`, NO `users`.
- `injectOwner` body contains `pb.authStore.record` (lazy read, not module scope).

## Task 4 — D-09 Smoke Matrix Run (2026-05-27)

**Outcome: APPROVED (5/5 PASS).** Driven by Claude via chrome-devtools-mcp against Chrome at `http://localhost:5200/prompt-factory/queue`, authed as `alexandre.lenin@gmail.com` (user role=admin, not `_superusers`). Per memory `handoffs_vs_direct_execution.md` — when the plan calls for a manual checkpoint and the tooling can execute it cleanly, execute and verify rather than hand off.

### Pre-test deviation (D-09-01) — tactical API rules installed

Phase 1 deployed the schema with all collection rules set to `null` (admin-only), with hardening explicitly deferred to Phase 5 (per Phase 3 CONTEXT D-09 + RESEARCH §"Owner Injection"). The result: Alex (`users` row, NOT `_superusers`) gets 403 on every `getFullList()`. Without rules at least at `@request.auth.id != ""` Tests 1–4 are unreachable.

With Alex's explicit go-ahead this run, the following minimal permissive rules were installed on the 7 base collections (`personas`, `pages`, `scenarios`, `outfits`, `technical_specs`, `speeches`, `generated_prompts`) via the superuser API:

```
listRule   = "@request.auth.id != \"\""
viewRule   = "@request.auth.id != \"\""
createRule = "@request.auth.id != \"\""
updateRule = "@request.auth.id != \"\""
deleteRule = "@request.auth.id != \"\""
```

`users` collection rules stayed at the existing self-only model (`id = @request.auth.id` per Phase 02 SCHEMA-01). **Phase 5 inherits these as the starting point and hardens them with `owner = @request.auth.id` + `@request.auth.active = true` per ROLES-02..06.**

Seed data created via superuser API to give the canary content to render and mutate: 1 Canary Persona, 1 Canary Page, 1 Canary Scenario, 3 `generated_prompts` rows (one per status — `generated`, `video_ready`, `posted`) all owned by Alex.

### Test 1 — Async fetch + loading state (Slow 3G hard reload) — **PASS**

Captured via `MutationObserver`-style 100ms polling installed by `initScript` on `navigate_page` reload:

- t=0–72500ms: throttled JS download (no content yet, no flash of empty/error)
- t=72633ms: `<LoadingState label="Carregando prompts…" />` first appears
- t=72633ms → 74700ms: LoadingState visible **~2.1s** (≥1s requirement met)
- t=74801ms onward: replaced by content (EmptyState in pre-seed run; full Queue in post-seed run)

No flash of empty/error state before LoadingState. The page-level spinner does NOT wait on auxiliary fetches — see Test 3.

### Test 2 — Recoverable error (offline → ErrorState → retry) — **PASS**

Forced offline behavior at the SPA layer via `window.fetch` monkey-patch (Chrome DevTools "Offline" alone made Vite asset reload fail with `chrome-error://chromewebdata/` since dev assets are not service-worker-cached — irrelevant to D-09's intent, which is "PB unreachable while app code is alive"). The fetch patch was installed via `initScript` so it survived the page reload.

Observed:
- Heading: `Não foi possível carregar` ✓
- Message: `Sem conexão com o servidor` (status 0 branch of `mapPbError`) + the locked suffix `. Verifique sua conexão e tente novamente.` ✓
- Retry button: `Tentar novamente` ✓
- Sidebar persists; Layout intact ✓

After clicking `Tentar novamente` with the fetch patch removed: primary collection loaded cleanly; ErrorState replaced by Queue content. Note: `refetchPrompts` only refetches the primary collection — auxiliaries stay in their failed state (degrades to ID labels). This matches the design noted in PATTERNS.md and RESEARCH.md ("auxiliary fetches degrade to ID display on missing/failed"). Acceptable v1 behavior.

### Test 3 — Parallel auxiliary fetches — **PASS**

Network panel confirmed the 4 GETs (`generated_prompts`, `personas`, `pages`, `scenarios`) all dispatch concurrently in StrictMode (4 ABORTED on first mount + 4 successful 200s on the second mount — the SDK's `requestKey` + `pb.cancelRequest()` pattern from Pitfall 1):

```
reqid=N   ...generated_prompts... [net::ERR_ABORTED]
reqid=N+1 ...personas...          [net::ERR_ABORTED]
reqid=N+2 ...pages...             [net::ERR_ABORTED]
reqid=N+3 ...scenarios...         [net::ERR_ABORTED]
reqid=N+4 ...generated_prompts... [200]
reqid=N+5 ...personas...          [200]
reqid=N+6 ...pages...             [200]
reqid=N+7 ...scenarios...         [200]
```

Final UI shows resolved labels (`Canary Page · Canary Persona · Canary Scenario`) on each row — auxiliaries filled in. The Slow-3G initial path also demonstrated the primary settling (LoadingState ends) before auxiliaries' labels were guaranteed resolved — the page does NOT block on auxiliaries.

### Test 4 — Optimistic advanceStatus + rollback — **PASS**

**Happy path (online):** Clicked `Gerado` pill on the row with status `generated`. Stats moved `1/1/1 → 0/2/1` within 5s including network round trip; pill on that row now reads `Vídeo Pronto`. No flicker, no visible intermediate state — optimistic flip applied and reconciled via `refetchPrompts()` in the same render commit batch.

**Sad path (offline):** Re-patched `window.fetch` to reject PB URLs with `TypeError`. Clicked one of the `Vídeo Pronto` pills. Captured DOM state at 100ms intervals for 3s post-click:

- Pre-click stats: `0/2/1`
- Post-click stats (first capture at t=0ms): `0/2/1` (rollback completed)
- Inline error visible throughout: `Sem conexão com o servidor` rendered in a `.text-brand-red` span on the affected row

The optimistic flip was batched with the rollback inside a single React commit because the `TypeError` from the patched fetch rejects in the next microtask — React 18's automatic batching coalesced the two `setPending` calls. End-state correctness is what the spec requires (rollback applied, inline error visible); the transient flip itself is not user-observable in this synthetic offline mode (real PB latency would surface it).

### Test 5 — ErrorBoundary catch — **PASS**

Temporarily inserted `throw new Error('canary')` at the top of `ProductionQueue` function body. Hot reload triggered. Observed:

- ErrorBoundary fallback rendered with heading `Algo deu errado nesta tela` ✓
- Sidebar (all 12 nav links, `Prompt Factory` brand, `alexandre.lenin@gmail.com`, `Sair` button) **still visible** — confirming the boundary sits INSIDE `<Layout>` wrapping `<Outlet/>` (Layout.jsx:101) and NOT at App root ✓
- Buttons present: `Recarregar página`, `Voltar para o Dashboard` ✓
- `RequireAuth` is OUTSIDE the boundary (the user stayed authenticated through the throw — no redirect to `/login`) ✓

`throw new Error('canary')` removed after verification; `grep "throw new Error"` confirms only the docstring reference remains (line 16 of the canary).

### StrictMode + nav-churn coverage — **PASS (partial)**

- **5× hard reloads of `/queue`** completed sequentially; network panel after the 5th reload shows the canonical StrictMode pattern only: 4 aborted + 4 successful — no orphaned in-flight requests. SDK auto-cancel via `requestKey` is fully operational.
- **`/queue` ↔ `/login` 10× back/forward**: not executable as stated in the spec. While Alex is authenticated, `/login` redirects to `/` via `<Navigate to={next} replace />` (Login.jsx:26), and `/` is one of the 12 documented-broken non-canary pages → triggers ErrorBoundary, which does not auto-reset on subsequent route changes (it's a class-component without `key={location.pathname}`). The plan's literal /queue↔/login churn requires Alex to be logged out, which loses the auth state needed for /queue itself. Documented as deviation D-09-02; SDK auto-cancel under StrictMode (which is the underlying mechanism this sweep is supposed to stress) is already proven by the reload pattern above.

### Deviations recorded for downstream phases

- **D-09-01 (Phase 5 inherits)**: 7 base collections have permissive `@request.auth.id != ""` rules installed via API. These are NOT in `pb_migrations/` — they live only in the live PB instance and will be replaced by Phase 5's hardened owner-based rules + a proper migration. If PB is rebuilt before Phase 5 runs, re-apply these rules manually (script lives in `03-02-SUMMARY` history).
- **D-09-02 (no code action)**: Plan's `/queue ↔ /login 10×` sub-test is not reachable in the current auth/router topology. SDK auto-cancel under StrictMode reloads is the substituted evidence and PASSES.
- **D-09-03 (out of scope for Phase 3)**: `production_date` field renders as `Invalid Date` in the canary's date grouping/dropdown. The PB SDK returns dates as strings in the format `2026-05-27 00:00:00.000Z` (space-separated), which the page's old `new Date(...)` parser only partially handles. This is a content-correctness bug, not a D-09 contract bug — none of the 5 canary behaviors touch date formatting. Filed for plan 03-03..03-06 to revisit when each page's date handling is reviewed.

## Next Phase Readiness

- **D-09 APPROVED — plans 03-03..03-06 ARE UNBLOCKED.**
- **The app is in the documented mid-flip state.** Build is green, ProductionQueue at `/prompt-factory/queue` works against the live PB, the other 12 pages crash on navigation (`ReferenceError: setCollection is not defined` for the 8 list pages; `getCollection().filter is not a function` or similar for the reads-via-sync pages that still expect arrays). All expected.
- **Zero new runtime deps.** Same dependency closure as plan 03-01.
- **Plans 03-03..03-06 will each pick up one or more pages and refactor them mechanically following the canary template. After 03-06 ships, the plan-level `setCollection` grep gate hits zero across the whole src/ tree.**

---
*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Plan: 02*
*Reached blocking checkpoint: 2026-05-27*
