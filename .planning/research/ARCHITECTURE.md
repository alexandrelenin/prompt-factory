# Architecture Research

**Domain:** Single-tenant React+Vite SPA migrating from localStorage to PocketBase, with existing Express proxy for OpenAI preserved
**Researched:** 2026-05-24
**Confidence:** HIGH (Context7 + SPEC + actual source code reviewed)

> Extends and clarifies SPEC.md §5 — does not reinvent. SPEC decisions (PocketBase, single-tenant, preserve `storage.js` API, keep Express for OpenAI) are inputs, not options.

---

## Standard Architecture

### System Overview — Container Topology

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Cloudflare (DNS + optional Access)               │
└─────────────────────────────────────────────────────────────────────────┘
                │                                  │
                │ prompt-factory.institutosintonia │ pb-promptfactory.institutosintonia
                ▼                                  ▼
┌──────────────────────────────────┐    ┌──────────────────────────────────┐
│   Container A: Express + Static  │    │   Container B: PocketBase        │
│   (existing, untouched logic)    │    │   (new, sibling)                 │
│                                  │    │                                  │
│   ┌────────────────────────┐     │    │   ┌────────────────────────┐     │
│   │ SPA build (dist/)      │     │    │   │ /api/collections/*     │     │
│   │ served at              │     │    │   │  REST + Realtime WS    │     │
│   │ /prompt-factory/*      │     │    │   │                        │     │
│   └────────────────────────┘     │    │   │ /api/collections/users │     │
│                                  │    │   │  /auth-with-password   │     │
│   ┌────────────────────────┐     │    │   │                        │     │
│   │ /api/generate-speeches │     │    │   │ /_/  (admin UI)        │     │
│   │ /api/generate-captions │ ───►│    │   │                        │     │
│   │ /api/health            │ proxy    │   │ SQLite + /pb_data vol  │     │
│   │  (OpenAI proxy only —  │ OpenAI   │   └────────────────────────┘     │
│   │   no data, no auth)    │     │    │                                  │
│   └────────────────────────┘     │    │   Coolify-managed volume         │
│                                  │    │   /pb_data → host backup target  │
│   Coolify app: existing          │    │   Coolify app: NEW               │
└──────────────────────────────────┘    └──────────────────────────────────┘
                ▲                                  ▲
                │                                  │
                │  HTTPS                           │  HTTPS + WSS
                │  (auth: Cloudflare Access        │  (auth: PocketBase JWT
                │   OR PB JWT after migration)     │   from authStore cookie)
                │                                  │
                └──────────────┬───────────────────┘
                               │
                ┌──────────────┴───────────────┐
                │   Browser (SPA, React+Vite)  │
                │                              │
                │   - PocketBase SDK (data)    │
                │   - fetch() to Express       │
                │     (OpenAI only)            │
                └──────────────────────────────┘
```

**Key principle:** Two independent backends, one frontend. The frontend talks **directly** to PocketBase for all data and to Express **only** for OpenAI proxying. Express never touches PocketBase. PocketBase never knows about Express.

### Component Responsibilities

| Component | Owns | Does NOT Own |
|-----------|------|--------------|
| **PocketBase container** | Auth (email/senha + JWT), all CRUD on user data, API rules enforcement, realtime WebSocket, admin UI, backups source-of-truth | OpenAI calls, business logic for prompt assembly |
| **Express container** | Serving SPA build, OpenAI key (server-side), batching/retry for `/api/generate-speeches` and `/api/generate-captions` | Persistence, auth (anonymous proxy in v1), session state |
| **SPA — `src/lib/pb.js`** (new) | Singleton PocketBase client, `authStore` config (cookie+localStorage), exposing `pb` to the rest of the app | UI state, page logic |
| **SPA — `src/lib/storage.js`** (refactored) | Async wrapper that preserves `getCollection`/`addItem`/`updateItem`/`deleteItem`/`getById` signatures, auto-injects `owner = pb.authStore.record.id` | Knowing about pages/components, knowing about realtime |
| **SPA — `src/lib/auth.js`** (new) | Login, logout, session check, `RequireAuth` route guard, expired-session redirect | Persistence of non-auth data |
| **SPA — `src/lib/realtime.js`** (new, thin) | Hook `useRealtimeCollection(key, filter)` that wraps `pb.collection(k).subscribe()` + cleanup | Subscribing globally; subscriptions live with the component that needs them |
| **SPA — pages** | Calling `storage.js` async API + `useEffect` for fetch-on-mount + loading states; ProductionQueue additionally uses `useRealtimeCollection` | Direct PB SDK calls (always go through `storage.js` or `realtime.js`) |
| **SPA — `src/lib/openaiClient.js`** (existing, unchanged) | `fetch('/api/generate-speeches', ...)` | Anything else |

---

## Recommended Project Structure

```
prompt-factory/                          # existing app repo
├── api/
│   └── server.js                        # UNCHANGED (Express + OpenAI proxy)
├── src/
│   ├── lib/
│   │   ├── pb.js                        # NEW — PocketBase singleton + authStore config
│   │   ├── auth.js                      # NEW — login/logout/RequireAuth helpers
│   │   ├── storage.js                   # REFACTORED — same public API, PB SDK inside
│   │   ├── realtime.js                  # NEW — useRealtimeCollection hook
│   │   ├── seedData.js                  # existing — read-only by migration script
│   │   └── openaiClient.js              # existing — unchanged
│   ├── pages/
│   │   ├── Login.jsx                    # NEW
│   │   ├── admin/
│   │   │   └── Migrate.jsx              # NEW — one-shot localStorage → PB
│   │   ├── ProductionQueue.jsx          # MODIFIED — async + realtime subscription
│   │   ├── Personas.jsx                 # MODIFIED — async + loading state
│   │   └── ... (12 other pages, same pattern)
│   ├── components/
│   │   ├── RequireAuth.jsx              # NEW — route guard
│   │   ├── Layout.jsx                   # MODIFIED — add logout button + current-user badge
│   │   └── LoadingState.jsx             # NEW — shared spinner/skeleton
│   ├── App.jsx                          # MODIFIED — wrap routes in RequireAuth, add /login
│   └── main.jsx                         # MODIFIED — init pb.js before render
├── .env.local                           # NEW — VITE_PB_URL
└── package.json                         # MODIFIED — add `pocketbase` dep

prompt-factory-db/                       # planning repo (this one)
├── SPEC.md
├── .planning/
│   ├── PROJECT.md
│   └── research/
│       └── ARCHITECTURE.md              # this file
└── deploy/                              # NEW — infra-as-config (proposed)
    ├── pocketbase/
    │   ├── Dockerfile                   # or pin to ghcr.io image
    │   ├── pb_migrations/               # PB schema-as-code, version controlled
    │   │   ├── 001_users_extra_fields.js
    │   │   ├── 002_pages.js
    │   │   ├── 003_personas.js
    │   │   ├── 004_scenarios.js
    │   │   ├── 005_outfits.js
    │   │   ├── 006_technical_specs.js
    │   │   ├── 007_speeches.js
    │   │   └── 008_generated_prompts.js
    │   └── pb_hooks/                    # optional, if we ever need server-side hooks
    └── backup/
        └── snapshot.sh                  # cron'd rsync of /pb_data
```

### Structure Rationale

- **`src/lib/pb.js` separate from `storage.js`:** the `pb` instance is also needed by `auth.js`, `realtime.js`, and `admin/Migrate.jsx`. Putting it inside `storage.js` would force circular imports or duplicate clients.
- **`auth.js` separate from `storage.js`:** auth has different ergonomics (no `owner` filter, special error handling for invalid credentials) and lives in route guards, not in pages. Mixing it would leak auth knowledge into every `getCollection` call.
- **`realtime.js` as a hook, not global subscriptions:** subscriptions tied to component lifecycle prevent leaks. Global subscriptions in `App.jsx` create reconnect storms and orphaned listeners.
- **`pb_migrations/` in the deploy folder:** PocketBase supports JS migrations checked into the repo (the "schema-as-code" workflow). Avoids "schema lives only in production admin UI" trap. Re-runnable for fresh dev environments.
- **`Migrate.jsx` under `pages/admin/`:** signals it's not part of normal navigation, gated behind admin role + a feature flag. Deleted (or returns 404) after first successful run.

---

## Architectural Patterns

### Pattern 1: Same-Signature Async Wrapper for `storage.js`

**What:** Keep every exported function name and argument shape. Change return type from sync `T` to `Promise<T>`. Auto-scope reads/writes to the authenticated user.

**When to use:** Always — this is the core load-bearing decision that keeps the page diff small. Without it, 15 pages get rewritten; with it, they get `async`/`await` sprinkled in.

**Trade-offs:**
- (+) Minimizes blast radius — page logic stays identical structurally.
- (+) Single chokepoint for auth scoping (`owner` filter) and error handling.
- (-) Pages that previously did synchronous reads inside render functions must move them into `useEffect`. This is unavoidable regardless of wrapper design.
- (-) `generateId()` becomes meaningless — PB assigns IDs. Keep the export as a no-op or remove with grep-replace; do not let pages keep calling it.

**Example:**
```js
// src/lib/storage.js (new)
import { pb } from './pb'

const PB_COLLECTION_MAP = {
  pages: 'pages',
  personas: 'personas',
  scenarios: 'scenarios',
  outfits: 'outfits',
  technical_specs: 'technical_specs',
  speeches: 'speeches',
  generated_prompts: 'generated_prompts',
}

function ownerFilter() {
  const id = pb.authStore.record?.id
  if (!id) throw new Error('storage.js: not authenticated')
  return `owner = "${id}"`
}

export async function getCollection(key) {
  const col = PB_COLLECTION_MAP[key]
  // scenarios is the seed-question (SPEC §6.3): if seeds are shared, drop filter.
  // For now: every collection filters by owner. Adjust per decision.
  return pb.collection(col).getFullList({ filter: ownerFilter(), sort: '-created' })
}

export async function getById(key, id) {
  return pb.collection(PB_COLLECTION_MAP[key]).getOne(id)
}

export async function addItem(key, item) {
  return pb.collection(PB_COLLECTION_MAP[key]).create({
    ...item,
    owner: pb.authStore.record.id,
  })
}

export async function updateItem(key, id, updates) {
  return pb.collection(PB_COLLECTION_MAP[key]).update(id, updates)
}

export async function deleteItem(key, id) {
  await pb.collection(PB_COLLECTION_MAP[key]).delete(id)
}

// Compat shims — kept so call sites compile during migration, then removed.
export function generateId() {
  console.warn('generateId() is a no-op with PocketBase; remove call site')
  return undefined
}
export function isSeeded() { return true }
export function markSeeded() { /* no-op */ }
// setCollection() — DO NOT re-export. Find call sites and refactor; bulk overwrites
// don't map cleanly to PB and almost always indicate a buggy pattern.
```

### Pattern 2: Singleton PocketBase Client with Cookie-Backed AuthStore

**What:** One `PocketBase` instance per app, configured to persist auth to a cookie so SSR-style first paint can read it (also survives hard refresh without flicker).

**When to use:** Always. Creating new `PocketBase()` per call breaks `authStore` continuity.

**Trade-offs:**
- (+) `pb.authStore.onChange` becomes the single source of truth for auth state.
- (+) Realtime WebSocket reuses one connection.
- (-) Hot-reload in dev can leak listeners — guard with `import.meta.hot` if it bites.

**Example:**
```js
// src/lib/pb.js
import PocketBase from 'pocketbase'

export const pb = new PocketBase(import.meta.env.VITE_PB_URL)

// Auto-refresh token on 401 — PB SDK does this for the next request,
// but explicit refresh on app boot avoids a wasted round-trip.
pb.authStore.onChange(() => {
  // optional: emit a custom event for components that need to react
  // outside of React (e.g., a non-hook utility).
}, false)

// Optional: try to refresh on boot so expired tokens redirect cleanly
export async function refreshAuth() {
  if (!pb.authStore.isValid) return false
  try {
    await pb.collection('users').authRefresh()
    return true
  } catch {
    pb.authStore.clear()
    return false
  }
}
```

### Pattern 3: `RequireAuth` Route Guard + `/login` Public Route

**What:** Two-tier React Router setup. `/login` is public; everything else is wrapped in `<RequireAuth>` that redirects to `/login?next=...` when `pb.authStore.isValid` is false.

**When to use:** Always for v1. (For v2+ with role-based UI gating, layer a `RequireRole` on top.)

**Trade-offs:**
- (+) Centralizes auth check — pages don't each re-implement "am I logged in?"
- (+) `?next=...` preserves deep links across login.
- (-) On initial mount, `authStore.isValid` may be `true` but the token expired server-side. The 401 from the first data fetch handles it; `RequireAuth` re-checks on `pb.authStore.onChange`.

**Example:**
```jsx
// src/components/RequireAuth.jsx
import { Navigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { pb } from '../lib/pb'

export function RequireAuth({ children }) {
  const location = useLocation()
  const [valid, setValid] = useState(pb.authStore.isValid)

  useEffect(() => {
    return pb.authStore.onChange(() => setValid(pb.authStore.isValid))
  }, [])

  if (!valid) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  }
  return children
}
```

### Pattern 4: Component-Scoped Realtime Subscriptions

**What:** Subscribe inside the component that renders the live data; unsubscribe in the cleanup. Never subscribe in `App.jsx` or in a top-level provider for collection-specific topics.

**When to use:** Any view where another device's change should appear without refresh. SPEC §5.6 narrows v1 scope to ProductionQueue.

**Trade-offs:**
- (+) No memory leaks — unmount kills the listener.
- (+) Multiple components subscribing to the same topic is safe (PB SDK dedupes the WS frames; only the per-component callback fires).
- (-) Tab-backgrounding doesn't unsubscribe — that's fine; PB WS is cheap.

**API rule confirmed (Context7):** `pb.collection(name).subscribe(topic, callback)` returns an `UnsubscribeFunc`. Use the returned function in cleanup, not `unsubscribe(topic)` (which kills all listeners on that topic across components).

**Example:**
```jsx
// src/lib/realtime.js
import { useEffect, useState } from 'react'
import { pb } from './pb'

export function useRealtimeCollection(name, { filter, sort = '-created' } = {}) {
  const [items, setItems] = useState(null)  // null = loading
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    let unsub = () => {}

    async function init() {
      try {
        const initial = await pb.collection(name).getFullList({ filter, sort })
        if (cancelled) return
        setItems(initial)

        unsub = await pb.collection(name).subscribe('*', (e) => {
          setItems((prev) => {
            if (!prev) return prev
            if (e.action === 'create') return [e.record, ...prev]
            if (e.action === 'update') return prev.map(x => x.id === e.record.id ? e.record : x)
            if (e.action === 'delete') return prev.filter(x => x.id !== e.record.id)
            return prev
          })
        }, { filter })
      } catch (err) {
        if (!cancelled) setError(err)
      }
    }
    init()

    return () => {
      cancelled = true
      unsub()  // unsubscribes ONLY this component's listener
    }
  }, [name, filter, sort])

  return { items, error, loading: items === null && !error }
}
```

### Pattern 5: API Rules as the Permission Layer (Not Frontend Checks)

**What:** All authorization lives in PocketBase API rules. The frontend may hide a button for UX, but the server enforces it.

**When to use:** Every collection. No exceptions.

**Trade-offs:**
- (+) Single source of truth — admin UI, SPA, future API consumers all get the same rules.
- (+) Confirmed by PocketBase docs (Context7): rules use `@request.auth.id`, `@request.auth.role`, and field-relation expressions.
- (-) Rules are strings without test harness. Mitigation: `pb_migrations` JS migrations make rules version-controlled and reviewable.

**Rule templates per collection (extending SPEC §5.3):**

| Collection | List/View | Create | Update | Delete |
|-----------|-----------|--------|--------|--------|
| `pages`, `personas`, `outfits`, `technical_specs`, `speeches` | `@request.auth.id != "" && (owner = @request.auth.id \|\| @request.auth.role = "admin")` | `@request.auth.role = "admin"` | `@request.auth.role = "admin"` | `@request.auth.role = "admin"` |
| `scenarios` (if shared seed — SPEC §6.3 option A) | `@request.auth.id != ""` | `@request.auth.role = "admin"` | `@request.auth.role = "admin"` | `@request.auth.role = "admin"` |
| `scenarios` (if per-user fork — SPEC §6.3 option B) | same as `pages` | `@request.auth.id != ""` | `owner = @request.auth.id \|\| @request.auth.role = "admin"` | same |
| `generated_prompts` (funcionário creates — SPEC §6.4 option A) | `owner = @request.auth.id \|\| @request.auth.role = "admin"` | `@request.auth.id != ""` | `owner = @request.auth.id \|\| @request.auth.role = "admin"` | `owner = @request.auth.id \|\| @request.auth.role = "admin"` |
| `generated_prompts` (funcionário only operates — SPEC §6.4 option B) | `owner = @request.auth.id \|\| assigned_to = @request.auth.id \|\| @request.auth.role = "admin"` | `@request.auth.role = "admin"` | `@request.auth.role = "admin" \|\| (assigned_to = @request.auth.id && @request.auth.role = "funcionario")` | `@request.auth.role = "admin"` |
| `users` | `id = @request.auth.id \|\| @request.auth.role = "admin"` | `@request.auth.role = "admin"` (disable public signup) | `id = @request.auth.id \|\| @request.auth.role = "admin"` | `@request.auth.role = "admin"` |

**Critical:** disable the default `users.create` rule that allows public registration. PB ships with it open by default — easy to miss.

### Pattern 6: Schema-as-Code via `pb_migrations/`

**What:** PocketBase supports JS-based migrations stored in `pb_migrations/`. Each schema change (collection add, field add, rule change) is a checked-in file. Running PB with `--migrationsDir` applies pending migrations on boot.

**When to use:** Always for any schema change after the first deploy. Prevents drift between dev and prod.

**Trade-offs:**
- (+) Schema lives in git, reviewable, replayable for a fresh dev PB.
- (+) Rule changes are tracked — no "who changed the rule and when" mysteries.
- (-) Mild learning curve for the JS migration DSL. Mitigated by the admin UI's "export collection schema" feature that generates the migration file for you.

---

## Data Flow

### Operation Type → Backend Destination

| Operation | Frontend Calls | Backend |
|-----------|----------------|---------|
| Login | `pb.collection('users').authWithPassword(email, pwd)` | **PocketBase** |
| Logout | `pb.authStore.clear()` | (client-only) |
| Session check | `pb.authStore.isValid` + `authRefresh()` on boot | **PocketBase** |
| Read any collection | `storage.getCollection(key)` → `pb.collection(...).getFullList()` | **PocketBase** |
| Create/Update/Delete | `storage.{add,update,delete}Item(...)` → `pb.collection(...)...` | **PocketBase** |
| Realtime status changes (Production Queue) | `useRealtimeCollection('generated_prompts', { filter })` | **PocketBase (WebSocket)** |
| Generate speeches via OpenAI | `fetch('/api/generate-speeches', ...)` | **Express** |
| Generate captions via OpenAI | `fetch('/api/generate-captions', ...)` | **Express** |
| Health check | `fetch('/api/health')` | **Express** |
| File uploads (if any added later) | `pb.collection(...).create({ file: ... })` with FormData | **PocketBase** |
| Admin: create funcionario | PB admin UI at `/_/` | **PocketBase** |
| Backup snapshot | shell cron on host | **filesystem on PocketBase host** |

**Decision rule:** if the data lives in PocketBase, the SPA talks to PocketBase directly. Express is a dumb OpenAI relay and never proxies data.

### Request Flow — Typical Page Render (e.g., Personas)

```
[User navigates to /personas]
    ↓
[RequireAuth] checks pb.authStore.isValid
    ↓ (valid)
[<Personas/>] mounts
    ↓
[useEffect] → storage.getCollection('personas')
    ↓
[storage.js] → pb.collection('personas').getFullList({ filter: 'owner = "..."' })
    ↓ (HTTPS)
[PocketBase] → checks list rule → returns rows
    ↓
[Personas] setState(rows) → re-render
```

### Request Flow — OpenAI Generation

```
[User clicks "Generate"]
    ↓
[Generator page] → fetch('/api/generate-speeches', { method, body })
    ↓ (HTTPS, same origin)
[Express /api/generate-speeches]
    ↓
[OpenAI API] → returns generated speeches
    ↓
[Generator page] receives speeches → calls storage.addItem('speeches', s) for each
    ↓
[storage.js] → pb.collection('speeches').create({ ..., owner })
    ↓
[PocketBase] persists. If page is subscribed via realtime, list updates.
```

### Request Flow — Realtime Update (Multi-Device)

```
[Device A] storage.updateItem('generated_prompts', id, { status: 'posted' })
    ↓
[PocketBase] persists → emits WS event to all subscribers on that collection
    ↓
[Device B] WS frame arrives → useRealtimeCollection callback → setItems(prev => ...)
    ↓
[ProductionQueue on Device B] re-renders with new status — no refresh
```

### Request Flow — One-Shot Migration

```
[Alex visits /admin/migrate on his browser with the legacy localStorage data]
    ↓
[Migrate.jsx] reads localStorage.getItem('pf_pages'), 'pf_personas', etc.
    ↓
For each collection key:
   For each item:
      storage.addItem(key, item)  // owner auto-injected from authStore
    ↓
[Migrate.jsx] marks pb-side flag (e.g., users.record.migration_done = true)
    ↓
Future visits to /admin/migrate redirect to home (or render "already done").
```

### Auth Flow Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ App boot (main.jsx)                                         │
│   1. import pb from 'src/lib/pb'                            │
│   2. await refreshAuth()  // best-effort, non-blocking      │
│   3. ReactDOM.render(<App/>)                                │
└─────────────────────────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│ <App/> (App.jsx)                                            │
│   <BrowserRouter>                                           │
│     <Routes>                                                │
│       <Route path="/login" element={<Login/>} />            │
│       <Route path="/*" element={                            │
│         <RequireAuth>                                       │
│           <Layout>                                          │
│             <Routes>...protected routes...</Routes>         │
│           </Layout>                                         │
│         </RequireAuth>                                      │
│       } />                                                  │
│     </Routes>                                               │
│   </BrowserRouter>                                          │
└─────────────────────────────────────────────────────────────┘

Login submit:
   await pb.collection('users').authWithPassword(email, pwd)
   → on success: navigate(searchParams.get('next') || '/')
   → on fail: show error inline

Logout button (Layout):
   pb.authStore.clear()
   → onChange fires → RequireAuth re-evaluates → redirect to /login

Expired session mid-session:
   Any storage.js call → PB returns 401
   → SDK clears authStore automatically on 401 from authRefresh failure
   → onChange fires → RequireAuth redirects to /login?next=current
```

---

## Build Order (Phase Dependencies)

This is the recommended phase ordering for roadmap construction. Each phase has hard prerequisites listed.

| # | Phase | Prerequisites | Why this order |
|---|-------|---------------|----------------|
| 1 | **PocketBase up + schema** | Coolify access; Alex approval for subdomain + Cloudflare Access decision | Nothing downstream works without a reachable PB and collections to talk to. Schema-as-code (`pb_migrations/`) established here so later changes are tracked from day one. |
| 2 | **Admin user + manual smoke test** | Phase 1 | Verifies auth + API rules end-to-end via curl/admin UI **before** any frontend work. Catches rule typos cheaply. |
| 3 | **Frontend pb.js + auth (login, RequireAuth, logout)** | Phase 2 (need a real user to log in as) | Auth layer is dependency for every subsequent frontend phase. Done **before** data refactor so the data layer can rely on `authStore.record.id`. |
| 4 | **Data layer refactor — `storage.js` async wrapper + page async/loading states** | Phase 3 (storage needs `authStore.record.id`) | Biggest mechanical refactor. Done **before** migration script so the script uses the same write path as the app. |
| 5 | **One-shot migration script** | Phase 4 (uses `storage.addItem`) | Imports Alex's existing data. Must happen before any real use, otherwise we double-enter. **Must** run from Alex's browser with the legacy localStorage. |
| 6 | **Roles (funcionario) + API rule hardening** | Phase 4 (need data in PB to test rules against) + decisions on §6.3/§6.4 | Rules are tightened **after** the happy path works as admin. Trying to write rules for two roles before the single-role path works is debugging hell. |
| 7 | **Realtime on ProductionQueue** | Phase 4 (collection populated) | Pure additive enhancement. Can be deferred without blocking anything. |
| 8 | **Backup automation + ops** | Phase 1 (need `/pb_data` volume) | Independent of frontend work but should not ship to "production use" until backups exist. Can run in parallel with Phases 3-7. |
| 9 | **Cloudflare Access cleanup** (per SPEC §6.6) | Phase 3 (need auth working) | Once PB auth gates the app, Access becomes redundant. Decided last to avoid lockout. |

**Critical sequencing notes:**

- Phases 1→2→3→4 are a **hard chain**. Each strictly depends on the previous.
- Phases 5, 6, 7, 8 can all be reordered **after** Phase 4. Recommended: 5 first (so Alex's data is in PB), then 6 (so funcionario can be onboarded with real data), then 7 (UX polish), then 8 (ops). But 8 can start anytime after Phase 1.
- **Do not** add the funcionario role before Phase 5. A funcionario logging in to an empty PB will reveal nothing about rule correctness.
- **Do not** enable realtime (Phase 7) before Phase 6 if funcionario role exists in dev — WS frames are filtered server-side by the same API rules, and a misconfigured rule will silently drop legitimate events, masking the bug.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| **OpenAI** | Server-side via existing Express (`api/server.js`) — unchanged | API key stays in Express env, never reaches browser. Don't move this to PocketBase hooks just because PB supports JS hooks — keeps blast radius small. |
| **Cloudflare** | DNS for `pb-promptfactory.*` subdomain; optionally Access in front of `/_/` admin UI only (SPEC §6.2 hybrid option recommended) | Putting Access in front of `/api/*` collides with PB's own auth and breaks the SDK. Hybrid (Access on `/_/` only) is the cleanest path. |
| **Coolify** | One new app definition (Docker image `ghcr.io/pocketbase/pocketbase` or built Dockerfile) + persistent volume mounted at `/pb_data` | Coolify-managed TLS via the platform's reverse proxy. |

### Internal Boundaries

| Boundary | Communication | Considerations |
|----------|---------------|----------------|
| SPA ↔ PocketBase | HTTPS REST + WSS realtime via JS SDK | CORS — set PB CORS to allow `https://prompt-factory.institutosintonia.com.br`. WSS needs `wss://` from same TLS cert. |
| SPA ↔ Express | HTTPS, same origin `/api/*` | No change. CORS doesn't apply (same origin). |
| Express ↔ PocketBase | **None.** Express is a dumb OpenAI relay. | Explicitly avoid Express becoming a "BFF" — would double the surface area for a single-tenant app. |
| PocketBase ↔ filesystem | `/pb_data` volume (SQLite + uploads) | Backup script reads this directory; PB process holds the SQLite file open — use PB's `pb_data` snapshot mechanism (or `litestream`/`sqlite3 .backup`) to avoid copying a half-written file. |
| Backup script ↔ destination | rsync over SSH to laptop or to another druska volume | Defined in Phase 8. Frequency target: hourly snapshot, daily off-host. |

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| **1-5 users (target v1)** | Current design is sufficient. SQLite on a single droplet handles this with room to spare. |
| **5-50 users (if Alex grows the team)** | Same architecture. Watch SQLite write contention (Production Queue updates during realtime bursts). PocketBase enables WAL mode by default, so this is unlikely to bite until much later. |
| **50+ users or multi-tenant** | Out of scope per SPEC. Would require revisiting: tenant isolation (separate PB instances per tenant vs. tenant_id column + rule layering), Postgres migration, separating compute from storage. **Not a v1 concern.** |

### Scaling Priorities (first things to watch)

1. **`/pb_data` volume size** — uploads + SQLite. Currently estimated <100MB. Alert at 1GB.
2. **WebSocket connection count** — PB handles thousands easily, but each connected device counts. Not a concern under 50 users.
3. **OpenAI Express endpoint latency** — independent of PB; existing batching in `server.js` already handles this.

---

## Anti-Patterns

### Anti-Pattern 1: Express as Data Proxy

**What people do:** Add `/api/personas`, `/api/scenarios` endpoints to Express that internally call PocketBase, so the frontend "talks to one backend."
**Why it's wrong:** Doubles latency, requires duplicating auth logic in Express, throws away PocketBase's realtime, makes the API rules pointless. Single-tenant app doesn't need a BFF.
**Do this instead:** SPA → PocketBase directly for data. SPA → Express only for OpenAI.

### Anti-Pattern 2: Frontend Role Checks Without Server Rules

**What people do:** `if (user.role === 'admin') showButton(...)` and assume that hiding the button is enough.
**Why it's wrong:** Anyone can call the PB API directly with curl. Frontend gating is UX only, never security.
**Do this instead:** Always write the API rule first. Frontend `if (role === 'admin')` is a UX hint, not a guard. Test rules via PB admin "test rule" feature or via curl from an incognito session.

### Anti-Pattern 3: Subscribing Globally in App.jsx

**What people do:** `pb.collection('generated_prompts').subscribe('*', ...)` at the top of `App.jsx` "so everyone gets updates."
**Why it's wrong:** Listener never unsubscribes, reconnect storms on auth changes, can't filter per-route, leaks across logouts (showing previous user's data flicker post-login).
**Do this instead:** Subscribe in the component that displays the data, via `useRealtimeCollection`. Cleanup runs on unmount.

### Anti-Pattern 4: Editing Schema in Admin UI Only

**What people do:** Click around in `/_/` to add a field, never write a migration. Production drifts from dev.
**Why it's wrong:** No git history of schema changes, no way to spin up a fresh dev PB matching prod, no review on rule changes.
**Do this instead:** Use the admin UI to design the change, then export the migration JS to `pb_migrations/` and commit. Or run PB locally with `--dev` so every UI change auto-generates a migration file.

### Anti-Pattern 5: `setCollection` Bulk Overwrites

**What people do:** Port the old `setCollection(key, fullArray)` API to PB by deleting all and re-creating. Easy mental model, terrible idea.
**Why it's wrong:** Loses IDs (breaks foreign keys like `persona_id` in `generated_prompts`), explodes realtime events, races with other devices.
**Do this instead:** Find all `setCollection` callers, refactor each to specific `addItem`/`updateItem`/`deleteItem` calls. Remove the export. (The compat shim above intentionally omits `setCollection` to force this refactor.)

### Anti-Pattern 6: Auth-Aware Data Components

**What people do:** Every page checks `if (!pb.authStore.isValid) return <Login/>`.
**Why it's wrong:** Repeats logic everywhere; one missed check leaks the page; doesn't preserve deep links.
**Do this instead:** `<RequireAuth>` at the route layer (Pattern 3). Pages assume they're authenticated.

### Anti-Pattern 7: Storing OpenAI Key in PocketBase Hooks

**What people do:** "PB has JS hooks, let's move OpenAI calls there and kill Express."
**Why it's wrong:** Re-architecting a working OpenAI proxy is explicit SPEC out-of-scope (§4). Extends scope, breaks the Express health endpoint other tooling may depend on, and the key handling is already correct in Express.
**Do this instead:** Express keeps OpenAI. PocketBase keeps data. Two-process simplicity.

---

## Sources

- **Context7 `/websites/pocketbase_io`** — API rules syntax (`@request.auth.id`, `@request.auth.role`, ownership/role patterns), confirmed verbatim above. HIGH confidence.
- **Context7 `/pocketbase/js-sdk`** — `authStore.onChange`, `BaseAuthStore` API, `pb.collection(name).subscribe(topic, callback)` returning `UnsubscribeFunc`, `AsyncAuthStore`. HIGH confidence.
- **PocketBase official docs** — https://pocketbase.io/docs/api-rules-and-filters, https://pocketbase.io/docs/collections, https://pocketbase.io/docs/going-to-production/, https://pocketbase.io/docs/js-migrations/. HIGH confidence.
- **Local source** — `/home/alex/projects/prompt-factory/src/lib/storage.js` (current public API to preserve), `/home/alex/projects/prompt-factory/api/server.js` (Express to retain unchanged). HIGH confidence.
- **SPEC** — `/home/alex/projects/prompt-factory-db/SPEC.md` §5 (architecture proposals extended here), §6 (pending decisions referenced).

---
*Architecture research for: React+Vite SPA + Express (OpenAI relay) + PocketBase migration, single-tenant*
*Researched: 2026-05-24*
