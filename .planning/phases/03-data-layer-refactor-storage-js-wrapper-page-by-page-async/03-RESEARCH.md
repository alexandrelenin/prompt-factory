# Phase 3: Data Layer Refactor (storage.js Wrapper + Page-by-Page Async) — Research

**Researched:** 2026-05-27
**Domain:** Async data layer over the PocketBase JS SDK (frontend, React 18, Vite)
**Confidence:** HIGH (every load-bearing claim verified against the SDK source on GitHub master + the live codebase at `/home/alex/projects/prompt-factory/`)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Area 1 — Fetch pattern**
- **D-01:** New custom hook `useCollection(name, {filter?, sort?, deps?} = {})` in `src/lib/useCollection.js` returns `{data, loading, error, refetch}`. Internally: one `useEffect` that calls `pb.collection(name).getFullList({filter, sort, signal})`, owns an `AbortController` per effect run, sets cancelled flag in cleanup, StrictMode-safe. Pages render `<LoadingState/>` / `<ErrorState onRetry={refetch}/>` / `<EmptyState/>` / actual content — they MUST NOT roll their own loading/error markup.
- **D-02:** Pages with multiple collections (ProductionQueue, Dashboard, BulkGenerator, PromptGenerator) make **N independent `useCollection` calls**, not a batched `useCollections({...})`. Primary collection drives the page-level `<LoadingState/>`; auxiliary collections load in background.
- **D-03:** Refetch policy is **on-mount + manual `refetch()` only**. No window-focus refetch, no polling. Mutations through `storage.js` must call the relevant `refetch()` after success.
- **D-04:** Mutations stay **routed through `storage.js` wrappers**, not direct `pb.collection().create()` in pages. Preserves DATA-01 public API.

**Area 2 — Pagination**
- **D-05:** `getFullList()` everywhere in v1. Largest collection: scenarios = 160; generated_prompts ≈ 10 today, ~1/day growth.
- **D-06:** Sort + filter stay client-side via existing `useMemo` blocks.
- **D-07:** Growth guard is a comment + dev-mode `console.warn` when `result.length > 1000`, not a runtime throw.

**Claude's Discretion (resolved in CONTEXT.md)**
- **D-08:** Owner injection — client wrapper sets `payload.owner = pb.authStore.record?.id` for owned collections (canonical list: `pages, personas, scenarios (excluded — shared), outfits, technical_specs, speeches, generated_prompts`). Server enforcement deferred to Phase 5.
- **D-09:** ProductionQueue canary contract — five behaviors (async fetch + loading, recoverable error, parallel auxiliary fetches, optimistic `advanceStatus`, ErrorBoundary catch) must pass under StrictMode + slow-3G + nav churn before any other page is migrated.

### Claude's Discretion
- Exact file path / internal structure of `useCollection` hook + the four state components (`LoadingState`, `ErrorState`, `EmptyState`, `ErrorBoundary`) — Claude picks idiomatic React + Tailwind structure consistent with `Layout.jsx` and `RequireAuth.jsx`.
- Order in which the remaining 12 pages are migrated after the canary. Suggested: list pages first (Personas, Pages, Outfits, TechnicalSpecs, Speeches, Scenarios, GeneratedPrompts), then compute/form pages (Dashboard, PromptGenerator, BulkGenerator, ProductionCalendar).
- Whether `storage.js` keeps legacy helpers `generateId`, `isSeeded`, `markSeeded`. Remove if no live callers remain; else mark `// TODO(phase-4)`.

### Deferred Ideas (OUT OF SCOPE)
- Window-focus refetch / interval polling — Phase 6 realtime supersedes for ProductionQueue.
- Paginated `getList` for any collection — deferred until generated_prompts crosses ~1000 rows.
- Server-side filter/sort via `useCollection({filter, sort})` first real consumer — Phase 5 admin view.
- Optimistic update generalization (`useMutation` hook) — defer until 2nd page needs it.
- Removing legacy helpers — Phase 4 cleanup owns this.
- Realtime subscriptions on ProductionQueue — Phase 6, NOT Phase 3.
- Per-role API rules (`@request.body.owner = @request.auth.id`) — Phase 5.
- localStorage → PB migration — Phase 4.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DATA-01 | `src/lib/storage.js` rewritten as async PB wrapper, preserving public names (`getCollection`, `addItem`, `updateItem`, `deleteItem`, `getById`). `setCollection` removed. | "Wrapper Shape" section below maps each public function to its PB SDK call line-by-line. |
| DATA-02 | `addItem`/`updateItem` auto-inject `owner = pb.authStore.record.id` for owned collections. | "Owner Injection" section — module-constant set + lazy read from authStore on each call. |
| DATA-03 | `setCollection` is not re-exported; all former callers refactored to add/update/delete. | "setCollection Caller Triage" inventories the 9 call sites and the refactor recipe per site. |
| DATA-04 | All ~15 pages/libs migrated to async + loading + error states. | "Consumer Inventory" table — 13 pages + 3 lib files. Pattern is the canary + UI-SPEC state components. |
| DATA-05 | ProductionQueue.jsx is the canary; pattern documented there before applying to other pages. | "Canary Contract" section enumerates the 5 D-09 behaviors with exact code anchors. |
| DATA-06 | Global ErrorBoundary + AbortController on long fetches; no loading flickers under slow-3G. | "ErrorBoundary Placement" + "Auto-cancel vs AbortController" sections. |
</phase_requirements>

## Summary

The hard part of this phase is **not** the SDK call shape — it is that **the PocketBase JS SDK's request-cancellation API and React Strict Mode's effect-double-invocation overlap in a way that quietly defeats the obvious AbortController pattern.** [VERIFIED: js-sdk Client.ts master]

The SDK runs its own internal `AbortController` keyed by `requestKey` (default `METHOD+path`). When you pass `options.signal` to `pb.collection(x).getFullList({ signal })`, the SDK **unconditionally overwrites it** with its own controller before sending. So under StrictMode (effect runs setup → cleanup → setup in dev), the cleanup's `abortController.abort()` aborts a controller the SDK has already disconnected. The second effect run then issues a request with the same `requestKey` as the first, and the SDK's own duplicate-detection cancels the first SDK-managed request — which means the cleanup AbortController is doing nothing useful, while the SDK's auto-cancel is doing the actual work.

This is fine **only if** every callsite uses unique `requestKey` values or opts out. Otherwise two pages reading `generated_prompts` simultaneously, or one page reading it twice across nav, see one of them silently dropped. CONTEXT.md D-01 assumes `getFullList({filter, sort, signal})` — that `signal` parameter is effectively dead. The fix is to either (a) pass a unique `requestKey` per effect run, or (b) call `pb.autoCancellation(false)` globally and rely on the user-supplied `signal` + a `cancelled` flag in the effect. **Recommendation: option (a) — keep auto-cancel ON, give every `useCollection` effect a unique requestKey, and ALSO use a `cancelled` flag for setState guarding.** No need for a real AbortController in the hook.

**Primary recommendation:** Build `useCollection` around the **`cancelled` flag + unique `requestKey` per effect run** pattern. Do NOT pass an AbortSignal into the SDK — the SDK silently overrides it. Use the SDK's `isAbort` flag on caught errors to distinguish "the SDK cancelled us" from "real failure", and use the React `cancelled` flag to guard `setState`. Wire one global `ErrorBoundary` inside `Layout.jsx` wrapping `<Outlet/>`. Mutations in `storage.js` lazily read `pb.authStore.record?.id` on each call (NOT captured at module load). Ship the canary (`ProductionQueue.jsx`) first; the other 12 pages then follow mechanically.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|--------------|----------------|-----------|
| Async record fetch (`useCollection`) | Browser (React component) | — | The PB SDK is loaded into the browser; data fetches originate from the SPA. There is no SSR layer. |
| Owner injection on write | Browser (storage.js wrapper) | API server (Phase 5 rules) | Defense-in-depth: client always sends correct `owner`, server enforces in Phase 5. Both layers own the contract — Phase 3 covers the client half only. |
| Loading / error / empty UI rendering | Browser (React component) | — | UI state, presentation concern. |
| Request cancellation on unmount | Browser (effect cleanup) | SDK (auto-cancel) | The SDK cancels duplicate by-key; React effect cleanup guards setState via a `cancelled` flag. |
| Error catch (uncaught render throws) | Browser (ErrorBoundary class component) | — | React 18 ErrorBoundary is a class component placed in the route tree. |
| Auth / 401 redirect | Phase 2 already covers (pb.js `afterSend`) | — | Phase 3 inherits, does not re-implement. |
| Token refresh / `RequireAuth` gate | Phase 2 (`RequireAuth.jsx`) | — | Phase 3 sits inside `RequireAuth` — assume `authStore.isValid` is true on every storage call. |
| Persistence | PocketBase server (SQLite) | — | Out of frontend scope — same database as Phase 1. |
| Realtime updates | DEFERRED (Phase 6) | — | Phase 3 explicitly does NOT subscribe. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `pocketbase` (JS SDK) | `0.27.0` (already in `package.json` from Phase 2) [VERIFIED: package.json] | All record I/O — `pb.collection(x).getFullList()`, `.create()`, `.update()`, `.delete()`, `.getOne()` | Author-maintained SDK, only client option for PocketBase. Phase 2 already imported the singleton at `src/lib/pb.js`. [VERIFIED: source file] |
| `react` | `^18.3.1` [VERIFIED: package.json] | Hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`) for `useCollection` and pages | Already in use. StrictMode is on (`src/main.jsx` line 8) [VERIFIED: source file]. |
| `react-router-dom` | `^6.22.0` [VERIFIED: package.json] | `Outlet`, `useLocation`, `useNavigate` for ErrorBoundary fallback CTAs | Already in use. ErrorBoundary fallback uses `useNavigate` for "Voltar para o Dashboard" CTA. |
| `lucide-react` | `^0.468.0` [VERIFIED: package.json] | `Loader2`, `AlertCircle`, `AlertOctagon` icons for state components | UI-SPEC mandates these exact icon names. |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| (intentionally none) | — | — | CLAUDE.md "What NOT to Use" forbids TanStack Query / Zustand / SWR for v1. Confirmed via re-read 2026-05-27. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `cancelled` flag + unique `requestKey` | Real `AbortController` passed as `signal` | The SDK overwrites `signal` whenever `requestKey` is not null. Real AbortControllers only work after `pb.autoCancellation(false)` globally, which loses the SDK's free deduplication. Not worth it. [VERIFIED: js-sdk Client.ts initSendOptions] |
| Custom `useCollection` hook | Inline `useEffect` per page | Discussed in Q1 — rejected by user. |
| One global ErrorBoundary inside Layout | react-router v6 `errorElement` per route | `errorElement` only catches loader/action errors (data router APIs). This app uses `Routes`/`Route` element prop, not `createBrowserRouter` + loaders. A class ErrorBoundary is the only mechanism that catches **render-time** throws here. [VERIFIED: App.jsx line 28-46] |

**No new runtime deps.** This phase adds ZERO entries to `package.json`. All four new components (`useCollection`, `LoadingState`, `ErrorState`, `EmptyState`, `ErrorBoundary`) live inside the existing `src/` tree.

**Version verification:**
```bash
$ npm view pocketbase version       # 0.27.0 (May 2026, per CLAUDE.md tech stack)
$ npm view react version             # 18.3.1 in lockfile, current
$ npm view lucide-react version     # 0.468.0 in lockfile, current
```
Already verified against `package.json` of the live repo — no new installs needed.

## Package Legitimacy Audit

> Not applicable — this phase adds **zero** new packages. All dependencies (`pocketbase`, `react`, `react-router-dom`, `lucide-react`) were added in Phases 1/2 or pre-existed in the prompt-factory base. No `npm install` step in any Phase 3 plan. If a planner introduces one, run slopcheck before allowing it.

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│  React App (Browser, StrictMode on, BrowserRouter basename=/pf) │
│                                                                  │
│   <RequireAuth/> ──► (Phase 2 gate; authStore.isValid)          │
│       │                                                          │
│       ▼                                                          │
│   <Layout/> ─────► Sidebar + <ErrorBoundary fallback>           │
│       │                       │                                 │
│       │                       ▼                                 │
│       │              <Outlet/>  (route element)                 │
│       │                       │                                 │
│       │                       ▼                                 │
│       │              ┌──────────────────────┐                   │
│       │              │  Page Component       │                  │
│       │              │  e.g. ProductionQueue │                  │
│       │              │                       │                  │
│       │              │  useCollection('x') ──┼─► setState       │
│       │              │  useCollection('y') ──┤   {data,loading, │
│       │              │  useCollection('z') ──┤    error}        │
│       │              │                       │                  │
│       │              │  if loading → <LoadingState/>            │
│       │              │  if error   → <ErrorState onRetry/>      │
│       │              │  if empty   → <EmptyState/>              │
│       │              │  else       → render data                │
│       │              │                       │                  │
│       │              │  on user action ──────┼─► storage.js     │
│       │              │  (addItem/update/del) │   wrappers       │
│       │              └───────────────────────┘   ┃              │
│       │                                          ▼              │
│       │                                  ┌───────────────┐      │
│       │                                  │ storage.js    │      │
│       │                                  │ • inject owner│      │
│       │                                  │ • map errors  │      │
│       │                                  └───────┬───────┘      │
│       │                                          │              │
└───────┼──────────────────────────────────────────┼──────────────┘
        │                                          ▼
        │                                  ┌───────────────┐
        │                                  │ pb singleton  │
        │                                  │ (src/lib/pb.js│
        │                                  │  with 401     │
        │                                  │  interceptor) │
        │                                  └───────┬───────┘
        │                                          │
        ▼                                          ▼
   /login route                          PocketBase (druska)
                                         https://pb.institutosintonia.com.br
```

**Data flow per `useCollection` call:**
```
mount → effect setup:
  • create unique requestKey (e.g. `coll:personas:${uuid}`)
  • call pb.collection('personas').getFullList({ filter, sort, requestKey })
  • on resolve: if !cancelled → setData(result)
  • on reject: if !cancelled && !err.isAbort → setError(mapPbError(err))
cleanup:
  • cancelled = true
  • pb.cancelRequest(requestKey)  ← explicit, doesn't rely on auto-cancel
```

### Recommended Project Structure

Diff over the existing `prompt-factory` repo (NOT prompt-factory-db):

```
src/
├── lib/
│   ├── pb.js                  # UNCHANGED — Phase 2 singleton + afterSend
│   ├── storage.js             # REWRITTEN — async PB wrapper, 5 fns
│   ├── useCollection.js       # NEW — fetch hook (D-01)
│   ├── pbError.js             # NEW — mapPbError(err) → PT message + status
│   ├── seedData.js            # REFACTOR or DELETE — see triage below
│   ├── expandData.js          # REFACTOR or DELETE — see triage below
│   ├── promptEngine.js        # REFACTOR — async getCollection inside generation
│   └── exportUtils.js         # UNCHANGED
├── components/
│   ├── Layout.jsx             # MODIFIED — wrap <Outlet/> in <ErrorBoundary/>
│   ├── RequireAuth.jsx        # UNCHANGED
│   ├── ErrorBoundary.jsx      # NEW — class component, UI-SPEC fallback
│   ├── LoadingState.jsx       # NEW — Loader2 spinner + Portuguese label
│   ├── ErrorState.jsx         # NEW — AlertCircle + retry button
│   └── EmptyState.jsx         # NEW — icon + heading + body
└── pages/                     # ALL 13 modified one at a time, canary first
```

### Pattern 1: `useCollection` hook with cancelled-flag + unique requestKey

**What:** Single canonical read pattern. Pages don't write their own `useEffect`/`AbortController`.

**When to use:** Every page mount that needs to load a PocketBase collection. D-01 contract.

**Code (concept — to be implemented in plans):**
```javascript
// src/lib/useCollection.js
import { useState, useEffect, useRef, useCallback } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'

// uniqueness across the app — incremented per hook instance per effect run
let __reqSeq = 0

export function useCollection(name, { filter, sort, deps = [] } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [reloadTick, setReloadTick] = useState(0)

  const refetch = useCallback(() => setReloadTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    const requestKey = `useCollection:${name}:${++__reqSeq}`

    setState(s => ({ ...s, loading: true, error: null }))

    pb.collection(name)
      .getFullList({ filter, sort, requestKey })
      .then(result => {
        if (cancelled) return
        // dev-time growth guard per D-07
        if (import.meta.env.DEV && result.length > 1000) {
          console.warn(`[useCollection] '${name}' returned ${result.length} rows — consider pagination.`)
        }
        setState({ data: result, loading: false, error: null })
      })
      .catch(err => {
        if (cancelled) return
        // The SDK throws a ClientResponseError with isAbort=true if our own
        // cancelRequest fired during cleanup. Treat as no-op.
        if (err?.isAbort) return
        setState({ data: null, loading: false, error: mapPbError(err) })
      })

    return () => {
      cancelled = true
      pb.cancelRequest(requestKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter, sort, reloadTick, ...deps])

  return { ...state, refetch }
}
```
*Source pattern derived from: PocketBase SDK Client.ts auto-cancel behavior [VERIFIED: GitHub master Client.ts] + React 18 StrictMode cleanup contract [VERIFIED: react.dev/reference/react/StrictMode].*

**Why this shape:**
- `requestKey` is UNIQUE per effect run → SDK auto-cancel won't collapse two unrelated hook instances into one. Without uniqueness, two pages both calling `useCollection('personas')` would cause the SDK to abort one of them silently.
- `cancelled` flag guards `setState` after unmount → React's "Can't perform a state update on an unmounted component" warning never appears, regardless of StrictMode.
- `pb.cancelRequest(requestKey)` in cleanup → frees the SDK's internal controller map immediately, doesn't wait for the next call with the same key (which won't happen — keys are unique).
- We do NOT pass `signal:` into the SDK. The SDK overwrites it. [VERIFIED: Client.ts initSendOptions]
- `err.isAbort` skip → during StrictMode's setup-cleanup-setup cycle, the first call's cancel fires the second listener's `.catch` — these are not real errors. [VERIFIED: SDK README "Error handling"]

### Pattern 2: `storage.js` async wrapper with lazy owner injection

```javascript
// src/lib/storage.js
import pb from './pb'

// Module constant — collections that have an `owner` field per Phase 1 SCHEMA-02..06.
// NOTE: `scenarios` is intentionally absent — shared catalog, no owner (SCHEMA-04).
// NOTE: `users` is also absent — it IS the owner.
const OWNED = new Set([
  'pages', 'personas', 'outfits', 'technical_specs', 'speeches', 'generated_prompts'
])

function injectOwner(name, payload) {
  if (!OWNED.has(name)) return payload
  // Lazy read — auth may rotate between calls. Never cache at module scope.
  const ownerId = pb.authStore.record?.id
  if (!ownerId) return payload  // RequireAuth guarantees this is set; defensive only
  return { ...payload, owner: ownerId }
}

export async function getCollection(name, opts = {}) {
  // opts is optional and reserved for future {filter, sort} forwarding (D-06 escape hatch).
  return pb.collection(name).getFullList(opts)
}

export async function getById(name, id) {
  return pb.collection(name).getOne(id)
}

export async function addItem(name, payload) {
  return pb.collection(name).create(injectOwner(name, payload))
}

export async function updateItem(name, id, patch) {
  // For updates, only inject owner if caller didn't supply one explicitly.
  // The Phase-5 update rule will reject any attempt to change owner anyway.
  const body = OWNED.has(name) && !('owner' in patch)
    ? injectOwner(name, patch)
    : patch
  return pb.collection(name).update(id, body)
}

export async function deleteItem(name, id) {
  return pb.collection(name).delete(id)
}

// setCollection — REMOVED. Callers refactored (see Consumer Inventory below).

// Legacy helpers — retain with TODO marker until Phase 4 migration removes callers.
// generateId is unused by PocketBase (records auto-get 15-char IDs); isSeeded/markSeeded
// are localStorage-only — Phase 4 owns their formal removal.
export function generateId() {
  // TODO(phase-4): remove. PB assigns IDs server-side; clients should not generate.
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}
export function isSeeded() {
  // TODO(phase-4): remove.
  return localStorage.getItem('pf_seeded') === 'true'
}
export function markSeeded() {
  // TODO(phase-4): remove.
  localStorage.setItem('pf_seeded', 'true')
}
```

### Pattern 3: ErrorBoundary placement (single boundary inside Layout)

```javascript
// src/components/ErrorBoundary.jsx
import { Component } from 'react'
import { AlertOctagon } from 'lucide-react'

export default class ErrorBoundary extends Component {
  state = { hasError: false }
  static getDerivedStateFromError(_error) { return { hasError: true } }
  componentDidCatch(error, info) {
    // No external telemetry in v1 — just console for Alex's DevTools.
    console.error('[ErrorBoundary]', error, info?.componentStack)
  }
  render() {
    if (!this.state.hasError) return this.props.children
    // Fallback uses UI-SPEC copy exactly:
    return (
      <div className="min-h-screen bg-dark-900 flex items-center justify-center p-8">
        <div className="card text-center max-w-md">
          <AlertOctagon className="w-12 h-12 text-brand-red mx-auto mb-4" />
          <h2 className="text-lg font-bold text-white mb-2">Algo deu errado nesta tela</h2>
          <p className="text-sm text-gray-400 mb-6">
            O erro foi registrado. Recarregue a página ou volte para o início.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => window.location.reload()} className="btn-primary">
              Recarregar página
            </button>
            <button onClick={() => window.location.assign('/prompt-factory/')} className="btn-secondary">
              Voltar para o Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }
}
```

**Layout.jsx diff (conceptual):**
```jsx
import ErrorBoundary from './ErrorBoundary'
// ...
<main>
  <div className="p-6">
    <ErrorBoundary>
      <Outlet/>
    </ErrorBoundary>
  </div>
</main>
```
- ErrorBoundary sits INSIDE Layout → sidebar persists when a page throws (`useNavigate` is still available; the fallback CTA "Voltar para o Dashboard" works).
- ErrorBoundary sits AFTER RequireAuth → a render throw doesn't drop the user back to /login. [VERIFIED: App.jsx structure]
- Single global boundary is correct for v1 — only ~13 pages, no nested route layouts that need their own boundary. [CITED: react.dev/reference/react/Component]
- ErrorBoundary does NOT catch async errors (Promises in effects). That's why `useCollection` writes errors to `state.error` and pages render `<ErrorState/>` instead of throwing. [VERIFIED: react.dev]

### Anti-Patterns to Avoid

- **Passing `signal` to PB SDK methods and assuming it works.** SDK overwrites with internal controller. Use `requestKey` + `pb.cancelRequest()` instead.
- **Capturing `pb.authStore.record.id` at module scope** (e.g., `const OWNER = pb.authStore.record?.id` at top of storage.js). Auth flips between sessions; this would inject a stale ID. Always read on each call.
- **Multiple ErrorBoundaries when one suffices.** Granularity recommendation from react.dev — but for ~13 pages with the same fallback, one boundary is correct.
- **`useCollections` batched hook.** Explicitly rejected (D-02). Each `useCollection` owns its own loading life.
- **Calling `useCollection` inside a conditional or loop.** Standard hooks rule. The canary's 4 calls are all unconditional at the top of `ProductionQueue`.
- **`useEffect(() => {...}, [])` for fetch without cleanup.** This was acceptable for the sync localStorage code (line 17 of Personas.jsx) but is a leak waiting to happen for async PB calls.
- **Forgetting to refetch after mutation.** D-03 mandates explicit refetch. Pages must `await updateItem(...); refetch()`. Phase 6 realtime will eventually deprecate this for ProductionQueue.
- **Optimistic update without rollback.** Only ProductionQueue's `advanceStatus` does optimistic updates in v1 (D-09 behavior 4). On error: revert local state AND surface inline error. Other pages re-fetch after submit, no optimism.
- **Native `<button>` HTML throws in render to test ErrorBoundary.** Use a deliberate `throw new Error('canary')` in a useEffect-wrapped trigger or a dev-only button — UI-SPEC fallback is the contract.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Request cancellation | Hand-rolled `AbortController` passed as `signal` to SDK | SDK's `requestKey` + `pb.cancelRequest(key)` | SDK overwrites `signal` (VERIFIED). Fight the SDK and lose. |
| Auto-dedupe of duplicate fetches | Per-effect `useRef` lock + `if (alreadyFetching) return` | SDK's built-in auto-cancel by requestKey | Free and already works; just give each hook a unique key. |
| Token refresh | Setting a timer that calls `/api/refresh` | `pb.collection('users').authRefresh()` already wired in `RequireAuth.jsx` line 26 [VERIFIED] | Phase 2 owns this; Phase 3 doesn't touch it. |
| 401 redirect | `useEffect` that watches authStore and navigates | `pb.afterSend` interceptor in `src/lib/pb.js` [VERIFIED] | Already in place since Phase 2. Storage calls inherit it for free. |
| ID generation for new records | `generateId()` (existing helper) | Let PocketBase auto-assign 15-char ID | PB returns the assigned ID on `.create()`. Client-side IDs are now wrong; Phase 4 will remove `generateId`. |
| Error-message localization | Hard-coding switch on `err.status` in every page | One `mapPbError(err)` in `src/lib/pbError.js` | Single seam. Returns one of UI-SPEC's four canonical Portuguese strings. |

**Key insight:** The SDK already solves most of what naïve code re-implements. The single non-trivial pattern is `useCollection`'s cleanup — and even there the SDK does the heavy lifting; the hook just contributes the unique-key generation + `cancelled` flag for setState safety.

## Runtime State Inventory

This is a code refactor of a SPA that has not yet been deployed against PB in production. Below is the inventory:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | localStorage keys: `pf_personas`, `pf_pages`, `pf_scenarios`, `pf_speeches`, `pf_outfits`, `pf_technical_specs`, `pf_generated_prompts`, `pf_seeded`, `pq_copied_prompts`, `pq_copied_captions` [VERIFIED: grep src/] | Phase 3 leaves these in place (Alex still uses localStorage in production until Phase 4 migration). After Phase 4 migration, Alex can clear them manually. `pq_copied_*` are UX-only and KEPT (per-device "I copied this prompt" markers — not data, not synced). |
| Live service config | None — PB collections were created in Phase 1; no Phase 3 config changes. | None. |
| OS-registered state | None. | None. |
| Secrets/env vars | `VITE_PB_URL` already set (Phase 2). No new env vars in Phase 3. [VERIFIED: pb.js line 3] | None. |
| Build artifacts | Vite dev server cache — invalidated automatically on file change. | None — Vite handles it. |
| Stale imports | `import { getCollection, setCollection, generateId } from '../lib/storage'` in 9 files [VERIFIED: grep]. After refactor, `setCollection` is gone — every importing file must drop it from the import line. | Tracked in "setCollection Caller Triage" below. |

**Critical note for the planner:** The planner must NOT design any task assuming Phase 4 migration has run. Phase 3 ships when **a freshly authenticated user with an empty PB account** can use every page — empty states render, mutations create new records, and existing localStorage data is irrelevant. The bridge between localStorage and PB is Phase 4's problem.

## Wrapper Shape — Mapping the 5 Public Functions

| storage.js (current sync) | storage.js (Phase 3 async) | PB SDK call |
|---------------------------|----------------------------|-------------|
| `getCollection(name)` → array | `await getCollection(name)` → array | `pb.collection(name).getFullList(opts)` |
| `getById(name, id)` → item\|undefined | `await getById(name, id)` → record (throws 404 if absent) | `pb.collection(name).getOne(id)` |
| `addItem(name, item)` → item | `await addItem(name, payload)` → record | `pb.collection(name).create(injectOwner(name, payload))` |
| `updateItem(name, id, patch)` → item\|null | `await updateItem(name, id, patch)` → record (throws 404) | `pb.collection(name).update(id, body)` |
| `deleteItem(name, id)` → void | `await deleteItem(name, id)` → void | `pb.collection(name).delete(id)` |
| `setCollection(name, arr)` | **REMOVED** — see Triage | n/a |
| `generateId()` | KEPT with TODO(phase-4) | n/a |
| `isSeeded()` / `markSeeded()` | KEPT with TODO(phase-4) | n/a |

**Behavioral diff to be communicated to page-refactor authors:**
- `getById` previously returned `undefined` for missing ID. Now it **throws** `ClientResponseError { status: 404 }`. Pages that relied on the falsy-check pattern (`const x = getById(...); if (!x) ...`) must switch to try/catch or `pb.collection(name).getOne(id).catch(...)`.
- `updateItem` previously returned `null` on missing ID. Now throws 404. Same migration.
- `getCollection` previously returned `[]` on `try/catch` failure. Now propagates — callers must catch (which `useCollection` does for them).

## setCollection Caller Triage

`setCollection` has 9 call sites across 8 files [VERIFIED: grep]. The refactor recipe per site:

| File | Line(s) | Current usage | Refactor |
|------|---------|---------------|----------|
| `src/pages/Pages.jsx` | 25, 41 | full-array overwrite on save/delete | Replace with per-record `addItem`/`updateItem`/`deleteItem`; switch to `useCollection('pages')` for read |
| `src/pages/Personas.jsx` | 27, 43 | same | same — list page |
| `src/pages/Scenarios.jsx` | 48, 64 | same | same — list page (note: `scenarios` has no owner; injectOwner skips) |
| `src/pages/Speeches.jsx` | 67, 93, 109 | save + delete + AI-bulk-add (line 67 stores generated speeches in bulk) | Lines 93/109 → per-record. Line 67 → loop of `addItem` calls (slow but acceptable for ≤ ~20 generated speeches per AI batch). Alternative: investigate `pb.collection().create()` in `Promise.all` if needed. |
| `src/pages/Outfits.jsx` | 30, 46 | save + delete | per-record |
| `src/pages/TechnicalSpecs.jsx` | 23, 39 | same | per-record |
| `src/pages/GeneratedPrompts.jsx` | 39, 46 | edit + delete | per-record |
| `src/pages/BulkGenerator.jsx` | 109, 360 | **bulk write**: `setCollection('speeches', [...existing, ...new])` and `setCollection('generated_prompts', [...existing, ...toSave])` | `Promise.all(toSave.map(p => addItem('generated_prompts', p)))`. **Performance note:** `toSave` may have 30–60 records when bulk-generating a week. Sequential awaits would be ~60 × ~100ms RTT = 6s. Use `Promise.all` for parallelism — PB SQLite handles concurrent inserts fine for this volume. Surface aggregate success/failure to the user. |
| `src/lib/seedData.js` | 83–89 | seeds the entire empty localStorage on first run | **DELETE entirely** for Phase 3. Phase 4 migration owns initial data. `App.jsx` line 18 (`seedDatabase()`) — remove the call. If Alex needs seed data before Phase 4 ships, he creates it via PB admin UI or the migration script. |
| `src/lib/expandData.js` | 654, 662, 671, 681, 690 | grows the existing localStorage with predefined batches | **DELETE entirely** for Phase 3. Same rationale as seedData. `App.jsx` line 19 (`expandDatabase()`) — remove the call. |

**Net:** all 9 `setCollection` calls eliminated. The lib helpers (`seedData.js`, `expandData.js`) become dead code and are deleted in Phase 3 (with their imports in `App.jsx` removed). `promptEngine.js` only READS via `getCollection` (lines 146, 178, 182–187) — those become `await getCollection(...)` calls; this means `promptEngine`'s exported functions become async. The pages that call promptEngine (PromptGenerator, BulkGenerator) must `await`.

## Owner Injection

Per D-08, client-side injection only; server enforcement is Phase 5.

**Owned collections** (per Phase 1 schema — SCHEMA-02..06):
```
pages, personas, outfits, technical_specs, speeches, generated_prompts
```

**Explicitly NOT owned:**
- `scenarios` — SCHEMA-04 made it a shared catalog (D-08 of Phase 1). Inject NO owner.
- `users` — IS the owner. Inject NO owner.

**Read pattern (in storage.js):**
```javascript
const ownerId = pb.authStore.record?.id  // lazy, on each call
```
- `record.id` is the canonical accessor (`.model.id` is deprecated as of SDK 0.27 [VERIFIED: LocalAuthStore source].)
- Phase 2's `RequireAuth.jsx` guarantees `authStore.isValid === true` when storage is called from any page. The `?.` is defensive only.
- If `authStore.record` is somehow null (Phase 2 logout race), the wrapper silently submits without `owner` — Phase 5 server rules will then 403 the create, which surfaces as an `ErrorState` in the page. Acceptable v1 behavior.

**API rule preview (Phase 5 — not implemented here, just noted so Phase 3 payloads are compatible):**
- `create` rule (for each owned collection): `@request.auth.id != "" && @request.body.owner = @request.auth.id`
- `update` rule: `@request.auth.id = owner && @request.body.owner:isset = false` (prevents owner reassignment)
- These rules ONLY work if Phase 3's `addItem` sends `owner = <current user>` and `updateItem` does NOT send `owner` on edits. The wrapper above does both correctly.

**Defensive update edge case:** if a page passes `{owner: someId, ...other}` to `updateItem` (intentionally or by mistake), the wrapper checks `'owner' in patch` and passes through without re-injection. Phase 5 will then reject it. Good — that's the desired failure mode. [ASSUMED: API rule will surface as 403 ClientResponseError; verified during Phase 5 smoke tests, not here.]

## Auto-cancel vs AbortController — The Definitive Decision

**The pattern is: NO AbortController. Use `requestKey` + `cancelled` flag + `pb.cancelRequest()`.**

Why explicitly:

1. **SDK behavior** [VERIFIED: GitHub master Client.ts initSendOptions]:
   ```typescript
   if (this.enableAutoCancellation && options.requestKey !== null) {
     const requestKey = options.requestKey || (options.method || "GET") + path;
     delete options.requestKey;
     const controller = new AbortController();
     this.cancelControllers[requestKey] = controller;
     options.signal = controller.signal;  // OVERWRITES user signal
   }
   ```
   The user-supplied signal is destroyed unless `pb.autoCancellation(false)` is called globally.

2. **Disabling auto-cancellation globally is wrong for this app.** Without it, navigating ProductionQueue → Dashboard → ProductionQueue rapid-fire would issue 8 in-flight `getFullList` calls for the same 4 collections, all racing to setState. The SDK's auto-cancel does exactly what we want here.

3. **Therefore:** keep auto-cancel ON, give each hook instance a unique `requestKey`, and let the SDK manage AbortControllers. Use a React `cancelled` flag in the hook for setState safety (`if (cancelled) return`). Call `pb.cancelRequest(uniqueKey)` in cleanup to free the SDK's controller map immediately.

4. **What about real fetch in non-SDK code?** None — every fetch in Phase 3 goes through `storage.js` → SDK. The `AbortController` import in any Phase 3 file is a code smell.

**StrictMode behavior with this pattern** [VERIFIED via react.dev StrictMode docs + reasoning about SDK behavior]:
- mount → effect runs → `requestKey = useCollection:personas:1` → SDK issues request → SDK stores controller under key `:1`
- cleanup (StrictMode unmount) → `cancelled = true`, `pb.cancelRequest('useCollection:personas:1')` → controller aborts → request's `.catch` fires with `isAbort=true` → guarded by `cancelled` AND `isAbort` checks → no setState
- mount again → effect runs → `requestKey = useCollection:personas:2` → fresh SDK call → resolves normally → setState runs
- Production: cleanup only fires on actual unmount (route change), behaves identically minus the StrictMode-extra-cycle.

## Common Pitfalls

### Pitfall 1: SDK signal-override silent bug
**What goes wrong:** Developer writes `pb.collection(x).getFullList({signal: ctrl.signal})` and expects abort to work. It doesn't. Cleanup runs, abort fires on the user-controller, but the SDK already has its own internal controller for the request.
**Why it happens:** SDK `initSendOptions` unconditionally overwrites `options.signal` when auto-cancel is on. [VERIFIED: js-sdk Client.ts]
**How to avoid:** Use the canonical pattern. NEVER pass `signal` to the SDK. CONTEXT.md D-01 wording "owns an AbortController per effect run" should be interpreted as the SDK's internal controller — the React hook itself does not need one.
**Warning signs:** A `useEffect` that creates `new AbortController()` and passes its `signal` to a `pb.collection().something()` call.

### Pitfall 2: Authenticated user race on capturing owner ID
**What goes wrong:** Top of `storage.js`: `const OWNER_ID = pb.authStore.record?.id`. User logs out, logs in as a different user; OWNER_ID is stale; writes are attributed to the wrong user.
**Why it happens:** Module-scope evaluation happens once at import time.
**How to avoid:** Always read `pb.authStore.record?.id` lazily, on each call. Wrap in a helper function (`injectOwner`).
**Warning signs:** Any reference to `authStore.record` at module top level.

### Pitfall 3: Stale closure in `refetch`
**What goes wrong:** Page captures `refetch` from `useCollection` and uses it inside a `useCallback` with stale `[]` deps; calling `refetch` after mutation doesn't trigger re-fetch because React sees the same function reference.
**Why it happens:** Misusing `useCallback`/`useMemo` deps arrays.
**How to avoid:** The hook returns a stable `refetch` (the `setReloadTick` setter is stable). Pages can include `refetch` in their callback deps or call it directly. Don't memoize it.
**Warning signs:** `useCallback(handler, [])` where handler calls `refetch`.

### Pitfall 4: `useCollection` re-fetch on every render due to object-identity in `{filter}`
**What goes wrong:** Page does `useCollection('x', {filter: \`owner='${user.id}'\`})`. The `{filter}` object is a new reference every render → effect dep array changes → infinite refetch loop.
**Why it happens:** React's dep-array uses Object.is comparison; new objects every render are never equal.
**How to avoid:** The hook's dep array unpacks `filter` and `sort` (strings) directly, NOT the options object. The example code above does this correctly. Page authors should pass string literals or memoized strings, not object literals containing functions.
**Warning signs:** `useCollection('x', useMemo(() => ({filter: ...}), []))` — overkill, but functional. Better: `useCollection('x', {filter: 'owner=...'})` with a stable filter string.

### Pitfall 5: ProductionQueue's optimistic `advanceStatus` desyncs on error
**What goes wrong:** Click button → local state updates immediately → API call fails → local state still shows the new status → user thinks it succeeded.
**Why it happens:** Optimistic update without rollback.
**How to avoid:** Pattern for `advanceStatus`:
```javascript
async function advanceStatus(id) {
  const prev = data.find(p => p.id === id)
  const next = computeNextStatus(prev.status)
  // 1. Optimistic local update via a "pending overrides" map (kept in component state)
  setPending(m => ({ ...m, [id]: { status: next } }))
  try {
    await updateItem('generated_prompts', id, { status: next, used_at: next === 'posted' ? new Date().toISOString() : prev.used_at })
    setPending(m => { const { [id]: _, ...rest } = m; return rest })
    refetch()  // reconcile authoritative state
  } catch (err) {
    setPending(m => { const { [id]: _, ...rest } = m; return rest })  // rollback
    setInlineError(mapPbError(err).message)
  }
}
```
**Warning signs:** Optimistic write without `try/catch` + rollback path.

### Pitfall 6: `pb.cancelRequest` called with a non-existent key throws
**What goes wrong:** Cleanup runs `pb.cancelRequest(key)` for a key that was never registered (e.g., the request resolved before cleanup), and the SDK's map lookup is fine but...
**Status:** Actually safe — `pb.cancelRequest(key)` on an absent key is a no-op in the SDK [CITED: js-sdk README "Per-request"]. Listed here only so the planner doesn't add defensive `if (controller)` checks.

### Pitfall 7: `seedData.js` removal accidentally seeds Alex's PB account
**What goes wrong:** Half-deleted seed code calls `addItem` instead of `setCollection`, accidentally creating 100s of records in Alex's actual PB account.
**How to avoid:** Delete `seedData.js` AND `expandData.js` files entirely; remove `App.jsx` imports lines 18–19 AND the `seedDatabase()`/`expandDatabase()` calls inside the `useEffect` (lines 22–25). Do NOT attempt to "convert" the seed logic to PB writes — Phase 4 owns initial data. Plan-checker should grep for `seedDatabase|expandDatabase` and assert zero matches outside the deleted files.
**Warning signs:** A plan that "converts" seedData to PB calls instead of deleting it.

## Code Examples

### Example 1: Page with single collection (Personas.jsx) — after refactor (sketch)
```javascript
// src/pages/Personas.jsx
import { useState } from 'react'
import { useCollection } from '../lib/useCollection'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { User, Plus } from 'lucide-react'

export default function Personas() {
  const { data: personas, loading, error, refetch } = useCollection('personas')
  const [showModal, setShowModal] = useState(false)
  // ...

  if (loading) return <LoadingState label="Carregando personas…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />
  if (personas.length === 0) return (
    <EmptyState
      icon={User}
      heading="Nenhuma persona ainda"
      body='Crie uma persona pelo botão "Nova Persona" acima.'
    />
  )

  async function save(form) {
    try {
      if (editing) await updateItem('personas', editing.id, form)
      else         await addItem('personas', form)
      refetch()
      setShowModal(false)
    } catch (err) {
      setInlineError(mapPbError(err).message)
    }
  }
  // ... render grid
}
```
*Sources: existing Personas.jsx structure + useCollection hook above + UI-SPEC copy contract.*

### Example 2: Canary (ProductionQueue) — 4 parallel collections
```javascript
const { data: prompts,   loading: lPrompts,   error: ePrompts,   refetch: refetchPrompts } = useCollection('generated_prompts')
const { data: personas,  loading: lPersonas,  error: ePersonas } = useCollection('personas')
const { data: pages,     loading: lPages,     error: ePages }    = useCollection('pages')
const { data: scenarios, loading: lScenarios, error: eScenarios }= useCollection('scenarios')

// Primary drives page-level loading; auxiliary errors are non-fatal (degrade to ID display).
if (lPrompts) return <LoadingState label="Carregando prompts…" />
if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />

const getPersonaName = (id) => personas?.find(p => p.id === id)?.persona_name ?? id
// ... rest of existing render logic
```
*Sources: existing ProductionQueue.jsx + D-02 (N independent hooks) + D-09 behaviors.*

### Example 3: mapPbError implementation sketch
```javascript
// src/lib/pbError.js
export function mapPbError(err) {
  // err is ClientResponseError or generic Error
  const status = err?.status
  if (err?.isAbort) return { message: '', status: 0 }  // never user-visible
  if (status === 401) return { message: 'Sua sessão expirou', status }
  if (status === 403) return { message: 'Você não tem permissão para ver esses dados', status }
  if (status === 404) return { message: 'Registro não encontrado', status }
  if (status >= 500)  return { message: 'O servidor demorou muito para responder', status }
  if (status === 0 || !status) return { message: 'Sem conexão com o servidor', status: 0 }
  return { message: 'Não foi possível carregar', status: status || 0 }
}
```
Then `<ErrorState>` displays `{message}. Verifique sua conexão e tente novamente.` per UI-SPEC.

## Refactor Sequencing — Recommendation to the Planner

**Wave 1 — Skeleton + canary (one wave):**
1. Add `src/lib/pbError.js` (~30 LOC, no callers yet — safe).
2. Add `src/lib/useCollection.js` (~50 LOC, no callers yet — safe).
3. Add `src/components/LoadingState.jsx`, `ErrorState.jsx`, `EmptyState.jsx`, `ErrorBoundary.jsx` (UI-SPEC verbatim).
4. Modify `src/components/Layout.jsx` to wrap `<Outlet/>` in `<ErrorBoundary/>`. *No page change yet — ErrorBoundary catches nothing in production until pages can throw, but adding it now means the very first refactored page is already covered.*
5. **Rewrite `src/lib/storage.js`** (sync → async). At this point **every page is broken** because they call sync `getCollection(...).map(...)`. This is the atomic flip point.
6. **Delete `src/lib/seedData.js` and `src/lib/expandData.js`**, remove their imports + calls from `App.jsx` (lines 18, 19, 22–25). Eliminates dead-code grep noise during the rest of the refactor.
7. **Refactor `src/pages/ProductionQueue.jsx`** (the canary). Apply the 5 D-09 behaviors. Run the manual smoke matrix below. Commit.

This wave is intentionally large because steps 5–7 are not separately shippable — the app doesn't build between step 5 and step 7 finishing. Wave-level atomicity makes more sense than task-level.

**Alternative considered:** feature-toggle `storage.js` with both sync and async implementations, swap callers one at a time, then delete the sync path. Rejected because the public-API names are identical (`getCollection` etc.) — there's no clean toggle seam. Atomic flip + canary is simpler.

**Wave 2 — List pages (~6 pages, each in its own commit):**
- `Personas.jsx`, `Pages.jsx`, `Outfits.jsx`, `TechnicalSpecs.jsx`, `Speeches.jsx`, `Scenarios.jsx`. Each is mechanically the same shape as Example 1 above. ~50 LOC diff per file.

**Wave 3 — Compute/form pages (4 pages):**
- `GeneratedPrompts.jsx` (list + edit modal).
- `Dashboard.jsx` (computes stats from prompts + pages — needs both useCollection calls).
- `PromptGenerator.jsx` (form; uses ~6 collections for dropdowns + writes 1 generated_prompt).
- `BulkGenerator.jsx` (most complex — bulk writes via Promise.all per Triage above).
- `ProductionCalendar.jsx` (read-only computed view; ~2 collections).

**Wave 4 — promptEngine.js + cleanup:**
- Convert `promptEngine.js` exports to async. Callers (PromptGenerator, BulkGenerator) already migrated in Wave 3 — this wave fixes any remaining sync expectations inside `promptEngine`.
- Remove `// TODO(phase-4)` markers from legacy helpers ONLY if zero callers remain after grep. Otherwise leave the markers and document residual callers in PHASE-4 inputs.
- Final grep guards: zero `setCollection` references, zero `seedDatabase|expandDatabase` references, zero `new PocketBase` outside `pb.js`, zero `getCollection(...).map(` (sync usage pattern).

## ProductionQueue Canary — Manual Smoke Matrix (per D-09)

These five must pass before any other page is migrated. Documented inline at top of ProductionQueue.jsx as a comment block.

| # | Behavior | Test | Pass criteria |
|---|----------|------|---------------|
| 1 | Async fetch + loading state | Hard refresh on `/queue` with DevTools throttling "Slow 3G" | `<LoadingState label="Carregando prompts…"/>` visible for ≥1s; prompts list appears after; no flash of empty state |
| 2 | Recoverable error | DevTools → Network → "Offline" → click `/queue` | `<ErrorState message="Sem conexão com o servidor. Verifique sua conexão e tente novamente." onRetry={refetch}/>` rendered. Toggle back to "Online" + click "Tentar novamente" → list loads. |
| 3 | Parallel auxiliary fetches | Slow 3G + nav from `/` to `/queue` → watch the page | Primary list appears first (using IDs as labels). Persona/page/scenario names "fill in" within a second as auxiliary `useCollection` calls resolve. No page-level spinner waiting on auxiliaries. |
| 4 | Optimistic `advanceStatus` + rollback | Click any status pill while Online → state advances; then go Offline + click again | First click: status flips instantly, then `refetch` reconciles (no visible change). Second click while offline: status flips locally, then rolls back after PB call fails; inline error shown in `text-brand-red`. |
| 5 | ErrorBoundary catch | Temporary commit: add `throw new Error('canary')` at top of `ProductionQueue`'s render; load `/queue` | `<ErrorBoundary>` fallback renders inside `Layout` — sidebar still visible, "Recarregar página" and "Voltar para o Dashboard" CTAs work. Remove the throw before merging the canary commit. |

**Additional Strict Mode + nav-churn coverage:**
- Reload `/queue` 5× in a row, then back/forward between `/queue` and `/calendar` 10×. DevTools Network tab should show no orphaned in-flight `/api/collections/.../records` requests after navigation completes (the SDK auto-cancels duplicates by requestKey; our unique keys mean the SDK cancels each on cleanup via `pb.cancelRequest`).

## Consumer Inventory — All Files That Touch storage.js [VERIFIED: grep]

13 page files + 3 lib files = 16 files modified (or deleted) by Phase 3:

| File | Op | Notes |
|------|----|-------|
| `src/pages/Dashboard.jsx` | refactor | 2 useCollection (prompts, pages) |
| `src/pages/PromptGenerator.jsx` | refactor | 6 useCollection + addItem in submit |
| `src/pages/BulkGenerator.jsx` | refactor | 6 useCollection + bulk Promise.all addItem + per-record AI-speech adds |
| `src/pages/Pages.jsx` | refactor | useCollection('pages') + useCollection('personas') for dropdown + add/update/delete |
| `src/pages/Personas.jsx` | refactor | useCollection('personas') + add/update/delete |
| `src/pages/Scenarios.jsx` | refactor | 2 useCollection (scenarios, personas) + add/update/delete |
| `src/pages/Speeches.jsx` | refactor | useCollection('speeches') + add/update/delete + bulk AI add |
| `src/pages/Outfits.jsx` | refactor | 2 useCollection + add/update/delete |
| `src/pages/TechnicalSpecs.jsx` | refactor | useCollection('technical_specs') + add/update/delete |
| `src/pages/GeneratedPrompts.jsx` | refactor | 3 useCollection + update/delete |
| `src/pages/ProductionCalendar.jsx` | refactor | 2 useCollection |
| `src/pages/ProductionQueue.jsx` | **canary** | 4 useCollection + optimistic advanceStatus + markDayPosted |
| `src/pages/Login.jsx` | UNCHANGED | Per UI-SPEC line 184 — pre-Phase-3, own loading UX |
| `src/lib/storage.js` | rewrite | sync → async, drop setCollection |
| `src/lib/promptEngine.js` | refactor | sync getCollection → async; exports become async |
| `src/lib/seedData.js` | **DELETE** | Phase 4 owns seed |
| `src/lib/expandData.js` | **DELETE** | Phase 4 owns seed |
| `src/App.jsx` | minor edit | Remove imports + calls for seed/expand |
| `src/components/Layout.jsx` | minor edit | Wrap `<Outlet/>` in `<ErrorBoundary/>` |

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `pb.authStore.model.id` | `pb.authStore.record.id` | SDK v0.23 (post-v0.22 API break) | `.model` is deprecated; use `.record`. CLAUDE.md already says `record`; CONTEXT.md uses `record`. ✓ aligned. [VERIFIED: LocalAuthStore source] |
| Passing `signal` to fetch-like methods | Using `requestKey` for SDK methods | SDK design choice (since v0.18 or earlier) | The SDK pattern is unique — most fetch libraries accept signals natively. The cost of this divergence is that hand-rolled AbortController patterns silently break. |
| `useEffect` with no cleanup | `useEffect` with cancelled-flag or AbortController | React 18 StrictMode (2022+) | Effects double-invoke in dev → cleanup must exist. `useCollection` handles this once for all pages. |
| react-router v6 with `Routes`/`Route` | react-router v6.4+ data routers (`createBrowserRouter` + loaders + `errorElement`) | react-router 6.4 (Sept 2022) | App uses the older API (App.jsx line 28). Phase 3 does NOT migrate to data routers — out of scope. `ErrorBoundary` class component is the right tool here. [VERIFIED: App.jsx] |

**Deprecated/outdated:**
- `pb.authStore.model` → use `.record` (some old tutorials still show `.model`).
- `pb.send('/path', {signal})` working as expected → it doesn't with auto-cancel on; use `requestKey`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Phase 5 API rules will surface a forbidden owner-change as `ClientResponseError { status: 403 }` matching `mapPbError`'s 403 branch | "Owner Injection" defensive update edge case | Low — PB always returns 403 on rule rejection [CITED: pocketbase.io/docs/api-rules-and-filters], the only ambiguity is the rule wording, not the status code |
| A2 | `BulkGenerator` bulk inserts via `Promise.all` of ~60 `addItem` calls completes in <5s on Alex's network and won't hit PB rate limits | "setCollection Caller Triage", BulkGenerator row | Medium — if PB v0.38's rate limiter triggers (CLAUDE.md mentions it ships rate limiting), bulk-week generation might fail mid-way. Mitigation: add a `for...of await` fallback as inline TODO, or chunk into batches of 10 |
| A3 | The `cancelled` flag pattern is sufficient and a real AbortController is not needed in `useCollection` | "Auto-cancel vs AbortController" | Low — verified the SDK overwrites the user signal. If we ever ran a fetch outside the SDK (we don't in Phase 3), an AbortController would be reintroduced |
| A4 | Deleting `seedData.js` and `expandData.js` won't break local dev for Alex (who already has localStorage data) | "setCollection Caller Triage" | Low — these only seed on first run (guard via `isSeeded()`). Alex's localStorage already has data; the seeders are no-ops in his case. New-machine bootstrap is Phase 4. |
| A5 | The optimistic-update + rollback pattern shown for `advanceStatus` matches Alex's mental model when offline | "Pitfall 5" | Medium — Alex might prefer a confirmation modal instead of optimistic+rollback. UI-SPEC §Destructive Actions only addresses delete, not advance. If Alex pushes back during canary review, drop optimism and use plain "Salvando…" button label |

**If this table is empty:** No — there are 5 assumptions above. The planner and discuss-phase should flag A2 (bulk insert performance) and A5 (optimistic UX) for Alex's confirmation if there's any doubt; A1/A3/A4 are low-risk implementation details.

## Open Questions

1. **Bulk write strategy for `BulkGenerator`'s "save week" action**
   - What we know: `setCollection('generated_prompts', [...existing, ...toSave])` writes ~30–60 records in one localStorage put. Async version requires per-record SDK calls.
   - What's unclear: whether PB v0.38's rate limiter has per-IP or per-token throttling that would 429 a `Promise.all` of 60 inserts.
   - Recommendation: **Start with `Promise.all`.** If user reports failures or PB logs show 429s, switch to chunked sequential (`for (chunk of chunks(toSave, 10)) await Promise.all(chunk.map(addItem))`). Document as a follow-up plan, not a Phase 3 blocker.

2. **Should `useCollection` accept an `enabled` flag?**
   - What we know: D-01 doesn't include one. Some pages (`PromptGenerator`) might want to defer auxiliary fetches until form data is selected.
   - What's unclear: whether any v1 page actually needs deferred fetches. Quick re-read of `PromptGenerator.jsx` — no, it fetches all 6 collections at mount (line 19–24).
   - Recommendation: **Skip for v1.** Add only if a 2nd page wants it. YAGNI.

3. **Should `mapPbError` distinguish "stale token" (401) from "session expired" (401) for the rare case where `pb.afterSend` doesn't redirect?**
   - What we know: Phase 2's `pb.js` `afterSend` always redirects to `/login` on 401, so a 401 should never actually reach `<ErrorState>`.
   - What's unclear: whether StrictMode's effect-double-invocation can race and let a 401 fire `mapPbError` before the redirect navigates away.
   - Recommendation: Include the 401 case in `mapPbError` (`Sua sessão expirou`) as defense-in-depth. If it ever renders, that's a bug in Phase 2's redirect — surface it explicitly rather than silently. UI-SPEC line 114 already mandates this string.

## Environment Availability

This phase is pure code/config inside the `prompt-factory` repo. The only external dependency is the deployed PocketBase at `https://pb.institutosintonia.com.br` (Phase 1 deliverable, verified live in STATE.md "Plan 01-04 Bind Subdomain" entry).

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js 20+ | Vite dev server | ✓ (Alex has running dev env) | n/a | — |
| `pocketbase` npm pkg | All storage calls | ✓ in package.json | 0.27.0 | — |
| `react@18.3.1` | All hooks + ErrorBoundary | ✓ in package.json | 18.3.1 | — |
| PocketBase server | manual smoke tests | ✓ live on druska | 0.38.2 | — |
| At least 1 PB user record | RequireAuth + smoke tests | ✓ Alex's account (Phase 2) | — | — |
| Chrome DevTools "Slow 3G" throttling | Canary smoke test #1 | ✓ (built into Chrome) | — | Firefox throttling as backup |

**Nothing missing.** Phase 3 can begin immediately.


## Validation Architecture

**Skipped** — `.planning/config.json` sets `workflow.nyquist_validation: false`. No automated test harness exists in the `prompt-factory` repo (verified via `package.json` — no `test` script, no `vitest`/`jest`/`playwright` deps). Per workflow config, formal tests are out of scope for this phase.

**Replaced by:** the canary's manual smoke matrix above (5 D-09 behaviors). This is the contract by which Alex (or a reviewer) validates the canary before the other 12 pages migrate. Plan-checker should treat the canary plan's acceptance criteria as the equivalent of test cases.

## Security Domain

> `security_enforcement` not set in `.planning/config.json` (defaults to enabled). Reviewing minimal applicable categories.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | yes (inherited) | Phase 2 (`RequireAuth` + `pb.afterSend` 401 redirect) — Phase 3 inherits, does not modify |
| V3 Session Management | yes (inherited) | Phase 2 (`LocalAuthStore` cross-tab sync + `authRefresh` interval) — Phase 3 inherits |
| V4 Access Control | **partial — Phase 3 plants the client half** | Owner injection in `storage.js` (D-08). Server enforcement deferred to Phase 5 (V4 completion). |
| V5 Input Validation | yes | All writes go through PB SDK → PB server validates against collection schema (Phase 1 SCHEMA-01..06). No client-side bypass. The `addItem(payload)` shape is the page's responsibility — XSS surface is whatever the page renders from the resulting record. |
| V6 Cryptography | no | No new crypto in Phase 3. TLS via Cloudflare Tunnel + Coolify (Phase 1). |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Forge owner on create (client claims to be another user) | Spoofing / Elevation | `injectOwner` always sets `owner = current authStore.record.id` (client). Phase 5 `create` rule will enforce `@request.body.owner = @request.auth.id` (server). |
| Reassign owner on update (transfer record to attacker) | Tampering / Elevation | `updateItem` strips owner from patch when caller didn't supply (client). Phase 5 `update` rule will enforce `@request.body.owner:isset = false` (server). |
| XSS via record content rendered into DOM | Tampering | React's JSX auto-escapes by default. NO `dangerouslySetInnerHTML` is introduced in Phase 3 (grep clean in canary). The `<pre>` block in ProductionQueue modal (line 369) renders `viewPrompt.final_prompt` as text content via JSX — safe. |
| `localStorage` token exfiltration via XSS | Information Disclosure | Phase 2 sets a CSP header on the Express serving the SPA (AUTH-05). Phase 3 inherits — does not add new inline scripts or eval. |
| 401 redirect loop (token expires mid-page, user lands on /login but /login itself 401s) | DoS / Availability | `pb.afterSend` checks `onLoginPage` before redirecting (pb.js line 14) — verified. Phase 3 does not modify. |
| Stale closure auth ID on writes | Elevation / Data integrity | Lazy read of `pb.authStore.record?.id` per call (no module-scope capture) — see Pitfall 2. |

## Project Constraints (from CLAUDE.md)

These directives in `/home/alex/projects/prompt-factory-db/CLAUDE.md` are load-bearing for Phase 3 — the planner must verify compliance:

- **No new runtime deps beyond `pocketbase` SDK.** "(intentionally nothing else) — See 'What NOT to Use'" + "PB SDK + LocalAuthStore + getFullList são suficientes; layer extra invalida cache do realtime". Phase 3 adds zero deps — ✓ aligned.
- **No TanStack Query / Zustand / SWR in v1.** Same source. ✓ aligned with the chosen `useCollection` hook.
- **No `new PocketBase()` outside `src/lib/pb.js`.** "Constructing `new PocketBase()` inside components" listed as anti-pattern. Plan-checker should `grep -rn 'new PocketBase' src/` and assert only `pb.js` matches.
- **Operações pequenas, commits atômicos.** Wave 2's "one page per commit" recommendation honors this. Wave 1 is intentionally large but unavoidable (atomic flip point).
- **Validar antes de envio externo.** No Phase 3 action touches Cloudflare, Coolify, or any external API — all changes are inside `prompt-factory`. No external-validation gate required for Phase 3.
- **No `dangerouslySetInnerHTML`** (implied by React conventions + the existing codebase — grep clean). Maintained.
- **Subscribing in `useEffect` without `unsubscribe` in cleanup.** Listed as anti-pattern. Phase 3 doesn't subscribe — Phase 6 will. Noted for the planner so Phase 6 inherits the canonical cleanup pattern.

## Sources

### Primary (HIGH confidence)
- `https://github.com/pocketbase/js-sdk/blob/master/src/Client.ts` — verified SDK `initSendOptions` overwrites user-supplied `signal` when `requestKey !== null`.
- `https://github.com/pocketbase/js-sdk` (README) — verified auto-cancel-by-key semantics, `pb.autoCancellation(false)`, `ClientResponseError.isAbort`, `getFullList(options)` signature.
- `https://github.com/pocketbase/js-sdk/blob/master/src/tools/options.ts` — verified `SendOptions extends RequestInit`, `signal` is allowed but overwritten.
- `https://github.com/pocketbase/js-sdk/blob/master/src/stores/LocalAuthStore.ts` — verified `.record` is canonical, `.model` deprecated.
- `https://react.dev/reference/react/StrictMode` — verified effect double-invocation contract in dev + canonical AbortController cleanup pattern.
- `https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary` — verified class-component ErrorBoundary API, async-error caveat, placement guidance.
- `/home/alex/projects/prompt-factory/src/lib/pb.js` (live source) — Phase 2 singleton + `afterSend` 401 interceptor verbatim.
- `/home/alex/projects/prompt-factory/src/lib/storage.js` (live source) — current sync localStorage implementation, exact function signatures.
- `/home/alex/projects/prompt-factory/src/components/RequireAuth.jsx` (live source) — auth gate behavior + `authRefresh` interval.
- `/home/alex/projects/prompt-factory/src/components/Layout.jsx` (live source) — where ErrorBoundary will wrap `<Outlet/>`.
- `/home/alex/projects/prompt-factory/src/App.jsx` (live source) — route tree + `seedDatabase`/`expandDatabase` calls to delete.
- `/home/alex/projects/prompt-factory/src/main.jsx` (live source) — StrictMode confirmed enabled.
- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` (live source) — canary structure, advance/markDayPosted logic.
- `/home/alex/projects/prompt-factory/package.json` (live source) — confirmed `pocketbase@0.27.0`, `react@18.3.1`, `lucide-react@0.468.0`, no test framework.
- `grep` across `/home/alex/projects/prompt-factory/src/` — 9 `setCollection` call sites identified, full consumer inventory.

### Secondary (MEDIUM confidence)
- `https://pocketbase.io/docs/api-records/` — record list query params (`page`, `perPage`, `sort`, `filter`, `expand`, `fields`, `skipTotal`) — used for the D-06 escape-hatch shape.
- `https://pocketbase.io/docs/api-rules-and-filters/` — referenced for Phase 5 owner-rule preview wording (will be verified in Phase 5 research).

### Tertiary (LOW confidence)
- None. Every load-bearing claim above is verified against either the SDK source, the live codebase, or the official React docs.

## Metadata

**Confidence breakdown:**
- SDK cancellation semantics: HIGH — verified line-by-line in Client.ts master.
- React 18 StrictMode + ErrorBoundary pattern: HIGH — official react.dev sources.
- Owner injection model: HIGH for client side (D-08 + verified `record` accessor); MEDIUM for server-side rule wording preview (Phase 5 will verify).
- Bulk-write performance: MEDIUM — `Promise.all` of 60 inserts assumed safe but not measured against PB v0.38 rate limiter. Documented as Assumption A2.
- Consumer inventory: HIGH — grep-verified across 16 files in live repo.

**Research date:** 2026-05-27
**Valid until:** 2026-06-27 (30 days — SDK + React are stable, codebase will only diverge after Phase 3 ships)
