---
phase: 16-deep-coherence-outfit-emotion
plan: "03"
subsystem: engine
tags: [promptEngine, emotion-filter, formality-proximity, outfit-anti-repetition, coh-03, coh-04, coh-05]

# Dependency graph
requires:
  - phase: 16-deep-coherence-outfit-emotion/16-01
    provides: emotion_category normalizado 22→7 canônicos em prod — COH-03 depende de valores canônicos nos dados
provides:
  - FORMALITY_ORDER ['casual','smart-casual','formal','black-tie'] + getAdjacentFormality() exportados de promptEngine.js
  - generateSlotPrompt com filtro de emoção em 5 camadas de fallback (COH-03)
  - generateSlotPrompt com proximidade ordinal de formalidade para seleção de roupa (COH-04)
  - generateSlotPrompt com teto diário de roupa (OUTFIT_DAILY_CAP=2) e anti-repetição de par consecutivo (dress_code, bucket) (COH-05)
  - Todos os novos params com defaults seguros: emotionCategories=[], formality=null, usedOutfitCount={}, prevPair=null
affects: [16-04, BulkGenerator.jsx, COH-03, COH-04, COH-05]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Ladder de emoção+intensidade com 5 camadas: relaxa intensidade antes de emoção (D-16-06)"
    - "Pipeline de outfit com fallback auto-desativável por camada (D-16-11): teto → formalidade → par consecutivo → sorteio"
    - "Escala ordinal de formalidade via FORMALITY_ORDER + getAdjacentFormality (espelha BUCKET_ORDER + getAdjacentBuckets da Phase 14)"
    - "Todos os novos params com defaults seguros — additive, backward compatible"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js

key-decisions:
  - "D-16-06 implementado: emotionCategories=[] degrada para ladder de intensidade pura original (sem restrição de emoção) — exatamente o comportamento anterior"
  - "D-16-07/D-16-08: formality falsy pula bloco de formalidade inteiro; hasAnyDressCode guard evita restrição quando catálogo não tem dress_code (Phase 15 não executada = sem restrição)"
  - "D-16-09: OUTFIT_DAILY_CAP=2 (planner discretion — espelha teto de cenário existente); belowCap fallback = auto-desativação (pool todo quando todos acima do teto)"
  - "D-16-10: par consecutivo por categoria (dress_code + sceneBucket) com janela K=1; filtered.length>0 guard = auto-desativação (D-16-11)"
  - "D-16-11: toda restrição é camada com guarda 'if filtered.length > 0 usar; else manter pool anterior' — BULK nunca retorna null por falta de match"
  - "OUTFIT_DAILY_CAP definido como const de módulo (não param) — é valor de configuração do motor, não do caller"

patterns-established:
  - "Auto-desativação de restrição: 'const filtered = pool.filter(pred); if (filtered.length > 0) pool = filtered' — padrão para todas as camadas de outfit"
  - "Novos params de generateSlotPrompt sempre têm default seguro (= sem restrição) para backward compat com callers existentes"

requirements-completed: [COH-03, COH-04, COH-05]

# Metrics
duration: 20min
completed: 2026-06-05
---

# Phase 16 Plan 03: Deep Coherence — Emotion Filter + Formality Proximity + Anti-Repetition Summary

**generateSlotPrompt estendido com filtro de emoção em 5 camadas (COH-03), proximidade ordinal de formalidade para roupa (COH-04), e anti-repetição de outfit via teto diário + par consecutivo (COH-05) — tudo auto-desativável, backward compatible, node --check passa.**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-06-05T14:10:00Z
- **Completed:** 2026-06-05T14:30:00Z
- **Tasks:** 2/2
- **Files modified:** 1 (src/lib/promptEngine.js no repo irmão prompt-factory)

## Accomplishments

- `FORMALITY_ORDER = ['casual','smart-casual','formal','black-tie']` e `getAdjacentFormality()` adicionados, espelhando o padrão `BUCKET_ORDER + getAdjacentBuckets` da Phase 14.
- COH-03: ladder de falas estendida de 4 para 5 camadas quando `emotionCategories` tem itens — relaxa intensidade antes de emoção (D-16-06). Com `emotionCategories=[]` o caminho original (4 camadas de intensidade) é preservado intacto.
- COH-04: pipeline de seleção de outfit com 3 camadas de formalidade (dist 0 → ±1 → qualquer), auto-desativado quando `formality` falso ou nenhum outfit tem `dress_code` (cobre Phase 15 não executada, D-16-08).
- COH-05: teto diário de roupa (`OUTFIT_DAILY_CAP=2`) + anti-repetição de par consecutivo `(dress_code, sceneBucket(scenario))` — ambas as camadas se auto-desativam quando o pool resultante seria vazio (D-16-11). Caller (plan 16-04) passa `usedOutfitCount` e `prevPair`.
- `node --check src/lib/promptEngine.js` passa. Todos os novos params têm defaults seguros.

## Task Commits

| Task | Nome | Commit | Repo | Arquivos |
|------|------|--------|------|---------|
| 1 + 2 (combinadas) | FORMALITY_ORDER + filtro emoção (COH-03) + formalidade + anti-repetição (COH-04/05) | `70a626b` | prompt-factory | src/lib/promptEngine.js |

**Plan metadata (SUMMARY + STATE):** commitado em `prompt-factory-db` (este repo)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — adicionados: `FORMALITY_ORDER`, `getAdjacentFormality`, `OUTFIT_DAILY_CAP`; estendidos: `generateSlotPrompt` com params `emotionCategories`, `formality`, `usedOutfitCount`, `prevPair`; ladder de falas com eixo emoção; pipeline de outfit com formalidade + anti-repetição

## Decisions Made

- `emotionCategories=[]` faz o caminho de falas cair exatamente na ladder de intensidade pura existente — sem ramificação desnecessária, sem comportamento diferente para callers que não passam o param.
- `hasAnyDressCode` guard no bloco de formalidade: se nenhuma roupa no pool tem `dress_code`, a restrição é pulada (D-16-08 — degrada graciosamente sem Phase 15).
- `OUTFIT_DAILY_CAP = 2` como const de módulo (não param do caller) — é configuração do motor, análoga ao cap de cenário hardcoded em `usedScenarioCount < 2`.
- Caller (BulkGenerator — plan 16-04) é responsável por acumular `usedOutfitCount` e derivar `prevPair = { dressCode: prev.outfit.dress_code, bucket: sceneBucket(prev.scenario) }` entre slots.

## Deviations from Plan

Nenhuma — plano executado exatamente como especificado. Tasks 1 e 2 commitadas juntas (ambas sobre o mesmo arquivo, sem conflito) em um único commit atômico `70a626b`.

## Known Stubs

Nenhum — esta plan não toca UI. Os novos params (`usedOutfitCount`, `prevPair`, `formality`, `emotionCategories`) só têm efeito quando o caller (BulkGenerator — plan 16-04) os passa com valores reais. Com defaults, o motor se comporta exatamente como antes.

## Threat Flags

Nenhuma superfície nova. T-16-05 (pool vazio → BULK null) e T-16-06 (dress_code ausente) mitigados conforme threat model: toda camada tem guarda de auto-desativação; `formality` falsy pula o bloco inteiro.

## Next Phase Readiness

- COH-03, COH-04, COH-05 entregues no motor.
- Próximo: **16-04** — threading no BulkGenerator/Speeches: passar `emotionCategories`, `formality`, `usedOutfitCount`, `prevPair` para `generateSlotPrompt` no loop BULK; smoke E2E de anti-repetição.
- Dependência de Phase 15 (`dress_code` nas roupas) não bloqueia: filtro de formalidade degrada para "sem restrição" com os dados atuais.

## Self-Check: PASSED

- [x] `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` existe e está modificado
- [x] Commit `70a626b` existe no repo `prompt-factory` (git log confirmado)
- [x] `FORMALITY_ORDER` presente com ordem exata `['casual','smart-casual','formal','black-tie']`
- [x] `export function getAdjacentFormality` presente
- [x] `emotionCategories` na desestruturação de generateSlotPrompt com default `[]`
- [x] `emotion_category` referenciado dentro do bloco de filtro de falas
- [x] `usedOutfitCount`, `prevPair`, `formality` na desestruturação com defaults seguros
- [x] `OUTFIT_DAILY_CAP` definido (valor 2)
- [x] `dress_code` e `getAdjacentFormality` referenciados no bloco de outfit
- [x] `prevPair` comparação de par consecutivo presente
- [x] `node --check src/lib/promptEngine.js` passou

---
*Phase: 16-deep-coherence-outfit-emotion*
*Completed: 2026-06-05*
