# Phase 6: Realtime on ProductionQueue - Context

**Gathered:** 2026-06-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Status changes to `generated_prompts` made on one device appear on another device's
ProductionQueue without a manual refresh, within ~2s. Delivered via a `useRealtimeCollection(name, {filter})`
hook in `src/lib/realtime.js` using the canonical cleanup pattern (cancelled flag + unsub Promise)
that survives React Strict Mode double-invocation and Vite HMR — exactly **1** `/api/realtime`
connection per tab, no subscription leaks. Realtime frames respect the same Phase-5 owner/role
API rules (server-side filter, not client-side): a funcionário never receives events for records
it cannot list.

**Requirements:** RT-01, RT-02, RT-03, RT-04 (RT-04 deferred — see Deferred Ideas).

**In scope:** the `useRealtimeCollection` hook; `ProductionQueue.jsx` subscribed with the owner-scoped
filter; leak-proof cleanup verified (1 connection/tab after navigation churn); funcionário event-isolation
verified server-side.

**Out of scope:** realtime on any page/collection other than ProductionQueue/`generated_prompts`
(scope creep — own phase if ever needed); the WS connection-status indicator (RT-04, deferred to v2);
surgical event-payload patching of local state (optimization, not v1 — see Discretion); any schema change.

</domain>

<decisions>
## Implementation Decisions

### Connection-status indicator (RT-04)
- **D-01 [deferred]:** **RT-04 is DEFERRED to v2.** The phase delivers the 3 critical criteria (hook, cross-device
  sync, no-leak) only. No visible WS connection indicator ships in Phase 6. Revisit if the absence of a
  status cue causes real troubleshooting pain in operation. (See Deferred Ideas for the captured intent.)
  *(Tagged `[deferred]`: this is a do-not-build decision — no plan implements it by design; the plans
  cite it as the reason no connection indicator ships. See Deferred Ideas.)*

### Reconnection / missed events
- **D-02:** **Refetch on (re)connect.** When the hook (re)establishes its subscription — initial connect
  AND any auto-reconnect after a dropped WS — it triggers a full-list refetch to close the window of
  events missed during the gap. This guarantees the ProductionQueue is consistent after any connection
  interruption rather than relying on eventual consistency. Reuses the existing `refetch()` from
  `useCollection`.
- **D-03:** Consequence of D-02: the realtime hook must surface a way to run an action on (re)connect.
  `ProductionQueue.jsx` wires that to its existing `refetchPrompts`. The PocketBase SDK auto-reconnects
  (PB v0.38 idle timeouts + SDK reconnect logic) — the hook hooks into the connect signal, it does not
  implement its own reconnection.

### Claude's Discretion
- **UI update mechanism on each event (NOT discussed — default locked):** on a realtime event, default to
  **calling `refetch()` of the full list** (reuses `useCollection.refetch`, consistent with the D-02
  reconnect approach). Surgical patching of local state from the event payload (create/update/delete) is a
  **future optimization** — only pursue if event-driven full refetches prove too slow/chatty for the
  ProductionQueue's data size (currently small; `getFullList` is already the read path). Planner decides
  the exact wiring between `useRealtimeCollection` and `useCollection` (e.g. the hook returns a connect
  callback / version tick the page maps to `refetch`, vs the hook owning its own data array).
- **Self-originated event echo (NOT discussed — default locked):** the existing optimistic `advanceStatus`
  (pending map + rollback + `refetch()` on success) already lands the UI on the new status; the realtime
  echo of the user's own write triggers an idempotent refetch confirming the same value → no visible
  flicker. Do NOT add special-case suppression of self-events unless a flicker is actually observed.
- **Subscription filter string:** planner derives the `{filter}` passed by ProductionQueue. Criterion #2
  scopes it to the current user's `owner`; note that for **admin** (Alex's primary use — same Alex session
  across two devices, `owner = alex`) an owner filter is correct. Server-side API rules (Phase 5) are the
  real enforcement for funcionário isolation (criterion #4) — the client filter is a scoping convenience,
  not the security boundary. Mirror the Phase-5 owned-collection rule shape; do NOT apply an owner filter
  in a way that would mask admin's legitimate cross-owner visibility if that's ever needed (out of scope
  now — Alex is single primary user).
- File/structure of `src/lib/realtime.js`, the connect-signal API shape, and the verification scripts.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 6 spec + requirements
- `.planning/ROADMAP.md` (Phase 6 section) — goal + the 4 success criteria (hook contract, cross-device
  sync within ~2s, exactly 1 `/api/realtime` per tab after nav churn, funcionário event isolation).
- `.planning/REQUIREMENTS.md` §"Realtime" — RT-01..RT-04 (RT-04 deferred per D-01).

### App code (sibling repo where ALL Phase 6 code lands): `/home/alex/projects/prompt-factory/`
- `src/lib/useCollection.js` — **the canonical cleanup pattern to mirror**: unique `requestKey` +
  `pb.cancelRequest(key)` in cleanup, `cancelled` setState guard, `err.isAbort` swallow, Strict-Mode
  contract documented in the header. `useRealtimeCollection` must achieve the same leak-proofness for the
  WS subscription (cancelled flag + unsub Promise per RT-01). Also exposes `refetch` — the integration
  point for D-02/D-03.
- `src/lib/pb.js` — the singleton (AUTH-06: never `new PocketBase()` outside this module);
  `pb.autoCancellation(false)` is already global; 401 `afterSend` interceptor. Subscriptions go through
  this instance (`pb.collection(name).subscribe(...)`).
- `src/pages/ProductionQueue.jsx` — the page to wire up. Already does: `useCollection('generated_prompts')`
  with `refetchPrompts`; optimistic `advanceStatus` (pending map + rollback + refetch); aux collections via
  separate `useCollection` hooks. The realtime subscription attaches here, scoped by owner, wired to
  `refetchPrompts` on (re)connect.
- `src/lib/storage.js` — the `OWNED` set includes `generated_prompts`; owner is injected from
  `pb.authStore.record?.id`. Same owner identity the subscription filter uses.

### Phase 5 rules (the contract realtime frames are filtered against — CRITICAL for criterion #4)
- `.planning/phases/05-roles-api-rule-hardening/05-CONTEXT.md` — D-01..D-04: owned-collection list/view
  rule shape `@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)`.
  Realtime events are filtered by these same list rules server-side — testing realtime against unhardened
  rules produces silent drops (this is why Phase 6 depends on Phase 5).
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — `owner` relation wiring on
  `generated_prompts`; field names the filter references.

### Verification (deploy/test patterns to mirror)
- `deploy/migration/migrate.js` — idempotent prod-targeting Node + PB SDK scaffold (`pb.autoCancellation(false)`,
  `requestKey: null` on writes); copy for any realtime smoke/verification script.
- `.planning/phases/05-roles-api-rule-hardening/05-CONTEXT.md` D-12 — the per-role smoke-test script already
  asserts "funcionário cannot see admin's prompts via list/view/**realtime**"; criterion #4 may extend/reuse it.

### Prod access (for cross-device + funcionário-isolation verification)
- PB: `https://pb.institutosintonia.com.br` — superuser + users-admin creds in memory
  `prod-pb-admin-credentials`; funcionário test user `test-func@institutosintonia.com.br` (memory
  `reference_test_func_user`); smoke admin `smoke@example.com` (memory `reference_smoke_test_user`).
  Per memory `testing_on_druska`: test against deployed druska app + prod PB, not a local vite dev server.

### Project conventions
- `CLAUDE.md` (project root) — single-tenant Alex only, commits atômicos, no scope creep; frontend wrapper
  keeps `storage.js` public API stable. Always subscribe in `useEffect` with `unsubscribe` in cleanup
  (carried from the stack guidance) — the no-leak criterion is non-negotiable.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`useCollection.js`** — the exact cleanup discipline (`requestKey` + `pb.cancelRequest`, `cancelled`
  guard, `isAbort` swallow, Strict-Mode lifecycle) to replicate for the WS subscription. Its `refetch`
  is the lever for D-02 (refetch on reconnect) and the default event-update mechanism.
- **`ProductionQueue.jsx`** — already structured for async data + optimistic mutation; the realtime layer
  bolts onto its existing `refetchPrompts` rather than restructuring the page.
- **`pb.js` singleton** — `pb.collection(name).subscribe('*' | recordId, cb, {filter})` runs on this one
  instance; `pb.autoCancellation(false)` already set so subscriptions don't fight reads.
- **`deploy/migration/migrate.js`** — scaffold for the verification script (cross-device sync + funcionário
  isolation assertions).

### Established Patterns
- Canonical cleanup: cancelled flag + cancel/unsub in `useEffect` return; swallow abort errors. RT-01
  requires the WS analog (unsub Promise so a fast unmount that beats the subscribe still tears down).
- Owner identity = `pb.authStore.record?.id` (storage.js). The subscription filter uses the same.
- Server-side rules are the security boundary (Phase 5); client filters are convenience only.
- Mass/prod-touching scripts: `pb.autoCancellation(false)` + `requestKey: null`; dry-run-first for any
  prod write.

### Integration Points
- New file: `src/lib/realtime.js` exporting `useRealtimeCollection(name, {filter})` (sibling repo
  `prompt-factory/`).
- `ProductionQueue.jsx`: add the subscription, owner-scoped filter, wire (re)connect → `refetchPrompts`.
- Verification script under `deploy/` (likely `deploy/realtime/` or alongside `deploy/migration/`).
- Commits land in BOTH repos: hook + page in `prompt-factory/`; verification script + planning docs in
  `prompt-factory-db/`. Keep atomic per repo.

</code_context>

<specifics>
## Specific Ideas

- The connect-signal mechanism (D-03) is the key design choice: PocketBase's JS SDK does not expose a
  clean public "onReconnect" — the established community approach is to detect the SDK's internal
  `PB_CONNECT` realtime event (re-fired on every (re)connect) and run the refetch there. Researcher should
  confirm the current v0.27 SDK surface for this and pick the least-hacky hook point.
- Criterion #3 (exactly 1 `/api/realtime` per tab) is verified by hand in DevTools → Network → EventStream
  after navigating ProductionQueue → Calendar → ProductionQueue 5×. Plan a deterministic way to drive/observe
  this (chrome-devtools-mcp per memory `feedback_drive_verification_yourself` — Claude drives, Alex approves).
- Criterion #2 cross-device test is "same Alex session on two devices" — owner = alex on both.

</specifics>

<deferred>
## Deferred Ideas

- **WS connection-status indicator (RT-04) → v2.** Captured intent for whenever it ships: surface the live
  WS connection state (connected / reconnecting / dropped) somewhere always-visible — candidates were a
  colored dot in the header (`Layout.jsx`), a toast on disconnect, or an inline badge on ProductionQueue.
  Valuable for troubleshooting without opening DevTools. Deferred because it's marked "optional v1" and the
  3 critical criteria carry the phase's value.
- **Surgical event-payload patching of local state** (create/update/delete the single changed record from
  the WS event instead of full refetch) — a latency/bandwidth optimization. Only pursue if event-driven
  full refetches prove too slow for the ProductionQueue's data size.
- **Realtime on other pages/collections** (Calendar, personas, etc.) — out of scope; own phase if ever needed.

None of the above were scope creep into the discussion — they stayed captured for later.

</deferred>

---

*Phase: 6-realtime-on-productionqueue*
*Context gathered: 2026-06-02*
