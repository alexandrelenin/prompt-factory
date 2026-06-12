# SECURITY.md — Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard)

**Audit date:** 2026-06-12
**ASVS Level:** 1
**Result:** SECURED — 23/23 threats closed (13 mitigated + 10 accepted)
**Implementation repo:** /home/alex/projects/prompt-factory (READ-ONLY — not modified by this audit)

## Verified Mitigations (disposition=mitigate)

| Threat ID | Category | Status | Evidence (file:line) |
|-----------|----------|--------|----------------------|
| T-18-01 | Tampering | CLOSED | `src/lib/exportUtils.js:1-3` — `export async function copyToClipboard(text) { await navigator.clipboard.writeText(text) }`; no internal try/catch — rejection propagates to caller |
| T-18-03 | Tampering | CLOSED | Filter never built from raw user input. Implementation is STRONGER than plan: parameterized `pb.filter('owner = {:id}', { id: currentUserId })` at `ProductionQueue.jsx:117`, `ProductionCalendar.jsx:27`, `Dashboard.jsx:34`; date clause also parameterized via `pb.filter` at `ProductionQueue.jsx:127-130` (WR-05) |
| T-18-04 | DoS | CLOSED | `src/lib/usePaginatedCollection.js:63` unique requestKey (`usePaginated:${name}:${++__paginatedReqSeq}`); `:83-86` cleanup runs `cancelled = true; pb.cancelRequest(requestKey)` |
| T-18-05 | Tampering | CLOSED | `ProductionQueue.jsx:479-484` — copyDayN try/catch with `return` (comment "T-18-05: status does NOT advance on clipboard failure") before Promise.all at `:490`; same pattern in copyAndAdvance `:310-314` and copyCaption `:356-360`; text pre-computed before first await (`:478`, `:309`) |
| T-18-06 | Tampering | CLOSED | `src/lib/storage.js:77-84` — updateItem passes `patch` through without injecting owner (comment documents Phase-5 rule `@request.body.owner:isset = false`); all Phase-18 update bodies contain only status/used_at/copied_for_flow_at: `ProductionQueue.jsx:295-298, 458, 491-494` |
| T-18-08 | EoP | CLOSED | `ProductionQueue.jsx:159-160` — singleton documented in comment; `:163` handler set; `:176` cleanup restores `pb.realtime.onDisconnect = undefined` |
| T-18-09 | DoS | CLOSED | loadMore drives the hook's effect — each fetch gets a unique requestKey (`usePaginatedCollection.js:63`) and prior in-flight request is cancelled in cleanup (`:85`); param-change reset (CR-01, `:49-59`) prevents stale page>1 fetches |
| T-18-10 | Spoofing | CLOSED | `ProductionQueue.jsx:299-305` — success path clears pending entry + `refetchPrompts()`; catch path clears pending entry (rollback) + `setInlineError(mapPbError(err).message)`; bulk paths reconcile via refetch in catch/finally (`:461-464`, `:496-501`) |
| T-18-11 | Info Disclosure | CLOSED | `ProductionCalendar.jsx:26-27` ownerFilter built from authStore; `:34-38` passed explicitly to `useRealtimeCollection('generated_prompts', { filter: ownerFilter, ... })` |
| T-18-13 | Spoofing | CLOSED | `ProductionCalendar.jsx:64` — `(pages ?? []).filter(p => p.status === 'active').reduce(...)` before summing daily_video_goal |
| T-18-14 | DoS | CLOSED | `ProductionCalendar.jsx:21-38` — all hooks (useState, useCollection ×2, useNavigate, useRealtimeCollection) precede the early returns at `:40-41` |
| T-18-16 | Spoofing | CLOSED | `Dashboard.jsx:10-17` — `todayBR()` with `Intl.DateTimeFormat` + `timeZone: 'America/Sao_Paulo'`; used at `:44` and `:77`; no `toISOString().split` remains in Dashboard.jsx or ProductionCalendar.jsx |
| T-18-18 | DoS | CLOSED | `Dashboard.jsx:39` — `useCollection('speeches', { filter: 'use_count = 0 && status = "active"' })` — filter is server-side |

## Accepted Risks Log (disposition=accept)

| Threat ID | Category | Rationale |
|-----------|----------|-----------|
| T-18-02 | Info Disclosure | Clipboard receives prompt text — authenticated user already has read access; clipboard write is a voluntary user action |
| T-18-07 | Info Disclosure | URL param `?date=` exposes active filter date — non-sensitive UI filter value |
| T-18-12 | Tampering | `date` param generated internally by Calendar (YYYY-MM-DD); Queue uses it only as a view filter. Note: implementation additionally parameterizes the date clause via `pb.filter` (ProductionQueue.jsx:127-130), so even a crafted `?date=` cannot inject filter operators |
| T-18-15 | Info Disclosure | `use_count = 0` exposes speech pool count — internal data, no PII, behind PB auth |
| T-18-17 | Tampering | `/queue?date=` link manipulable — Queue only filters the view; no mutations driven by the param |
| T-18-19 | Info Disclosure | competitor_refs read without ownerFilter — research data without PII; authenticated-read is the intentional existing API rule |
| T-18-SC (×4) | Tampering (supply chain) | No new npm packages installed in any of plans 18-01..18-04 (Zap/WifiOff already in lucide-react@0.468.0) |

## Threat Flags from SUMMARYs

No `## Threat Flags` sections exist; all four SUMMARYs carry a `## Threat Surface Scan` reporting no new network endpoints, auth paths, or schema boundaries. Cross-checked against code:

- **Informational (no unregistered flags):** two fetch paths added during implementation beyond the plan text were reviewed and conform to the registered mitigation patterns:
  - WR-08 dateOptions fetch (`ProductionQueue.jsx:208-222`): owner-scoped filter, fields-projected, unique requestKey + `pb.cancelRequest` in cleanup (T-18-03/T-18-04 patterns applied).
  - WR-04 markDayPosted server-side day fetch (`ProductionQueue.jsx:447-456`): includes `ownerFilter` and parameterized date range via `pb.filter`.
  - WR-07 health-poll fetch to `${VITE_PB_URL}/api/health` (`ProductionQueue.jsx:170`): unauthenticated public health endpoint, declared in plan 18-02 (PROD-06).

## Notes

- `src/lib/dateUtils.js` does not exist; `todayBR()` is defined locally in both Dashboard.jsx and ProductionCalendar.jsx (per plan instructions). Duplication is a maintenance concern, not a security gap.
- `exportUtils.js:31` retains `toISOString().split` for a filename only — pre-existing, unrelated to the T-18-16 "today" computation.
