# Phase 6: Realtime on ProductionQueue - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-02
**Phase:** 6-realtime-on-productionqueue
**Areas discussed:** Connection-status indicator (RT-04), Reconnection / missed events

---

## Area selection

| Gray area | Description | Selected for discussion |
|-----------|-------------|-------------------------|
| UI update mechanism on event | refetch full list vs surgical patch from event payload | |
| Self-originated event echo | suppress self-events vs idempotent refetch | |
| Connection-status indicator (RT-04) | build now vs defer; form/placement | ✓ |
| Reconnection / missed events | refetch on (re)connect vs eventual consistency | ✓ |

The two unselected areas were captured as Claude's Discretion with defaults (see below).

---

## Connection-status indicator (RT-04)

| Option | Description | Selected |
|--------|-------------|----------|
| Construir agora | Leverage the hook's connection state; low cost, immediate troubleshooting value | |
| Deferir p/ v2 | Keep the phase focused on the 3 critical criteria; add later if absence hurts ops | ✓ |

**User's choice:** Deferir p/ v2.
**Notes:** RT-04 is marked "optional v1". Settled in one question — no placement follow-up needed.

---

## Reconnection / missed events

| Option | Description | Selected |
|--------|-------------|----------|
| Refetch ao (re)conectar | On (re)established subscription, fire a full-list refetch to close the gap window; reuses `useCollection.refetch` | ✓ |
| Consistência eventual | Do nothing special on reconnect; rely on next event / manual refetch | |

**User's choice:** Refetch ao (re)conectar.
**Notes:** Guarantees ProductionQueue consistency after any WS interruption. Implies the hook must
surface a (re)connect signal that ProductionQueue wires to `refetchPrompts` (CONTEXT D-03).

---

## Claude's Discretion

- **UI update mechanism on each event** (not discussed) — default: call `refetch()` of the full list on
  each event (reuses `useCollection.refetch`, consistent with the reconnect decision). Surgical
  event-payload patching is a deferred optimization.
- **Self-originated event echo** (not discussed) — default: accept the idempotent refetch; the optimistic
  `advanceStatus` already lands the new status, so the echo confirms the same value with no visible
  flicker. No special-case suppression unless flicker is observed.
- **Subscription filter string** — planner derives; owner-scoped per criterion #2, mirroring the Phase-5
  owned-collection rule shape. Server-side rules are the real enforcement (criterion #4).
- File/structure of `src/lib/realtime.js`, the connect-signal API shape, and verification scripts.

## Deferred Ideas

- WS connection-status indicator (RT-04) → v2 (colored dot in header / disconnect toast / inline badge).
- Surgical event-payload patching of local state — latency/bandwidth optimization, only if needed.
- Realtime on other pages/collections — own phase if ever needed.
