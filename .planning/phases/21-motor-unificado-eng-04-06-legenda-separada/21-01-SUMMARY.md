---
phase: 21-motor-unificado-eng-04-06-legenda-separada
plan: "01"
subsystem: promptEngine
tags: [engine, caption, bulk-generator, refactor, eNG-04, ENG-05, ENG-06, VAR-06]
dependency_graph:
  requires: [17-schema-v3, 20-variacao-geracao]
  provides: [buildPrompt-object-return, caption-field-separate, generateRandomPrompt-delegates]
  affects: [BulkGenerator, PromptGenerator]
tech_stack:
  added: []
  patterns:
    - buildPrompt returns object {prompt, caption} instead of string
    - generateRandomPrompt delegates to generateSlotPrompt via effectiveSlots parameter
    - caption populated as independent field in generated_prompts.caption
key_files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
decisions:
  - D-01: final_prompt fica sem legenda; caption vai em campo separado
  - D-02: buildPrompt() retorna {prompt, caption} em vez de string
  - ENG-04/ENG-05: generateRandomPrompt delega para generateSlotPrompt usando effectiveSlots passado por parâmetro, sem fetches internos de posting_slots
  - D-09/D-10: checkAlerts intensity alert promovido de type:info para type:warning
metrics:
  duration: "2m 54s"
  completed: "2026-06-12"
  tasks_completed: 3
  tasks_total: 3
  files_modified: 2
---

# Phase 21 Plan 01: Engine Unificado — buildPrompt retorna objeto + generateRandomPrompt delega via effectiveSlots

Motor de geração refatorado para retornar `{ prompt, caption }` como campos distintos, eliminando a legenda embutida em `final_prompt`; `generateRandomPrompt` agora delega inteiramente para `generateSlotPrompt` via `effectiveSlots` passado por parâmetro.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | buildPrompt retorna {prompt,caption} + checkAlerts warning + generateSlotPrompt repassa caption | b28c2ec | promptEngine.js |
| 2 | generateRandomPrompt delega para generateSlotPrompt via effectiveSlots | 1725ed6 | promptEngine.js |
| 3 | BulkGenerator adapta para {prompt,caption} de generateSlotPrompt | e50db7d | BulkGenerator.jsx |

## What Was Built

- **buildPrompt():** removida a seção `**📱 LEGENDA PARA O REELS:**` do corpo do prompt; retorna `{ prompt: sections.join('\n\n'), caption }` onde caption é gerado por `generateCaption(speech)` já existente.
- **checkAlerts():** alert de intensidade fora do range do slot promovido de `type:'info'` para `type:'warning'` — aviso amarelo consistente com os outros alerts.
- **generateSlotPrompt():** passo 6 agora desestrutura `{ prompt, caption } = buildPrompt(...)` e inclui `caption` no objeto de retorno.
- **generateRandomPrompt():** nova assinatura `(pageId, effectiveSlots)`. Calcula o slot mais próximo da hora atual via diferença de minutos absoluta; fallback para `SLOT_DEFAULTS` quando `effectiveSlots` estiver vazio/undefined. Delega toda a seleção para `generateSlotPrompt` com `allowRepeat: true` (degradação graciosa). Remove o fetch manual de `pb.collection('speeches')`.
- **BulkGenerator.jsx:** ambos os paths (persona-only e page) desestrutuam `caption: templateCaption` do resultado; `results.push` inclui `caption: templateCaption` e `promptData.caption: templateCaption`. Seção de legendas IA substituída: removida a lógica de string replace em `results[idx].prompt` e a linha `results[idx].promptData.final_prompt = results[idx].prompt`; atribui diretamente `results[idx].caption = formattedCaption` e `results[idx].promptData.caption = formattedCaption`.

## Verification Results

| Check | Result |
|-------|--------|
| `grep "return { prompt" promptEngine.js` | linha 183 — buildPrompt retorna objeto |
| `grep -c "LEGENDA PARA O REELS" promptEngine.js` | 0 |
| `grep -c "LEGENDA PARA O REELS" BulkGenerator.jsx` | 0 |
| `grep "type: 'warning'" promptEngine.js` linha intensidade | linha 263 — promovido |
| `generateSlotPrompt(` dentro de generateRandomPrompt | linha 697 |
| `grep -c "promptData.final_prompt = results" BulkGenerator.jsx` | 0 |
| `npx vite build` | ✓ built in 6.79s — sem erros |

## Deviations from Plan

None — plano executado exatamente como escrito.

## Known Stubs

Nenhum stub. `caption` é gerado por `generateCaption(speech)` (template real) em todos os paths. PromptGenerator ainda não consome a nova forma de retorno de `generateRandomPrompt` — mas isso é escopo do plano 21-02, não deste.

## Threat Surface Scan

Nenhuma nova superfície de segurança introduzida. Mudanças são puramente internas ao engine e ao BulkGenerator — sem novos endpoints, sem novos campos de input externo.

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — FOUND (modificado)
- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — FOUND (modificado)
- Commit b28c2ec — FOUND
- Commit 1725ed6 — FOUND
- Commit e50db7d — FOUND
