# Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) - Pattern Map

**Mapped:** 2026-06-11
**Files analyzed:** 5 (3 pages + 2 libs)
**Analogs found:** 5 / 5

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/lib/exportUtils.js` | utility | request-response | itself (rewrite `copyToClipboard`) | self |
| `src/lib/useCollection.js` | hook | CRUD | itself (add `usePaginatedCollection`) | self-extend |
| `src/pages/ProductionQueue.jsx` | component | CRUD + event-driven | itself (major extension) | self |
| `src/pages/ProductionCalendar.jsx` | component | CRUD + event-driven | `ProductionQueue.jsx` (realtime pattern) | role-match |
| `src/pages/Dashboard.jsx` | component | CRUD | itself (extension) | self |

All target files already exist. Phase 18 extends/fixes them — no new files are created except possibly `src/lib/usePaginatedCollection.js` (RESEARCH recommends separate file over in-place extension of `useCollection.js`).

---

## Pattern Assignments

### `src/lib/exportUtils.js` — fix `copyToClipboard` (utility, PROD-03)

**Analog:** itself (lines 1–3)

**Current (broken) pattern** (`/home/alex/projects/prompt-factory/src/lib/exportUtils.js` lines 1–3):
```js
export function copyToClipboard(text) {
  navigator.clipboard.writeText(text)
}
```

**Target pattern** — make async, propagate rejection to callers:
```js
export async function copyToClipboard(text) {
  await navigator.clipboard.writeText(text)
}
```

**Critical constraint (Safari pitfall):** The call site inside `ProductionQueue.jsx` must pre-compute the text string synchronously BEFORE the first `await`. Pattern to apply at every call site:
```js
// CORRECT — text is computed synchronously, clipboard call is first await
const text = buildMarkdown(list)       // sync, no await
try {
  await copyToClipboard(text)          // first await = within user gesture
} catch (err) {
  setInlineError(`Erro ao copiar: ${err.message}`)
  return  // status must NOT advance on clipboard failure
}
```

**Existing call sites in `ProductionQueue.jsx` to update:**
- Line 194: `copyToClipboard(prompt.final_prompt)` inside `copyAndAdvance` — must become `await`, function must be `async`
- Line 235: `copyToClipboard(caption)` inside `copyCaption` — same
- Line 590 (modal): `onClick={() => copyAndAdvance(viewPrompt)}` — handler needs `async`

---

### `src/lib/usePaginatedCollection.js` — new hook (hook, CRUD paginated)

**Analog:** `src/lib/useCollection.js` (lines 1–80) — copy structure and extend

**Imports pattern** (copy from `useCollection.js` lines 35–38):
```js
import { useState, useEffect, useCallback, useRef } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'
```

**Core pattern** — extend `useCollection` architecture; use `getList` instead of `getFullList`; accumulate pages:
```js
let __paginatedReqSeq = 0
const PAGE_SIZE = 50

export function usePaginatedCollection(name, { filter, sort } = {}) {
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const refetchFromStart = useCallback(() => {
    setItems([])
    setPage(1)
    setReloadTick(t => t + 1)
  }, [])

  const loadMore = useCallback(() => {
    setPage(p => p + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    const requestKey = `usePaginated:${name}:${++__paginatedReqSeq}`
    setLoading(true)

    pb.collection(name)
      .getList(page, PAGE_SIZE, { filter, sort, requestKey })
      .then(result => {
        if (cancelled) return
        setItems(prev => page === 1 ? result.items : [...prev, ...result.items])
        setHasMore(result.page < result.totalPages)
        setLoading(false)
        setError(null)
      })
      .catch(err => {
        if (cancelled) return
        if (err?.isAbort) return
        setError(mapPbError(err))
        setLoading(false)
      })

    return () => {
      cancelled = true
      pb.cancelRequest(requestKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter, sort, page, reloadTick])

  return { items, loading, error, hasMore, loadMore, refetchFromStart }
}
```

**Key difference from `useCollection`:** `page` is part of the dep array; new pages are appended to `items`; `page === 1` resets the array. The `requestKey` pattern (unique counter, `pb.cancelRequest` in cleanup) is copied verbatim from `useCollection.js`.

**Important:** Do NOT modify `useCollection.js` itself — it has many call sites throughout the codebase.

---

### `src/pages/ProductionQueue.jsx` — major extension (component, CRUD + event-driven)

**Analog:** itself. All patterns below reference actual lines in the file.

#### Imports pattern (lines 24–38) — additions needed:
```js
// EXISTING (keep all):
import { useState, useMemo } from 'react'
// ... rest unchanged

// ADD to existing imports:
import { useSearchParams } from 'react-router-dom'
import { usePaginatedCollection } from '../lib/usePaginatedCollection'
// ADD icons to existing lucide-react import:
import { ..., Zap, WifiOff } from 'lucide-react'
```

#### Pagination swap pattern — replace `useCollection` call for prompts (line 84):
```js
// BEFORE (line 84):
const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts')

// AFTER — server-side filter + pagination:
const currentUserId = pb.authStore.record?.id
const ownerFilter = currentUserId ? `owner = "${currentUserId}"` : null
const {
  items: prompts,
  loading: lPrompts,
  error: ePrompts,
  hasMore,
  loadMore,
  refetchFromStart: refetchPrompts
} = usePaginatedCollection('generated_prompts', {
  filter: ownerFilter,
  sort: 'production_date,post_slot'
})
```

#### URLSearchParams for date filter (add after useState hooks):
```js
// Pattern from Login.jsx lines 2 + 9 (VERIFIED):
import { useSearchParams } from 'react-router-dom'
const [searchParams, setSearchParams] = useSearchParams()

// Derive filterDate from URL, not useState — fixes Pitfall 5:
const filterDate = searchParams.get('date') || ''
const setFilterDate = (val) => {
  if (val) setSearchParams({ date: val })
  else setSearchParams({})
}
```

#### Optimistic mutation pattern (lines 177–190) — preserve exactly:
```js
// D-08: patch local array + sync via realtime. effectiveStatus overlay:
const effectiveStatus = (p) => pending[p.id]?.status ?? p.status

// advanceStatus (lines 170–191) — keep pattern, only add copied_for_flow_at in copyDayN
setPending(m => ({ ...m, [id]: { status: nextStatus } }))
setInlineError('')
try {
  await updateItem('generated_prompts', id, { status: nextStatus, ... })
  setPending(m => { const { [id]: _omit, ...rest } = m; return rest })
  refetchPrompts()  // becomes refetchFromStart in paginated version
} catch (err) {
  setPending(m => { const { [id]: _omit, ...rest } = m; return rest })
  setInlineError(mapPbError(err).message)
}
```

#### Copiar N por dia — new function (D-01/D-05, PROD-01):
```js
// slotMinutes extracted from buildMarkdown (currently internal at line 258):
function slotMinutes(p) {
  const [h, m] = (p.post_slot || '').split('#')[0].split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER
}

async function copyDayN(date, dayPrompts) {
  const generatedDay = dayPrompts
    .filter(p => effectiveStatus(p) === 'generated')
    .sort((a, b) => slotMinutes(a) - slotMinutes(b))
    .slice(0, 5)

  if (generatedDay.length === 0) return

  // Safari: text MUST be computed before first await (PROD-03 pitfall)
  const text = buildMarkdown(generatedDay)
  try {
    await copyToClipboard(text)
  } catch (err) {
    setInlineError(`Erro ao copiar: ${err.message}`)
    return  // status does NOT advance on clipboard failure
  }

  await Promise.all(generatedDay.map(p =>
    updateItem('generated_prompts', p.id, {
      copied_for_flow_at: new Date().toISOString(),
      status: 'video_ready'
    })
  ))
  refetchFromStart()
}
```

**Button JSX** — place in day header alongside "Marcar tudo postado" (line 485–491):
```jsx
const nToCopy = dayPrompts.filter(p => effectiveStatus(p) === 'generated').length
const copyLabel = nToCopy === 0 ? null : nToCopy >= 5 ? 'Copiar 5' : `Copiar ${nToCopy}`
// In the day header div.ml-auto.flex.gap-2:
{copyLabel && (
  <button onClick={() => copyDayN(date, dayPrompts)}
    className="text-xs text-brand-primary hover:underline flex items-center gap-1">
    <Copy className="w-3 h-3" /> {copyLabel}
  </button>
)}
```

#### Modal de confirmação — "Marcar tudo postado" (PROD-05):

**Analog:** `Pages.jsx` lines 16 + 106–161 (modal pattern with `showModal` state)

```js
// State (D-09 #4 modal variant):
const [showConfirmDate, setShowConfirmDate] = useState(null)  // holds the date string
```

```jsx
// JSX — after the prompt list, same overlay as Pages.jsx:
{showConfirmDate && (
  <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-6 max-w-sm w-full">
      <p className="text-sm text-gray-300 mb-4">
        Marcar todos os prompts de{' '}
        <strong>{formatDateLabel(showConfirmDate)}</strong> como postados?
      </p>
      <div className="flex gap-3">
        <button
          onClick={() => { markDayPosted(showConfirmDate); setShowConfirmDate(null) }}
          className="btn-primary flex-1"
        >
          Confirmar
        </button>
        <button onClick={() => setShowConfirmDate(null)} className="btn-secondary flex-1">
          Cancelar
        </button>
      </div>
    </div>
  </div>
)}
```

**Trigger** — replace direct call on line 487 with modal opener:
```jsx
// BEFORE (line 487):
<button onClick={() => markDayPosted(date)} ...>
// AFTER:
<button onClick={() => setShowConfirmDate(date)} ...>
```

#### Realtime indicator — PROD-06:

**Analog:** `realtime.js` lines 60–66 (`pb.realtime.subscribe('PB_CONNECT')` pattern) + `useCollection.js` cleanup pattern

```js
const [rtOnline, setRtOnline] = useState(() => pb.realtime.isConnected)

useEffect(() => {
  pb.realtime.onDisconnect = () => setRtOnline(false)
  const connectPromise = pb.realtime.subscribe('PB_CONNECT', () => setRtOnline(true))

  const interval = setInterval(() => {
    if (!pb.realtime.isConnected) {
      fetch(`${import.meta.env.VITE_PB_URL}/api/health`).catch(() => {})
    }
  }, 15000)

  return () => {
    pb.realtime.onDisconnect = undefined
    connectPromise.then(u => u()).catch(() => {})
    clearInterval(interval)
  }
}, [])
```

**JSX** — add to queue header area, alongside filter row:
```jsx
<span className="flex items-center gap-1 text-xs" title={rtOnline ? 'Realtime conectado' : 'Realtime desconectado'}>
  {rtOnline
    ? <Zap className="w-3.5 h-3.5 text-brand-primary" />
    : <WifiOff className="w-3.5 h-3.5 text-brand-red" />
  }
</span>
```

#### Inline error display pattern (line 461–463) — keep exactly:
```jsx
{inlineError && (
  <p className="text-brand-red text-sm mb-3">{inlineError}</p>
)}
```

#### "Load more" button — bottom of queue list:
```jsx
{hasMore && (
  <div className="flex justify-center mt-4">
    <button onClick={loadMore} disabled={lPrompts}
      className="btn-secondary text-sm">
      {lPrompts ? 'Carregando…' : 'Carregar mais'}
    </button>
  </div>
)}
```

#### FIX-10 partial — modal date display (line 582):
```jsx
// BEFORE (line 582):
<span className="text-sm text-gray-500">{viewPrompt.production_date}</span>
// AFTER — consistent with group headers (formatDateLabel already exists):
<span className="text-sm text-gray-500">{formatDateLabel(pbDateOnly(viewPrompt.production_date))}</span>
```

---

### `src/pages/ProductionCalendar.jsx` — extension (component, CRUD + event-driven)

**Analog:** `ProductionQueue.jsx` for realtime pattern; itself for structure

#### Imports additions (currently lines 1–6):
```js
// ADD:
import { useNavigate } from 'react-router-dom'
import { useRealtimeCollection } from '../lib/realtime'
import pb from '../lib/pb'
```

#### todayBR() fix (replaces line 37 `new Date().toISOString().split('T')[0]`):
```js
function todayBR() {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date())
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${p.year}-${p.month}-${p.day}`
}
const today = todayBR()
```

#### totalGoal fix (replaces line 38):
```js
// BEFORE (line 38):
const totalGoal = (pages ?? []).reduce((sum, p) => sum + (p.daily_video_goal || 0), 0)
// AFTER — only active pages:
const totalGoal = (pages ?? []).filter(p => p.status === 'active')
  .reduce((sum, p) => sum + (p.daily_video_goal || 0), 0)
```

#### Realtime wiring — copy pattern from Queue (lines 89–98):
```js
const currentUserId = pb.authStore.record?.id
const ownerFilter = currentUserId ? `owner = "${currentUserId}"` : null
useRealtimeCollection('generated_prompts', {
  filter: ownerFilter,
  onEvent: refetchPrompts,
  onConnect: refetchPrompts,
})
```
Note: hooks must be called BEFORE early returns. Currently `if (lPrompts || lPages) return` is on line 14, BEFORE the `today`/`totalGoal` derivations on lines 37–38. Move the loading/error guards AFTER all hook calls (pattern from Queue lines 166–168).

#### Navigation — Calendar day click (PROD-08):
```js
const navigate = useNavigate()
```

```jsx
// Day cell — add onClick and cursor-pointer (replace div on line 85):
<div
  key={day}
  onClick={() => navigate(`/queue?date=${dateStr}`)}
  className={`p-2 rounded-lg min-h-[80px] border cursor-pointer transition ${
    isToday ? 'border-brand-primary bg-brand-primary/5' :
    'border-dark-600 hover:border-brand-primary/50'
  }`}
>
```

#### Status badge fix — canonical enum (replaces lines 108–112):
```jsx
// BEFORE (line 108):
{dayPrompts.filter(p => p.status === 'used').length > 0 && (
  <span ...>{dayPrompts.filter(p => p.status === 'used').length} used</span>
)}
// AFTER:
{dayPrompts.filter(p => p.status === 'posted').length > 0 && (
  <span className="text-[9px] px-1 bg-brand-green/20 text-brand-green rounded">
    {dayPrompts.filter(p => p.status === 'posted').length} postados
  </span>
)}
```

---

### `src/pages/Dashboard.jsx` — extension (component, CRUD)

**Analog:** itself — extend with additional `useCollection` calls and fix existing patterns.

#### todayBR() — same function as Calendar (add at top of file, replace line 15):
```js
// Replace: const today = new Date().toISOString().split('T')[0]
// With (inside useMemo or at module level):
function todayBR() {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date())
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${p.year}-${p.month}-${p.day}`
}
```

#### Imports additions (lines 1–7):
```js
// ADD to existing Link import (already present):
// Link is already imported from react-router-dom (line 7)

// ADD new useCollection calls below existing ones (line 10–11):
const { data: slots } = useCollection('posting_slots', {
  filter: 'status = "active"',
  sort: 'horario'
})
const { data: speeches } = useCollection('speeches', {
  filter: 'use_count = 0 && status = "active"'
})
const { data: competitorRefs } = useCollection('competitor_refs', {
  sort: '-created'
})
```

**Pattern source:** multiple parallel `useCollection` calls — existing pattern on lines 10–11 of Dashboard.jsx and lines 84–87 of Queue.

#### Status enum fix (replaces lines 18–20):
```js
// BEFORE (lines 18–20):
const pending = (prompts ?? []).filter(p => p.status === 'generated' || p.status === 'draft')
const used = (prompts ?? []).filter(p => p.status === 'used')
const approved = (prompts ?? []).filter(p => p.status === 'approved')

// AFTER — canonical enum (Phase 17):
const pending = (prompts ?? []).filter(p => p.status === 'generated')
const videoReady = (prompts ?? []).filter(p => p.status === 'video_ready')
const posted = (prompts ?? []).filter(p => p.status === 'posted')
const rejected = (prompts ?? []).filter(p => p.status === 'rejected')
```

#### "Próximos 5" block — D-09 (new JSX card):
```jsx
const todayGenerated = (prompts ?? []).filter(p =>
  pbDateOnly(p.production_date) === todayBR() && p.status === 'generated'
).length

// Card JSX — add to grid alongside existing cards:
<div className="card">
  <div className="flex items-center gap-3">
    <div className="p-2 rounded-lg bg-brand-primary/10">
      <Copy className="w-5 h-5 text-brand-primary" />
    </div>
    <div>
      <p className="text-2xl font-bold">{todayGenerated}</p>
      <p className="text-xs text-gray-500">
        <Link to={`/queue?date=${todayBR()}`} className="hover:underline">
          Prontos para hoje →
        </Link>
      </p>
    </div>
  </div>
</div>
```

#### Speech pool badge — D-10 (new card):
```jsx
const speechPoolCount = (speeches ?? []).length
const speechBadgeColor =
  speechPoolCount > 200 ? 'text-brand-green' :
  speechPoolCount >= 50 ? 'text-brand-yellow' : 'text-brand-red'

// Badge JSX:
<div className="card">
  <h3 className="text-sm font-semibold text-gray-400 mb-1">Pool de Falas</h3>
  <p className={`text-2xl font-bold ${speechBadgeColor}`}>{speechPoolCount}</p>
  <p className="text-xs text-gray-500">disponíveis (use_count = 0)</p>
</div>
```

#### competitor_refs block — D-11 (new card):
```jsx
const refCount = competitorRefs?.length ?? 0
const lastRefDate = competitorRefs?.[0]?.created  // sorted -created, so [0] is most recent

// Card JSX:
<div className="card">
  <h3 className="text-sm font-semibold text-gray-400 mb-1">Competitor Refs</h3>
  <p className="text-2xl font-bold">{refCount}</p>
  {lastRefDate && (
    <p className="text-xs text-gray-500">
      Última: {new Date(lastRefDate).toLocaleDateString('pt-BR')}
    </p>
  )}
</div>
```

#### Slots do Dia — dynamic (replaces hardcoded lines 147–150):
```jsx
// slotState helper:
function slotState(horario) {
  const nowBR = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date())
  if (horario < nowBR) return 'past'
  return 'future'
}

// Replace static map with dynamic:
{(slots ?? []).map((slot, i) => (
  <div key={slot.id} className="flex items-center gap-2 text-sm">
    <div className={`w-2 h-2 rounded-full ${
      slotState(slot.horario) === 'past' ? 'bg-brand-green' : 'bg-dark-500'
    }`} />
    <span className="text-gray-300">{slot.horario} — {slot.label || slot.horario}</span>
  </div>
))}
```

#### Refresh manual — D-12 (add button to header, analog: Queue header pattern lines 376–389):
```jsx
// ADD to Dashboard header div (after the existing Link to /generator):
<button onClick={() => { refetchPrompts(); /* refetch other collections */ }}
  className="btn-secondary flex items-center gap-2 text-sm">
  Atualizar
</button>
```
Note: `useCollection` exposes `refetch` — Dashboard needs to destructure it for each collection it wants to refresh.

#### Resumo Total card — update labels (replaces lines 159–174):
```jsx
// Card content with canonical enum labels:
<div className="flex justify-between">
  <span className="text-gray-400">Total prompts gerados</span>
  <span className="font-medium">{stats.totalAll}</span>
</div>
<div className="flex justify-between">
  <span className="text-gray-400">Gerados (fila)</span>
  <span className="font-medium text-gray-400">{pending.length}</span>
</div>
<div className="flex justify-between">
  <span className="text-gray-400">Vídeo Pronto</span>
  <span className="font-medium text-brand-yellow">{videoReady.length}</span>
</div>
<div className="flex justify-between">
  <span className="text-gray-400">Postados</span>
  <span className="font-medium text-brand-green">{posted.length}</span>
</div>
<div className="flex justify-between">
  <span className="text-gray-400">Rejeitados</span>
  <span className="font-medium text-brand-red">{rejected.length}</span>
</div>
```

---

## Shared Patterns

### Auth-scoped useCollection
**Source:** `ProductionQueue.jsx` lines 91–93 + `realtime.js` security note (lines 32–36)
**Apply to:** Any `useCollection` call in Queue/Calendar that accesses `generated_prompts`
```js
const currentUserId = pb.authStore.record?.id
const ownerFilter = currentUserId ? `owner = "${currentUserId}"` : null
// Pass ownerFilter as the `filter` option to useCollection/usePaginatedCollection
```

### Loading/Error guards (D-09 #1 #2)
**Source:** `ProductionQueue.jsx` lines 166–168, `Dashboard.jsx` lines 42–43
**Apply to:** All component files — guards MUST come after ALL hook calls
```js
if (lPrompts) return <LoadingState label="…" />
if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />
// auxiliary loading states (lPages, lSlots etc.) degrade silently — no guard
```

### Inline error display
**Source:** `ProductionQueue.jsx` lines 460–463
**Apply to:** `ProductionQueue.jsx` (existing), `ProductionCalendar.jsx` (no mutations, skip)
```jsx
{inlineError && (
  <p className="text-brand-red text-sm mb-3">{inlineError}</p>
)}
```

### Optimistic mutation with rollback
**Source:** `ProductionQueue.jsx` lines 111–113 (state) + 170–191 (advanceStatus)
**Apply to:** `ProductionQueue.jsx` — all new mutations (copyDayN, markDayPosted) must follow this pattern: set pending override → try → clear pending + refetch on success → clear pending + setInlineError on failure

### Overlay modal pattern
**Source:** `Pages.jsx` lines 106–161
**Apply to:** PROD-05 confirmation modal in `ProductionQueue.jsx`
```jsx
{showConfirmDate && (
  <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-6 max-w-sm w-full">
      {/* content */}
      <div className="flex gap-3">
        <button onClick={confirm} className="btn-primary flex-1">Confirmar</button>
        <button onClick={cancel} className="btn-secondary flex-1">Cancelar</button>
      </div>
    </div>
  </div>
)}
```

### Realtime subscription with cleanup
**Source:** `realtime.js` lines 39–77 (full hook) + `ProductionQueue.jsx` lines 89–98 (call site)
**Apply to:** `ProductionCalendar.jsx` (adding realtime) — copy call site pattern from Queue exactly, do NOT modify the hook itself
```js
useRealtimeCollection('generated_prompts', {
  filter: ownerFilter,
  onEvent: refetchPrompts,
  onConnect: refetchPrompts,
})
```

### requestKey + cancel cleanup (for new hook)
**Source:** `useCollection.js` lines 39–40 + 50 + 73–75
**Apply to:** `usePaginatedCollection.js` — copy exactly:
```js
let __paginatedReqSeq = 0
// Inside useEffect:
const requestKey = `usePaginated:${name}:${++__paginatedReqSeq}`
// In cleanup:
return () => { cancelled = true; pb.cancelRequest(requestKey) }
```

---

## No Analog Found

No files in this phase lack an analog. All patterns have direct precedent in the codebase.

---

## Key Constraints for Planner

1. **Hook call ordering in Calendar:** `useRealtimeCollection` must be called before any early `return`. Currently `ProductionCalendar.jsx` returns on line 14 (loading guard) before the realtime call would logically go. The refactor must move all hook calls above the loading/error guards.

2. **`usePaginatedCollection` is a new file** — RESEARCH.md Open Question #3 recommends a separate `src/lib/usePaginatedCollection.js` rather than modifying `useCollection.js` (many call sites, stable contract).

3. **Speech pool filter uncertainty (A2):** RESEARCH.md Assumption A2 notes uncertainty whether `use_count = 0` or `last_used_at = null` is the correct criterion. Plan should note to read `17-02-PLAN.md` before implementing the Dashboard speech filter.

4. **`posting_slots` field name:** The slot label field is assumed to be `horario` (time string) and `label` (description). Planner should verify against the actual PB schema before implementing the slots section — `posting_slots` collection structure is referenced but not directly confirmed in RESEARCH.md.

5. **`copied_for_flow_at` field:** Confirmed in schema from Phase 17 (CONTEXT.md canonical refs). Used in `copyDayN` and the existing `copyAndAdvance` update (line 180 only updates `status` + `used_at` — `copyDayN` must also include `copied_for_flow_at`).

---

## Metadata

**Analog search scope:** `/home/alex/projects/prompt-factory/src/`
**Files read:** 8 source files
**Pattern extraction date:** 2026-06-11
