# Phase 6: Realtime on ProductionQueue — Pattern Map

**Mapped:** 2026-06-02
**Files analyzed:** 3 (1 new hook, 1 modified page, 1 new verification script)
**Analogs found:** 3 / 3

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `/home/alex/projects/prompt-factory/src/lib/realtime.js` | hook | event-driven | `/home/alex/projects/prompt-factory/src/lib/useCollection.js` | role-match (same hook shape, different data flow: REST → SSE) |
| `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` | component | event-driven + CRUD | itself (existing file, adding subscription wiring) | self (additive modification) |
| `/home/alex/projects/prompt-factory-db/deploy/realtime/smoke-test.js` | utility | event-driven | `/home/alex/projects/prompt-factory-db/deploy/roles/smoke-test.js` | exact (same role: Node+PB SDK assertion script) |

---

## Pattern Assignments

### `/home/alex/projects/prompt-factory/src/lib/realtime.js` (hook, event-driven)

**Analog:** `/home/alex/projects/prompt-factory/src/lib/useCollection.js`

**Imports pattern** (lines 35-37 of analog):
```javascript
import { useState, useEffect, useCallback } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'
```
For realtime.js, drop `useState`/`mapPbError` — use `useEffect`, `useCallback`, `useRef`:
```javascript
import { useEffect, useCallback, useRef } from 'react'
import pb from './pb'
```

**Hook header doc comment pattern** (lines 1-34 of analog):
```javascript
/**
 * useCollection — canonical async-read hook for a PocketBase collection.
 *
 * Contract (D-01, D-03, D-05, D-07):
 *   const { data, loading, error, refetch } = useCollection(name, { filter?, sort?, deps? })
 *
 * Internals:
 *   - Single useEffect runs on mount + when [name, filter, sort, reloadTick, ...deps] change.
 *   - Each effect run gets a UNIQUE requestKey (`useCollection:<name>:<seq>`). ...
 *   - Cleanup: sets `cancelled = true` (setState guard) AND calls `pb.cancelRequest(key)`
 *   - `err.isAbort` errors from SDK-side cancellation are swallowed (no setState).
 *
 * StrictMode contract:
 *   In dev, React mounts → cleans up → mounts again. The first cleanup fires
 *   `cancelled = true` + `pb.cancelRequest(key1)`; ...
 */
```
Mirror this header structure for `useRealtimeCollection`. Document: unsub Promise pattern, cancelled guard purpose, Strict Mode contract, PB_CONNECT timing.

**`cancelled` flag + cleanup pattern** (lines 48-76 of analog):
```javascript
export function useCollection(name, { filter, sort, deps = [] } = {}) {
  // ...
  useEffect(() => {
    let cancelled = false
    const requestKey = `useCollection:${name}:${++__reqSeq}`

    pb.collection(name)
      .getFullList({ filter, sort, requestKey })
      .then(result => {
        if (cancelled) return   // <-- setState guard
        setState({ data: result, loading: false, error: null })
      })
      .catch(err => {
        if (cancelled) return   // <-- setState guard
        if (err?.isAbort) return  // <-- swallow abort
        setState({ data: null, loading: false, error: mapPbError(err) })
      })

    return () => {
      cancelled = true          // <-- set flag first
      pb.cancelRequest(requestKey)  // <-- then cancel in-flight request
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter, sort, reloadTick, ...deps])
```

**Adaptation for realtime.js:** Replace `pb.cancelRequest(requestKey)` with Promise-chain unsubscribe. The `cancelled` flag and eslint-disable comment carry over unchanged. Two unsub Promises must be torn down — one for `'*'` topic, one for `PB_CONNECT`:

```javascript
// Store both unsub Promises in refs so cleanup can chain them
// even when the subscribe hasn't resolved yet (Strict Mode fast-unmount).
const unsubRef = useRef(null)
const unsubConnectRef = useRef(null)

useEffect(() => {
  let cancelled = false

  const subPromise = pb.collection(name).subscribe(
    '*',
    (event) => {
      if (cancelled) return   // cancelled guard — same as useCollection
      onEvent?.(event)
    },
    filter ? { filter } : {}
  )
  unsubRef.current = subPromise

  const connectPromise = pb.realtime.subscribe('PB_CONNECT', () => {
    if (cancelled) return     // cancelled guard
    onConnect?.()
  })
  unsubConnectRef.current = connectPromise

  return () => {
    cancelled = true
    // Chain unsubscribe AFTER subscribe resolves — safe when cleanup beats the Promise
    subPromise.then(unsub => unsub()).catch(() => {})
    connectPromise.then(unsub => unsub()).catch(() => {})
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [name, filter])
```

**Dependency array pattern** (line 77 of analog):
```javascript
  }, [name, filter, sort, reloadTick, ...deps])
```
For realtime.js: `[name, filter]` — no reloadTick (no refetch mechanism owned by this hook), no sort. The `onEvent`/`onConnect` callbacks must NOT be in the dep array (they are new function references on each render); the caller is responsible for memoizing them if needed, or passing stable references.

---

### `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` (component, CRUD + event-driven)

**Analog:** itself — additive modification. Existing integration points to wire against:

**Primary data hook** (lines 80-83 of existing file):
```javascript
const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts')
const { data: personas } = useCollection('personas')
const { data: pages } = useCollection('pages')
const { data: scenarios } = useCollection('scenarios')
```
`refetchPrompts` is the integration point for D-02/D-03. The realtime hook calls it on every event AND every (re)connect.

**Import pattern** (lines 24-36 of existing file):
```javascript
import { useState, useMemo } from 'react'
import { updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
// ... more imports
```
Add to this block:
```javascript
import { useRealtimeCollection } from '../lib/realtime'
import pb from '../lib/pb'
```

**Wiring pattern to add** (after the 4 `useCollection` calls, before `useState` calls at line 85):
```javascript
// Phase 6 realtime subscription — owner-scoped, wired to refetchPrompts on event + reconnect.
// RequireAuth guarantees pb.authStore.record?.id is populated here (no null risk in practice).
const currentUserId = pb.authStore.record?.id
const ownerFilter = currentUserId ? `owner = "${currentUserId}"` : null

useRealtimeCollection('generated_prompts', {
  filter: ownerFilter,
  onEvent: refetchPrompts,    // every record change → full refetch (D-02 default)
  onConnect: refetchPrompts,  // (re)connect → refetch to close missed-events window (D-02/D-03)
})
```

**Optimistic mutation pattern** (lines 155-176 of existing file — do NOT change this):
```javascript
async function advanceStatus(id) {
  const prev = (prompts ?? []).find(p => p.id === id)
  if (!prev) return
  const currentStatus = pending[id]?.status ?? prev.status
  const nextStatus = currentStatus === 'generated' ? 'video_ready'
    : currentStatus === 'video_ready' ? 'posted' : 'posted'
  setPending(m => ({ ...m, [id]: { status: nextStatus } }))
  setInlineError('')
  try {
    await updateItem('generated_prompts', id, { status: nextStatus, used_at: ... })
    setPending(m => { const { [id]: _omit, ...rest } = m; return rest })
    refetchPrompts()
  } catch (err) {
    setPending(m => { const { [id]: _omit, ...rest } = m; return rest })
    setInlineError(mapPbError(err).message)
  }
}
```
The self-echo from realtime (D context "Self-originated event echo") calls `refetchPrompts()` idempotently — no special suppression needed. The optimistic `pending` map clears before the realtime-triggered refetch arrives, so there is no double-flip.

---

### `/home/alex/projects/prompt-factory-db/deploy/realtime/smoke-test.js` (utility, event-driven)

**Analog:** `/home/alex/projects/prompt-factory-db/deploy/roles/smoke-test.js`

**File header / usage comment pattern** (lines 1-14 of analog):
```javascript
/**
 * smoke-test.js — Per-role Roles-gate assertion script
 *
 * Asserts all 5 ROADMAP §Success Criteria behaviors:
 *   1. Owner forge on create → 403/400 (criterion #2)
 *   ...
 *
 * Usage:
 *   cd deploy/roles
 *   PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... ... node smoke-test.js [--dry-run]
 */
```
Mirror for realtime/smoke-test.js:
```javascript
/**
 * smoke-test.js — Realtime subscription assertion script
 *
 * Asserts RT-01..RT-03 + funcionário event isolation (RT-04 scope):
 *   1. Cross-device sync — admin record change received on second subscriber within 3s
 *   2. Funcionário isolation — func does NOT receive admin-owned prompt events
 *
 * Usage:
 *   cd deploy/realtime
 *   PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... PB_FUNC_EMAIL=... PB_FUNC_PASSWORD=... node smoke-test.js [--dry-run]
 */
```

**Setup / multi-client pattern** (lines 16-31 of analog):
```javascript
import PocketBase from 'pocketbase'

const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

// Three separate PB clients — each with its own auth state
const pbSuper = new PocketBase(PB_URL) // superuser — seed + cleanup (bypasses all rules)
const pbAdmin = new PocketBase(PB_URL) // admin role — admin assertions
const pbFunc  = new PocketBase(PB_URL) // funcionário role — forbidden-action assertions

pbSuper.autoCancellation(false)
pbAdmin.autoCancellation(false)
pbFunc.autoCancellation(false)
```
For realtime/smoke-test.js, two clients are sufficient (no superuser needed if admin creates test records and cleans them up). Pattern: `pbAdmin` (subscriber A + creator), `pbFunc` (isolation subscriber).

**Env validation pattern** (lines 33-48 of analog):
```javascript
if (DRY_RUN) {
  console.log(`[dry-run] smoke-test: would run assertions against ${PB_URL}`)
  process.exit(0)
}

if (!process.env.PB_ADMIN_EMAIL || !process.env.PB_ADMIN_PASSWORD) {
  console.error('ERROR: Required env vars: ...')
  process.exit(1)
}
```

**Assertion helper pattern** (lines 80-93 of analog):
```javascript
async function expectOk(fn, label) {
  try {
    const result = await fn()
    console.log(`PASS: ${label}`)
    return result
  } catch (err) {
    console.error(`FAIL: ${label} — ${err?.message || err}`)
    process.exit(1)
  }
}
```
Realtime script needs a different assertion shape — `expectEvent(subscribeSetup, triggerFn, timeoutMs, label)` that resolves if the event arrives within the window, fails if it doesn't. And `expectNoEvent(...)` for isolation test. Model pattern from RESEARCH.md §Code Examples:
```javascript
async function expectNoEvent(subscribeSetup, triggerFn, waitMs, label) {
  let received = false
  const unsub = await subscribeSetup((event) => { received = true })
  await triggerFn()
  await new Promise(r => setTimeout(r, waitMs))
  await unsub()
  if (received) {
    console.error(`FAIL: ${label} — event received but should not have been`)
    process.exit(1)
  }
  console.log(`PASS: ${label}`)
}
```

**Auth + seed + cleanup pattern** (lines 97-141 of analog):
```javascript
async function main() {
  // Auth
  await pbAdmin.collection('users').authWithPassword(PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD)
  const adminId = pbAdmin.authStore.record.id

  // Seed a generated_prompts record owned by admin
  const adminRecord = await pbAdmin.collection('generated_prompts').create({
    final_prompt: 'admin smoke seed',
    status: 'generated',
    owner: adminId,
  }, { requestKey: null })

  try {
    // ... assertions ...
  } finally {
    // cleanup — always delete seed record
    await pbAdmin.collection('generated_prompts').delete(adminRecord.id, { requestKey: null })
  }
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
```
Mirror the `try/finally` cleanup to ensure seed records are always deleted even on assertion failure.

**package.json pattern** (from `deploy/roles/package.json`):
```json
{
  "type": "module",
  "name": "realtime",
  "version": "1.0.0",
  "scripts": {
    "smoke": "node smoke-test.js --dry-run",
    "smoke-real": "node smoke-test.js"
  },
  "dependencies": {
    "pocketbase": "^0.27.0"
  }
}
```

---

## Shared Patterns

### Singleton PB Instance
**Source:** `/home/alex/projects/prompt-factory/src/lib/pb.js` (lines 6, 18)
**Apply to:** `realtime.js` (import only), `ProductionQueue.jsx` (import for `authStore.record?.id`)
```javascript
// AUTH-06: never construct `new PocketBase()` outside this module.
const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)
export default pb
```
`realtime.js` imports this singleton. Node scripts each instantiate their own `new PocketBase()` (different process; singleton rule is browser-only).

### `cancelled` setState Guard
**Source:** `/home/alex/projects/prompt-factory/src/lib/useCollection.js` (lines 49, 57, 61)
**Apply to:** `realtime.js` (both callbacks: `onEvent` and `onConnect`)
```javascript
let cancelled = false
// ...
if (cancelled) return   // inside .then() and in subscribe callback
// ...
return () => { cancelled = true; /* teardown */ }
```

### eslint-disable react-hooks/exhaustive-deps
**Source:** `/home/alex/projects/prompt-factory/src/lib/useCollection.js` (line 76)
**Apply to:** `realtime.js` — callbacks (`onEvent`, `onConnect`) are intentionally excluded from dep array to avoid infinite subscribe loops. Same comment placement: inside the `useEffect`, on the line before the closing `}`.

### `requestKey: null` on Node Script Writes
**Source:** `/home/alex/projects/prompt-factory-db/deploy/roles/smoke-test.js` (line 126, 139, 154)
**Apply to:** `deploy/realtime/smoke-test.js` — all `.create()`, `.delete()` calls in the Node script
```javascript
await pb.collection('generated_prompts').create({ ... }, { requestKey: null })
await pb.collection('generated_prompts').delete(id, { requestKey: null })
```

### `pb.autoCancellation(false)` on Node Clients
**Source:** `/home/alex/projects/prompt-factory-db/deploy/roles/smoke-test.js` (lines 28-30)
**Apply to:** All PocketBase instances in `deploy/realtime/smoke-test.js`
```javascript
pbAdmin.autoCancellation(false)
pbFunc.autoCancellation(false)
```

---

## No Analog Found

None. All three files have close analogs in the existing codebase.

---

## Metadata

**Analog search scope:**
- `/home/alex/projects/prompt-factory/src/lib/` — hook layer
- `/home/alex/projects/prompt-factory/src/pages/` — page components
- `/home/alex/projects/prompt-factory-db/deploy/` — Node verification scripts

**Files scanned:** 5 source files read in full
**Pattern extraction date:** 2026-06-02
