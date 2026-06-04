---
phase: 12-engine-cleanup
plan: 2
subsystem: engine
tags: [promptEngine, BulkGenerator, refactor, dedup, archetype]

# Dependency graph
requires:
  - phase: 12-engine-cleanup/12-01
    provides: promptEngine.js e BulkGenerator.jsx sem scenario_match dead code
provides:
  - generateSlotPrompt exportado de promptEngine.js (caminho único pool→filter→draw→buildPrompt)
  - BulkGenerator.jsx sem lógica de seleção inline em ambos os paths
  - Bug T-12-02-01 corrigido: falas inativas (status !== active) não vazam mais no bulk-por-página
affects: [13-configurable-slots, 14-time-coherence, 16-deep-coherence]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Seleção unificada: generateSlotPrompt recebe collections prontas + intensities + dedup Sets por parâmetro"
    - "path persona-only: page=null pula filtro de language; helper trata o caso internamente"
    - "Dedup (usedSpeechIds, usedScenarioCount) atualizado pelo chamador após cada chamada ao helper"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx

key-decisions:
  - "ENG-03: generateSlotPrompt centraliza pool→filter→draw; BulkGenerator delega sem lógica inline"
  - "page=null no path persona-only: helper pula language filter, mantém archetype+fallback para cenários/roupas/falas"
  - "D-02 preservado: padrão archetype+fallback idêntico ao de generateRandomPrompt na função helper"

patterns-established:
  - "Helper de seleção: síncrono, recebe collections já carregadas, retorna null se pool insuficiente"
  - "Fallback em 4 camadas para falas: dedup+intensidade → só intensidade → só dedup → pool todo"

requirements-completed: [ENG-03]

# Metrics
duration: 15min
completed: 2026-06-03
---

# Phase 12 Plan 2: Engine Cleanup — unificação generateSlotPrompt Summary

**`generateSlotPrompt` exportado de promptEngine.js unifica 3 cópias da sequência de seleção em 1 helper parametrizado, corrigindo o bug de falas inativas vazando no bulk-por-página**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-06-03T00:00:00Z
- **Completed:** 2026-06-03
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments
- `generateSlotPrompt` exportado de `promptEngine.js`: recebe persona, page, collections, intensities, usedSpeechIds e usedScenarioCount por parâmetro; aplica `status==='active'` em todos os filtros de falas
- Path persona-only em `BulkGenerator.jsx`: 8 linhas de filtros inline + 10 linhas de lógica de seleção inline substituídas por chamada ao helper (page=null → sem filtro de language)
- Path página em `BulkGenerator.jsx`: 12 linhas de filtros inline (incluindo matchPageSpeeches SEM status filter — bug T-12-02-01) substituídas por chamada ao helper com language e status corretos
- Push para origin/main → Coolify deploy (app uuid nlcuerhphhsx5colix4qteam)

## Task Commits

Commits no repo `/home/alex/projects/prompt-factory`:

1. **Task 1: Criar generateSlotPrompt em promptEngine.js** - `7c133f2` (feat)
2. **Task 2: Refatorar BulkGenerator.jsx para delegar ao generateSlotPrompt** - `76bf2cb` (refactor)
3. **Task 3: Verificação final e push** - incluído em `76bf2cb` + push

**Plan metadata:** (este SUMMARY.md — commit no planning repo)

## Files Created/Modified
- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — nova função exportada `generateSlotPrompt` (~80 linhas) antes de `generateRandomPrompt`
- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — import atualizado; path persona-only e path página sem blocos inline de match/fallback; -65 linhas +29 linhas

## Decisions Made
- `generateSlotPrompt` é síncrono (collections já carregadas pelo chamador) — nenhuma dependência de fetch interno
- `page=null` no path persona-only: helper detecta e pula filtro de language, mas mantém archetype+fallback para todas as pools
- `buildPrompt` removido do import implícito do BulkGenerator para este path — o helper encapsula a chamada
- `technicalSpecs.find(t => t.status === 'active')` no helper em vez de `technicalSpecs[0]` — mais robusto se a ordem mudar

## Deviations from Plan

None — plano executado exatamente como especificado.

A única nota: o plano dizia `technicalSpecs[0]` no path persona-only do Bulk original. O helper usa `technicalSpecs.find(t => t.status === 'active')` — alinhado com `generateRandomPrompt` existente, e mais correto. O plano especificou usar `technicalSpecs` por parâmetro e a função `find` é mencionada na Task 1 action item 4. Sem impacto funcional.

## Threat Flags

Nenhum. A refatoração é interna ao motor de geração; nenhum novo endpoint, input externo ou exposição de dados.

Mitigação T-12-02-01 aplicada: `status==='active'` agora garantido em todos os filtros de falas via `generateSlotPrompt`, incluindo o path página que anteriormente não tinha o filtro.

## Issues Encountered
None.

## User Setup Required
None — refactor interno. Push feito para origin/main → deploy Coolify automático.

## Self-Check: PASSED

- `grep -n "export function generateSlotPrompt" promptEngine.js` → linha 230 ✓
- `grep -c "matchScenarios\|matchSpeeches\|matchOutfits" BulkGenerator.jsx` → 0 ✓
- `grep -c "generateSlotPrompt" BulkGenerator.jsx` → 3 (import + 2 chamadas) ✓
- `grep -rn "scenario_match" src/` → 0 ✓
- commits 7c133f2 e 76bf2cb no git log ✓
- push para origin/main confirmado ✓

## Next Phase Readiness
- ENG-03 completo; Plan 12-03 (último da Phase 12) pode executar
- `generateSlotPrompt` é o hook que Phase 13 (Configurable Slots) vai chamar ao adicionar slots configuráveis — contrato de parâmetros já estável

---
*Phase: 12-engine-cleanup*
*Completed: 2026-06-03*
