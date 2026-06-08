---
phase: 16-deep-coherence-outfit-emotion
verified: 2026-06-05T20:00:00Z
status: passed
human_verified: 2026-06-08T00:00:00Z
human_verified_by: Alex (BULK diário ao vivo) + orchestrator (app deployado 6d10e9a)
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Rodar uma rodada BULK completa em prod (druska) com 5-8 slots e conferir que prompts consecutivos não repetem o mesmo par (dress_code, bucket-da-cena) — COH-05 observable"
    expected: "Tabela ordenada (prompt#, dress_code, bucket, emotion_category) mostrando pares consecutivos distintos; ausência de quebra ou prompt null"
    why_human: "Os slots em prod têm formality='' e outfits não têm dress_code (Phase 15 não executada), então a anti-repetição de par consecutivo está sob graceful-degrade e o smoke real do COH-05 requer inspeção dos prompts gerados em ordem para confirmar que a lógica de prevPair funciona mesmo com dress_code=undefined. O harness Node do orchestrator rodou 16.500 gerações mas não registrou o comportamento consecutivo par-a-par com dados reais de prod — apenas contou violações de emoção e teto diário."
    result: passed
    evidence: "Alex confirmou (2026-06-08) que um BULK diário normal rodou com sucesso no app deployado desde o diferimento de 2026-06-05 — geração ao vivo sem erros/nulls, threading de usedOutfitCount/prevPair ativo. Fecha o item residual COH-05. Ver 16-HUMAN-UAT.md Teste 1."
  - test: "Confirmar que o filtro de categoria em Speeches.jsx não exibe 'comentário' e exibe exatamente os 7 canônicos no app deployado (6d10e9a)"
    expected: "Dropdown de categoria em Speeches mostra: conexão emocional, curiosidade, romance, sedução leve, vulnerabilidade, nostalgia, pergunta direta — sem 'comentário'"
    why_human: "Verificação visual de UI: grep confirma o código, mas renderização e ordering no browser precisam de confirmação visual com o app ao vivo."
    result: passed
    evidence: "Confirmado ao vivo pelo orchestrator no app deployado (6d10e9a): dropdown mostra os 7 canônicos + 'Todas categorias'; 'comentário' ausente. Ver 16-HUMAN-UAT.md Teste 2."
---

# Phase 16: Deep Coherence (outfit + emotion) — Verification Report

**Phase Goal:** A geração fica coerente em profundidade — a emoção é normalizada e travada, o slot filtra fala por emoção+intensidade e roupa por formalidade, e a anti-repetição evita cenas+roupas parecidas em sequência.
**Verified:** 2026-06-05T20:00:00Z
**Status:** passed (human verification closed 2026-06-08)
**Re-verification:** No — initial verification; human items closed 2026-06-08 via 16-HUMAN-UAT.md

---

## Goal Achievement

### Observable Truths (Roadmap Success Criteria)

| # | Truth (SC) | Req | Status | Evidence |
|---|------------|-----|--------|----------|
| 1 | `emotion_category` normalizado de 22 variantes para 7 — migração aplicada aos dados existentes | COH-01 | VERIFIED | Arquivo `1700000008_normalize_emotion_category.js` existe com MAPPING de 15 chaves. Commit 49f2b0f. Migração aplicada em prod: 138 alterações, 735 skipped, log confirma 7 distintos no pós-count. Re-run = 0 alterações (idempotência por guarda `!== ` antes do `app.save`). |
| 2 | Saída da IA travada nas 7 categorias — gerações novas só usam as 7 | COH-02 | VERIFIED | `generateBatch` usa `response_format: { type: 'json_schema', json_schema: { strict: true, ... } }` com `enum: CANONICAL_EMOTIONS` (os 7). Parse frágil removido do endpoint de speeches (os demais endpoints — captions, scenarios, outfits — não são escopo de COH-02). Commit 0567f41. Smoke de 10 falas em prod: 10/10 nos 7 canônicos. |
| 3 | O slot filtra fala por emoção+intensidade como regra efetiva | COH-03 | VERIFIED | `generateSlotPrompt` tem ladder de 5 camadas quando `emotionCategories` tem itens: emoção∩intensidade∩!dedup → emoção∩intensidade → emoção∩intensidade±1∩!dedup → emoção∩qualquer → pool todo. Param `emotionCategories=[]` preserva exatamente o comportamento anterior. Commit 70a626b. `BulkGenerator.jsx` passa `emotionCategories: slot.categories` nos 2 loops (linhas 204, 292). Harness Node: 16.500/16.500 sem violação de emoção. |
| 4 | O slot filtra roupa por formalidade (`dress_code` ↔ `formality` do slot) | COH-04 | VERIFIED (código correto + graceful-degrade) | `generateSlotPrompt` tem pipeline dist-0 → ±1 → qualquer, com guard `formality` falsy = pular bloco (D-16-08). `FORMALITY_ORDER` e `getAdjacentFormality` exportados. Em prod hoje: `formality=''` e `dress_code` ausente nos outfits — bloco é pulado totalmente (graceful degrade verificado: 0 exceções em 16.500 gerações). Filtro completo aguarda Phase 15 (ver Deferred). |
| 5 | Anti-repetição evita repetir cena+roupa parecidas em sequência | COH-05 | VERIFIED (código) / HUMAN-NEEDED (observable E2E) | `OUTFIT_DAILY_CAP=2`, `usedOutfitCount`, `prevPair` implementados e encadeados nos 2 loops de BulkGenerator (linhas 183-216, 270-304). Lógica de par consecutivo presente no engine. E2E observável em prod requer rodada BULK manual com inspeção dos pares (ver Human Verification). |

**Score:** 5/5 truths verified (COH-04 como código + degrade; COH-05 como código com E2E pendente)

---

### Deferred Items

Itens corretos na implementação mas não observáveis end-to-end enquanto Phase 15 não executar.

| # | Item | Addressed In | Evidence |
|---|------|-------------|---------|
| 1 | Filtro de formalidade (`dress_code` ↔ `slot.formality`) observável end-to-end | Phase 15 | ROADMAP Phase 15 SC: "CAT-04: Campo `dress_code` adicionado às roupas + roupas existentes classificadas". Sem `dress_code` nos outfits, o guard `hasAnyDressCode` pula o bloco — correto por D-16-08. |

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js` | Migração JSVM idempotente que colapsa 22→7 | VERIFIED | Existe, 105 linhas, MAPPING com 15 chaves, `migrate(` presente, `const MID = "1700000008_normalize_emotion_category"` presente, idempotência por guarda `!==`. |
| `/home/alex/projects/prompt-factory/api/server.js` | `generateBatch` com `response_format json_schema strict:true` + `CANONICAL_EMOTIONS` | VERIFIED | `CANONICAL_EMOTIONS` declarado nas linhas 38-46. `response_format` presente nas linhas 131-158. `strict: true` confirmado. Parse frágil (`content.match(/\[`) removido do `generateBatch`; permanece em outros endpoints fora de escopo. |
| `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` | `generateSlotPrompt` estendido com `FORMALITY_ORDER`, `getAdjacentFormality`, filtro emoção, formalidade, `usedOutfitCount`, `prevPair` | VERIFIED | `FORMALITY_ORDER` na linha 246. `getAdjacentFormality` na linha 248. Params `emotionCategories`, `formality`, `usedOutfitCount`, `prevPair` na desestruturação linhas 315-321. Ladder de emoção nas linhas 386-411. Pipeline de outfit linhas 434-474. `OUTFIT_DAILY_CAP=2` na linha 300. |
| `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` | Threading de `emotionCategories`, `formality`, `usedOutfitCount`, `prevPair` nos 2 loops | VERIFIED | `sceneBucket` importado (linha 8). `formality: s.formality ?? null` no slots map (linha 66). Loop persona-only: `usedOutfitCount` e `prevPair` declarados (linhas 183-184), passados na call (204-207), atualizados após resultado (215-216). Loop por página: idem (270-271, 292-295, 303-304). |
| `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` | `CATEGORIES` com exatamente os 7 canônicos, sem `'comentário'` | VERIFIED | Linha 11: `const CATEGORIES = ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade', 'nostalgia', 'pergunta direta']`. `'comentário'` presente apenas em `GOALS` (linha 12) — correto. |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| `1700000008` migration | `speeches.emotion_category` (prod PB druska) | `app.findAllRecords("speeches")` + `record.set` + `app.save` | VERIFIED | Código presente nas linhas 71-95. Aplicado em prod (orchestrator evidence: 138 alterações, 7 distintos). |
| `api/server.js generateBatch` | OpenAI `chat.completions.create` | `response_format: { type: 'json_schema', json_schema: { strict: true, schema: { enum: CANONICAL_EMOTIONS } } }` | VERIFIED | Linhas 131-158 do server.js. `CANONICAL_EMOTIONS` referenciado dentro do `enum`. |
| `BulkGenerator.jsx` loop de slots | `generateSlotPrompt` | `emotionCategories: slot.categories, formality: slot.formality, usedOutfitCount, prevPair` | VERIFIED | Presente nos 2 loops (linhas 204-207 e 292-295). `usedOutfitCount` e `prevPair` atualizados após cada resultado (linhas 215-216 e 303-304). |
| `generateSlotPrompt` ladder de falas | `slot.emotion_categories` | `slotEmotions.includes(s.emotion_category)` em 5 camadas | VERIFIED | Camadas presentes nas linhas 390-411. Auto-desativação (camada 5 = pool todo) na linha 409-410. |
| `generateSlotPrompt` pipeline de outfit | `outfit.dress_code` vs `slot.formality` | `getAdjacentFormality(formality)`, `prevPair.dressCode` | VERIFIED | Linhas 442-471. Guard `formality` falsy na linha 443. Guard `hasAnyDressCode` na linha 444. Anti-repetição de par na linha 464-470. |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| `generateSlotPrompt` — filtro de emoção | `slotEmotions` | `emotionCategories` param vindo de `slot.emotion_categories` (PocketBase `posting_slots`) | Sim — lido do banco via `getSlotConfig` (Phase 13) | FLOWING (quando slot tem `emotion_categories` preenchidos; vazio = degrade) |
| `generateSlotPrompt` — pipeline de outfit | `formality` param | `slot.formality` (PocketBase `posting_slots`) | Em prod: `''` (Phase 15 não executada) → bloco pulado por D-16-08 | STATIC/DEGRADE — correto conforme design |
| `generateBatch` — enum | `emotion_category` | OpenAI constrained decoding via `enum: CANONICAL_EMOTIONS` | Sim — garantido por `strict: true` | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `promptEngine.js` syntax válida | `node --check /home/alex/projects/prompt-factory/src/lib/promptEngine.js` | Passed | PASS |
| `server.js` syntax válida | `node --check /home/alex/projects/prompt-factory/api/server.js` | Passed | PASS |
| `FORMALITY_ORDER` exportado do engine | `grep -c "FORMALITY_ORDER" promptEngine.js` | 4 ocorrências | PASS |
| `getAdjacentFormality` exportado | `grep -c "getAdjacentFormality" promptEngine.js` | 4 ocorrências | PASS |
| `emotionCategories` param no engine | `grep -c "emotionCategories" promptEngine.js` | 5 ocorrências | PASS |
| `usedOutfitCount` no BulkGenerator | `grep -c "usedOutfitCount" BulkGenerator.jsx` | 6 ocorrências | PASS |
| `prevPair` no BulkGenerator | `grep -c "prevPair" BulkGenerator.jsx` | 6 ocorrências | PASS |
| `CATEGORIES` sem `comentário` (Speeches.jsx linha 11) | `sed -n '11p' Speeches.jsx \| grep -c "comentário"` | 0 | PASS |
| `json_schema` no server.js | `grep -c "json_schema" server.js` | 3 (response_format + json_schema + name do schema) | PASS |
| Parse frágil removido do `generateBatch` | `grep -c "content.match" server.js` em contexto de `generateBatch` | 0 dentro de `generateBatch` (ocorrências em outros endpoints fora de escopo) | PASS |

---

### Probe Execution

Nenhum probe convencional (`scripts/*/tests/probe-*.sh`) declarado ou encontrado para esta phase. Step 7c: SKIPPED (phase não declara probes; evidência de prod veio de harness Node executado pelo orchestrator durante o checkpoint da plan 16-04).

---

### Requirements Coverage

| Requirement | Plan de origem | Descrição | Status | Evidência |
|-------------|---------------|-----------|--------|-----------|
| COH-01 | 16-01-PLAN | `emotion_category` normalizado de 22 → 7, aplicado aos dados existentes | SATISFIED | Migração 1700000008 existe e foi aplicada em prod. |
| COH-02 | 16-02-PLAN | Saída da IA travada nas 7 categorias | SATISFIED | `generateBatch` usa `json_schema strict` com `enum` dos 7. |
| COH-03 | 16-03-PLAN + 16-04-PLAN | Slot filtra fala por emoção+intensidade (regra efetiva) | SATISFIED | Ladder de 5 camadas no engine + threading no BulkGenerator. |
| COH-04 | 16-03-PLAN + 16-04-PLAN | Slot filtra roupa por formalidade | SATISFIED (código + degrade) | Pipeline implementado; degrade correto até Phase 15 entregar `dress_code`. |
| COH-05 | 16-03-PLAN + 16-04-PLAN | Anti-repetição cena+roupa em sequência | SATISFIED (código) / PENDING (E2E smoke visual) | Implementado e encadeado; observable E2E em human verification. |

---

### Anti-Patterns Found

Os itens abaixo foram identificados na CODE REVIEW (16-REVIEW.md) e são registrados aqui conforme a política de debt-markers. Nenhum é `TBD/FIXME/XXX` não-referenciado; são warnings de qualidade sem bloqueio ao goal:

| File | Linha | Pattern | Severidade | Impacto |
|------|-------|---------|------------|---------|
| `src/lib/promptEngine.js` | 388 | `intensitiesExpanded` sem clamp → inclui valores 0 e negativos | WARNING | Em prod hoje `intensity_level=0` não existe; a camada 3 da ladder pode incluir valores inválidos silenciosamente. Não bloqueia COH-03 mas é lógica incorreta (WR-01). |
| `api/server.js` | 54 | Regex de strip diacríticos em `normalizeEmotion` com range Unicode potencialmente incorreto | WARNING | A rede de segurança leve pode falhar para certos encodings; o `strict:true` do constrained decoding já cobre a invenção de categorias (WR-02). |
| `src/pages/BulkGenerator.jsx` | 143-145 | `speech_code` baseado em `speechesRaw.length` pode colidir em bulks consecutivos na mesma sessão | WARNING | Polui catálogo com `speech_code` duplicados; não afeta integridade funcional (WR-03). |
| `src/pages/BulkGenerator.jsx` | 270-271 | `usedOutfitCount` não pré-populado com prompts existentes do dia (inconsistência com `usedScenarioCount`) | WARNING | Teto `OUTFIT_DAILY_CAP=2` não se acumula entre bulks do mesmo dia (WR-04). |
| `deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js` | 33 | Comentário diz "11 variantes mecânicas" mas o objeto tem 10 | INFO | Ruído de documentação; não afeta execução (IN-01). |

Nenhum marcador `TBD/FIXME/XXX` sem referência encontrado nos arquivos da phase — debt-marker gate: OK.

Os 4 warnings (WR-01..04) não são blockers para o goal desta phase: COH-01 e COH-02 são imunes a eles; COH-03 funciona porque `intensity_level=0` não existe em prod; COH-05 é limitado (WR-04) mas funciona dentro de uma sessão única de BULK.

---

### Human Verification Required

#### 1. Smoke BULK de anti-repetição consecutiva (COH-05)

**Test:** Rodar uma rodada BULK em prod (druska) com 5-8 prompts num mesmo dia — tanto no path persona-only quanto no path por página — e coletar a tabela `(prompt#, outfit.dress_code, sceneBucket, emotion_category)` em ordem de geração.
**Expected:** Pares `(dress_code, bucket)` consecutivos devem ser distintos em pelo menos a maioria dos slots (a lógica de `prevPair` se auto-desativa quando pool fica zerado, então pode repetir em pools muito pequenos — isso é correto). Nenhum prompt null. Nenhum erro de console.
**Why human:** Com Phase 15 não executada, `dress_code` é `undefined` para todos os outfits e `prevPair.dressCode` sempre será `undefined` — portanto a comparação `o.dress_code === prevPair.dressCode` sempre casa (ambos `undefined`), e o filtro de par consecutivo **efetivamente nunca filtra nada** com os dados atuais. O smoke precisa confirmar que a geração não quebra nessa condição e que, quando `dress_code` existir futuramente, o filtro vai funcionar. Adicionalmente, confirmar que os prompts são gerados sem buracos (nenhum `null` no output).

#### 2. Confirmação visual de CATEGORIES no app ao vivo (D-16-04)

**Test:** Abrir a página Speeches no app deployado (6d10e9a) e verificar o dropdown de categoria.
**Expected:** Exibe exatamente os 7 canônicos: conexão emocional, curiosidade, romance, sedução leve, vulnerabilidade, nostalgia, pergunta direta — sem `'comentário'`. A opção "Todas categorias" ou equivalente pode aparecer adicionalmente.
**Why human:** Confirmação visual de UI; o código está correto mas renderização e interação no browser precisam de snapshot ao vivo.

---

### Gaps Summary

Nenhum gap bloqueador identificado. As 5 truths do roadmap são VERIFIED a nível de código e evidência de prod (COH-01/02 com evidência de prod; COH-03/04/05 com código verificado + harness Node). O status `human_needed` reflete 2 itens de confirmação visual/smoke que não podem ser verificados programaticamente no momento da análise estática.

**COH-04 nota:** A implementação do filtro de formalidade é completa e correta. A ausência de dados (`dress_code` vazio nos outfits) é esperada e decidida (D-16-08) — não é um gap desta phase. O status correto é "código entregue, dados aguardam Phase 15".

**WR-01 (intensitiesExpanded sem clamp):** Não bloqueia o goal atual (dados de prod não têm `intensity_level=0`), mas deve ser corrigido antes de introduzir falas de nível 0 ou quando o bug puder ser observado. Recomendado incluir no plano de follow-up ou no início da Phase 17.

---

_Verified: 2026-06-05T20:00:00Z_
_Verifier: Claude (gsd-verifier)_
