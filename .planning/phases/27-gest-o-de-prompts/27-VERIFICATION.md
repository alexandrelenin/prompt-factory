---
phase: 27-gest-o-de-prompts
verified: 2026-06-13T16:30:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Editar um prompt (ex: Falas/speeches), aguardar 60s completos, disparar uma geração e confirmar que a nova geração usa o texto editado nos logs do Express"
    expected: "O system prompt enviado à OpenAI reflete o texto salvo no PB, não o *_FACTORY"
    why_human: "Requer chamada real à API OpenAI (custo) e inspeção de logs ao vivo do container staging; não é verificável com grep"
---

# Phase 27: Gestão de Prompts — Verification Report

**Phase Goal:** Alex pode ver e editar como texto livre os 5 prompts de IA diretamente no app, e a geração usa o texto salvo em até 60s — sem restart de container e com fallback garantido se o prompt estiver vazio
**Verified:** 2026-06-13T16:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Alex pode ver os 5 prompts editáveis numa tela do app (PROMPT-01) | ✓ VERIFIED | `AIPrompts.jsx` (137 linhas) usa `useCollection('ai_prompts')` e renderiza cards para cada registro; rota `/ai-prompts` em `App.jsx:39`; nav "Prompts IA" em `Layout.jsx:22` |
| 2 | Alex pode restaurar o padrão de fábrica com um clique (PROMPT-02) | ✓ VERIFIED | `handleRestore` em `AIPrompts.jsx:49–63` envia `{ content: '' }` ao PB via `updateItem`; `window.confirm` de guarda; server.js interpreta vazio como fallback ao `*_FACTORY` |
| 3 | Edições refletem em até ~60s sem restart (PROMPT-03) | ✓ VERIFIED (código) / ? HUMAN (E2E) | `getSystemPrompt()` em `server.js:489–494` dispara `refreshPromptCache()` quando `now - promptCacheTs > 60_000`; cache keyed por `rec.key` (campo real da collection); TTL = `PROMPT_CACHE_TTL_MS = 60_000`. Nota de design documentada: stale-while-revalidate — a chamada que expira o TTL serve dado anterior enquanto refresca em background (cold-start serve factory na 1ª chamada). Comportamento aprovado pelo Alex como design intencional. |
| 4 | Alex pode editar o conteúdo VEO3 / instrução estática (PROMPT-04) | ✓ VERIFIED | `veo3_template` é o 5º registro da collection `ai_prompts`; `AIPrompts.jsx` não tem lógica especial — renderiza todos os registros retornados, incluindo `veo3_template`; textarea + Salvar/Restaurar funcionam identicamente aos outros 4 |
| 5 | Fallback garantido quando prompt vazio ou fetch falha (PROMPT-05) | ✓ VERIFIED | `refreshPromptCache()` em `server.js:464–483`: se `rec.content` vazio ou `trim()` produz string vazia, o registro não é inserido no `Map` (linha 474–476); `getSystemPrompt` retorna `promptCacheData?.get(key) ?? factory` — `??` garante factory em caso de ausência; bloco `catch {}` em caso de falha de fetch |

**Score:** 5/5 truths verified (código). Item 3 requer confirmação E2E humana.

### Deferred Items

Nenhum item identificado para fases posteriores.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `api/server.js` | Cache TTL 60s + getSystemPrompt() + 4 usos | ✓ VERIFIED | `getSystemPrompt` aparece 5x (1 def + 4 usos); `SPEECHES_FACTORY`/`CAPTIONS_FACTORY`/`SCENARIOS_FACTORY`/`OUTFITS_FACTORY` presentes; `promptCacheData`/`promptCacheTs`/`refreshPromptCache` presentes (8 referências); 0 ocorrências das constantes antigas (`^const SYSTEM_PROMPT` etc.) |
| `src/pages/AIPrompts.jsx` | Página CRUD ai_prompts, >= 80 linhas | ✓ VERIFIED | 137 linhas; importa `useCollection`, `updateItem`, `mapPbError`; usa `rec.label`, `rec.key`, `rec.default_content`, `rec.content`; handleRestore envia `{ content: '' }` |
| `src/App.jsx` | Rota /ai-prompts registrada | ✓ VERIFIED | Linha 39: `<Route path="/ai-prompts" element={<AIPrompts />} />`; import na linha 18 |
| `src/components/Layout.jsx` | Nav item "Prompts IA" adminOnly:true | ✓ VERIFIED | Linha 22: `{ path: '/ai-prompts', icon: Bot, label: 'Prompts IA', adminOnly: true }`; filtro `visibleNavItems` na linha 40 aplica `adminOnly` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| `server.js getSystemPrompt` | PB collection ai_prompts | `fetch .../ai_prompts/records?perPage=50` + `User-Agent: prompt-factory-api/1.0` | ✓ WIRED | `server.js:466`; campo `rec.key` (schema correto pós-fix commit `1923a4e`) |
| `server.js generateBatch/captions/scenarios/outfits` | `getSystemPrompt` | chamada direta com `key` + `*_FACTORY` | ✓ WIRED | `server.js:167` (speeches), `291` (captions), `389` (scenarios), `509` (outfits) |
| `AIPrompts.jsx` | PB collection ai_prompts | `useCollection('ai_prompts')` + `updateItem('ai_prompts', id, { content })` | ✓ WIRED | `AIPrompts.jsx:11` (leitura), `40` (save), `56` (restore) |
| `App.jsx` | `AIPrompts` | import + `<Route>` | ✓ WIRED | `App.jsx:18,39` |
| `Layout.jsx` | `/ai-prompts` | `navItems` array + `visibleNavItems` filter | ✓ WIRED | `Layout.jsx:22,40` |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| `AIPrompts.jsx` | `data` (records) | `useCollection('ai_prompts')` → PB REST API | Sim — PB retorna registros semeados no Phase 26 | ✓ FLOWING |
| `server.js getSystemPrompt` | `promptCacheData` (Map) | `refreshPromptCache()` → PB REST API `/api/collections/ai_prompts/records` | Sim — quando `content` não-vazio; factory fallback quando vazio ou falha | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Contagem de `getSystemPrompt` em server.js (1 def + 4 usos) | `grep -c "getSystemPrompt" api/server.js` | 5 | ✓ PASS |
| Constantes `*_FACTORY` presentes (8 referências) | `grep -c "*_FACTORY" api/server.js` | 8 | ✓ PASS |
| Constantes antigas removidas | `grep -cE "^const SYSTEM_PROMPT\b..." api/server.js` | 0 | ✓ PASS |
| Campo correto `rec.key` no cache | `grep "map.set(rec.key" api/server.js` | encontrado (linha 476) | ✓ PASS |
| Campo correto `rec.label`/`rec.key` na UI | `grep "rec.label\|rec.key" AIPrompts.jsx` | encontrado (linhas 88, 90) | ✓ PASS |
| `content: ''` no handleRestore | `grep "content: ''" AIPrompts.jsx` | encontrado (linha 56) | ✓ PASS |
| AIPrompts.jsx >= 80 linhas | `wc -l AIPrompts.jsx` | 137 | ✓ PASS |
| Commits documentados existem | `git log --oneline` | `1923a4e`, `7bf2042`, `329fd8f`, `6326ba2` todos presentes | ✓ PASS |
| E2E generation with edited prompt | requer OpenAI call | não executado | ? SKIP (human) |

### Probe Execution

Step 7c: SKIPPED — nenhum probe declarado no PLAN; fase não é uma fase de migração de schema.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| PROMPT-01 | 27-01, 27-02 | Alex pode editar os 4 system prompts na tela do app | ✓ SATISFIED | `AIPrompts.jsx` lista todos os registros de `ai_prompts`; rota + nav wired |
| PROMPT-02 | 27-02 | Restaurar padrão com um clique | ✓ SATISFIED | `handleRestore` → `updateItem(..., { content: '' })` + `window.confirm` |
| PROMPT-03 | 27-01 | Edições refletem em até ~60s sem restart | ✓ SATISFIED (código) | `PROMPT_CACHE_TTL_MS = 60_000`; stale-while-revalidate implementado; cold-start caveat documentado como design intencional |
| PROMPT-04 | 27-01, 27-02 | Alex pode editar conteúdo VEO3 | ✓ SATISFIED | `veo3_template` tratado identicamente pelos outros 4 em `AIPrompts.jsx` |
| PROMPT-05 | 27-01 | Fallback ao padrão de fábrica quando prompt vazio/inválido | ✓ SATISFIED | `if (text) map.set(rec.key, text)` — registros vazios ignorados; `?? factory` em `getSystemPrompt` |

**Orphaned requirements:** Nenhum. Os 5 IDs declarados nos PLANs cobrem todos os 5 requisitos PROMPT mapeados para a Phase 27 no REQUIREMENTS.md.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `api/server.js` | 489–494 | `getSystemPrompt` não faz `await` em cold-start — 1ª chamada após cold-start sempre retorna factory | ⚠️ Warning | Alex edita prompt, container reinicia, 1ª geração usa texto de fábrica silenciosamente. Documentado em WR-01 do 27-REVIEW.md. Aprovado como trade-off de design (stale-while-revalidate). |
| `api/server.js` | 464–483 | Sem de-duplicação de in-flight refreshes | ⚠️ Warning | Se PB ficar indisponível, cada chamada a `getSystemPrompt` dispara um novo fetch. Documentado em WR-02 do 27-REVIEW.md. |
| `src/pages/AIPrompts.jsx` | 56 | `handleRestore` envia `content: ''` em vez de `content: rec.default_content` | ⚠️ Warning | Diverge do campo `default_content` documentado em D-08 (Phase 26 migration). Funciona hoje pois seed e factory são iguais; trap latente se `default_content` divergir. Documentado em WR-03 do 27-REVIEW.md. |

Nenhum `TBD`, `FIXME`, ou `XXX` não-referenciados encontrados nos arquivos modificados.

### Human Verification Required

#### 1. E2E: Edição de prompt reflete em geração real

**Test:** No staging (`staging-prompt-factory.readclarito.com`), logar como admin, editar o texto do prompt "Falas (speeches)" com um marcador único (ex: adicionar `[TESTE-27]` ao início), salvar, aguardar 60s completos, disparar `/bulk` com 1 fala, inspecionar os logs do container Express (`docker logs` no druska) para confirmar que o system prompt enviado à OpenAI contém o marcador.
**Expected:** O log mostra o texto editado (com `[TESTE-27]`), não o `SPEECHES_FACTORY` hardcoded.
**Why human:** Requer chamada real à OpenAI API (custo de tokens) + acesso a logs de container ao vivo. Não é verificável com grep no código-fonte.

### Gaps Summary

Nenhum gap de implementação bloqueante. Todos os 5 must-haves verificados no código. Os warnings identificados (cold-start stale, in-flight sem dedup, restore via vazio vs `default_content`) foram revisados no 27-REVIEW.md e aprovados como trade-offs de v1.

O único item pendente é o teste E2E de geração com prompt editado, explicitamente aprovado pelo Alex como deferido por custo de API. Classificado como `human_needed`.

---

_Verified: 2026-06-13T16:30:00Z_
_Verifier: Claude (gsd-verifier)_
