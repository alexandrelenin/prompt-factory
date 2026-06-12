---
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
fixed_at: 2026-06-12T00:00:00Z
review_path: .planning/phases/20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo/20-REVIEW.md
iteration: 1
findings_in_scope: 9
fixed: 9
skipped: 0
status: all_fixed
---

# Phase 20: Code Review Fix Report

**Fixed at:** 2026-06-12
**Source review:** .planning/phases/20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo/20-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 9 (4 Critical + 5 Warning; 6 Info fora de escopo)
- Fixed: 9
- Skipped: 0
- `npm run build` (prompt-factory): PASS após todos os fixes

## Fixed Issues

### CR-01: `pickCompatibleTechSpec` nunca era usado — cenários non-solo geravam prompts com spec selfie standard

**Files modified:** `src/lib/promptEngine.js` (repo prompt-factory)
**Commit:** bbe3ec0
**Applied fix:** Em `generateSlotPrompt`, a seleção de spec foi movida para DEPOIS do sorteio do cenário: `pickCompatibleTechSpec(scenario?.scenario_type, technicalSpecs)` com fallback final para `pickDefaultTechSpec`. O null-check inicial (etapa 2) agora valida apenas que existe ao menos uma spec ativa (`hasActiveTechSpec`). Assinatura pública de `generateSlotPrompt` inalterada — os dois paths do BulkGenerator (persona-only e por-página) chamam a mesma função e passam a casar spec com `scenario_type` automaticamente. `generateRandomPrompt` (PromptGenerator manual) mantém `pickDefaultTechSpec` por design (formatos alternativos são escolhidos manualmente lá).

### CR-02: Falas IA recém-salvas entravam no pool sem `id` — `speech_id` undefined, dedup quebrado, camada 0 (D-08) inerte

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** fbdd438
**Applied fix:** Após `Promise.allSettled(aiSpeeches.map(s => addItem(...)))`, os ids retornados pelo PB são reatribuídos aos payloads locais (`savedAiResults.forEach((r, i) => { if (r.status === 'fulfilled') aiSpeeches[i].id = r.value.id })` — a ordem do allSettled preserva a do array de entrada). O merge do pool agora filtra falhas: `[...speeches, ...aiSpeeches.filter(s => s.id)]`. Corrige em cadeia: camada 0 D-08 ativa na run atual, dedup `usedSpeechIds` sem `undefined`, `speech_id` presente no record de `generated_prompts`, incremento de `use_count` no save e badge "IA" visível.

### CR-03: Save de cenários IA descartava `scenario_type` e `categoria_variedade`

**Files modified:** `src/pages/Scenarios.jsx`
**Commit:** e4fed31
**Applied fix:** O map de `newScenarios` em `generateAiScenarios` agora persiste `scenario_type` validado contra o enum de 4 valores (`['solo','movement','vehicle','situational_character']` — valor inválido/inventado vira `''`) e `categoria_variedade: s.categoria_variedade || ''`. Cenários gerados por IA entram no catálogo já classificados, sem necessidade de novo retag manual.

### CR-04: Migration canonizava opções do enum `camera_type` sem migrar os dados dos records

**Files modified:** `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` (repo prompt-factory-db)
**Commit:** 494d12d
**Applied fix:** Bloco 2 reestruturado em 2a (schema) + 2b (dados). O bloco 2b roda de forma idempotente APÓS o schema estar canônico (para que os novos valores passem na validação do SelectField): busca records de `technical_specs` com `camera_type != ''` e renomeia `companion_daughter→companion` / `walk_movement→walk` via `RENAME` map. Comentário de cabeçalho registra a verificação de prod: a migration já foi aplicada e os 4 records foram atualizados manualmente via PATCH (2026-06-12) — o bloco de dados existe para reprodutibilidade em replay e é no-op quando os dados já estão canônicos. **A migration NÃO foi re-deployada** (correção apenas no arquivo, conforme orientação).

### WR-01: `buildPrompt` emitia bloco companion baseado só em `scenario.speaker`, sem gate pelo camera_type

**Files modified:** `src/lib/promptEngine.js`
**Commit:** ea97f44
**Applied fix:** `speakerIsCompanion` agora é `isCompanion && scenario?.speaker === 'companion'` — o bloco de fala do acompanhante e o `companionBlock` anti-identity-drift só disparam quando a spec técnica é de fato companion. `speaker='companion'` com spec solo degrada para o speechBlock normal, evitando prompt com fala de acompanhante inexistente na cena (conflito com `negative_rules` "no other people visible").

### WR-02: Quota non-solo podia dropar slots silenciosamente (menos prompts que o pedido, sem feedback)

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** a7213f6
**Applied fix:** Nos dois loops de geração, os parâmetros do slot foram extraídos para `slotParams`; quando `generateSlotPrompt` retorna null com pool forçado (`scenariosForSlot !== scenarios`), a chamada é refeita com o pool completo (degradação graciosa — cobre `mustForceSolo` com `soloPool` vazio e `mustForceNonSolo` cujo pool não casa com o archetype da persona). Slots ainda não gerados após o fallback incrementam um contador `dropped`, exibido ao usuário em dois lugares: append no `aiStatus` ("⚠️ N prompt(s) não gerados — pool de cenários/falas insuficiente.") e badge amarelo na summary bar dos resultados (estado `droppedSlots`, resetado a cada run).

### WR-03: `/api/generate-scenarios` sem validação de `quantity` nem do enum `scenario_type` retornado pelo modelo

**Files modified:** `api/server.js`
**Commit:** 9b7d381
**Applied fix:** Espelhado o padrão de `/api/generate-speeches`: `quantity` validado com `Number.isInteger(quantity) && quantity >= 1 && quantity <= 20` → 400 com mensagem descritiva (UI permite no máximo 20, então o teto não quebra nenhum caller). Após o parse da resposta do modelo, cada item tem `scenario_type` sanitizado contra `VALID_SCENARIO_TYPES` — valor fora do enum vira `''` (não classificado) em vez de 400 silencioso por record no PB quando combinado com o CR-03.

### WR-04: Lost update em `use_count` quando a mesma fala repetia no run (allowRepeat) — leitura de cache stale

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** 252a1d1
**Applied fix:** Em `saveAll`, os incrementos por prompt foram substituídos por agregação: um `Map` `speechUseCounts` conta ocorrências por `speech_id` entre os prompts salvos com sucesso; após os batches, UM update por fala grava `use_count: base + occurrences` (e `last_used_at` único). Elimina o colapso de N incrementos paralelos em +1 e corrige a ordenação "menos usada primeiro" da camada de repetidas (D-06).

### WR-05: `retag-scenarios.mjs --map` sem valor crashava com TypeError não tratado

**Files modified:** `scripts/retag-scenarios.mjs`
**Commit:** 29367f2
**Applied fix:** Guard antes do `resolve()`: se `--map` está presente mas o argumento seguinte é ausente ou outra flag (`startsWith('--')`), o script imprime "--map requires a path argument" + linha de uso e sai com código 1 — em vez de stack trace cru ou de consumir `--dry-run` silenciosamente como path.

## Skipped Issues

None — todos os 9 findings em escopo foram corrigidos. Os 6 findings Info (IN-01..IN-06) estão fora do escopo desta iteração por instrução do orquestrador.

## Verification

| Check | Resultado |
|-------|-----------|
| `npm run build` (prompt-factory, após todos os fixes) | PASS (vite 6.4.2, 1612 módulos) |
| `node --check api/server.js` | PASS |
| `node --check scripts/retag-scenarios.mjs` | PASS |
| `node --check deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` | PASS |
| Migration NÃO re-deployada (correção só no arquivo) | Confirmado |
| Push NÃO realizado (orquestrador coordena deploy) | Confirmado |

---

_Fixed: 2026-06-12_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
