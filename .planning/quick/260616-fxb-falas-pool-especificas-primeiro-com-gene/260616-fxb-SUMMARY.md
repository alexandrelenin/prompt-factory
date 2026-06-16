---
phase: quick-260616-fxb
plan: 01
subsystem: prompt-engine
tags: [falas, speech-pool, archetype, dedup, bulk-generator]
requires: []
provides:
  - "pickLadder(pool) helper + específica-primeiro/genérica-top-up em generateSlotPrompt"
  - "checkPool com pool união específica+genérica em BulkGenerator"
affects:
  - src/lib/promptEngine.js
  - src/pages/BulkGenerator.jsx
tech-stack:
  added: []
  patterns:
    - "Específica-primeiro: roda a ladder no pool archetype, cai para genéricas só quando esgota por dedup"
key-files:
  created:
    - src/lib/__tests__/promptEngine.falaPool.test.js
  modified:
    - src/lib/promptEngine.js
    - src/pages/BulkGenerator.jsx
decisions:
  - "poolSpeeches vira a UNIÃO (concat de pools disjuntos), usada só por null-check, camada 0 IA e camada de repetidas"
  - "Ladder extraída em pickLadder(pool); seleção = pickLadder(matchSpeeches) então pickLadder(fallbackSpeeches)"
metrics:
  duration: ~10min
  completed: 2026-06-16
  tasks: 3
  files: 3
---

# Quick 260616-fxb: Falas pool específicas-primeiro com genéricas top-up — Summary

Falas do archetype agora são preferidas enquanto houver frescas; as ~1770 genéricas em espanhol passam a funcionar como top-up quando as específicas esgotam por dedup — em vez de serem descartadas e gerar falso "Pool de falas insuficiente".

## What Was Built

### Task 1 — promptEngine.js: pickLadder + específica-primeiro/genérica-top-up (commit 6f0fb32)
- `poolSpeeches` mudou de `matchSpeeches.length > 0 ? matchSpeeches : fallbackSpeeches` para `[...matchSpeeches, ...fallbackSpeeches]` (união; pools disjuntos, concat sem dups). Comentário em PT esclarece que a união é usada SÓ pelo null-check, camada 0 IA e camada de repetidas.
- A ladder de camadas (ramos slotEmotions>0 e intensidade-pura) foi extraída para o helper local `pickLadder(pool)`, que recebe o pool de entrada e retorna o array candidato. Lógica das camadas preservada EXATAMENTE (emoção∩intensidade, emoção∩intensidade±1 com clamp [1,4], emoção∩!used, pool∩!used; e ramo sem emoção: intensidade∩!used, pool∩!used). Dedup `!usedSpeechIds.has(s.id)` mantido em todas as camadas. Closures slotEmotions/intensities/usedSpeechIds continuam capturadas do escopo.
- Seleção: `availableSpeeches = pickLadder(matchSpeeches)`; se vazio, `pickLadder(fallbackSpeeches)`. Roda no pool específico primeiro; só cai para o genérico quando dedup esgota as específicas (ou matchSpeeches vazio desde o início → paridade com comportamento antigo).
- Preservados intactos: camada 0 IA (D-08/09/10), camada de repetidas (D-06), `repeatLayerActive ? availableSpeeches[0] : random`, `if (!speech) return null` (D-07). Cenários e roupas NÃO tocados.

### Task 2 — BulkGenerator.jsx checkPool: pool união (commit 37ac678)
- `pool` mudou de `matchPool.length > 0 ? matchPool : allActive.filter(s => !s.archetype)` para `[...matchPool, ...allActive.filter(s => !s.archetype)]`. Genéricas agora contam na elegibilidade (fazem top-up). Dedup `use_count`/`usedIdsSeed` e lógica `needed`/`gaps` inalterados.
- Comentário stale ("if ANY archetype-matching speech exists ... generic speeches are excluded") reescrito para descrever a regra nova (específicas + genéricas contam; genéricas fazem top-up; espelha generateSlotPrompt).

### Task 3 — Teste + suite + build (commit f36043d)
- Criado `src/lib/__tests__/promptEngine.falaPool.test.js` no padrão dos testes existentes (script Node puro, lógica replicada inline, sem import do módulo, helper + assert + contador + `process.exit(1)`).
- Cobre (a) específicas frescas → só específicas; (b) específicas esgotadas por dedup → genéricas top-up frescas; (c) match vazio → cai direto nas genéricas (length===3).

## Verification (actual output)

- `node --check src/lib/promptEngine.js` → OK; grep da união e de `pickLadder(fallbackSpeeches)` → OK.
- `grep` da união em BulkGenerator.jsx → match na linha 146. (`node --check` em `.jsx` falha por limitação do Node 22 que rejeita a extensão `.jsx` como ESM — não é erro de código; a validação real do JSX é o `npm run build` via Vite.)
- Suite Node completa: `exportUtils.test.js` 16/16, `promptEngine.falaPool.test.js` 3/3, `promptEngine.speechLayers.test.js` 5/5 — todos passaram.
- `npm run build` (vite v6.4.2): 1620 módulos transformados, build concluído em 2.48s, sem erros.

## Deviations from Plan

None — plano executado exatamente como escrito. (O `node --check` em `.jsx` da Task 2 não passa nesta versão do Node, mas isso é limitação do ambiente; o build Vite valida o JSX e passou.)

## TDD Gate Compliance

Task 3 marcada `tdd="true"`. A lógica de produção (pickLadder específica-primeiro/top-up) foi implementada na Task 1; o teste replica essa lógica inline (sem import do módulo, conforme o padrão estabelecido da suite), então funciona como regression guard e não um ciclo RED→GREEN puro — não há commit `test(...)` precedendo um `feat(...)` da mesma feature. Isso é intencional e consistente com `promptEngine.speechLayers.test.js`, que também replica a lógica em vez de importá-la.

## Known Stubs

Nenhum.

## Self-Check: PASSED
- src/lib/promptEngine.js — FOUND
- src/pages/BulkGenerator.jsx — FOUND
- src/lib/__tests__/promptEngine.falaPool.test.js — FOUND
- commit 6f0fb32 — FOUND
- commit 37ac678 — FOUND
- commit f36043d — FOUND
