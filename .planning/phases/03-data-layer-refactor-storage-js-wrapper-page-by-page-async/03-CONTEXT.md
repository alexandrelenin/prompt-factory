# Phase 3: Data Layer Refactor (storage.js Wrapper + Page-by-Page Async) - Context

**Gathered:** 2026-05-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Rewrite `src/lib/storage.js` (in the sibling repo `/home/alex/projects/prompt-factory/`) as an async wrapper over the PocketBase JS SDK while keeping the public function names (`getCollection`, `getById`, `addItem`, `updateItem`, `deleteItem`) so the ~13 consuming pages need the smallest possible diff per call site. `setCollection` is dropped from the public API and former callers are refactored. Every page that consumes storage gains explicit loading / error / empty UI states (per the four mandatory components in `03-UI-SPEC.md`). `ProductionQueue.jsx` is the canary — the pattern is proven there first, then applied mechanically across the rest. A global `ErrorBoundary` wraps the routed Outlet, and in-flight reads use `AbortController` for clean unmount.

**Out of scope:** realtime subscriptions (Phase 6), per-role API rules and UI hiding (Phase 5), the one-shot localStorage → PB migration script (Phase 4), backup ops (Phase 7). Phase 3 swaps the data source and shape; it does not migrate data, change permissions, or open WebSockets.

</domain>

<decisions>
## Implementation Decisions

### Area 1: Fetch pattern (HOW pages consume storage)

- **D-01:** New custom hook `useCollection(name, {filter?, sort?, deps?} = {})` in `src/lib/useCollection.js` returns `{data, loading, error, refetch}`. Internally: one `useEffect` that calls `pb.collection(name).getFullList({filter, sort, signal})`, owns an `AbortController` per effect run, sets cancelled flag in cleanup, and is StrictMode-safe (effect runs twice in dev → second run aborts the first). Pages call the hook and render one of `<LoadingState />` / `<ErrorState onRetry={refetch} />` / `<EmptyState />` / actual content based on `{loading, error, data}` — they MUST NOT roll their own loading/error markup (UI-SPEC contract).

- **D-02:** Pages with multiple collections (ProductionQueue, Dashboard, BulkGenerator, PromptGenerator) make **N independent `useCollection` calls**, not a batched `useCollections({...})`. Rationale: each collection has its own loading life. Primary collection (the one the page is "about" — `generated_prompts` for ProductionQueue) drives the page-level `<LoadingState>`; auxiliary collections used only for display labels (personas/pages/scenarios) load in background and the page can render the primary list as soon as it arrives. Cleaner mental model than all-or-nothing.

- **D-03:** Refetch policy is **on-mount + manual `refetch()` only**. No window-focus refetch, no polling. Mutations through `storage.js` (addItem/updateItem/deleteItem) must call the relevant `refetch()` from the caller after success. Phase 6 (realtime) adds live updates for ProductionQueue specifically — until then, multi-device freshness happens only on navigation/refresh. This is acceptable for a 2-5-user operation.

- **D-04:** Mutations stay **routed through `storage.js` wrappers**, not direct `pb.collection().create()` in pages. Preserves the public API contract (DATA-01), keeps a single seam for the client-side owner injection (DATA-02 — see D-05 below) and for future cross-cutting concerns (error mapping, retries). Wrappers become async and return Promises; pages just add `await`.

### Area 2: Pagination strategy

- **D-05:** **`getFullList()` everywhere in v1.** Current data sizes: scenarios = 160 (largest), generated_prompts ≈ 10 today, all other collections < 30. `getFullList` defaults to batchSize 500 (single network request for any collection ≤ 500 rows). generated_prompts grows ≈ 1/day — at ~1000/day-equivalent it would be ~3 years before we approach the threshold.

- **D-06:** Sort + filter stay **client-side via existing `useMemo` blocks** in pages. ProductionQueue already does this and the existing logic is correct. With `getFullList` all rows are in memory, so client-side filtering is essentially free. `useCollection` does accept optional `{filter, sort}` for the rare case where a page wants to scope at fetch time (e.g., generated_prompts filtered by owner = current user — though this also happens automatically via Phase 5 API rules).

- **D-07:** Growth guard is a **comment + dev-mode `console.warn`**, not a runtime throw. `storage.js` `getCollection` logs once per collection if `result.length > 1000` (warn-only, dev only — Alex sees it in DevTools long before users notice). No production blocking. Re-evaluation trigger documented in `storage.js` JSDoc.

### Owner injection (Claude's Discretion — not user-discussed)

- **D-08:** Owner injection is **defense-in-depth** but the user-visible client behavior is **inject in storage.js wrappers**. `addItem('key', payload)` and `updateItem('key', id, patch)` set `payload.owner = pb.authStore.record?.id` before the SDK call **only for collections that have an `owner` field**. The canonical list of "owned" collections (`pages`, `personas`, `scenarios`, `outfits`, `technical_specs`, `speeches`, `generated_prompts`) is a module constant in `storage.js`. Server enforcement (`@request.body.owner = @request.auth.id` create-rule, `@request.body.owner:isset = false` update-rule) is **deferred to Phase 5** — Phase 3 client behavior must already produce server-acceptable payloads so Phase 5 rules slot in without a second pass through the pages.

### ProductionQueue canary contract (Claude's Discretion — not user-discussed)

- **D-09:** The canary in `ProductionQueue.jsx` MUST demonstrate, with all checks passing under React Strict Mode + Chrome DevTools "Slow 3G" throttling + repeated nav churn (back/forward between routes), the following five behaviors before any other page is migrated:
  1. **Async fetch with loading state** — `<LoadingState label="Carregando prompts…" />` visible until `generated_prompts` arrives.
  2. **Recoverable error state** — kill the network mid-fetch (DevTools "Offline"); `<ErrorState onRetry={refetch} />` renders, retry recovers cleanly.
  3. **Parallel auxiliary fetches** — `personas`, `pages`, `scenarios` load via their own `useCollection` calls without blocking the primary list render once it has its data.
  4. **Optimistic mutation** — `advanceStatus(id)` (the existing button handler) updates UI immediately, calls `updateItem('generated_prompts', id, {status: next})`, then `refetch()` on success; on failure, revert local optimistic state and surface inline error (`text-brand-red` per UI-SPEC).
  5. **ErrorBoundary catch** — an intentional `throw new Error('canary')` inside the page's render is caught by the global `ErrorBoundary` (wrapping `<Outlet/>` inside `<Layout/>`) and renders the UI-SPEC fallback, preserving the sidebar.

  These five behaviors get documented inline in `ProductionQueue.jsx` (one short comment block at top of file) and serve as the checklist applied mechanically to the other 12 pages. No other page may ship before the canary checklist is green.

### Claude's Discretion

- Exact file path and internal structure of the new `useCollection` hook, the four state components (`LoadingState`, `ErrorState`, `EmptyState`, `ErrorBoundary`), and any helper utilities (e.g., a small `mapPbError(err)` → human Portuguese message) — Claude picks idiomatic React + Tailwind structure consistent with `src/components/Layout.jsx` and `src/components/RequireAuth.jsx`.
- Order in which the remaining 12 pages are migrated after the canary — Claude's call, but commits stay atomic per page (Alex's "operações pequenas" preference from CLAUDE.md). Suggested order in the planner: list pages first (Personas, Pages, Outfits, TechnicalSpecs, Speeches, Scenarios, GeneratedPrompts), then compute/form pages (Dashboard, PromptGenerator, BulkGenerator, ProductionCalendar).
- Whether `storage.js` retains the legacy helpers `generateId`, `isSeeded`, `markSeeded`. `generateId` is unused by PB (records get auto-IDs); `isSeeded`/`markSeeded` are localStorage-only seeding flags that Phase 4's one-shot migration script obsoletes. Claude removes them if no live callers remain after the refactor; otherwise leaves them with a `// TODO(phase-4): remove after migration` marker.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 3 Design + Spec
- `.planning/phases/03-data-layer-refactor-storage-js-wrapper-page-by-page-async/03-UI-SPEC.md` — Loading / error / empty / ErrorBoundary visual contract + the four mandatory state components. Non-negotiable for any page touched in this phase.
- `.planning/REQUIREMENTS.md` §"Data Layer" — DATA-01 .. DATA-06 (locked requirements).
- `.planning/ROADMAP.md` Phase 3 section — goal, success criteria, dependencies.

### Carried decisions from prior phases
- `.planning/phases/02-frontend-auth/02-CONTEXT.md` — `pb.js` singleton location + `beforeSend` 401 interceptor (D-01..D-04 of Phase 2). `useCollection` consumes the singleton `pb` from `src/lib/pb.js` — DO NOT instantiate a new `PocketBase()`.
- `.planning/phases/01-pocketbase-deploy-schema-first-superuser/01-CONTEXT.md` — Schema decisions D-03 (`scenarios.persona_id`: `cascadeDelete: false`), D-06 (`owner`: `cascadeDelete: false`), D-08 (`scenarios` has no owner — shared seeds). These affect owner-injection (D-08 here): `scenarios` is the one "owned"-list exception.
- `.planning/STATE.md` — Project-level decisions; especially Phase 1's "owned collections" list and the locked-decisions table.

### Project + Source-of-Truth
- `SPEC.md` §5.4 — original storage.js refactor intent (kept for traceability; superseded in detail by this CONTEXT.md).
- `CLAUDE.md` (project root) — operational preferences: "operações pequenas", commits atômicos, validar antes de envio externo, no scope creep.

### Sibling repo (where code lives)
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — current sync localStorage implementation. The target of the rewrite. Read this before authoring the new version.
- `/home/alex/projects/prompt-factory/src/lib/pb.js` — Phase 2 singleton + interceptor.
- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — canary page (4 parallel collections, optimistic mutations, filter/sort logic).
- `/home/alex/projects/prompt-factory/src/components/Layout.jsx` — where the global `ErrorBoundary` will wrap `<Outlet/>`.
- `/home/alex/projects/prompt-factory/src/components/RequireAuth.jsx` — ErrorBoundary sits inside, after, this — auth gate stays outside the boundary so a thrown render doesn't drop the user back to /login.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`pb` singleton** at `src/lib/pb.js` — already imports `PocketBase`, sets `beforeSend` 401 interceptor, exposes `pb.authStore.record?.id` for owner injection. Use as-is.
- **Four UI state components** to be added in this phase (per UI-SPEC) live in `src/components/`: `LoadingState.jsx`, `ErrorState.jsx`, `EmptyState.jsx`, `ErrorBoundary.jsx`. Reuse existing Tailwind tokens (`bg-dark-800`, `brand-primary`, `brand-red`, `text-gray-400/500`) and `lucide-react` icons (`Loader2`, `AlertCircle`, `AlertOctagon`).
- **`useMemo` filter/sort blocks** in ProductionQueue, Dashboard, etc. — keep as-is; they operate on the resolved `data` array from `useCollection`.

### Established Patterns
- React functional components + hooks; no class components — except the new `ErrorBoundary` (React API requirement).
- StrictMode is on (`src/main.jsx`); effects run twice in dev. `useCollection` MUST set a cancelled flag in cleanup AND abort the in-flight request via `AbortController.signal`.
- Tailwind utility-first, dark theme. No CSS-in-JS.
- React Router v6 (`Routes`, `Route`, `Outlet`, `useNavigate`, `useLocation`). `BrowserRouter basename="/prompt-factory"`.
- `useState` + `useEffect` direct; no Redux/Zustand/TanStack Query in v1 (per the technology-stack section of CLAUDE.md — "intentionally nothing else").

### Integration Points
- `App.jsx` → currently `<Route element={<RequireAuth/>}><Route element={<Layout/>}>...routes...`. ErrorBoundary inserts INSIDE `<Layout/>` wrapping `<Outlet/>` so the sidebar persists when a page throws. Auth wrapper stays outside ErrorBoundary.
- `src/lib/storage.js` — full rewrite. Public exports change shape (sync → async); same names; `setCollection` removed.
- All 13 pages under `src/pages/` — touch every one. Order is Claude's discretion (see D-09 + Discretion notes).
- `src/lib/seedData.js`, `src/lib/expandData.js`, `src/lib/promptEngine.js` — also call `getCollection`/`setCollection`. Need triage:
  - `seedData.js` / `expandData.js`: pure localStorage-seeding logic — superseded by Phase 4's one-shot migration. Remove or stub here; Phase 4 owns the data import.
  - `promptEngine.js`: business logic that reads collections to assemble final prompt text. Should consume async storage like any page consumer. Migrate alongside the page that calls it (likely BulkGenerator/PromptGenerator).
- `package.json` — no new runtime deps in this phase (`pocketbase` already added in Phase 2).

</code_context>

<specifics>
## Specific Ideas

- The canary checklist in D-09 doubles as the manual smoke-test script in each PLAN.md. Plan-checker should verify each of the five canary behaviors is present as an `<acceptance_criteria>` line on the canary plan.
- Portuguese error copy is locked by UI-SPEC §Copywriting Contract — never invent new strings. Map PB SDK error codes (401, 403, 404, 5xx, network) to the four canonical messages already specified there.
- `confirm('Deletar esta persona?')` style native confirms stay in v1 (UI-SPEC §Destructive Actions). The async `deleteItem` adds an inline error row on rejection plus a `refetch()` to reconcile.

</specifics>

<deferred>
## Deferred Ideas

- Window-focus refetch / interval polling — replaced by Phase 6 realtime where it matters (ProductionQueue).
- Paginated `getList` for any collection — deferred until generated_prompts crosses ~1000 rows; a console.warn guard (D-07) will surface the trigger.
- Server-side filter/sort via `useCollection({filter, sort})` — pattern is supported but no Phase-3 page uses it; first real consumer will probably be Phase 5 (admin view that fetches `generated_prompts` filtered by other users for admin).
- Optimistic update generalization — beyond ProductionQueue's `advanceStatus`, no other page needs optimism in v1 (forms re-fetch after submit). Lift to a shared utility only when a second page wants it.
- Removing legacy helpers (`generateId`, `isSeeded`, `markSeeded`) is conditional on Phase 4's migration eliminating live callers — formal removal lives in Phase 4 cleanup, not Phase 3.
- A shared `useMutation` hook that wraps storage.js writes + error toast — not needed for v1 (each page handles its own writes). Revisit if pattern repeats across 3+ pages.

</deferred>

---

*Phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async*
*Context gathered: 2026-05-27*
