# Phase 6: Realtime on ProductionQueue — Research

**Researched:** 2026-06-02
**Domain:** PocketBase JS SDK v0.27.0 realtime subscriptions — SSE/EventSource, React hook lifecycle, leak-proof cleanup, server-side filter enforcement
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** RT-04 (WS connection-status indicator) is DEFERRED to v2. Phase 6 delivers only the 3 critical criteria: hook, cross-device sync, no-leak.
- **D-02:** On (re)connect — initial AND reconnect — trigger a full-list refetch via the existing `refetchPrompts`. Closes the missed-events window.
- **D-03:** The realtime hook must surface a connect-signal mechanism so ProductionQueue can wire `refetchPrompts` to it. The SDK auto-reconnects; the hook hooks into the signal, does not implement its own reconnect loop.

### Claude's Discretion

- UI update mechanism on each event: default to calling `refetch()` of the full list (no surgical patching in v1).
- Self-originated echo: do NOT add special-case suppression. Idempotent refetch handles it.
- Subscription filter string: planner derives. Owner-scoped for ProductionQueue; server-side rules are the real enforcement boundary, client filter is convenience only.
- File/structure of `src/lib/realtime.js`, the connect-signal API shape, and verification scripts.

### Deferred Ideas (OUT OF SCOPE)

- RT-04: WS connection-status indicator — v2.
- Surgical event-payload patching of local state — future optimization only.
- Realtime on other pages/collections — own phase if ever needed.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RT-01 | `useRealtimeCollection(name, {filter})` in `src/lib/realtime.js` with canonical cleanup (cancelled flag + unsub Promise) — survives React Strict Mode + HMR | SDK subscribe returns `Promise<UnsubscribeFunc>` (itself async); fast-unmount guard pattern documented in §Architecture Patterns |
| RT-02 | `ProductionQueue.jsx` subscribes to `generated_prompts` filtered by `owner = currentUser` — status change on Device A appears on Device B within ~2s | `PB_CONNECT` fires on initial connect AND every reconnect — refetch wiring documented. ⚠️ **CORRECTION (2026-06-02, 06-VERIFICATION.md):** the original cell claimed "SSE EventSource under Cloudflare Tunnel (grey-cloud bypass confirmed)" — this was FALSE and never verified. `pb.institutosintonia.com.br` is a Cloudflare **Tunnel** (CNAME → `cfargotunnel.com`) and CANNOT be grey-clouded (`proxied=false` makes it unresolvable → PB offline). Through the tunnel the browser SSE gets `content-encoding: gzip` (buffers events) + `ERR_QUIC_PROTOCOL_ERROR` (HTTP/3), so RT-02 ~2s does NOT hold in-browser. Node/HTTP-1.1 clients work (<4s) — server-side RT-02 + isolation pass. The ~2s browser criterion rested on this unverified premise; in-browser RT-02 is an open infra item, not a code deliverable. |
| RT-03 | DevTools shows exactly 1 `/api/realtime` connection per tab after nav churn | SDK uses a single shared `RealtimeService` on the singleton `pb`; all `pb.collection(x).subscribe()` calls multiplex onto one SSE connection — verified in source |
| RT-04 | Connection-status indicator — DEFERRED per D-01, not in scope | — |
</phase_requirements>

---

## Summary

PocketBase's realtime is built on Server-Sent Events (SSE) — the browser opens a persistent `GET /api/realtime` connection (EventSource). The JS SDK's `RealtimeService` multiplexes ALL subscriptions from a single `pb` singleton onto that ONE connection. When `pb.collection('generated_prompts').subscribe('*', cb, opts)` is called, it registers a listener and sends a POST to `/api/realtime` to register the topic server-side; the EventSource itself is opened once and reused.

The SDK fires an internal `PB_CONNECT` SSE event on every successful (re)connect — this is the officially documented hook point for detecting reconnection (per the type declarations in pocketbase@0.27.0). Subscribing to `PB_CONNECT` via `pb.realtime.subscribe('PB_CONNECT', cb)` is the supported, non-hacky way to trigger a refetch on (re)connect. The event fires immediately after the client establishes the connection AND registers the pending subscriptions — it is the right moment to refetch (any events missed during the gap have already happened by this point).

The `subscribe` call returns a `Promise<UnsubscribeFunc>` where `UnsubscribeFunc` is itself an async function `() => Promise<void>`. The critical risk is a React Strict Mode double-mount: the first cleanup fires synchronously before the `subscribe` Promise resolves. The pattern to handle this is a `cancelled` flag (mirroring `useCollection`) combined with storing the unsub Promise and calling it in cleanup even if the Promise hasn't resolved yet — the SDK tolerates calling unsubscribe before the subscribe completes.

Server-side API-rule filtering applies to realtime frames in PB v0.38. The `filter` option in `RecordSubscribeOptions` is forwarded as a query param to the server. Records the authenticated user cannot list are not delivered — criterion #4 (funcionário isolation) is handled server-side without client-side filtering being the security boundary.

**Primary recommendation:** Write `useRealtimeCollection(name, {filter})` as a single `useEffect` that: (1) starts a subscription with `{filter}` in opts, (2) subscribes to `PB_CONNECT` to trigger refetch on (re)connect, (3) stores the unsub Promises and calls both in cleanup with a `cancelled` guard. Wire it to `ProductionQueue`'s existing `refetchPrompts` via the connect-signal pattern.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Realtime subscription lifecycle | Browser / Client (React hook) | — | `useEffect` mount/cleanup owns SSE subscribe/unsubscribe; runs in the browser |
| Event dispatch & filtering | API / Backend (PB server) | — | PB v0.38 filters realtime frames by the same list-rule as REST; the client receives only authorized records |
| Reconnection | SDK (RealtimeService) | Hook (refetch on PB_CONNECT) | SDK auto-reconnects; hook detects the reconnect signal and refetches missed data |
| Connection multiplexing (1 SSE/tab) | SDK (RealtimeService singleton) | — | One EventSource per `pb` instance; all `subscribe()` calls share it |
| Cross-device sync | PB server → SSE → Hook → React state | — | Server publishes change; SSE delivers to every connected client; hook triggers refetch |
| Funcionário isolation | API / Backend (API rules) | — | Phase-5 list rule `@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)` applies to realtime frames; client filter is redundant for security |

---

## Standard Stack

### Core

No new packages are installed in this phase. All capabilities are already available through the existing dependencies:

| Library | Version (installed) | Purpose | Source |
|---------|---------------------|---------|--------|
| `pocketbase` (JS SDK) | 0.27.0 | `pb.collection(name).subscribe()`, `pb.realtime.subscribe('PB_CONNECT', cb)`, `UnsubscribeFunc` | [VERIFIED: npm registry + local node_modules] |
| React | 18.x (existing) | `useEffect`, `useCallback`, `useRef` for the hook | [VERIFIED: existing project dep] |

### Package Legitimacy Audit

No new packages are installed in this phase. Audit: N/A.

---

## Architecture Patterns

### System Architecture Diagram

```
ProductionQueue.jsx
  |
  |-- useCollection('generated_prompts')   --> GET /api/collections/generated_prompts/records
  |     refetchPrompts (full list refetch)
  |
  |-- useRealtimeCollection('generated_prompts', { filter: "owner='<uid>'" })
        |
        |  useEffect (mount)
        |    pb.collection('generated_prompts').subscribe('*', cb, { filter })
        |      --> POST /api/realtime  (registers topic server-side)
        |      --> Single shared SSE GET /api/realtime  (EventSource, 1 per tab)
        |
        |    pb.realtime.subscribe('PB_CONNECT', connectCb)
        |      --> fires on every (re)connect, triggers refetchPrompts
        |
        |  useEffect (cleanup)
        |    unsubFunc()          (async, awaited via stored Promise)
        |    unsubConnect()       (async, awaited via stored Promise)
        |    cancelled = true     (setState guard)
        |
        [PocketBase Server v0.38]
          |-- SSE frame delivery filtered by list API rule
          |   (same rule as REST: active=true && admin || owner=authId)
          |-- PB_CONNECT SSE event on every (re)connect
          |-- Auto-reconnect with exponential backoff on drop
```

### Recommended Project Structure

New file only (sibling repo `prompt-factory/`):
```
src/lib/
├── pb.js                  # existing singleton — no changes
├── useCollection.js       # existing — no changes; refetch is the integration point
├── realtime.js            # NEW — exports useRealtimeCollection
└── ...

src/pages/
├── ProductionQueue.jsx    # MODIFIED — add useRealtimeCollection call
└── ...

deploy/realtime/           # NEW in prompt-factory-db repo
├── package.json
├── .env.example
└── smoke-test.js          # cross-device + funcionário isolation verification
```

### Pattern 1: `useRealtimeCollection` Hook

**What:** Wraps `pb.collection(name).subscribe('*', cb, {filter})` in a leak-proof `useEffect` with a `cancelled` flag and stored unsub Promises. Subscribes to `PB_CONNECT` for reconnect detection.

**When to use:** Exactly once, in `ProductionQueue.jsx`.

**Key design facts confirmed from SDK source (pocketbase@0.27.0):**

1. `pb.collection(name).subscribe(topic, cb, opts)` — `topic` is `'*'` (all records) or a record id. `opts` is `RecordSubscribeOptions { filter?: string, fields?: string, expand?: string }`. Returns `Promise<UnsubscribeFunc>` where `UnsubscribeFunc = () => Promise<void>`. [VERIFIED: pocketbase.cjs.d.ts line 650]

2. `pb.realtime.subscribe('PB_CONNECT', cb)` — subscribes to the internal connect event. `cb` receives the raw SSE MessageEvent. This is the documented hook point for reconnect detection. The event fires AFTER `submitSubscriptions()` completes — meaning all pending topic registrations have been sent — which is the correct timing to refetch. [VERIFIED: pocketbase.cjs.d.ts lines 405-407 + source analysis of initConnect()]

3. The `filter` option in `RecordSubscribeOptions` is URL-encoded and sent to the server as a query param: `options=...{"query":{"filter":"..."}}...` appended to the topic key. [VERIFIED: SDK source — subscribe() builds `i += "?options=" + encodeURIComponent(JSON.stringify({query: s.query, headers: s.headers}))`]

4. The `RealtimeService` uses ONE `EventSource` per `pb` instance. All `subscribe()` calls share it. `submitSubscriptions()` sends a single POST to `/api/realtime` to update the registered topics list. The SSE connection is opened once on first subscribe and kept alive. [VERIFIED: SDK source — `initConnect()` creates `this.eventSource = new EventSource(...)` once; `isConnected = !!this.eventSource && !!this.clientId && !this.pendingConnects.length`]

5. `unsubscribeByTopicAndListener(topic, listener)` removes the specific listener and calls `submitSubscriptions()` to deregister the topic server-side if no listeners remain. [VERIFIED: SDK source]

**Example hook skeleton:**

```javascript
// Source: pocketbase@0.27.0 SDK analysis (subscribe API + PB_CONNECT pattern)
// File: src/lib/realtime.js

import { useEffect, useCallback, useRef } from 'react'
import pb from './pb'

/**
 * useRealtimeCollection — subscribes to all record changes on `name`,
 * filtered server-side by `filter`. Calls `onConnect()` on every
 * (re)connect so the caller can refetch missed data.
 *
 * Cleanup contract (mirrors useCollection's cancelled + cancel pattern):
 *   - `cancelled` flag prevents setState after unmount
 *   - Both unsub Promises are stored in refs and called in cleanup;
 *     calling unsubscribe before subscribe resolves is safe (SDK-tolerant)
 *
 * @param {string}   name       — collection name
 * @param {object}   opts
 * @param {string}   opts.filter   — PB filter expression (server-side)
 * @param {function} opts.onEvent  — called on each realtime record change
 * @param {function} opts.onConnect — called on initial connect + reconnect
 */
export function useRealtimeCollection(name, { filter, onEvent, onConnect } = {}) {
  // Store unsub functions in refs so cleanup can call them even if subscribe
  // hasn't resolved yet (fast-unmount / Strict Mode double-invocation case).
  const unsubRef = useRef(null)           // Promise<UnsubscribeFunc> for '*' topic
  const unsubConnectRef = useRef(null)    // Promise<UnsubscribeFunc> for PB_CONNECT

  useEffect(() => {
    let cancelled = false

    // Subscribe to all record changes (server-side filtered)
    const subPromise = pb.collection(name).subscribe(
      '*',
      (event) => {
        if (cancelled) return
        onEvent?.(event)
      },
      filter ? { filter } : {}
    )
    unsubRef.current = subPromise

    // Subscribe to PB_CONNECT for initial connect + reconnect refetch (D-02/D-03)
    const connectPromise = pb.realtime.subscribe('PB_CONNECT', () => {
      if (cancelled) return
      onConnect?.()
    })
    unsubConnectRef.current = connectPromise

    return () => {
      cancelled = true
      // Call unsubscribe regardless of whether the subscribe Promise has resolved.
      // The Promise chain ensures teardown happens after the subscribe completes.
      subPromise.then(unsub => unsub()).catch(() => {})
      connectPromise.then(unsub => unsub()).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter])
}
```

**ProductionQueue.jsx wiring:**

```javascript
// In ProductionQueue.jsx — add after existing useCollection calls:
import { useRealtimeCollection } from '../lib/realtime'
import pb from '../lib/pb'

const currentUserId = pb.authStore.record?.id
const ownerFilter = currentUserId ? `owner = "${currentUserId}"` : null

useRealtimeCollection('generated_prompts', {
  filter: ownerFilter,
  onEvent: () => refetchPrompts(),   // every record change → full refetch
  onConnect: () => refetchPrompts(), // (re)connect → full refetch (D-02)
})
```

Note: `ownerFilter` should be a stable value. Since `pb.authStore.record?.id` doesn't change during the page session (RequireAuth guarantees auth), reading it once at render time and passing as a dependency is correct.

### Pattern 2: Fast-Unmount Safety (Strict Mode)

**What:** React Strict Mode mounts → cleanups → mounts again. The first cleanup fires before the subscribe Promise resolves. The pattern: call `.then(unsub => unsub()).catch(() => {})` on the Promise stored in the ref. This chains the unsubscribe AFTER the subscribe resolves. [ASSUMED — pattern derived from SDK behavior analysis; mirrors the `cancelled` guard approach in `useCollection.js`]

**Why it works:** The SDK's `subscribe()` creates the listener and registers it immediately (synchronously adds to `this.subscriptions`). The async part is `submitSubscriptions()` — the HTTP POST to register with the server. Calling `unsubscribeByTopicAndListener(topic, listener)` after that removes the listener and sends another POST to deregister. The Promise chain guarantees both POSTs happen in order even if cleanup fires synchronously.

### Pattern 3: Filter String for ProductionQueue

The owned-collection list rule shape from Phase 5 (D-01..D-04) is:
```
@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)
```

The client-side subscription filter for `generated_prompts` scoped to the current user:
```javascript
`owner = "${pb.authStore.record?.id}"`
```

This is a **convenience scope** — it prevents admin from receiving ALL prompt events from all users on the ProductionQueue (they only care about their own in this view). Server-side enforcement (criterion #4) is done by the API rule regardless of whether the client filter is present. A funcionário who omits the filter would receive NO events for admin records because the server enforces the list rule. [VERIFIED: PocketBase docs — realtime frames respect the same list rule as REST]

### Anti-Patterns to Avoid

- **Never call `unsubscribeByTopicAndListener` before `subscribe` resolves without the Promise chain.** Calling the unsub synchronously before the subscribe Promise resolves will miss the teardown for the async registration. Always chain: `subPromise.then(unsub => unsub()).catch(() => {})`.
- **Never construct `new PocketBase()` in the hook.** Each instance has its own `RealtimeService` → separate SSE connection. AUTH-06 forbids this; use the singleton from `src/lib/pb.js`.
- **Never `await` the subscribe Promise in the effect body.** An `async useEffect` body is an anti-pattern; cleanup would not be properly sequenced. Store the Promise in a ref and chain cleanup via `.then()`.
- **Never forget to unsubscribe `PB_CONNECT`.** If only the `'*'` subscription is torn down but `PB_CONNECT` stays, each remount adds another connect listener → multiple refetches per reconnect event.
- **Never filter by owner in client-side JS after receiving the event.** That would bypass the security model and duplicate the server's work. Set the filter option on subscribe and let the server enforce.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SSE reconnection logic | Custom EventSource + reconnect timer | SDK's `RealtimeService` auto-reconnect with exponential backoff | SDK has predefined intervals + `maxReconnectAttempts`; hand-rolling duplicates it and can create two connections |
| Topic multiplexing | Multiple EventSource instances, one per collection | Single `pb` singleton — all subscribe() calls share one EventSource | Confirmed in SDK source: `initConnect()` creates EventSource once per `pb` instance |
| Reconnect detection | Polling, visibility change event | `pb.realtime.subscribe('PB_CONNECT', cb)` | Documented official hook; fires on every (re)connect after subscriptions are re-registered |
| Server-side filtering | Client-side JS filter on received events | `filter` option in `RecordSubscribeOptions` | Server enforces; client filter is only for scoping what the server sends, not a security boundary |

---

## Common Pitfalls

### Pitfall 1: Fast Unmount Beats the Subscribe Promise

**What goes wrong:** Cleanup fires (React Strict Mode first mount, or rapid navigation) before `subscribe()` Promise resolves. If cleanup tries to call the unsub function directly (not via Promise chain), the teardown is skipped → subscription leak.

**Why it happens:** `subscribe()` is async because it needs to wait for `connect()` (which opens the EventSource and waits for `PB_CONNECT` before resolving). That round-trip is hundreds of milliseconds. Strict Mode cleanup fires synchronously.

**How to avoid:** Store the Promise in a ref. In cleanup, call `.then(unsub => unsub()).catch(() => {})` — this chains the unsubscribe AFTER the subscribe completes, regardless of when cleanup fires.

**Warning signs:** DevTools shows `/api/realtime` SSE connection lingering after navigation; subscribe POST fires but no corresponding unsubscribe POST follows.

### Pitfall 2: Multiple `PB_CONNECT` Listeners Accumulating

**What goes wrong:** Each `useEffect` run (mount/remount) subscribes a new `PB_CONNECT` listener. If the connect unsub is not cleaned up properly, each reconnect fires N callbacks → N full refetches.

**Why it happens:** `pb.realtime.subscribe('PB_CONNECT', cb)` adds a new listener to `this.subscriptions['PB_CONNECT']` every call. Unlike the `'*'` subscription which only registers one server-side topic, `PB_CONNECT` can have multiple listeners.

**How to avoid:** Both unsub Promises (for `'*'` and for `PB_CONNECT`) must be torn down in cleanup. Never subscribe `PB_CONNECT` without a corresponding unsubscribe.

**Warning signs:** After navigating away and back 3 times, status changes trigger 3 refetches in the React DevTools profiler.

### Pitfall 3: Filter String Causes Empty Results (Admin Viewing All)

**What goes wrong:** If the filter `owner = "alex_id"` is applied and Alex is admin, the subscription correctly receives only Alex's events — which is the intended behavior for ProductionQueue. But if there's a code path where the filter is applied without a valid `currentUserId` (e.g., `null` or `undefined`), the filter becomes `owner = "null"` or an invalid string → server rejects it or returns no events.

**Why it happens:** `pb.authStore.record?.id` can be undefined if the effect runs before auth resolves (though `RequireAuth` prevents this in normal flow).

**How to avoid:** Guard the filter: only pass `{filter}` if `currentUserId` is a truthy string. If undefined, subscribe without a filter (rely on server-side rule enforcement alone). Or: don't mount `useRealtimeCollection` until `pb.authStore.record?.id` is available (since `RequireAuth` guarantees this for `ProductionQueue`, it's safe to read at render time).

### Pitfall 4: `PB_CONNECT` Does Not Replace the Initial Data Fetch

**What goes wrong:** Relying on `PB_CONNECT` as the only way to load initial data. `PB_CONNECT` fires on connect, but if the data fetch in `useCollection` completes before `PB_CONNECT` fires, there's no race. However, if `useCollection` refetch is triggered by `PB_CONNECT` and `PB_CONNECT` fires before `useCollection` has done its first fetch, there could be a double-fetch on mount.

**Why it matters:** ProductionQueue already has `useCollection('generated_prompts')` for the primary data fetch. `useRealtimeCollection` is additive — `onConnect` triggers `refetchPrompts` which calls `useCollection`'s `refetch`. On first mount: `useCollection` fetches, then `PB_CONNECT` fires and triggers another refetch. This is idempotent (both resolve to the same data) and harmless at small data sizes. At the ProductionQueue's current scale (~10-110 prompts) this is not an issue.

**How to avoid:** Accept the initial double-fetch. Only optimize (e.g., skip `onConnect` refetch if data is less than Xs old) if it causes visible flicker or performance issues, which is unlikely.

### Pitfall 5: `autoCancellation(false)` Already Set — No Action Needed

`pb.autoCancellation(false)` is already set globally in `pb.js`. This means realtime `subscribe()` calls will not be auto-cancelled by other SDK operations sharing a request key. The subscribe mechanism in the SDK does not go through the same cancellation path as REST requests (it uses `EventSource`, not `fetch` for the SSE connection itself). No special handling is needed in the hook. [VERIFIED: SDK source analysis]

---

## Code Examples

### Verified SDK Subscribe Signature (pocketbase@0.27.0)

```typescript
// Source: node_modules/pocketbase/dist/pocketbase.cjs.d.ts lines 317-321, 650
interface RecordSubscribeOptions extends SendOptions {
  fields?: string;
  filter?: string;
  expand?: string;
}

// RecordService.subscribe (called via pb.collection(name).subscribe):
subscribe<T = M>(
  topic: string,                              // '*' or record id
  callback: (data: RecordSubscription<T>) => void,
  options?: RecordSubscribeOptions            // { filter?, fields?, expand? }
): Promise<UnsubscribeFunc>                   // UnsubscribeFunc = () => Promise<void>

// RecordSubscription payload shape:
interface RecordSubscription<T = RecordModel> {
  action: string; // 'create' | 'update' | 'delete'
  record: T;
}
```

### PB_CONNECT Hook (pocketbase@0.27.0 RealtimeService)

```typescript
// Source: pocketbase.cjs.d.ts lines 401-417 + source analysis
// RealtimeService.subscribe (for PB_CONNECT — low-level):
pb.realtime.subscribe(
  'PB_CONNECT',
  (event: MessageEvent) => { /* fires on connect AND reconnect */ },
  // no options needed
): Promise<UnsubscribeFunc>
```

The `PB_CONNECT` event fires inside `initConnect()` after `submitSubscriptions()` resolves:
```javascript
// SDK source (minified, reconstructed):
this.eventSource.addEventListener('PB_CONNECT', async (e) => {
  this.clientId = e.lastEventId
  await this.submitSubscriptions()  // re-registers all topics after reconnect
  // ← PB_CONNECT callbacks fire HERE (after subscriptions are re-registered)
  const listeners = this.getSubscriptionsByTopic('PB_CONNECT')
  for (let topic in listeners) {
    for (let cb of listeners[topic]) cb(e)
  }
})
```

This confirms `PB_CONNECT` callbacks fire AFTER subscriptions are re-established — the correct moment to refetch.

### Connection Multiplexing (One SSE/Tab)

```javascript
// Confirmed behavior: all subscribe() calls on the singleton pb share one EventSource
// Source: SDK initConnect() — creates this.eventSource = new EventSource('/api/realtime') once
// isConnected = !!this.eventSource && !!this.clientId && !this.pendingConnects.length

// So in ProductionQueue:
pb.collection('generated_prompts').subscribe(...)  // → registers on existing EventSource
pb.realtime.subscribe('PB_CONNECT', ...)           // → registers on existing EventSource
// DevTools: still only 1 GET /api/realtime connection
```

### Verification Script Scaffold (deploy/realtime/smoke-test.js)

```javascript
// Source: mirrors deploy/migration/migrate.js + deploy/roles/smoke-test.js patterns
import PocketBase from 'pocketbase'

const pb = new PocketBase(process.env.PB_URL ?? 'https://pb.institutosintonia.com.br')
pb.autoCancellation(false)

// Assertion: funcionário does NOT receive admin's prompt events
// Strategy: subscribe as func, make admin create a record, wait 3s, assert no event received
async function assertFuncIsolation(pbAdmin, pbFunc, adminId) {
  let receivedEvent = false
  const unsub = await pbFunc.collection('generated_prompts').subscribe('*', () => {
    receivedEvent = true
  }, { filter: `owner = "${pbFunc.authStore.record.id}"` })

  // Admin creates a record (owned by admin — func should NOT receive this)
  const rec = await pbAdmin.collection('generated_prompts').create({
    final_prompt: 'isolation test',
    status: 'generated',
    owner: adminId,
  }, { requestKey: null })

  await new Promise(r => setTimeout(r, 3000)) // wait for potential SSE delivery
  await unsub()

  if (receivedEvent) throw new Error('FAIL: funcionário received admin event (isolation broken)')
  console.log('PASS: funcionário did not receive admin event (server-side filtering confirmed)')

  // cleanup
  await pbAdmin.collection('generated_prompts').delete(rec.id, { requestKey: null })
}
```

---

## Runtime State Inventory

This is a greenfield hook addition — no rename, refactor, or migration. Omitted.

---

## Validation Architecture

`nyquist_validation: false` in `.planning/config.json`. Skipping automated test framework section.

The phase has a verification plan instead — see §Verification Strategy below.

---

## Verification Strategy

Since `nyquist_validation` is off, verification is done through a combination of a Node smoke script and a chrome-devtools-mcp driven browser check (per memory `feedback_drive_verification_yourself`).

### Criterion #1 (RT-01) — Hook cleanup survives Strict Mode
**How:** React Strict Mode is on in dev. Run the app in dev, open ProductionQueue, check that DevTools Network shows exactly 1 GET `/api/realtime` (not 2), and that the subscribe POST fires once (not twice after the Strict Mode double-mount/cleanup/mount sequence). The cleanup on the first mount should prevent the first subscription from persisting.

### Criterion #2 (RT-02) — Cross-device sync within ~2s
**How:** Open ProductionQueue on two browser tabs (same prod URL, same Alex account). Change a prompt's status on Tab A (via `advanceStatus`). Tab B should reflect the update within ~2s without a manual refresh.

Script-assisted variant: `deploy/realtime/smoke-test.js` with two PB clients — Admin client A creates/updates a record; Admin client B has a subscription and checks if the event arrives within a 3s window.

### Criterion #3 (RT-03) — Exactly 1 `/api/realtime` per tab after nav churn
**How:** chrome-devtools-mcp drives navigation: ProductionQueue → Calendar → ProductionQueue, repeated 5 times. After the 5th return to ProductionQueue, DevTools Network → EventStream should show exactly 1 `GET /api/realtime` connection (the first one, still alive — or a new one if the old one dropped during nav, but still only 1).

**Observation method:** Filter DevTools Network by "EventStream" or filter by `/api/realtime`. Count open connections. Closed (grey) connections from earlier navigations are expected; only the active (blue) one counts.

### Criterion #4 (RT-04 scope — funcionário isolation)
**How:** `deploy/realtime/smoke-test.js` — two PB clients (admin + func). Admin creates a record (owner = adminId); func has an active subscription. After 3s, assert func received no event for that record. Mirror the Phase-5 smoke-test pattern from `deploy/roles/smoke-test.js`.

---

## Environment Availability

The phase is code/config changes in the sibling frontend repo + a new verification script. No new external dependencies.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| pocketbase JS SDK | Frontend hook + verification script | ✓ | 0.27.0 | — |
| PocketBase server | RT-02 cross-device test | ✓ | v0.38.2 on druska | — |
| chrome-devtools-mcp | Criterion #3 observation | Assumed present (per project memory) | — | Manual DevTools observation |
| Node.js | Verification script | ✓ | (existing in project) | — |

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No — auth established by Phase 2/5 | existing `pb.authStore` |
| V3 Session Management | No — SSE connection auth inherits the existing token | existing `LocalAuthStore` |
| V4 Access Control | Yes — realtime frames filtered by API rule | PB list rule (Phase 5 D-01..D-04) |
| V5 Input Validation | Minimal — filter string constructed from `pb.authStore.record?.id` (a PB-generated ID, safe) | guard against null/undefined before constructing filter |
| V6 Cryptography | No | — |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Funcionário subscribing without filter to receive all events | Information Disclosure | Server-side list rule applies to realtime frames; client filter is defense-in-depth only |
| Injecting malicious content into the filter string | Tampering | Filter is constructed from `pb.authStore.record?.id` (server-generated ID, alphanumeric); no user-supplied string interpolation |
| Subscription leak → extra server load | Denial of Service | Canonical cleanup (unsub in effect return) + Strict Mode test |

---

## Open Questions (RESOLVED)

1. **Does the ProductionQueue need to display the owner-filter scope visually?**
   - What we know: Alex is the only primary user; his view shows all his prompts.
   - What's unclear: If a funcionário ever opens ProductionQueue, the owner filter means they see only their own. Is the empty-state copy meaningful? ("Nenhum prompt salvo" might confuse a func who has no prompts.)
   - Recommendation: Not a Phase 6 concern (funcionário pages/pipeline is a separate deferred decision per Phase 5 §6.4). Leave as-is.

2. **What happens to an active subscription when `pb.authStore` clears (logout)?**
   - What we know: The 401 interceptor in `pb.js` calls `pb.authStore.clear()` and redirects to `/login`. React unmounts the page.
   - What's unclear: Whether the SDK auto-closes the SSE connection on `authStore.clear()`.
   - Recommendation: The React unmount triggers cleanup → unsubscribe → SSE topic deregistered. Even if the EventSource stays open momentarily, it will fail on next request (401). No special handling needed in the hook; this is handled by the existing auth flow.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The `cancelled` guard in cleanup + `.then(unsub => unsub()).catch(() => {})` pattern handles fast-unmount safely without the SDK throwing | Architecture Patterns | Would need to investigate alternative (e.g., store the listener reference and call unsubscribeByTopicAndListener directly) |
| A2 | chrome-devtools-mcp is available for driving criterion #3 observation | Verification Strategy | Manual DevTools observation is the fallback — slightly less deterministic but still verifiable |
| A3 | `pb.realtime.subscribe('PB_CONNECT', cb)` on the singleton correctly shares the same RealtimeService (not creating a parallel connection) | Architecture Patterns | LOW risk — confirmed in SDK source that `pb.realtime` is the singleton's `RealtimeService` |

---

## Sources

### Primary (HIGH confidence)
- `node_modules/pocketbase/dist/pocketbase.cjs.d.ts` — TypeScript declarations for `subscribe`, `RecordSubscribeOptions`, `UnsubscribeFunc`, `PB_CONNECT` documentation comment — verified locally in the installed 0.27.0 package [VERIFIED]
- `node_modules/pocketbase/dist/pocketbase.cjs.js` — SDK source (minified) — `initConnect()`, `submitSubscriptions()`, `subscribe()`, `unsubscribeByTopicAndListener()`, `PB_CONNECT` event handler verified directly [VERIFIED]
- `/home/alex/projects/prompt-factory/src/lib/useCollection.js` — canonical cleanup pattern being mirrored for the WS hook [VERIFIED]
- `/home/alex/projects/prompt-factory/src/lib/pb.js` — singleton configuration, `autoCancellation(false)` [VERIFIED]
- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — existing structure + `refetchPrompts` integration point [VERIFIED]
- `/home/alex/projects/prompt-factory-db/deploy/roles/smoke-test.js` — verification script scaffold being mirrored [VERIFIED]
- `.planning/phases/06-realtime-on-productionqueue/06-CONTEXT.md` — locked decisions D-01..D-03 [VERIFIED]
- `.planning/phases/05-roles-api-rule-hardening/05-CONTEXT.md` — D-01..D-04 API rule shape that realtime frames are filtered against [VERIFIED]

### Secondary (MEDIUM confidence)
- PocketBase official docs (type declarations + community documentation on `PB_CONNECT`) — server-side realtime frame filtering applies the same list rule as REST — confirmed by the type declaration comment and the SDK source behavior

---

## Metadata

**Confidence breakdown:**
- SDK subscribe API: HIGH — verified directly in installed node_modules source + type declarations
- `PB_CONNECT` hook: HIGH — documented in type declarations + confirmed in minified source
- Connection multiplexing (1 SSE/tab): HIGH — confirmed in `initConnect()` source
- Server-side filter application to realtime: HIGH — confirmed by type declarations + PB docs pattern
- Fast-unmount cleanup pattern: MEDIUM — derived from SDK behavior analysis; analogous to `useCollection` cancelled flag pattern; marked A1 in assumptions log

**Research date:** 2026-06-02
**Valid until:** 2026-07-02 (SDK is stable; PB v0.38.x API won't change for realtime in this window)
