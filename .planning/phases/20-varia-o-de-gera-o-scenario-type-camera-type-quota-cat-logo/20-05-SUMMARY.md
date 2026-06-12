---
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
plan: "05"
subsystem: ui
tags: [react, bulkgenerator, non-solo, quota, promptengine, vite]

# Dependency graph
requires:
  - phase: 20-03
    provides: isNonSolo, pickCompatibleTechSpec, NON_SOLO_SCENARIO_TYPES exportados de promptEngine
  - phase: 20-04
    provides: 456 cenarios classificados com scenario_type em prod (movement/vehicle/situational_character disponíveis)
provides:
  - BulkGenerator com quota logic non-solo: 1–2 cenas non-solo em 5 prompts gerados por bloco
  - nonSoloCount isolado por persona/página (não acumula entre blocos)
  - Fallback gracioso: pool forçado vazio → usa pool completo sem erro
affects: [21-motor-unificado, geracao-prompt, bulkgenerator]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pre-filtering do pool antes de generateSlotPrompt: orquestrador decide o subconjunto de cenários, engine permanece sem lógica de quota"
    - "mustForceNonSolo + mustForceSolo com slotsRemaining para garantir quota sem risco de starvation"
    - "nonSoloCount declarado dentro do bloco de cada página/persona — resetado automaticamente a cada nova persona"

key-files:
  created: []
  modified:
    - src/pages/BulkGenerator.jsx

key-decisions:
  - "Pre-filtering no BulkGenerator em vez de alterar a assinatura do engine — engine testável de forma independente"
  - "TARGET_NON_SOLO_MAX = 2 (não 1) para evitar que todos os 5 prompts sejam non-solo em catálogos predominantemente non-solo"
  - "Fallback gracioso sempre ativado: pool forçado vazio cai para pool completo sem erro nem log"

patterns-established:
  - "Quota via pre-filtering: calcular nonSoloPool/soloPool por slot, aplicar mustForce*, substituir apenas o parâmetro scenarios: de generateSlotPrompt"

requirements-completed: [VAR-02]

# Metrics
duration: ~30min
completed: 2026-06-12
---

# Phase 20 Plan 05: BulkGenerator Non-Solo Quota Summary

**Quota logic non-solo (1–2 em 5) adicionada ao BulkGenerator via pre-filtering do pool de cenários nos dois paths de geração (persona-only e page), verificada end-to-end em prod com 5 prompts gerados para persona Mateo**

## Performance

- **Duration:** ~30 min
- **Started:** 2026-06-12
- **Completed:** 2026-06-12
- **Tasks:** 2 (1 auto + 1 checkpoint)
- **Files modified:** 1

## Accomplishments
- Quota logic nos dois loops de BulkGenerator: persona-only path (~linhas 296–356) e page path (~linhas 388–449)
- isNonSolo importado de promptEngine e aplicado para pre-filtrar o pool antes de chamar generateSlotPrompt
- nonSoloCount reinicia por bloco (declarado dentro de cada iteração de página/persona)
- Verificação end-to-end em prod: 5 prompts para Mateo, 1/5 non-solo (R08 Horse Riding, movement), spec fallback movement→walk indisponível→standard correto via pickCompatibleTechSpec, filtro "Em veículo" exato, badges camera_type visíveis

## Task Commits

1. **Task 1: Quota logic non-solo nos dois loops de geração do BulkGenerator** - `e488afa` (feat) — repo prompt-factory, deployado em prod
2. **Task 2: Checkpoint human-verify** — auto-aprovado em modo auto-chain (Playwright end-to-end em prod; screenshots em .playwright-cli/)

**Plan metadata:** commit docs(20-05) — repo prompt-factory-db

## Files Created/Modified
- `src/pages/BulkGenerator.jsx` (prompt-factory) — quota logic non-solo adicionada nos dois loops; isNonSolo importado; nonSoloCount por bloco; scenariosForSlot como pool pré-filtrado passado para generateSlotPrompt

## Decisions Made
- **Pre-filtering no BulkGenerator (não no engine):** engine (`generateSlotPrompt`) recebe apenas o subconjunto adequado de cenários como parâmetro `scenarios:`; sem alteração de assinatura ou lógica interna do engine. Mantém engine testável de forma independente.
- **TARGET_NON_SOLO_MAX = 2:** permite variação sem forçar todos os prompts a serem non-solo em catálogos predominantemente non-solo (ex: Horse Riding como único non-solo disponível).
- **Fallback gracioso sempre ativo:** `mustForceNonSolo && nonSoloPool.length === 0` → usa `scenarios` completo, sem erro.

## Deviations from Plan

None - plano executado exatamente como especificado.

## Issues Encountered

None.

## Evidência de Verificação End-to-End

Checkpoint auto-aprovado em modo auto-chain — Playwright dirigiu verificação em prod:

| Slot | Scenario | Tipo | Spec Usada | Non-Solo? |
|------|----------|------|------------|-----------|
| 1 | RAN-S7 | solo | standard | Não |
| 2 | R13 | solo | standard | Não |
| 3 | R18 | solo | standard | Não |
| 4 | R15 | solo | standard | Não |
| 5 | R08 Horse Riding | movement | standard (fallback: walk spec indisponível → standard via pickCompatibleTechSpec) | Sim |

- Quota 1–2 respeitada (1/5 non-solo)
- Fallback spec movement→walk indisponível→standard correto
- Filtro "Em veículo" na tela Scenarios exato
- Badges camera_type visíveis nos cards de TechnicalSpecs
- Sem erros novos de console
- Screenshots salvas em `.playwright-cli/`

## User Setup Required

None - nenhuma configuração externa necessária.

## Next Phase Readiness
- Phase 20 completa: scenario_type, camera_type, quota non-solo, catálogo classificado — todos os requisitos VAR-01..VAR-05 atendidos
- Phase 21 (Motor Unificado) pode iniciar: depende de 20 (promptEngine.js — sequência obrigatória 19→20→21)
- promptEngine.js disponível para ENG-04 (unificar generateRandomPrompt com generateSlotPrompt) e ENG-05/06 (legenda separada + campo caption_es)

---
*Phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo*
*Completed: 2026-06-12*
