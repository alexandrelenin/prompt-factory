---
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
plan: 04
subsystem: ui
tags: [react, dashboard, pocketbase, fuso, enum]

# Dependency graph
requires:
  - phase: 17-schema-v3
    provides: generated_prompts canonical status enum, speeches use_count field
  - phase: 18-01
    provides: useCollection hook contract
depends_on: [18-01]
provides:
  - Dashboard.jsx with UTC fix (todayBR), dynamic slots, canonical status enum
  - "Prontos para hoje" block linking to /queue?date=today
  - Speech pool badge with 3-color threshold
  - Competitor refs block with count + last date
  - Refresh button for manual snapshot reload
affects:
  - None downstream in phase 18

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "todayBR() with Intl.DateTimeFormat America/Sao_Paulo — same function as ProductionCalendar"
    - "slotState() compares HH:MM strings for past/next/future indicator"
    - "useCollection with server-side filter for speeches (use_count=0) avoids loading 2000+ rows"
    - "Dashboard is static snapshot — no realtime; Refresh button calls refetch on all 4 collections"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Dashboard.jsx

key-decisions:
  - "todayBR() defined at module level (outside component) — same pattern as ProductionCalendar; today const derived inside JSX body (post-hook) to avoid stale closure inside useMemo"
  - "Task 1 and Task 2 implemented in a single file write — both verify scripts pass; single commit be1c33e covers both tasks"
  - "Speech pool badge uses speechBadgeClass combining text + bg color classes (e.g. text-brand-green bg-brand-green/10) for consistent rounded badge style"
  - "EmptyState for byPage section adds Link to /bulk ('Gerar Prompts') — implements FIX-01 partial per plan"

# Metrics
duration: 2min
completed: 2026-06-12
---

# Phase 18 Plan 04: Dashboard — UTC fix, slots dinâmicos, 3 novos blocos

**Dashboard.jsx refatorado com todayBR() (fuso BR), slots do PB com indicador dinâmico, enum canônico, 3 novos blocos de overview e botão Atualizar manual**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-06-12T04:08:02Z
- **Completed:** 2026-06-12T04:09:22Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- `todayBR()` com `Intl.DateTimeFormat` e `timeZone: 'America/Sao_Paulo'` substitui `toISOString().split('T')[0]` (fix T-18-16 — fuso bug)
- `slotState(horario)` helper com indicador passou (cinza)/próximo (amarelo)/futuro (escuro)
- Slots dinâmicos via `useCollection('posting_slots', { filter: 'status = "active"', sort: 'horario' })` — hardcode removido
- Statuses legados (`draft`, `approved`, `used`) removidos; enum canônico: `pending` / `videoReady` / `posted` / `rejected`
- Bloco "Prontos para hoje": contagem de `generated` do dia com Link para `/queue?date=${today}`, fallback quando 0
- Badge "Pool de Falas": `use_count = 0 && status = "active"` server-side, 3 cores (verde >200, amarelo 50–200, vermelho <50)
- Bloco "Referências de Concorrentes": count + data da última entrada (`toLocaleDateString('pt-BR')`)
- Botão "Atualizar": chama `refetchPrompts / refetchSlots / refetchSpeeches / refetchRefs` (D-12 snapshot estático)
- Card "Usados" renomeado para "Postados" com `posted.length`
- Resumo Total: Gerados (fila) / Vídeo Pronto / Postados / Rejeitados com cores canônicas
- EmptyState da seção de páginas tem link `/bulk` ("Gerar Prompts") — FIX-01 partial

## Task Commits

1. **Task 1 + Task 2: Dashboard refactor** - `be1c33e` (feat) — ambas as tasks implementadas na mesma escrita; ambos os automated checks passaram

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx` — reescrito de 180 para 257 linhas com todos os 9 itens do plano

## Decisions Made

- `todayBR()` é função pura no nível de módulo — mesma implementação do `ProductionCalendar.jsx`; `const today = todayBR()` calculado no body do componente (após hooks) para evitar closure stale dentro do `useMemo`
- Tasks 1 e 2 implementadas em escrita única do arquivo — verificação automática confirma todos os 27 patterns requeridos presentes e 3 proibidos ausentes
- Badge do pool combina classe de texto e fundo em `speechBadgeClass` (e.g. `text-brand-green bg-brand-green/10`) — consistente com design system

## Deviations from Plan

None — plan executed exactly as written. Tasks 1 and 2 committed together (single file, single logical change) — both automated checks pass.

## Threat Surface Scan

No new network endpoints or auth paths introduced. All `useCollection` calls use existing collections with existing API rules. The `use_count = 0` speech filter (T-18-18 mitigation) is server-side. Dashboard remains auth-protected by existing PocketBase session guard.

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx` — confirmed present (257 lines)
- `be1c33e` — confirmed in git log (`feat(18-04): UTC fix, dynamic slots, canonical status enum, refresh button`)
- Task 1 automated check: OK (14 patterns present, 3 prohibited absent)
- Task 2 automated check: OK (13 patterns present)
