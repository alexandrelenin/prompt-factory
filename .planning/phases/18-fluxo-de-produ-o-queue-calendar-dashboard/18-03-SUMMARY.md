---
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
plan: 03
subsystem: ui
tags: [react, pocketbase, realtime, react-router, calendar]

# Dependency graph
requires:
  - phase: 18-01
    provides: usePaginatedCollection hook
  - phase: 17-schema-v3
    provides: generated_prompts schema with canonical status enum
provides:
  - ProductionCalendar.jsx clicável com navegação para Queue por data
  - Fuso horário Brasil (America/Sao_Paulo) para hoje
  - Realtime de generated_prompts com ownerFilter
  - totalGoal filtrado por páginas ativas
  - Badge canônico 'posted' (sem referências legadas)
affects:
  - 18-04: Dashboard pode reusar padrão todayBR()

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "todayBR(): Intl.DateTimeFormat com timeZone America/Sao_Paulo para YYYY-MM-DD sem bug UTC"
    - "Hook ordering: todos os hooks antes de early returns (Rules of Hooks)"
    - "ownerFilter em useRealtimeCollection para escopo por usuário"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx

key-decisions:
  - "Hooks reordenados para antes dos early returns — useRealtimeCollection não pode ficar após if (lPrompts || lPages) return"
  - "todayBR() extraída como função no módulo (não dentro do componente) para evitar recriação a cada render"
  - "ownerFilter usa pb.authStore.record?.id — null quando não autenticado, seguro"

# Metrics
duration: 8min
completed: 2026-06-12
---

# Phase 18 Plan 03: Calendar clicável — fuso BR, realtime, páginas ativas e enum canônico

**ProductionCalendar.jsx refatorado: click-to-navigate para Queue, todayBR() com fuso América/São_Paulo, realtime ownerFilter, totalGoal por páginas ativas, badge canônico 'posted'**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-06-12T04:10:00Z
- **Completed:** 2026-06-12T04:18:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- `ProductionCalendar.jsx` refatorado com todas as 5 melhorias de PROD-08:
  1. Click-to-navigate: cada célula de dia tem `onClick={() => navigate('/queue?date=${dateStr}')}` + `cursor-pointer hover:bg-dark-700 transition`
  2. `todayBR()`: função com `Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ... })` — elimina o bug UTC de `toISOString().split('T')[0]`
  3. `totalGoal` filtrado por `.filter(p => p.status === 'active')` antes do reduce
  4. `useRealtimeCollection('generated_prompts', { filter: ownerFilter, onEvent: refetchPrompts, onConnect: refetchPrompts })` — atualização live do calendário
  5. Badge `'used'` → `'posted'` com classe `bg-brand-green/20 text-brand-green` e label "postados"
- Hooks reordenados: `useCollection` x2 + `useNavigate` + `useRealtimeCollection` todos ANTES do `if (lPrompts || lPages) return` — corrige violação latente de Rules of Hooks

## Task Commits

1. **Task 1: Realtime, fuso Brasil, páginas ativas, click-navigate e badges canônicos** - `7766518` (feat) — prompt-factory repo

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx` — refatorado com 5 melhorias; 32 linhas adicionadas, 8 removidas

## Decisions Made

- Hooks reordenados antes dos early returns. O arquivo original tinha `useRealtimeCollection` que teria que ser chamado após o `if (lPrompts || lPages) return` na linha 14 — violação de Rules of Hooks. Solução: mover todos os hooks para antes do guard.
- `todayBR()` definida fora do componente (nível do módulo) para evitar recriação desnecessária a cada render.
- `ownerFilter` derivado de `pb.authStore.record?.id` com optional chaining — produz `null` quando não autenticado, e `useRealtimeCollection` trata filter null como sem filtro (comportamento seguro para o estado de carregamento).

## Deviations from Plan

None - plan executed exactly as written.

## Threat Surface Scan

Nenhuma nova surface de rede, auth path ou boundary de schema introduzida. As mitigações do threat model foram aplicadas:

- **T-18-11 (ownerFilter):** `ownerFilter = currentUserId ? \`owner = "${currentUserId}"\` : null` passado para `useRealtimeCollection` — sem vazamento de eventos de outros usuários.
- **T-18-13 (totalGoal pages inativas):** `.filter(p => p.status === 'active')` aplicado antes do reduce.
- **T-18-14 (Rules of Hooks):** todos os hooks movidos antes dos early returns.
- **T-18-12 (date injection):** `dateStr` é calculado internamente (não input do usuário) — aceito como estava.

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx` — confirmed file exists with all required elements
- `7766518` — confirmed in git log (prompt-factory repo)
- Automated check: 11 patterns obrigatórios presentes, 2 padrões proibidos ausentes
- Nenhuma referência a `status === 'used'`, `toISOString().split`
