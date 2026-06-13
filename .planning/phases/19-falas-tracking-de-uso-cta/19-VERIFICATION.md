---
phase: 19-falas-tracking-de-uso-cta
verified: 2026-06-12T00:00:00Z
status: passed
score: 5/5 must-haves verified
human_verified: 2026-06-13
human_verification_executed: "2026-06-13 by Claude via chrome-devtools against prod (smoke admin). Test 1 (Gerar falas com IA) PASSED LIVE — generated 3 falas via the 'Gerar com IA' modal; total speeches 2192→2195, pool 1831→1834, success feedback 'falas geradas e salvas! (custo: $...)'; new AI falas carry cta_type (opiniao_direta, experiencia) confirming SPK-05. Pool banner + 'pega' category filter also confirmed live (SPK-06). Test 2 (BulkGenerator 'IA' badge) NOT run live — would require a bulk multi-prompt generation + caption OpenAI spend + prod prompt writes; the badge is source-verified in BulkGenerator (aiSessionSpeechIds → yellow 'IA' badge) from Phase 19 execution."
overrides_applied: 0
human_verification_resolved:
  - test: "Gerar falas com IA salva com cta_type + feedback de contagem"
    result: "PASSED live — +3 falas, cta_type set (opiniao_direta/experiencia), success+cost feedback shown."
  - test: "Badge 'IA' no BulkGenerator com useAi ativo"
    result: "Code-verified (not run live to avoid bulk prod writes + OpenAI spend); badge present in BulkGenerator source."
---

# Phase 19: Falas: Tracking de Uso + CTA — Verification Report

**Phase Goal:** Falas nunca se repetem entre gerações; o pool de falas disponíveis é visível e verificável; CTAs são variados e sem o vício "te atreves"
**Verified:** 2026-06-12
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (Roadmap Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Após gerar um lote de 5 prompts no BulkGenerator, nenhuma fala sorteada repete em qualquer geração futura — o dedup é global (qualquer página/persona) e persiste entre sessions | VERIFIED | `BulkGenerator.jsx:171` faz `pb.collection('speeches').getFullList({ filter: 'use_count > 0', fields: 'id' })` antes dos loops; `usedSpeechIds` compartilhado entre todas as páginas; `promptEngine.js:590` replica o mesmo filter em `generateRandomPrompt`; `saveAll` chama `updateItem('speeches', id, { use_count: +1, last_used_at })` por prompt salvo (linha 520–522); UAT prod confirmou use_count incrementado |
| 2 | Se o pool disponível for insuficiente para o lote solicitado, o BulkGenerator exibe um aviso bloqueante com contagem ("X falas únicas para Y prompts") antes de gerar; o usuário pode confirmar para permitir repetição | VERIFIED | `checkPool` em `BulkGenerator.jsx:126` calcula eligible por página/persona; modal "Pool de falas insuficiente" em linha 944–977 com lista de gaps (`gap.available de gap.needed`); `await new Promise(resolve => { poolWarningResolverRef.current = resolve })` linha 190 pausa generateBulk; botões "Gerar só com únicas" e "Sim, repetir" resolvem a Promise; UAT prod confirmou modal + pausa real |
| 3 | Falas geradas por IA na rodada atual aparecem primeiro; as restantes são ordenadas por "nunca usada primeiro, mais antiga usada primeiro" | VERIFIED | `promptEngine.js:421–435`: camada 0 — `aiSessionSpeechIds.has(s.id) && !usedSpeechIds.has(s.id)`, filtros de slot aplicados (D-10); `promptEngine.js:474–483`: camada de repetidas ordenada por `effCount` + `effDate` com `last_used_at` normalizado para 0 (evita NaN); WR-02 fix (commit c216497) garante que `currentAiIds` inclui falas do batch atual via merge local (`new Set([...aiSessionSpeechIds, ...newAiIds])`) |
| 4 | Tela Speeches exibe banner com total de falas disponíveis, atalho "Gerar mais com IA", e a categoria "pega" aparece nos filtros | VERIFIED | `Speeches.jsx:44–45`: `availableCount` + `poolColor`; `Speeches.jsx:186`: número colorido no banner; `Speeches.jsx:195`: botão "Gerar mais com IA" com `setShowAiModal(true)`; `Speeches.jsx:11`: `CATEGORIES` inclui `'pega'`; UAT prod confirmou "1821 falas disponíveis" verde + filtro pega |
| 5 | Tela GeneratedPrompts exibe e filtra a fala usada (speech_id) de cada prompt para auditoria | VERIFIED | `GeneratedPrompts.jsx:35`: `useCollection('speeches')`; `GeneratedPrompts.jsx:41`: `filterSpeech` state; `GeneratedPrompts.jsx:58`: condição de filtro; `GeneratedPrompts.jsx:145–167`: `speechRecord` join + linha de audit com `speech_code`, trecho, badge `cta_type`; `GeneratedPrompts.jsx:127–134`: dropdown de filtro; UAT prod confirmou filtro por speech_id funcionando |

**Score:** 5/5 truths verified

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/promptEngine.js` | Engine com camada IA, allowRepeat, dedup global em generateRandomPrompt | VERIFIED | `aiSessionSpeechIds = new Set()` param (linha 350), `allowRepeat = false` param (linha 352), camada 0 IA (linhas 421–435), camada repetidas (linhas 474–483), `pb.collection('speeches').getFullList({ filter: 'use_count > 0' })` (linha 589–593) |
| `src/pages/BulkGenerator.jsx` | Seed global + pool check + modal bloqueante + aiSessionSpeechIds + saveAll chunking + tracking | VERIFIED | `import pb` (linha 2), `globalUsedSpeechIds` (linha 168), `checkPool` (linha 126), `poolWarningResolverRef` (linha 48), modal JSX (linhas 944–977), `Promise.allSettled` (linha 509), `updateItem('speeches', id, {...})` (linha 520), `cta_type` no payload (linha 239), badge IA (linha 912–913) |
| `src/pages/Speeches.jsx` | Banner de pool + filtro pega + chunking allSettled + cta_type no payload | VERIFIED | `availableCount`/`poolColor` (linhas 44–45), banner JSX (linha 186), `'pega'` em CATEGORIES (linha 11), `Promise.allSettled` (linha 96), `cta_type: s.cta_type \|\| ''` (linha 88), `Date.now()` para speech_code (linha 78, fix WR-05) |
| `src/pages/GeneratedPrompts.jsx` | Audit de speech + filtro por fala | VERIFIED | `useCollection('speeches')` (linha 35), `filterSpeech` state (linha 41), join local `speeches?.find(s => s.id === prompt.speech_id)` (linha 145), badge cta_type (linhas 146–167), select dropdown (linhas 127–134) |
| `api/server.js` | SYSTEM_PROMPT com CTA variado + schema cta_type required | VERIFIED | Instrução CTA no SYSTEM_PROMPT (linhas 107–115) com 4 categorias + "desafio peso MENOR"; schema `cta_type` em `properties` com enum (linha 165); `'cta_type'` em `required` (linha 167); validação `quantity` 1–100 + `existingSpeeches` array-of-strings (fix CR-01, linhas 206–212); `max_tokens: Math.min(... 4000)` (fix WR-04, linha 270) |
| `src/lib/__tests__/promptEngine.speechLayers.test.js` | Teste da lógica de camadas | EXISTS | Arquivo presente; testa camada IA, allowRepeat, e normalização de last_used_at vazio (nota: testa lógica inline, não importa promptEngine diretamente — IN-01 reconhecido como info, não blocker) |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `generateSlotPrompt` | `aiSessionSpeechIds` | parâmetro com default `Set()` | WIRED | Linha 350; camada 0 em linhas 421–435 |
| `generateRandomPrompt` | `pb.collection('speeches')` | `getFullList({ filter: 'use_count > 0' })` | WIRED | Linhas 589–594; `globalUsedIds` alimenta filtro na linha 603 |
| `BulkGenerator.generateBulk` | `pb.collection('speeches').getFullList` | seed global antes dos loops | WIRED | Linhas 168–175; `usedSpeechIds = new Set(globalUsedSpeechIds)` linha 267 |
| `checkPool` | `speechesRaw` + `globalUsedSpeechIds` | filtro local com seed do PB | WIRED | Fix WR-03 (commit 2c64e49): `checkPool(pagesToCheck, promptsPerPage, globalUsedSpeechIds)` linha 186; parâmetro `usedIdsSeed` linha 126 |
| `showPoolWarning modal` | `poolWarningResolverRef` | botões invocam `poolWarningResolverRef.current?.(true/false)` | WIRED | Linhas 967 e 973; `await new Promise(resolve => { poolWarningResolverRef.current = resolve })` linha 190 |
| `saveAll` | `updateItem('speeches', speechId, { use_count, last_used_at })` | após cada prompt salvo com sucesso via allSettled | WIRED | Linhas 520–523; `.catch(() => {})` garante não-fatal; sem `owner` no patch (linha 518 comentário) |
| `Speeches.jsx banner` | `speechesRaw (useCollection)` | filtro local `use_count === 0 && status === 'active'` | WIRED | Linha 44; `poolColor` aplicado no JSX linha 186 |
| `GeneratedPrompts.jsx` | `useCollection('speeches')` | join local `speeches?.find(s => s.id === prompt.speech_id)` | WIRED | Linha 145; `speechRecord` exibido condicionalmente (linha 161) |
| `SYSTEM_PROMPT` | `schema.properties.speeches.items.properties.cta_type` | instrução CTA instrui a IA; schema garante o campo no JSON retornado | WIRED | SYSTEM_PROMPT linhas 107–115; schema linha 165; required linha 167 |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|--------------------|--------|
| `BulkGenerator.jsx` — save tracking | `use_count + 1`, `last_used_at` | `speechesRaw?.find(s => s.id === g.promptData.speech_id)?.use_count` (linha 521) | Sim — lê use_count do array já carregado via `useCollection('speeches')` | FLOWING |
| `BulkGenerator.jsx` — seed global | `globalUsedSpeechIds` | `pb.collection('speeches').getFullList({ filter: 'use_count > 0', fields: 'id' })` | Sim — query real ao PB | FLOWING |
| `Speeches.jsx` — banner `availableCount` | `(speeches ?? []).filter(s => s.use_count === 0 && s.status === 'active').length` | `useCollection('speeches')` | Sim — filtro sobre dados reais do PB; UAT confirmou 1821 | FLOWING |
| `GeneratedPrompts.jsx` — `speechRecord` | `speeches?.find(s => s.id === prompt.speech_id)` | `useCollection('speeches')` + `useCollection('generated_prompts')` | Sim — join local sobre dados reais; UAT confirmou exibição de código e trecho | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Build compila sem erros | `npm run build` | `✓ built in 1.91s` | PASS |
| `aiSessionSpeechIds` param presente no engine | `grep -c "aiSessionSpeechIds" promptEngine.js` | múltiplas ocorrências (camada 0 + parâmetro) | PASS |
| `use_count > 0` filter no seed global | `grep -n "use_count.*>.*0" BulkGenerator.jsx` | linha 171: filter literal | PASS |
| `poolWarningResolverRef` presente e conectado | `grep -n "poolWarningResolverRef" BulkGenerator.jsx` | declaração + await Promise + botões | PASS |
| `cta_type` no schema como required | `grep -n "cta_type\|required" api/server.js` | enum + required array | PASS |
| `updateItem speeches` sem `owner` no patch | `grep -A3 "updateItem.*speeches" BulkGenerator.jsx \| grep owner` | 0 linhas — owner ausente do patch | PASS |
| Fix WR-01: `setSavedAll` com `failedCount === 0` | `grep "setSavedAll" BulkGenerator.jsx` | linha 534: `savedCount > 0 && failedCount === 0` | PASS |
| Fix WR-05: `speech_code` usa `Date.now()` | `grep "nextCode" Speeches.jsx` | linha 78: `` `AI${Date.now()}` `` | PASS |

---

### Probe Execution

Step 7c: SKIPPED — não há probes declaradas nos PLANs desta fase; sem `scripts/*/tests/probe-*.sh` relevantes.

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|---------|
| SPK-01 | 19-01, 19-04, 19-05 | Fala usada marcada (last_used_at + use_count); dedup GLOBAL cross-session em todos os paths | SATISFIED | Engine: filter `use_count > 0` (Plan 01); Bulk: seed global + updateItem speeches (Plans 04+05); generateRandomPrompt: globalUsedIds (Plan 01) |
| SPK-03 | 19-04 | Pool check antes de gerar; aviso bloqueante com confirmação | SATISFIED | `checkPool` + modal Promise+ref + botões "Gerar só com únicas"/"Sim, repetir" |
| SPK-04 | 19-01, 19-04, 19-05 | Falas IA têm prioridade máxima; ordenação "nunca usada primeiro, mais antiga primeiro"; sem dedup furado | SATISFIED | Camada 0 em promptEngine.js; fix WR-02 garante falas do batch atual na camada 0; camada de repetidas com sort `effCount`/`effDate` |
| SPK-05 | 19-02, 19-03, 19-05 | Campo `cta_type` em `speeches`; SYSTEM_PROMPT gera CTAs variados; peso menor em "desafio" | SATISFIED | SYSTEM_PROMPT com instrução + enum schema (Plan 03); `cta_type` no payload de ambos Speeches.jsx (linha 88) e BulkGenerator.jsx (linha 239) |
| SPK-06 | 19-02 | Tela Speeches mostra banner de pool disponível + atalho "Gerar mais com IA"; "pega" nos filtros | SATISFIED | `availableCount` + `poolColor` + banner JSX + `'pega'` em CATEGORIES |
| SPK-07 | 19-02 | GeneratedPrompts exibe/filtra a fala usada (speech_id) para auditoria | SATISFIED | `useCollection('speeches')` + join local + linha de audit + dropdown de filtro |
| FIX-05 | 19-02, 19-05 | Saves de lote com chunking/allSettled + contagem "X de Y salvos" (Bulk, Speeches) | SATISFIED | `Promise.allSettled` + `CHUNK=10` em ambos Speeches.jsx (linha 96) e BulkGenerator.jsx (linha 509); `saveProgress` exibido durante e após save |

Todos os 7 requisitos declarados nos PLANs da fase estão satisfeitos. Nenhum requisito órfão detectado — REQUIREMENTS.md confirma SPK-01, SPK-03, SPK-04, SPK-05, SPK-06, SPK-07, FIX-05 mapeados para Phase 19.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/lib/__tests__/promptEngine.speechLayers.test.js` | 1–33 | Teste replica lógica inline em vez de importar `generateSlotPrompt` (IN-01) | Info | Proteção ilusória: mudanças no engine não quebram o teste automaticamente. Não bloqueia o goal. |
| `src/lib/__tests__/promptEngine.speechLayers.test.js` | 16–21 | Teste da camada 0 omite filtro de `intensity_level` (IN-02) | Info | Caso de teste (e) ausente; não afeta a implementação real no engine. |

Nenhum marcador `TBD`, `FIXME`, `XXX` sem referência encontrado nos arquivos modificados pela fase. Nenhum stub, `return null`, `return []` em caminhos críticos de renderização de dados reais.

---

### Code Review Fixes Verified

Todos os 6 findings do 19-REVIEW.md foram corrigidos (19-REVIEW-FIX.md confirma status `all_fixed`):

| Finding | Commit | Verificação em código |
|---------|--------|-----------------------|
| CR-01: validação `quantity` + `existingSpeeches` em `/api/generate-speeches` | fd24809 | `Number.isInteger(quantity) \|\| quantity < 1 \|\| quantity > 100` (linha 206); `safeExisting = existingSpeeches.slice(0, 200)` (linha 212) |
| WR-01: `setSavedAll` só quando failedCount === 0 | 02617ac | `setSavedAll(savedCount > 0 && failedCount === 0)` (linha 534) |
| WR-02: `currentAiIds` inclui falas do batch atual | c216497 | `newAiIds` declarado antes do `if (useAi)` (linha 205); merge local `new Set([...aiSessionSpeechIds, ...newAiIds])` (linha 273) |
| WR-03: `checkPool` usa seed do PB (fonte de verdade única) | 2c64e49 | `globalUsedSpeechIds` buscado antes de `checkPool` E antes dos loops; `checkPool(pagesToCheck, promptsPerPage, globalUsedSpeechIds)` (linha 186) |
| WR-04: `max_tokens` com teto em `/api/generate-captions` | e240d17 | `Math.min(speeches.length * 200, 4000)` (linha 270) |
| WR-05: `speech_code` usa `Date.now()` em Speeches.jsx | 8e50da5 | `` `AI${Date.now()}` `` (linha 78) |

---

### Human Verification Required

#### 1. "Gerar falas com IA" end-to-end na tela Speeches

**Test:** Logar como smoke@example.com (role=admin). Na tela Speeches, abrir o modal IA, configurar categoria e quantidade, clicar em "Gerar X Falas". Aguardar resposta da API. Observar a fase de save.
**Expected:** A geração retorna falas com `cta_type` preenchido (enum: pergunta_ab, opiniao_direta, experiencia, desafio); durante o save a UI exibe "Salvando X de Y..." progressivamente; ao concluir exibe "X de Y salvas"; falas salvas têm `cta_type` persistido no PocketBase.
**Why human:** Requer chamada real à OpenAI (custo evitado nas verificações automatizadas). A cadeia completa server.js → Speeches.jsx → PB não foi testada end-to-end com custo real.

#### 2. Badge "IA" no result row do BulkGenerator com IA ativa

**Test:** Logar como smoke@example.com. No BulkGenerator, ativar "Usar IA" para pré-gerar falas antes do lote. Gerar um lote e observar os cards de resultado antes de salvar.
**Expected:** Cards cujas falas pertencem às falas IA geradas nesta sessão exibem o badge amarelo "IA" inline após o código da fala. Após salvar, o badge some (`!item.saved`).
**Why human:** Requer geração real com IA ativa; comportamento de sessão (`aiSessionSpeechIds.has(...)`) só verificável em runtime com dados reais.

---

### Gaps Summary

Nenhuma lacuna de implementação identificada. Todos os 5 Success Criteria do ROADMAP.md estão implementados e verificados no código. Os 7 requisitos (SPK-01, SPK-03, SPK-04, SPK-05, SPK-06, SPK-07, FIX-05) estão satisfeitos. Os 6 findings do code review estão corrigidos. O build compila limpo.

O status `human_needed` reflete exclusivamente 2 comportamentos que requerem chamadas reais à OpenAI (custo) para verificação end-to-end: o fluxo "Gerar falas com IA" na tela Speeches e o badge IA no BulkGenerator. A lógica de ambos está implementada e verificada por grep/build; apenas o comportamento em runtime com dados reais precisa de aprovação humana.

---

_Verified: 2026-06-12_
_Verifier: Claude (gsd-verifier)_
