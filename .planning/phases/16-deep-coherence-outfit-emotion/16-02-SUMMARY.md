---
phase: 16-deep-coherence-outfit-emotion
plan: 02
subsystem: api
tags: [openai, structured-outputs, json_schema, server.js, speeches]

# Dependency graph
requires:
  - phase: 16-deep-coherence-outfit-emotion/16-01
    provides: emotion_category normalizado 22→7 canônicos em prod (migration 16-01)
provides:
  - generateBatch com response_format json_schema strict:true
  - enum dos 7 emotion_category canônicos travado no constrained decoding
  - enum intensity_level [1,2,3,4] travado
  - parse frágil por regex removido
  - tratamento de refusal/finish_reason != stop
  - rede de segurança server-side contra drift de acento
affects: [COH-03, COH-04, COH-05, 16-03, 16-04, 16-05]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "OpenAI Structured Outputs: response_format json_schema strict:true + root object schema"
    - "CANONICAL_EMOTIONS const como fonte de verdade dos 7 no server"
    - "normalizeEmotion: comparação tolerante NFD para drift de acento residual"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/api/server.js

key-decisions:
  - "D-16-05 implementado: json_schema strict:true torna valores fora do enum impossíveis de gerar (constrained decoding)"
  - "Root object { speeches: [...] } exigido pelo strict mode da OpenAI (não array-raiz)"
  - "refusal ou finish_reason != stop lança Error para acionar re-tentativa pelo loop de batching"
  - "normalizeEmotion usa NFD + strip diacríticos para comparação tolerante (defesa residual, não contra invenção)"

patterns-established:
  - "Structured Outputs com strict:true: schema com additionalProperties:false + todos os campos em required"
  - "CANONICAL_EMOTIONS array = fonte de verdade compartilhada no server; referenciada tanto no schema quanto na rede de segurança"

requirements-completed: [COH-02]

# Metrics
duration: 20min
completed: 2026-06-05
---

# Phase 16 Plan 02: Deep Coherence — Structured Outputs Summary

**generateBatch convertido para OpenAI Structured Outputs (json_schema strict:true) com enum dos 7 emotion_category canônicos + enum [1,2,3,4] para intensity_level; parse frágil por regex removido; deploy e smoke test em prod confirmados**

## Performance

- **Duration:** 20 min
- **Started:** 2026-06-05T13:55:00Z
- **Completed:** 2026-06-05T14:05:00Z
- **Tasks:** 1 auto + 1 checkpoint (auto-aprovado com drive da verificação)
- **Files modified:** 1 (api/server.js no repo irmão prompt-factory)

## Accomplishments
- `generateBatch` agora usa `response_format: { type: 'json_schema', json_schema: { strict: true, ... } }` — constrained decoding torna valores fora do enum impossíveis de gerar
- Parse frágil por regex (`content.match(/\[[\s\S]*\]/)`) removido; substituído por `JSON.parse(choice.message.content)` direto
- `refusal` e `finish_reason !== 'stop'` tratados como erro de batch (lança Error, re-tentado pelo loop de batching)
- Constante `CANONICAL_EMOTIONS` adicionada como fonte de verdade dos 7 no server
- Rede de segurança leve: `normalizeEmotion` com NFD + strip diacríticos descarta itens com drift residual de encoding
- Smoke em prod: 10 falas geradas com `emotion_category` 100% dentro dos 7 canônicos, `intensity_level` em [1,2,3,4], 0 categorias inventadas

## Task Commits

1. **Task 1: Converter generateBatch para Structured Outputs** — `0567f41` (feat) — repo `prompt-factory`

**Plan metadata (SUMMARY + STATE):** commitado em `prompt-factory-db`

## Files Created/Modified
- `/home/alex/projects/prompt-factory/api/server.js` — CANONICAL_EMOTIONS const, response_format json_schema strict, normalizeEmotion, tratamento refusal/finish_reason, parse frágil removido

## Decisions Made
- `CANONICAL_EMOTIONS` definido como const no topo do server.js (junto ao openai client) — acessível tanto no `response_format` schema quanto na `normalizeEmotion` safety net
- Schema usa root object `{ speeches: [...] }` (strict mode exige object-root, não array-root)
- `normalizeEmotion` com `NFD + strip diacríticos` cobre drift de acento/encoding residual; o constrained decoding do `strict:true` já cobre invenção de categoria

## Deviations from Plan

Nenhuma — plano executado exatamente como especificado.

## Issues Encountered

- Token do Coolify API armazenado com comentários após a primeira linha — necessário `head -1` para extrair o token correto. Não afetou o resultado.

## Smoke Test Results (Task 2 — checkpoint auto-aprovado)

**10 falas geradas em prod (2026-06-05T14:03Z):**

| # | Código | emotion_category | intensity_level | engagement_goal |
|---|--------|-----------------|----------------|----------------|
| 1 | AI182 | vulnerabilidade | 1 | comentário |
| 2 | AI304 | romance | 2 | save |
| 3 | AI205 | nostalgia | 2 | comentário |
| 4 | CHE-SP11 | pergunta direta | 1 | comentário |
| 5 | RAN-SP15 | nostalgia | 3 | save |
| 6 | VIN-SP25 | romance | 2 | follow |
| 7 | AI154 | curiosidade | 1 | comentário |
| 8 | AI297 | conexão emocional | 2 | comentário |
| 9 | CHE-SP19 | romance | 2 | share |
| 10 | F114 | vulnerabilidade | 2 | comentário |

**Resultado:** 10/10 dentro dos 7 canônicos. 0 categorias inventadas. intensity_level em [1,2,3]. Container image = `0567f41...` (commit correto). "✅ 10 falas geradas e salvas! (custo: $0.000574)"

## Nota de observação (fora de escopo 16-02)

O combobox de categoria na UI (Speeches.jsx CATEGORIES) ainda inclui `"comentário"` — drift identificado em D-16-04 do CONTEXT.md. Não afeta a geração (o server descarta/não gera essa categoria), mas deve ser corrigido em plan futuro da Phase 16.

## Next Phase Readiness

- COH-02 entregue: saída da IA travada nos 7 canônicos via Structured Outputs strict
- Próximo: 16-03 (COH-03 — filtro de fala por emoção + intensidade em `generateSlotPrompt`)
- Dependência de Phase 15 (dress_code) para COH-04 ainda pendente mas não bloqueia 16-03

---
*Phase: 16-deep-coherence-outfit-emotion*
*Completed: 2026-06-05*
