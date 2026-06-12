---
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
plan: 01
subsystem: ui
tags: [react, pocketbase, hooks, clipboard, pagination]

# Dependency graph
requires:
  - phase: 17-schema-v3
    provides: generated_prompts schema with status enum + copied_for_flow_at field
provides:
  - exportUtils.js copyToClipboard async with rejection propagation (PROD-03)
  - usePaginatedCollection hook with scroll-infinite interface (PROD-07)
affects:
  - 18-02: Queue refactor uses both artifacts directly
  - 18-03: Calendar may use usePaginatedCollection
  - 18-04: Dashboard may use usePaginatedCollection

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Async clipboard: copyToClipboard propagates rejection to caller — no internal try/catch; callers own error handling"
    - "Paginated hook: __paginatedReqSeq counter + pb.cancelRequest in cleanup (same as useCollection)"
    - "Scroll-infinite: page===1 resets array, page>1 appends; reloadTick forces refetch without param change"

key-files:
  created:
    - /home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js
  modified:
    - /home/alex/projects/prompt-factory/src/lib/exportUtils.js

key-decisions:
  - "copyToClipboard does not catch internally — each call site is responsible for try/catch and must NOT advance status on clipboard failure (Safari compliance)"
  - "usePaginatedCollection is a separate file from useCollection.js — avoids modifying a stable hook with many call sites"

patterns-established:
  - "Async clipboard propagation: export async function copyToClipboard(text) { await navigator.clipboard.writeText(text) }"
  - "Paginated hook interface: { items, loading, error, hasMore, loadMore, refetchFromStart }"

requirements-completed: [PROD-03, PROD-07]

# Metrics
duration: 5min
completed: 2026-06-12
---

# Phase 18 Plan 01: Infra de paginação e clipboard async para a Queue

**`copyToClipboard` async com propagação de rejeição + hook `usePaginatedCollection` com scroll infinito de 50 itens/página**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-06-12T03:57:00Z
- **Completed:** 2026-06-12T03:58:33Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- `copyToClipboard` em `exportUtils.js` agora é async e propaga rejeições ao caller — compliance Safari (user-gesture: texto deve ser pré-computado antes do primeiro await no call site)
- `usePaginatedCollection.js` criado como arquivo novo com interface `{ items, loading, error, hasMore, loadMore, refetchFromStart }`, PAGE_SIZE=50, requestKey único por sequência, cancelamento no cleanup
- `useCollection.js` intocado — zero diff

## Task Commits

1. **Task 1: Tornar copyToClipboard async** - `1a43552` (feat)
2. **Task 2: Criar usePaginatedCollection hook** - `c337998` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/exportUtils.js` — `copyToClipboard` convertida de sync para async+await; outras funções intactas
- `/home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js` — novo hook de paginação scroll-infinito para PocketBase

## Decisions Made

- `copyToClipboard` não tem try/catch interno — cada call site em ProductionQueue.jsx deve envolver em try/catch e NÃO avançar o status do prompt em caso de falha. Isso é enforced no Plan 02.
- `usePaginatedCollection` é arquivo separado de `useCollection.js` (que tem muitos call sites e contrato estável). Não vale modificar o hook existente por um recurso de paginação pontual.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Threat Surface Scan

No new network endpoints, auth paths, or trust boundaries introduced. Clipboard API is read-only (write to OS clipboard from authenticated user data). Filter strings in `usePaginatedCollection` are constructed from `pb.authStore.record.id` — not raw user input.

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/lib/exportUtils.js` — confirmed async function present
- `/home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js` — confirmed all 11 required elements present
- `1a43552` — confirmed in git log
- `c337998` — confirmed in git log
- `useCollection.js` — confirmed zero diff

## Next Phase Readiness

Plan 02 (Queue refactor) can now proceed:
- `copyToClipboard` async contract exists — call sites can add await + try/catch
- `usePaginatedCollection` hook exists — Queue can swap from `useCollection` to paginated fetch

---
*Phase: 18-fluxo-de-produ-o-queue-calendar-dashboard*
*Completed: 2026-06-12*
