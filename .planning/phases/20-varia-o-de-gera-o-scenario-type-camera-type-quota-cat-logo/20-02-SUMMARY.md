---
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
plan: "02"
subsystem: frontend
tags: [react, scenarios, technical-specs, ui, filter, modal, emptystate]

requires:
  - phase: 20-01
    provides: scenarios.scenario_type field in PB schema + camera_type canonized

provides:
  - Scenarios.jsx: filterScenarioType + archetype/scenario_type modal + allSettled IA + EmptyState fix
  - TechnicalSpecs.jsx: camera_type modal select + badge + EmptyState fix

affects: [phase-21]

tech-stack:
  added: []
  patterns:
    - EmptyState inline pattern: move early return to conditional inside main return so modal remains available
    - chunked Promise.allSettled: CHUNK=10, savedCount from fulfilled results, "X de Y salvos" message

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Scenarios.jsx
    - /home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx

key-decisions:
  - "EmptyState inline instead of early return: early return rendered before modal JSX — button could call setShowModal(true) but modal would never render. Moved EmptyState to conditional inside main return."
  - "filterScenarioType replaces filterCategory/CATEGORY_LABELS: clean break from code-prefix-based filter to enum-based filter matching PB schema."

requirements-completed: [VAR-01, VAR-05, FIX-02, FIX-05]

duration: ~15min
completed: 2026-06-12
---

# Phase 20 Plan 02: Scenarios + TechnicalSpecs UI — scenario_type/archetype/camera_type fields Summary

**Scenarios.jsx com filtro scenario_type, modal archetype+scenario_type, allSettled IA, EmptyState fix. TechnicalSpecs.jsx com camera_type modal select, badge e EmptyState fix.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-06-12T16:44:00Z
- **Completed:** 2026-06-12T16:59:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- `Scenarios.jsx`: removido `CATEGORY_LABELS` e filtro por prefixo de código; substituído por `filterScenarioType` com enum de 4 valores (solo/situational_character/vehicle/movement)
- `Scenarios.jsx`: `emptyForm` ganha `archetype: ''` e `scenario_type: ''`; modal adiciona select de arquétipo (ARCHETYPES) e select de tipo de cenário
- `Scenarios.jsx`: badge `scenario_type` exibido condicionalmente nos cards
- `Scenarios.jsx`: `generateAiScenarios` substituiu `Promise.all` por chunked `Promise.allSettled` (CHUNK=10, `savedCount`, mensagem "X de Y cenários salvos")
- `Scenarios.jsx`: `EmptyState` movido para renderização inline (com modal disponível) — botão "Novo Cenário" funciona mesmo com catálogo vazio
- `TechnicalSpecs.jsx`: `emptyForm` ganha `camera_type: ''`; modal adiciona select com 5 valores do enum antes do Status
- `TechnicalSpecs.jsx`: badge `camera_type` exibido condicionalmente nos cards
- `TechnicalSpecs.jsx`: `EmptyState` movido para renderização inline com botão "Nova Spec"
- `npm run build` passou sem erros em ambas as tasks

## Task Commits

1. **Task 1: Scenarios.jsx** — `7f87a4d` (feat) — repositório prompt-factory
2. **Task 2: TechnicalSpecs.jsx** — `1348706` (feat) — repositório prompt-factory

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — filtro scenario_type, modal archetype+scenario_type, allSettled IA, EmptyState inline
- `/home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx` — camera_type no emptyForm/modal/badge, EmptyState inline

## Decisions Made

- **EmptyState inline pattern:** O componente `EmptyState.jsx` não aceita prop `action`. A abordagem de early return com botão não funciona porque o JSX do modal vem depois — `setShowModal(true)` seria chamado mas o modal não estaria no DOM. Solução: remover o early return e renderizar o EmptyState condicionalmente dentro do return principal (após `if loading` e `if error`), mantendo o modal sempre no DOM quando o componente monta.

- **filterScenarioType substitui CATEGORY_LABELS:** O filtro por prefixo de código (`R`, `CAR`, `BEA`...) era baseado no `scenario_code` e não refletia os tipos do schema PB. O novo filtro usa `s.scenario_type === filterScenarioType` diretamente sobre o campo enum — consistente com a migration 17 e o campo gerado pelo endpoint IA (Plan 01).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] EmptyState early return bloqueia o modal**
- **Found during:** Task 1 (implementação)
- **Issue:** O plano indicava adicionar botão "Novo Cenário" inline após o `<EmptyState />` com um early return. Porém o early return ocorre antes da renderização do JSX do modal — `setShowModal(true)` seria chamado mas `{showModal && <div>...</div>}` nunca estaria no DOM.
- **Fix:** Movido EmptyState para renderização condicional dentro do return principal (após as guards de loading/error), mantendo o modal sempre disponível. A mesma abordagem foi aplicada preventivamente ao TechnicalSpecs.jsx (Task 2).
- **Files modified:** Scenarios.jsx, TechnicalSpecs.jsx
- **Commit:** Incluído nas commits das respectivas tasks

---

**Total deviations:** 1 auto-fixed (blocking — early return pattern incompatível com modal JSX)  
**Impact on plan:** Sem impacto no resultado final. Comportamento é idêntico ao especificado.

## Verification Results

| Check | Resultado |
|-------|-----------|
| grep -c "filterScenarioType\|scenario_type\|archetype\|allSettled" Scenarios.jsx | PASS — 15 ocorrências |
| CATEGORY_LABELS removido de Scenarios.jsx | PASS — NOT FOUND |
| emptyForm Scenarios.jsx tem archetype e scenario_type | PASS — linha 18 |
| Modal Scenarios.jsx tem select archetype + scenario_type | PASS — linhas 281-295 |
| Badge scenario_type no card | PASS — linha 203 |
| Promise.allSettled + savedCount em generateAiScenarios | PASS — linha 121-122 |
| emptyForm TechnicalSpecs.jsx tem camera_type | PASS — linha 10 |
| Modal TechnicalSpecs.jsx tem select camera_type (5 opções) | PASS — linhas 128-135 |
| Badge camera_type no card TechnicalSpecs | PASS — linha 97 |
| npm run build (Task 1 + Task 2) | PASS — 0 erros |

## Known Stubs

Nenhum — os campos `archetype`, `scenario_type` e `camera_type` são enviados ao PocketBase no payload de save/update. `handleEdit` usa `setForm(record)` que propaga todos os campos do record PB diretamente ao form state, incluindo os novos campos.

## Threat Surface Scan

Nenhum novo endpoint ou boundary de trust introduzido. Os selects de `archetype`, `scenario_type` e `camera_type` usam opções fixas no frontend — sem input livre do usuário. O PB já tem os SelectField com valores definidos nas migrations (17+14), rejeitando valores fora do enum. Alinhado com T-20-02-01 e T-20-02-02 (mitigate, confirmado).

---

## Self-Check: PASSED

- [x] `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` existe e modificado — commit `7f87a4d`
- [x] `/home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx` existe e modificado — commit `1348706`
- [x] Commit `7f87a4d` existe no repo prompt-factory — confirmado
- [x] Commit `1348706` existe no repo prompt-factory — confirmado
- [x] CATEGORY_LABELS removido — NOT FOUND confirmado
- [x] filterScenarioType presente — linha 28 e 45 confirmados
- [x] Promise.allSettled + savedCount — linhas 121-122 confirmados
- [x] camera_type no emptyForm, modal e badge — confirmado
- [x] npm run build PASS — ambas as tasks

---
*Phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo*
*Completed: 2026-06-12*
