---
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
plan: "03"
subsystem: engine
tags: [promptEngine, camera_type, scenario_type, speaker, companion, tdd]

requires:
  - phase: 20-01
    provides: scenarios.speaker SelectField + camera_type canonizado (companion/walk sem underscores)

provides:
  - SCENARIO_TYPE_TO_CAMERA_TYPE: mapeamento canônico scenario_type → camera_type
  - NON_SOLO_SCENARIO_TYPES + isNonSolo: utilitários de quota para BulkGenerator (Plan 04)
  - pickCompatibleTechSpec: seleção de spec por camera_type com fallback substring transitório
  - buildPrompt com camera_type enum + speaker=companion + companionBlock anti-identity-drift

affects: [phase-20-04, phase-21]

tech-stack:
  added: []
  patterns:
    - "camera_type enum switch em vez de substring matching — buildPrompt"
    - "fallback substring transitório em bloco isolado (remover quando camera_type preenchido em todas as specs)"
    - "speakerIsCompanion comparação estrita: scenario?.speaker === 'companion'"
    - "companionBlock anti-identity-drift: texto estático sem interpolação de input"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js

key-decisions:
  - "pickDefaultTechSpec preservada — ainda usada em generateRandomPrompt (linha 639) e generateRandomPrompt"
  - "Fallback substring no bloco else if (cameraType === '' || !cameraType) — isolado e removível"
  - "isCompanion substitui isDaughter para refletir o enum canônico 'companion' vs 'daughter'"
  - "companionBlock é null quando speakerIsCompanion=false — zero impacto no output de cenas solo"

requirements-completed: [VAR-02, VAR-04, VAR-05]

duration: ~15min
completed: 2026-06-12
---

# Phase 20 Plan 03: promptEngine — SCENARIO_TYPE_TO_CAMERA_TYPE + isNonSolo + buildPrompt camera_type + speaker=companion Summary

**Quatro exports novos em promptEngine.js (SCENARIO_TYPE_TO_CAMERA_TYPE, NON_SOLO_SCENARIO_TYPES, isNonSolo, pickCompatibleTechSpec) + buildPrompt migrado de substring matching para camera_type enum com suporte a speaker=companion e bloco anti-identity-drift.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-06-12T17:00:00Z
- **Completed:** 2026-06-12T17:15:00Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- `SCENARIO_TYPE_TO_CAMERA_TYPE` e `NON_SOLO_SCENARIO_TYPES` exportados — pré-requisitos para BulkGenerator (Plan 04) fazer quota filtering
- `isNonSolo(scenario)` exportado — undefined/null-safe, retorna false para solo e tipos desconhecidos
- `pickCompatibleTechSpec(scenarioType, technicalSpecs)` exportado com fallback duplo: camera_type direto → substring nome → standard → active[0]
- `buildPrompt` substituiu a chain `techName.includes()` por switch em `cameraType` (camera_type da spec), mais robusto e determinístico
- Suporte a `scenario.speaker === 'companion'`: speechBlock com atribuição ao acompanhante, companionBlock com descrição anti-identity-drift
- `pickDefaultTechSpec` intacta (ainda usada em `generateRandomPrompt`)
- `npm run build` passou sem erros após ambas as tasks

## Task Commits

1. **Task 1: SCENARIO_TYPE_TO_CAMERA_TYPE + NON_SOLO_SCENARIO_TYPES + isNonSolo + pickCompatibleTechSpec** - `14c400e` (feat) — repositório prompt-factory
2. **Task 2: buildPrompt — camera_type enum + speaker=companion** - `1e3969b` (feat) — repositório prompt-factory

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — 4 novos exports (constantes + funções); buildPrompt refatorado com camera_type enum e suporte speaker=companion; fallback substring isolado em bloco transitório

## Decisions Made

- `isDaughter` substituído por `isCompanion` para consistência com o enum `camera_type='companion'`
- Bloco de fallback substring mantido em `else if (cameraType === '' || !cameraType)` — fácil de localizar e remover quando `camera_type` estiver preenchido em todas as specs produção
- `companionBlock` é `null` quando `speakerIsCompanion=false` — `if (companionBlock) sections.push(...)` garante zero impacto em cenas solo

## Deviations from Plan

None — plano executado exatamente como especificado. Todos os 14 testes inline passaram.

## Issues Encountered

None.

## Verification Results

| Check | Resultado |
|-------|-----------|
| 14/14 testes inline Task 1 | PASS |
| `grep -c` SCENARIO_TYPE_TO_CAMERA_TYPE/isNonSolo/etc >= 7 linhas | PASS |
| pickDefaultTechSpec presente | PASS |
| cameraType + isCompanion + speakerIsCompanion presente | PASS |
| techName.includes em bloco de fallback transitório apenas | PASS |
| isDaughter ausente fora do fallback | PASS |
| npm run build sem erros | PASS |

## Known Stubs

Nenhum — mudanças são puramente no engine, sem UI dependente de dados mock.

## Threat Surface Scan

Nenhum novo endpoint ou boundary de trust introduzido. T-20-03-01 (speaker comparação estrita) e T-20-03-03 (companionBlock texto estático) satisfeitos conforme threat model.

## Next Phase Readiness

- **Phase 20-04 (BulkGenerator — quota non-solo):** `isNonSolo` e `NON_SOLO_SCENARIO_TYPES` prontos para import; `pickCompatibleTechSpec` disponível para seleção de spec por scenario_type
- **Phase 21 (Motor Unificado):** `buildPrompt` com camera_type enum + speaker=companion é o contrato que a Phase 21 extenderá

---

## Self-Check: PASSED

- [x] `14c400e` existe em prompt-factory — confirmado via git log
- [x] `1e3969b` existe em prompt-factory — confirmado via git log
- [x] SCENARIO_TYPE_TO_CAMERA_TYPE exportada — linha 312 de promptEngine.js
- [x] NON_SOLO_SCENARIO_TYPES exportada — linha 319
- [x] isNonSolo exportada — linha 321
- [x] pickCompatibleTechSpec exportada — linha 336
- [x] pickDefaultTechSpec intacta — linha 6
- [x] cameraType lookup presente em buildPrompt — linha 113
- [x] speakerIsCompanion presente — linha 151
- [x] companionBlock presente — linha 155
- [x] npm run build PASS

---
*Phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo*
*Completed: 2026-06-12*
