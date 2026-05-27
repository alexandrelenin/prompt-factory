# Phase 3: Data Layer Refactor - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-27
**Phase:** 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
**Areas discussed:** Fetch pattern, Pagination strategy

---

## Fetch pattern

### Q1 — How should pages consume async storage?

| Option | Description | Selected |
|--------|-------------|----------|
| Custom hook useCollection (Recommended) | useCollection('personas', {filter}) → {data, loading, error, refetch}. AbortController + StrictMode-safe cleanup once; pages render the 3 UI-SPEC states. | ✓ |
| Inline useEffect + AbortController per page | Each page writes its own effect, abort controller, loading/error state. Zero abstraction. | |
| DataView wrapper component | <DataView source={() => pb.collection('x').getList()}>{(data) => ...}</DataView>. Render-props. | |

**User's choice:** Custom hook (recommended).
**Notes:** Locks in `useCollection` as the canonical read pattern.

### Q2 — ProductionQueue (canary) needs 4 collections in parallel. Pattern?

| Option | Description | Selected |
|--------|-------------|----------|
| N independent useCollection calls (Recommended) | 4 hook calls, 4 loading states. Primary drives page loading; auxiliary populates in background. | ✓ |
| useCollections batched | Single combined loading/error. All-or-nothing render. | |
| Two-tier: required + auxiliary | useCollection for primary; raw pb.collection() for label-lookups. Pragmatic but two patterns. | |

**User's choice:** N independent calls (recommended).
**Notes:** Mental model: "each collection has its own loading life."

### Q3 — Refetch policy?

| Option | Description | Selected |
|--------|-------------|----------|
| On mount + manual refetch() only (Recommended) | Simplest. Mutations call refetch() after success. Phase 6 adds realtime. | ✓ |
| On mount + window focus | Auto-refetch when tab regains focus. Phase 6 makes this mostly redundant. | |
| On mount + interval polling | Background poll. Adds bandwidth + complexity for short v1 window. | |

**User's choice:** On mount + manual refetch.
**Notes:** Explicit refetch keeps behavior predictable.

### Q4 — Mutations via storage.js wrappers or pb.collection() directly?

| Option | Description | Selected |
|--------|-------------|----------|
| Through storage.js wrappers (Recommended) | Keep public API: addItem/updateItem/deleteItem now async. Single seam for owner injection + error mapping. | ✓ |
| Direct pb.collection() in pages | More explicit; loses single seam. | |
| Hybrid: useCollection returns mutators | Tight coupling; breaks existing public API contract. | |

**User's choice:** Through storage.js wrappers (recommended).
**Notes:** Preserves DATA-01 contract; minimal per-page diff.

---

## Pagination strategy

### Q1 — Pagination approach for v1?

| Option | Description | Selected |
|--------|-------------|----------|
| getFullList everywhere (Recommended) | Simplest. All current collections ≤ 500 rows. Doc rule: revisit at 1000 rows. | ✓ |
| Mixed: getFullList for catalog, getList for generated_prompts | Defensive for the one growing collection. Adds UI complexity now. | |
| getList everywhere with sensible defaults | All paginated from day one. Future-proof but adds boilerplate. | |

**User's choice:** getFullList everywhere.
**Notes:** Years of runway before this matters at ~1/day growth on generated_prompts.

### Q2 — Sort + filter behavior?

| Option | Description | Selected |
|--------|-------------|----------|
| Client-side (Recommended) | Pages keep their useMemo filter/sort. With getFullList everything's in memory. Zero behavior change vs today. | ✓ |
| Server-side via filter param | useCollection forwards {filter, sort} to PB. Over-engineering at current data size. | |
| Server-side sort, client-side filter | Compromise; doesn't fix any real problem at current size. | |

**User's choice:** Client-side.
**Notes:** Existing useMemo blocks in ProductionQueue (and friends) stay unchanged.

### Q3 — Growth guard?

| Option | Description | Selected |
|--------|-------------|----------|
| Comment + dev-mode console.warn (Recommended) | JSDoc on getCollection: warn-only in dev when result.length > 1000. No runtime block. | ✓ |
| Just a CONTEXT.md note | No code-level guard. Trust the small operational scope. | |
| Runtime assertion that throws past N rows | Forces planned migration. Heavy-handed for v1. | |

**User's choice:** Comment + dev-mode console.warn.
**Notes:** Alex sees DevTools warnings long before users notice slowness.

---

## Claude's Discretion

Two gray areas were NOT selected for discussion and resolved by Claude in CONTEXT.md:

- **Owner injection mechanism (D-08)** — chose defense-in-depth with client wrapper injecting `owner = pb.authStore.record?.id` in storage.js for "owned" collections (canonical list as module constant). Server enforcement deferred to Phase 5 — payloads from Phase 3 are already shaped correctly.
- **ProductionQueue canary contract (D-09)** — defined the five behaviors the canary must demonstrate (async fetch + loading, recoverable error, parallel auxiliary fetches, optimistic advanceStatus mutation, ErrorBoundary catch) before the pattern is applied mechanically to the other 12 pages. Acts as the planner's per-plan acceptance criteria.

Also Claude's discretion (noted in CONTEXT.md):
- Exact file structure of `useCollection` + the four state components.
- Migration order for the remaining 12 pages (suggestion: lists first, then compute/form pages).
- Whether to retain legacy helpers `generateId`, `isSeeded`, `markSeeded` (remove if no live callers after refactor; else leave with TODO marker for Phase 4 cleanup).

## Deferred Ideas

- Window-focus refetch / interval polling — Phase 6 (realtime) supersedes for ProductionQueue.
- Paginated `getList` for any collection — deferred until generated_prompts crosses ~1000 rows.
- Server-side filter/sort via `useCollection({filter, sort})` — pattern supported but first Phase-3 page that needs it doesn't exist; likely Phase 5 admin view.
- Optimistic update generalization (`useMutation` hook) — defer until a second page needs it.
- Removing legacy helpers `generateId`/`isSeeded`/`markSeeded` — Phase 4 cleanup owns this.
