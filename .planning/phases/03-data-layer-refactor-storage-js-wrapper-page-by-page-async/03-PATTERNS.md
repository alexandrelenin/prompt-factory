# Phase 3: Data Layer Refactor (storage.js Wrapper + Page-by-Page Async) — Pattern Map

**Mapped:** 2026-05-27
**Files analyzed:** 19 (5 new + 14 modified/deleted) in `/home/alex/projects/prompt-factory/`
**Analogs found:** 19 / 19 (every file has a direct analog inside the same repo — this is a refactor, not greenfield code)

> All file paths in this document are absolute paths inside the sibling repo `/home/alex/projects/prompt-factory/`. Planning artifacts live in `/home/alex/projects/prompt-factory-db/`; no code is written here.

---

## File Classification

| New/Modified File | Op | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|----|------|-----------|----------------|---------------|
| `src/lib/storage.js` | rewrite | service (data-access wrapper) | request-response (CRUD) | `src/lib/storage.js` (current sync impl) + `src/lib/pb.js` | exact (same file, contract preserved) |
| `src/lib/useCollection.js` | new | hook (data-fetch) | request-response | `src/components/RequireAuth.jsx` (useEffect + cleanup + authStore subscription) | role-match (effect+cleanup pattern) |
| `src/lib/pbError.js` | new | utility (error mapping) | transform | `src/pages/Login.jsx` lines 36-46 (PB error → PT message) | role-match (same mapping shape) |
| `src/components/ErrorBoundary.jsx` | new | component (class) | event-driven (lifecycle) | `src/components/Layout.jsx` (top-level chrome + lucide icon + CTA buttons) | role-match (visual layout) |
| `src/components/LoadingState.jsx` | new | component | render-only | `src/pages/Login.jsx` lines 90-97 (Loader2 + label pattern) | role-match (Loader2 idiom) |
| `src/components/ErrorState.jsx` | new | component | render-only | `src/pages/Login.jsx` line 89 (`text-brand-red`) + `src/pages/ProductionQueue.jsx` lines 240-243 (`.card text-center py-12`) | composite |
| `src/components/EmptyState.jsx` | new | component | render-only | `src/pages/ProductionQueue.jsx` lines 240-243 (existing empty-state) | exact |
| `src/components/Layout.jsx` | modify | component (chrome) | render-only | self — wrap `<Outlet/>` line 100 | exact |
| `src/App.jsx` | modify | route tree | event-driven | self — remove `seedDatabase`/`expandDatabase` calls | exact |
| `src/pages/ProductionQueue.jsx` | refactor (canary) | page | request-response + optimistic mutation | self (current sync impl) + `src/pages/Login.jsx` (async submit + try/catch) | composite |
| `src/pages/Personas.jsx` | refactor | page (list+modal) | CRUD | `src/pages/ProductionQueue.jsx` (post-canary) | exact (after canary) |
| `src/pages/Pages.jsx` | refactor | page (list+modal, 2 collections) | CRUD | `src/pages/Personas.jsx` (post-refactor) | exact |
| `src/pages/Scenarios.jsx` | refactor | page (list+modal, 2 collections) | CRUD | `src/pages/Pages.jsx` (post-refactor) | exact |
| `src/pages/Speeches.jsx` | refactor | page (list+modal+bulk AI add) | CRUD + bulk-insert | `src/pages/Personas.jsx` (single collection) + canary's Promise.all sketch | composite |
| `src/pages/Outfits.jsx` | refactor | page (list+modal, 2 collections) | CRUD | `src/pages/Pages.jsx` (post-refactor) | exact |
| `src/pages/TechnicalSpecs.jsx` | refactor | page (list+modal) | CRUD | `src/pages/Personas.jsx` (post-refactor) | exact |
| `src/pages/GeneratedPrompts.jsx` | refactor | page (3 collections, edit/delete) | CRUD | `src/pages/ProductionQueue.jsx` (post-canary) | exact |
| `src/pages/Dashboard.jsx` | refactor | page (computed, 2 collections) | request-response | `src/pages/ProductionQueue.jsx` (post-canary, useMemo over data) | role-match |
| `src/pages/PromptGenerator.jsx` | refactor | page (form, 6 collections + 1 write) | CRUD | `src/pages/ProductionQueue.jsx` (multi-collection) + Login.jsx (form submit) | composite |
| `src/pages/BulkGenerator.jsx` | refactor | page (form, 6 collections + bulk writes) | bulk-insert | `src/pages/PromptGenerator.jsx` (post-refactor) + Promise.all sketch | composite |
| `src/pages/ProductionCalendar.jsx` | refactor | page (read-only, 2 collections) | request-response | `src/pages/Dashboard.jsx` (post-refactor) | exact |
| `src/lib/promptEngine.js` | refactor | utility (business logic) | request-response | self (sync) → async getCollection | exact (mechanical) |
| `src/lib/seedData.js` | DELETE | n/a | n/a | n/a | n/a |
| `src/lib/expandData.js` | DELETE | n/a | n/a | n/a | n/a |

---

## Pattern Assignments

### 1. `src/lib/storage.js` (service, CRUD)

**Analog:** `/home/alex/projects/prompt-factory/src/lib/storage.js` (existing sync impl) + `/home/alex/projects/prompt-factory/src/lib/pb.js` (singleton + afterSend)

**Existing public-API contract to preserve** (`src/lib/storage.js` lines 3-41):
```javascript
// CURRENT (sync, localStorage) — function NAMES must survive the rewrite
export function getCollection(key) { ... returns array ... }
export function setCollection(key, data) { ... REMOVED in Phase 3 ... }
export function getById(key, id) { ... returns item|undefined → will THROW 404 ... }
export function addItem(key, item) { ... returns item ... }
export function updateItem(key, id, updates) { ... returns item|null → will THROW 404 ... }
export function deleteItem(key, id) { ... void ... }
export function generateId() { ... KEPT with TODO(phase-4) ... }
export function isSeeded() { ... KEPT with TODO(phase-4) ... }
export function markSeeded() { ... KEPT with TODO(phase-4) ... }
```

**Import pattern** (from `src/lib/pb.js` line 1, used by `src/components/Layout.jsx` line 8 + `src/components/RequireAuth.jsx` line 3 + `src/pages/Login.jsx` line 4):
```javascript
import pb from './pb'   // when inside src/lib/
import pb from '../lib/pb'  // when inside src/components/ or src/pages/
```

**Auth-aware write pattern** (from `src/components/Layout.jsx` line 28 — canonical `.record` accessor; also `src/components/RequireAuth.jsx` line 10 `pb.authStore.isValid`):
```javascript
// Layout.jsx:28
const userEmail = pb.authStore.record?.email || ''
```
→ Storage wrapper uses the same `pb.authStore.record?.id` pattern, **read lazily inside `injectOwner()` on every call** — never at module scope (see Pitfall 2 in RESEARCH.md).

**Error type to expect from PB SDK** (from `src/pages/Login.jsx` lines 36-46 — only existing PB-error catch site in repo):
```javascript
} catch (err) {
  if (err?.status === 400) {
    setError('Email ou senha inválidos')
  } else {
    setError('Não foi possível conectar. Tente novamente em alguns segundos.')
  }
}
```
→ Phase 3 generalizes this `err?.status` switch into `src/lib/pbError.js` (see below).

**setCollection caller refactor table** (verified via grep on 2026-05-27 — see RESEARCH.md "setCollection Caller Triage"):

| File | Lines | Current pattern | Refactor |
|------|-------|-----------------|----------|
| `src/pages/Pages.jsx` | 25, 41 | `setCollection('pages', updated)` after array .map/.filter | per-record `await updateItem` / `await deleteItem` |
| `src/pages/Personas.jsx` | 27, 43 | same | same |
| `src/pages/Scenarios.jsx` | 48, 64 | same | same (no owner — `scenarios` excluded from injectOwner) |
| `src/pages/Speeches.jsx` | 67, 93, 109 | save + delete + AI-bulk-add | line 67 → `Promise.all(aiSpeeches.map(s => addItem('speeches', s)))` |
| `src/pages/Outfits.jsx` | 30, 46 | same | per-record |
| `src/pages/TechnicalSpecs.jsx` | 23, 39 | same | per-record |
| `src/pages/GeneratedPrompts.jsx` | 39, 46 | edit + delete | per-record |
| `src/pages/BulkGenerator.jsx` | 109, 360 | `setCollection('generated_prompts', [...existing, ...toSave])` (30-60 records) | `await Promise.all(toSave.map(p => addItem('generated_prompts', p)))` |
| `src/lib/seedData.js` | 83-89 | first-run localStorage seed | **DELETE FILE** + remove `App.jsx` line 18 import + line 23 call |
| `src/lib/expandData.js` | 654, 662, 671, 681, 690 | growth seed | **DELETE FILE** + remove `App.jsx` line 19 import + line 24 call |

**Owned-collections module constant** (from Phase 1 schema decisions, recorded in CONTEXT.md D-08):
```javascript
const OWNED = new Set([
  'pages', 'personas', 'outfits', 'technical_specs', 'speeches', 'generated_prompts'
])
// NOT owned: 'scenarios' (shared catalog, SCHEMA-04), 'users' (IS the owner)
```

---

### 2. `src/lib/useCollection.js` (hook, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/components/RequireAuth.jsx` (only existing useEffect-with-cleanup + pb.authStore pattern in repo)

**Imports pattern** (RequireAuth.jsx lines 1-3):
```javascript
import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import pb from '../lib/pb'
```
→ useCollection.js imports: `useState, useEffect, useCallback` + `pb from './pb'` + `mapPbError from './pbError'` (no router imports — pure data hook).

**Effect-with-cleanup pattern** (RequireAuth.jsx lines 14-17 + 23-29 — canonical example of `useEffect + return () => cleanup()` in this codebase):
```javascript
// RequireAuth.jsx:14
useEffect(() => {
  const unsub = pb.authStore.onChange(() => setAuthValid(pb.authStore.isValid))
  return () => unsub()
}, [])

// RequireAuth.jsx:23
useEffect(() => {
  if (!authValid) return
  const id = setInterval(() => {
    pb.collection('users').authRefresh().catch(() => {})
  }, 30 * 60 * 1000)
  return () => clearInterval(id)
}, [authValid])
```
→ useCollection follows the same cleanup-via-return shape, but the cleanup contains:
1. `cancelled = true` (setState guard)
2. `pb.cancelRequest(uniqueRequestKey)` (SDK abort — NOT `AbortController`, per RESEARCH.md "Auto-cancel vs AbortController")

**SDK call shape** (the canonical pattern from RESEARCH.md Pattern 1, anchored to the SDK API used live in `RequireAuth.jsx:26` — `pb.collection('users').authRefresh()`):
```javascript
pb.collection(name).getFullList({ filter, sort, requestKey })
```
→ NEVER pass `signal:` — the SDK overwrites it. Use a unique `requestKey` per effect run.

**Existing useMemo-over-collection pattern that must remain compatible** (ProductionQueue.jsx lines 28-30, 38-50, 64-75):
```javascript
const personas = useMemo(() => getCollection('personas'), [])
const filtered = useMemo(() => {
  let result = prompts
  if (filterStatus) result = result.filter(p => p.status === filterStatus)
  // ...
  return result.sort((a, b) => a.production_date.localeCompare(b.production_date))
}, [prompts, filterStatus, filterDate, filterPage])
```
→ After refactor, `prompts` comes from `useCollection('generated_prompts').data` and the `useMemo` blocks operate on that array. Empty/null guards: pages render `<LoadingState/>` before the `useMemo` blocks would see null, so `data` is always an array when filter logic runs.

---

### 3. `src/lib/pbError.js` (utility, transform)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/Login.jsx` lines 36-46 (the ONE existing PB-error-mapping site in the codebase)

**Mapping shape to copy** (Login.jsx:36-46):
```javascript
} catch (err) {
  if (err?.status === 400) {
    setError('Email ou senha inválidos')
  } else {
    setError('Não foi possível conectar. Tente novamente em alguns segundos.')
  }
  setSubmitting(false)
}
```

**Phase-3 generalization** (UI-SPEC §Copywriting Contract lines 113-114 + RESEARCH.md Example 3 — copy text is LOCKED by UI-SPEC; do not invent strings):
```javascript
export function mapPbError(err) {
  const status = err?.status
  if (err?.isAbort) return { message: '', status: 0 }
  if (status === 401) return { message: 'Sua sessão expirou', status }
  if (status === 403) return { message: 'Você não tem permissão para ver esses dados', status }
  if (status === 404) return { message: 'Registro não encontrado', status }
  if (status >= 500)  return { message: 'O servidor demorou muito para responder', status }
  if (status === 0 || !status) return { message: 'Sem conexão com o servidor', status: 0 }
  return { message: 'Não foi possível carregar', status: status || 0 }
}
```

**isAbort handling** — the SDK's `ClientResponseError` carries `.isAbort = true` when cancelled by `pb.cancelRequest` (RESEARCH.md "Auto-cancel vs AbortController"). Hook and pages MUST treat this as a no-op, not an error.

---

### 4. `src/components/ErrorBoundary.jsx` (component, lifecycle)

**Analog:** `/home/alex/projects/prompt-factory/src/components/Layout.jsx` (only top-level chrome component with the same visual vocabulary as the fallback) + UI-SPEC §Copywriting Contract lines 116-119 (locked copy).

**Existing layout pattern to mirror** (Layout.jsx lines 35-103 — uses `bg-dark-800`, `border border-dark-600`, lucide icons, `.btn-primary`/`.btn-secondary` semantics):
```jsx
// Layout.jsx — chrome shape we mirror for ErrorBoundary fallback
<div className="flex h-screen overflow-hidden">
  <aside className="bg-dark-800 border-r border-dark-600 ...">
    <Factory className="w-7 h-7 text-brand-primary" />
    <h1 className="text-lg font-bold text-white">Prompt Factory</h1>
    ...
  </aside>
  <main className="flex-1 overflow-y-auto">
    <div className="p-6">
      <Outlet />     {/* ← ErrorBoundary wraps THIS, see modification below */}
    </div>
  </main>
</div>
```

**ErrorBoundary class-component shape** (canonical from RESEARCH.md Pattern 3; React's API requires a class, only class in the repo to-be):
```javascript
import { Component } from 'react'
import { AlertOctagon } from 'lucide-react'

export default class ErrorBoundary extends Component {
  state = { hasError: false }
  static getDerivedStateFromError(_error) { return { hasError: true } }
  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack)
  }
  render() {
    if (!this.state.hasError) return this.props.children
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

**Class definitions to reuse from `src/index.css`** (lines 25-50 — all already in the app, NO new CSS in this phase):
- `.card` → `bg-dark-800 border border-dark-600 rounded-xl p-5`
- `.btn-primary` → `px-4 py-2 bg-brand-primary hover:bg-brand-secondary text-white font-medium rounded-lg transition-colors`
- `.btn-secondary` → `px-4 py-2 bg-dark-600 hover:bg-dark-500 text-white font-medium rounded-lg transition-colors`
- `.btn-danger` → `px-4 py-2 bg-brand-red/20 hover:bg-brand-red/30 text-brand-red font-medium rounded-lg transition-colors`

---

### 5. `src/components/LoadingState.jsx` (component, render-only)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/Login.jsx` lines 90-97 (the canonical Loader2 spinner + label idiom — only existing inline-loading site in the repo)

**Pattern to copy** (Login.jsx:90-97):
```jsx
<button
  type="submit"
  disabled={submitting}
  className="w-full bg-brand-primary hover:bg-brand-secondary text-dark-900 font-medium text-sm rounded-lg py-2.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
>
  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
  {submitting ? 'Entrando…' : 'Entrar'}
</button>
```
→ Key tokens to keep: `<Loader2 className="w-4 h-4 animate-spin" />`, ellipsis character `…` (NOT `...`), `gap-2` spacing.

**UI-SPEC contract** (UI-SPEC line 108, 146):
- Inline-card variant: `<LoadingState label="Carregando…" />` → Loader2 (`text-brand-primary animate-spin`) + label (`text-gray-400 text-sm`).
- Initial-page variant: `<LoadingState label="Carregando prompts…" />` — same component, label varies per collection.

---

### 6. `src/components/ErrorState.jsx` (component, render-only)

**Analog (visual container):** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` lines 240-243 (existing `.card text-center py-12` empty pattern — same outer shape).
**Analog (error color + inline text):** `/home/alex/projects/prompt-factory/src/pages/Login.jsx` line 89 (`<p className="text-sm text-brand-red">{error}</p>`).

**Composite pattern** (synthesized from both analogs + UI-SPEC line 94):
```jsx
import { AlertCircle } from 'lucide-react'

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="card text-center py-12 border border-brand-red/30">
      <AlertCircle className="w-10 h-10 text-brand-red mx-auto mb-3" />
      <h3 className="text-lg font-bold text-white mb-2">Não foi possível carregar</h3>
      <p className="text-sm text-gray-400 mb-6">
        {message}. Verifique sua conexão e tente novamente.
      </p>
      {onRetry && (
        <button onClick={onRetry} className="btn-primary">
          Tentar novamente
        </button>
      )}
    </div>
  )
}
```
→ The `.card` class (`bg-dark-800 border border-dark-600 rounded-xl p-5`) provides the dark surface; the additional `border border-brand-red/30` matches UI-SPEC line 94. Copy strings are locked by UI-SPEC §Copywriting Contract — do not paraphrase.

---

### 7. `src/components/EmptyState.jsx` (component, render-only)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` lines 240-243 (existing empty-state — preserve verbatim style):
```jsx
{prompts.length === 0 ? (
  <div className="card text-center py-12">
    <p className="text-gray-500">Nenhum prompt salvo. Gere prompts no <span className="text-brand-primary">Bulk Generator</span> e salve.</p>
  </div>
) : (
```

**Component shape** (extends the existing pattern to accept icon + heading + body — UI-SPEC line 148):
```jsx
export default function EmptyState({ icon: Icon, heading, body }) {
  return (
    <div className="card text-center py-12">
      {Icon && <Icon className="w-10 h-10 text-gray-500 mx-auto mb-3" />}
      <h3 className="text-sm font-medium text-gray-400 mb-1">{heading}</h3>
      <p className="text-sm text-gray-500">{body}</p>
    </div>
  )
}
```
→ Outer `.card text-center py-12` matches the existing ProductionQueue empty-state EXACTLY. `text-gray-500` body matches the existing copy color.

---

### 8. `src/components/Layout.jsx` (modify — wrap Outlet)

**Analog:** self. Current shape at lines 92-102:
```jsx
<main className="flex-1 overflow-y-auto">
  <header className="sticky top-0 z-30 bg-dark-900/80 backdrop-blur-sm border-b border-dark-600 px-5 py-3 lg:hidden">
    <button onClick={() => setSidebarOpen(true)}>
      <Menu className="w-6 h-6" />
    </button>
  </header>
  <div className="p-6">
    <Outlet />
  </div>
</main>
```

**Modification** — insert `<ErrorBoundary>` around `<Outlet/>` (line 100):
```jsx
import ErrorBoundary from './ErrorBoundary'   // add to imports near line 8

<div className="p-6">
  <ErrorBoundary>
    <Outlet />
  </ErrorBoundary>
</div>
```
→ ErrorBoundary sits INSIDE Layout so sidebar persists when a page throws (D-09 behavior #5). Auth gate (`<RequireAuth>` in App.jsx:30) stays OUTSIDE — a thrown render doesn't drop the user to /login.

---

### 9. `src/App.jsx` (modify — remove seed calls)

**Analog:** self. Lines 18-25 to remove:
```javascript
// REMOVE these two imports (lines 18-19):
import { seedDatabase } from './lib/seedData'
import { expandDatabase } from './lib/expandData'

// REMOVE this useEffect entirely (lines 22-25):
useEffect(() => {
  seedDatabase()
  expandDatabase()
}, [])
```
→ Phase 4 owns initial-data import. Removing these eliminates two lib files cleanly.

---

### 10. `src/pages/ProductionQueue.jsx` (canary — refactor)

**Analog:** self (most complex existing page — 4 collections, optimistic mutation, filter/sort/group, modal). Patterns to reuse from current code:

**Multi-collection memo block** (current lines 28-30, replaced with hooks):
```javascript
// BEFORE (lines 28-30):
const personas = useMemo(() => getCollection('personas'), [])
const pages = useMemo(() => getCollection('pages'), [])
const scenarios = useMemo(() => getCollection('scenarios'), [])

// AFTER (D-02 — N independent useCollection calls):
const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts')
const { data: personas } = useCollection('personas')
const { data: pages } = useCollection('pages')
const { data: scenarios } = useCollection('scenarios')
```

**State guard pattern** to insert BEFORE the existing render (between lines 169 and 170):
```jsx
if (lPrompts) return <LoadingState label="Carregando prompts…" />
if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />
```
→ Primary drives page-level loading (D-02). Auxiliary errors are non-fatal — guard lookups with `personas?.find(...)?.persona_name ?? id`.

**Optimistic mutation pattern** (current `advanceStatus` lines 77-84, refactored per RESEARCH.md Pitfall 5):
```javascript
// BEFORE (lines 77-84):
function advanceStatus(id) {
  const prompt = prompts.find(p => p.id === id)
  if (!prompt) return
  const nextStatus = prompt.status === 'generated' ? 'video_ready'
    : prompt.status === 'video_ready' ? 'posted' : 'posted'
  updateItem('generated_prompts', id, { status: nextStatus, used_at: nextStatus === 'posted' ? new Date().toISOString() : prompt.used_at })
  setPrompts(getCollection('generated_prompts'))
}

// AFTER (D-09 #4 — optimistic + rollback):
const [pending, setPending] = useState({})
const [inlineError, setInlineError] = useState('')

async function advanceStatus(id) {
  const prev = prompts.find(p => p.id === id)
  if (!prev) return
  const nextStatus = prev.status === 'generated' ? 'video_ready' : 'posted'
  setPending(m => ({ ...m, [id]: { status: nextStatus } }))
  try {
    await updateItem('generated_prompts', id, {
      status: nextStatus,
      used_at: nextStatus === 'posted' ? new Date().toISOString() : prev.used_at
    })
    setPending(m => { const { [id]: _, ...rest } = m; return rest })
    refetchPrompts()
  } catch (err) {
    setPending(m => { const { [id]: _, ...rest } = m; return rest })
    setInlineError(mapPbError(err).message)
  }
}
```
→ When rendering status pill (line 286), the displayed status becomes `pending[p.id]?.status ?? p.status`.

**Bulk-update pattern** for `markDayPosted` (current lines 141-149):
```javascript
// BEFORE:
function markDayPosted(date) {
  const dayPrompts = prompts.filter(p => p.production_date === date)
  for (const p of dayPrompts) {
    if (p.status !== 'posted') {
      updateItem('generated_prompts', p.id, { status: 'posted', used_at: new Date().toISOString() })
    }
  }
  setPrompts(getCollection('generated_prompts'))
}

// AFTER:
async function markDayPosted(date) {
  const dayPrompts = prompts.filter(p => p.production_date === date && p.status !== 'posted')
  try {
    await Promise.all(dayPrompts.map(p =>
      updateItem('generated_prompts', p.id, { status: 'posted', used_at: new Date().toISOString() })
    ))
    refetchPrompts()
  } catch (err) {
    setInlineError(mapPbError(err).message)
    refetchPrompts()  // reconcile partial successes
  }
}
```

---

### 11. `src/pages/Personas.jsx` (refactor — first non-canary)

**Analog:** `src/pages/ProductionQueue.jsx` (post-canary) for the data-layer shape; `src/pages/Personas.jsx` (current) for the form/modal markup which is preserved verbatim.

**Current load pattern** (lines 12-17):
```javascript
const [personas, setPersonas] = useState([])
// ...
useEffect(() => { setPersonas(getCollection('personas')) }, [])
```

**Refactor** (mechanical):
```javascript
const { data: personas, loading, error, refetch } = useCollection('personas')

if (loading) return <LoadingState label="Carregando personas…" />
if (error)   return <ErrorState message={error.message} onRetry={refetch} />
if (personas.length === 0) return (
  <EmptyState
    icon={User}
    heading="Nenhuma persona ainda"
    body='Crie uma persona pelo botão "Nova Persona" acima.'
  />
)
```

**Save handler** (lines 19-32 — replace the `setCollection` pattern):
```javascript
// BEFORE:
function save() {
  if (!form.persona_name || !form.persona_id) return
  let updated
  if (editing) {
    updated = personas.map(p => p.id === editing.id ? { ...p, ...form, age: parseInt(form.age) || 0 } : p)
  } else {
    updated = [...personas, { id: generateId(), ...form, age: parseInt(form.age) || 0 }]
  }
  setCollection('personas', updated)
  setPersonas(updated)
  setShowModal(false)
  setEditing(null)
  setForm(emptyForm)
}

// AFTER (uses storage wrappers; PB assigns id):
async function save() {
  if (!form.persona_name || !form.persona_id) return
  const payload = { ...form, age: parseInt(form.age) || 0 }
  try {
    if (editing) await updateItem('personas', editing.id, payload)
    else         await addItem('personas', payload)
    refetch()
    setShowModal(false)
    setEditing(null)
    setForm(emptyForm)
  } catch (err) {
    setInlineError(mapPbError(err).message)
  }
}
```

**Delete handler** (lines 40-45 — preserve native confirm per UI-SPEC §Destructive Actions):
```javascript
// BEFORE:
function handleDelete(id) {
  if (!confirm('Deletar esta persona?')) return
  const updated = personas.filter(p => p.id !== id)
  setCollection('personas', updated)
  setPersonas(updated)
}

// AFTER:
async function handleDelete(id) {
  if (!confirm('Deletar esta persona?')) return
  try {
    await deleteItem('personas', id)
    refetch()
  } catch (err) {
    setInlineError('Não foi possível deletar. Tente novamente.')
    refetch()  // reconcile with server truth
  }
}
```

---

### 12–17. `src/pages/{Pages,Scenarios,Speeches,Outfits,TechnicalSpecs,GeneratedPrompts}.jsx` (mechanical list-page refactor)

**Analog for all six:** `src/pages/Personas.jsx` (post-refactor). The diff is mechanical:

| File | Collections used | Notes |
|------|------------------|-------|
| `Pages.jsx` | `pages` (primary), `personas` (dropdown) | 2× useCollection; loading guard on `pages` only |
| `Scenarios.jsx` | `scenarios` (primary), `personas` (dropdown) | `scenarios` is NOT owned — storage wrapper skips owner injection automatically |
| `Speeches.jsx` | `speeches` (primary) + `personas` (dropdown) | Line 67's AI bulk-add: `await Promise.all(aiSpeeches.map(s => addItem('speeches', s))); refetch()` |
| `Outfits.jsx` | `outfits` (primary), `personas` (dropdown) | identical to Pages.jsx |
| `TechnicalSpecs.jsx` | `technical_specs` (primary) | single-collection, identical to Personas.jsx |
| `GeneratedPrompts.jsx` | `generated_prompts` (primary), `pages`, `personas` (display) | 3× useCollection; edit modal uses `await updateItem`; delete uses `await deleteItem` |

**Form patterns** to preserve verbatim from each current file: modal markup, `.label`/`.input-field`/`.select-field` classes, button copy ("Salvar", "Cancelar", "Nova {entidade}"). No UI changes in this phase beyond the four state components.

---

### 18. `src/pages/Dashboard.jsx` (refactor — computed page)

**Analog:** current `Dashboard.jsx` (computation shape preserved) + `ProductionQueue.jsx` (post-canary, multi-collection pattern).

**Current sync compute** (lines 7-35):
```javascript
const stats = useMemo(() => {
  const prompts = getCollection('generated_prompts')
  const pages = getCollection('pages')
  // ... compute totalToday, pending, used, approved, byPage ...
}, [])
```

**Refactor** — replace inline `getCollection` reads with hook results; recompute via `useMemo([prompts, pages])`:
```javascript
const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts')
const { data: pages,   loading: lPages,   error: ePages }                        = useCollection('pages')

if (lPrompts || lPages) return <LoadingState label="Carregando dashboard…" />
if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />
// ePages can degrade silently (byPage section just shows empty) — non-fatal

const stats = useMemo(() => {
  const today = new Date().toISOString().split('T')[0]
  const todayPrompts = prompts.filter(p => p.production_date === today)
  // ... existing compute, unchanged ...
}, [prompts, pages])
```
→ Dashboard has no Empty state (UI-SPEC line 172 — `n/a (computes from other collections)`).

---

### 19. `src/pages/PromptGenerator.jsx` + `BulkGenerator.jsx` (refactor — form pages)

**Analog:** `ProductionQueue.jsx` (post-canary, multi-collection) + `Login.jsx` (async form submit with try/catch — lines 29-47).

**Form submit pattern from Login.jsx:29-47** (the existing async-form template to follow):
```javascript
async function handleSubmit(e) {
  e.preventDefault()
  setError('')
  setSubmitting(true)
  try {
    await pb.collection('users').authWithPassword(email, password)
    navigate(next, { replace: true })
  } catch (err) {
    if (err?.status === 400) { setError('Email ou senha inválidos') }
    else { setError('Não foi possível conectar. Tente novamente em alguns segundos.') }
    setSubmitting(false)
  }
}
```
→ For PromptGenerator/BulkGenerator: same `setSubmitting + try/catch + setError(mapPbError(err).message)` shape. Submit button uses Loader2 + `{submitting ? 'Salvando…' : 'Salvar'}` per UI-SPEC line 120.

**BulkGenerator's bulk-insert** — RESEARCH.md "setCollection Caller Triage" line 360 (write of 30-60 records):
```javascript
// BEFORE (BulkGenerator.jsx:358-360):
const existing = getCollection('generated_prompts')
// ...
setCollection('generated_prompts', [...existing, ...toSave])

// AFTER (parallel inserts; PB assigns IDs):
try {
  setSubmitting(true)
  await Promise.all(toSave.map(p => addItem('generated_prompts', p)))
  refetchPrompts()  // if a useCollection('generated_prompts') is on the page
  // ...success UX...
} catch (err) {
  setError(mapPbError(err).message)
} finally {
  setSubmitting(false)
}
```
→ If PB rate-limiter triggers on 60 parallel inserts (Assumption A2 in RESEARCH.md), switch to chunked sequential. Not a Phase 3 blocker.

---

### 20. `src/pages/ProductionCalendar.jsx` (refactor — read-only)

**Analog:** `Dashboard.jsx` (post-refactor). Two `useCollection` calls (`pages`, `generated_prompts`), no writes, no Empty state (calendar always renders, even with zero prompts — empty cells).

---

### 21. `src/lib/promptEngine.js` (refactor — async exports)

**Analog:** self. Current sync calls at lines 146, 178, 182-187:
```javascript
const prompts = getCollection('generated_prompts')
// ...
const pages = getCollection('pages')
const personas = getCollection('personas')
const scenarios = getCollection('scenarios')
const speeches = getCollection('speeches')
const outfits = getCollection('outfits')
const technicalSpecs = getCollection('technical_specs')
const prompts = getCollection('generated_prompts')
```

**Refactor:** add `await` to each call; mark the containing exported functions `async`. Callers (PromptGenerator, BulkGenerator) become Wave 3 work and must `await` promptEngine's exports.

---

## Shared Patterns

### Authentication / Auth-State Access
**Source:** `src/lib/pb.js` (singleton) + `src/components/Layout.jsx:28` (canonical accessor) + `src/components/RequireAuth.jsx:10` (gate)
**Apply to:** `src/lib/storage.js` (owner injection), every page (no direct access needed — RequireAuth guarantees `authStore.isValid` upstream)
```javascript
import pb from '../lib/pb'      // singleton — NEVER `new PocketBase()`
const ownerId = pb.authStore.record?.id   // LAZY read on each call, NEVER captured at module scope
```

### Error Handling Wrapper
**Source:** `src/pages/Login.jsx:36-46` (generalized into `src/lib/pbError.js`)
**Apply to:** every async storage call + every useCollection call (through the hook).
```javascript
try {
  await addItem('personas', payload)
  refetch()
} catch (err) {
  setInlineError(mapPbError(err).message)
}
```
**Locked copy** (UI-SPEC §Copywriting Contract — do NOT invent strings):
- 401 → `Sua sessão expirou`
- 403 → `Você não tem permissão para ver esses dados`
- 404 → `Registro não encontrado`
- 5xx → `O servidor demorou muito para responder`
- network/0 → `Sem conexão com o servidor`
- fallback → `Não foi possível carregar`

### Loading-Spinner Idiom
**Source:** `src/pages/Login.jsx:95-96`
**Apply to:** `LoadingState` component + every submit button across the 13 pages.
```jsx
{submitting && <Loader2 className="w-4 h-4 animate-spin" />}
{submitting ? 'Salvando…' : 'Salvar'}      // ellipsis character, not three dots
```

### useEffect Cleanup Idiom
**Source:** `src/components/RequireAuth.jsx:14-17, 23-29`
**Apply to:** `useCollection` hook (only async-fetch consumer in Phase 3).
```javascript
useEffect(() => {
  // setup
  return () => {
    // cleanup — runs on unmount AND on StrictMode double-mount
  }
}, [deps])
```

### Card / Button Class Reuse
**Source:** `src/index.css:25-50`
**Apply to:** all four new state components + ErrorBoundary fallback.
- Card surface: `.card` (= `bg-dark-800 border border-dark-600 rounded-xl p-5`)
- Primary CTA: `.btn-primary` (retry, recarregar)
- Secondary CTA: `.btn-secondary` (voltar)
- Form inputs (unchanged in Phase 3): `.input-field`, `.select-field`, `.label`

### Destructive Confirmation
**Source:** `src/pages/Personas.jsx:41` (and 6 sibling pages)
**Apply to:** every `deleteItem` caller across the 13 pages — keep native `window.confirm()` in v1 per UI-SPEC §Destructive Actions.
```javascript
async function handleDelete(id) {
  if (!confirm('Deletar esta persona?')) return
  try { await deleteItem('personas', id); refetch() }
  catch { setInlineError('Não foi possível deletar. Tente novamente.'); refetch() }
}
```

### `useMemo` Filter/Sort Over Hook Data
**Source:** `src/pages/ProductionQueue.jsx:38-75` (existing — preserved verbatim, just operates on hook data instead of `useState` data)
**Apply to:** every page that currently does client-side filter/sort. The dep array switches from `[prompts, ...]` (where `prompts` was a useState) to `[prompts, ...]` (where `prompts` is `useCollection().data`). The hook returns a stable reference when nothing changes, so memo invalidation behaves correctly.

---

## No Analog Found

| File | Role | Reason |
|------|------|--------|
| (none) | — | Every Phase-3 file has either an exact self-analog (refactor of existing file) or a strong role-match within `prompt-factory`. This is a refactor of an existing codebase — no greenfield patterns required. |

---

## Metadata

**Analog search scope:**
- `/home/alex/projects/prompt-factory/src/` (entire SPA tree)
- `/home/alex/projects/prompt-factory/src/index.css` (component classes)
- `/home/alex/projects/prompt-factory/src/lib/` (pb singleton, current storage, promptEngine, seedData, expandData, exportUtils)
- `/home/alex/projects/prompt-factory/src/components/` (Layout, RequireAuth — only 2 existing components)
- `/home/alex/projects/prompt-factory/src/pages/` (13 pages — Login analyzed for async-submit pattern, ProductionQueue/Personas/Pages/Dashboard analyzed for canary + refactor templates)

**Files scanned (in depth):** 9 — `storage.js`, `pb.js`, `Layout.jsx`, `RequireAuth.jsx`, `Login.jsx`, `ProductionQueue.jsx`, `Personas.jsx`, `Pages.jsx`, `Dashboard.jsx`, `App.jsx`, `index.css`.
**Files grep-verified:** all 13 pages + 6 lib files (consumer inventory via `grep -rn "getCollection|setCollection|addItem|updateItem|deleteItem|getById" src/`).

**Key insight:** This phase is unusually tight on analogs because (a) the wrapper function names survive the rewrite (`storage.js` IS its own analog), (b) the canary page becomes the template for the other 12, and (c) the entire visual vocabulary already exists in `index.css` + `Login.jsx`'s Loader2 idiom. No new design tokens, no new dependencies, no new architectural concept beyond `useCollection` — which itself follows the existing `RequireAuth.jsx` effect-cleanup shape.

**Pattern extraction date:** 2026-05-27
