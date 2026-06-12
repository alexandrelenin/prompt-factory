---
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
plan: 02
subsystem: ui
tags: [react, pocketbase, pagination, clipboard, realtime, queue]

# Dependency graph
requires:
  - phase: 18-01
    provides: usePaginatedCollection hook + async copyToClipboard
  - phase: 17-schema-v3
    provides: generated_prompts schema with copied_for_flow_at + status enum
provides:
  - ProductionQueue.jsx refatorada com paginação server-side, copyDayN, indicador realtime, modal confirmação
affects:
  - 18-03: Calendar (pode consultar padrão do realtime indicator)
  - 18-04: Dashboard (padrão copyDayN e formatDateLabel)
  - 24: Hardening pós-18

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Server-side filter composition: [ownerFilter, dateFilter, pageFilter].filter(Boolean).join(' && ') || null"
    - "filterDate via useSearchParams: searchParams.get('date') || ''; setSearchParams({date:val}) / setSearchParams({})"
    - "Realtime indicator: pb.realtime.onDisconnect singleton + PB_CONNECT subscribe + /api/health polling 15s"
    - "copyDayN: pre-compute text before first await (Safari pitfall) + try/catch + Promise.all bulk update"
    - "Modal confirmation pattern: showConfirmDate state (null or date string) + btn-success/btn-secondary"
    - "Bulk refetch exception: refetchFromStart permitted after bulk mutations (copyDayN, markDayPosted)"

key-files:
  modified:
    - /home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx

key-decisions:
  - "filterStatus remains client-side (low cardinality — all statuses fit in current page); filterDate + filterPage go server-side in usePaginatedCollection filter"
  - "slotMinutes extracted to module scope (shared by buildMarkdown internal sort and copyDayN)"
  - "copyDayN performs refetchFromStart after bulk update — bulk exception to D-08 no-refetch rule"
  - "pb.realtime.onDisconnect is singleton — cleanup restores to undefined; documented in code comment"

requirements-completed: [PROD-01, PROD-02, PROD-03, PROD-05, PROD-06, PROD-07, FIX-10]

# Metrics
duration: 3min
completed: 2026-06-12
---

# Phase 18 Plan 02: ProductionQueue refatorada com paginação, copyDayN e indicador realtime

**ProductionQueue.jsx com paginação server-side (usePaginatedCollection), botão "Copiar N" por dia (copyDayN), indicador realtime ⚡/🔴 com polling fallback, modal de confirmação para "Marcar tudo postado", e FIX-10 (data formatada no modal)**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-06-12T04:00:28Z
- **Completed:** 2026-06-12T04:03:xx Z
- **Tasks:** 2 (ambas implementadas em um único arquivo, commit único)
- **Files modified:** 1

## Accomplishments

- `usePaginatedCollection` substituiu `useCollection` para `generated_prompts` — filtra servidor-side com owner + date + page_id, paginação 50 itens, botão "Carregar mais" quando `hasMore === true`
- `filterDate` derivado de `useSearchParams` (não useState) — navegação Calendar→Queue via `?date=YYYY-MM-DD` funciona sem estado local
- Realtime indicator: `rtOnline` state, `pb.realtime.onDisconnect` singleton, `PB_CONNECT` subscribe, polling `/api/health` a cada 15s, pill ⚡/🔴 no header de filtros
- `copyDayN`: async, pré-computa `buildMarkdown(generatedDay)` antes do `await copyToClipboard` (Safari pitfall), try/catch retorna sem avançar status em falha, `Promise.all` com `copied_for_flow_at + status: video_ready` após cópia bem-sucedida
- Botão "Copiar N" no cabeçalho do grupo de dia: label dinâmico "Copiar 5" / "Copiar N", invisível quando `nToCopy === 0`, ícone `<Copy className="w-3 h-3" />`
- Modal de confirmação para "Marcar tudo postado": `showConfirmDate` state, `btn-success` + `btn-secondary`
- `copyAndAdvance` e `copyCaption` tornadas async com try/catch
- FIX-10: modal `viewPrompt` mostra `formatDateLabel(pbDateOnly(viewPrompt.production_date))` em vez da string ISO crua
- `slotMinutes` extraída para escopo do módulo (compartilhada entre `buildMarkdown` e `copyDayN`)

## Task Commits

1. **Task 1 + Task 2: ProductionQueue refatorada** - `9cb3e8c` (feat) — ambas as tasks foram implementadas no mesmo arquivo em uma única passagem atomicamente

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — 200 linhas adicionadas / 33 removidas (~650 linhas no total); substituição do hook de prompts, filtro por URL, indicador realtime, copyDayN, modal de confirmação, async copy functions, FIX-10

## Decisions Made

- `filterStatus` permanece client-side (baixa cardinalidade; todos os statuses cabem na página atual — sem custo extra no servidor)
- `slotMinutes` extraída para escopo de módulo porque `buildMarkdown` a usava internamente e `copyDayN` precisava do mesmo critério de ordenação
- `copyDayN` chama `refetchFromStart` após o `Promise.all` — exceção bulk permitida pela UI-SPEC PROD-07 (D-08 se aplica a mutações individuais de status, não a operações bulk)
- `pb.realtime.onDisconnect` é singleton: cleanup restore para `undefined` documentado em comentário no código

## Deviations from Plan

None - plan executed exactly as written. Both tasks were collapsed into a single write pass since they operate on the same file — each task's verification checks pass independently.

## Issues Encountered

None.

## Threat Surface Scan

- **T-18-05 mitigated:** `copyDayN` e `copyAndAdvance` têm `try/catch` que retorna sem avançar status em falha de clipboard — verificado pelo automated check
- **T-18-08 mitigated:** `pb.realtime.onDisconnect` é singleton; cleanup restaura `= undefined`; documentado no código
- Nenhuma nova superfície de rede ou endpoint criado

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — confirmed
- Task 1 automated check: OK (19 patterns presentes, useCollection de prompts ausente)
- Task 2 automated check: OK (copyDayN, copied_for_flow_at, Promise.all, buildMarkdown(generatedDay), slice(0,5), slotMinutes, Copiar 5, nToCopy, status video_ready)
- `9cb3e8c` — committed in prompt-factory repo

## Next Phase Readiness

Plan 03 (Calendar) e Plan 04 (Dashboard) podem prosseguir:
- `usePaginatedCollection` disponível para uso opcional no Calendar
- Padrão `filterDate` via `useSearchParams` estabelecido — Calendar deve navegar para `/queue?date=YYYY-MM-DD` (PROD-08)
- Padrão realtime indicator disponível como referência

---
*Phase: 18-fluxo-de-produ-o-queue-calendar-dashboard*
*Completed: 2026-06-12*
