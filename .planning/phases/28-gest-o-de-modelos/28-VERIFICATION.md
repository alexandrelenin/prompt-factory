---
phase: 28-gest-o-de-modelos
verified: 2026-06-13T18:00:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Criar provider via AIProviders.jsx e verificar que o registro aparece na lista sem reload"
    expected: "Formulário com nome, base_url, model, env_key_name (UPPERCASE), generation_type, is_active — salvar → card aparece na lista"
    why_human: "Comportamento de UI reativo (refetch pós-save) e validação client-side do regex env_key_name não são verificáveis via grep"
  - test: "Verificar Network tab do browser na página /ai-providers: response do PocketBase não contém campo de API key"
    expected: "JSON retornado pelo PB contém somente name, base_url, model, env_key_name, generation_type, is_active, id, created, updated — zero campos api_key/secret/token/password"
    why_human: "Verificação do payload HTTP real só é possível via DevTools; o schema do PB não tem campo de key (Phase 26), mas a ausência no payload de rede exige inspeção direta"
  - test: "Trocar o provider ativo de um tipo de geração no PB e disparar uma geração via app — verificar que o novo provider é usado sem restart do Express"
    expected: "Após ativar um provider alternativo (ex: type=speeches, is_active=true), a próxima geração de speeches usa o model/baseURL do novo provider — confirmado via logs do container ou resposta diferente"
    why_human: "Requer deploy em staging, provider ativo no PB e chamada de geração real — não verificável estaticamente"
  - test: "Gerar com provider que não suporta json_schema (base_url diferente de api.openai.com/azure.com) — verificar degradação json_object e que nenhum dado inválido é gravado no PB"
    expected: "Express usa response_format: json_object; validateAndFilter* descarta itens com campos inválidos; generation endpoint retorna HTTP 200 com array de itens válidos"
    why_human: "Requer provider real não-OpenAI ativo ou mock da flag supportsStructuredOutput=false — exercício E2E não verificável sem deploy"
---

# Phase 28: Gestão de Modelos — Verification Report

**Phase Goal:** Alex pode cadastrar provedores OpenAI-compatíveis e escolher qual modelo roda cada tipo de geração — com API keys nunca expostas ao browser, degradação segura de Structured Outputs para providers não-OpenAI, e um relatório GO/NO-GO sobre CLI via OAuth
**Verified:** 2026-06-13T18:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (Roadmap Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|---------|
| 1 | Alex acessa /ai-providers, cria provider com nome/base_url/model/env_key_name, registro aparece na lista | VERIFIED (code) | `AIProviders.jsx` existe (330 linhas), CRUD completo com `pb.collection('ai_providers')` via `useCollection` + `addItem`/`updateItem`; rota `/ai-providers` em `App.jsx` L41; nav "Modelos IA" adminOnly em `Layout.jsx` L23 |
| 2 | Alex escolhe qual provider ativo roda cada tipo e a geração usa esse provider sem restart | VERIFIED (code) | `getActiveProvider(type)` com cache 60s por tipo (Map keyed by type) chamado em 4 endpoints: L270 (speeches), L435 (captions), L553 (scenarios), L704 (outfits); `provider.model` substitui hardcode; `getProviderClient()` cria cliente ad-hoc para baseURL diferente |
| 3 | Network tab do browser não revela campo de API key na listagem de providers | VERIFIED (code) | Schema `ai_providers` não tem campo `api_key` (Phase 26); `AIProviders.jsx` tem 0 ocorrências de `api_key`, `apiKey`, `secret`, `password` (grep confirmado); server.js não expõe `apiKey` em nenhum `res.json`/`res.send` |
| 4 | Provider sem suporte a json_schema degrada para json_object + validação pós-parse; nenhum dado inválido gravado no PB | VERIFIED (code) | `inferStructuredOutputSupport()` (L56-59) guarda o branch; `json_object` fallback implementado nos 4 handlers com `validateAndFilterSpeeches/Captions/Scenarios/Outfits()` (L137-186); log de degradação ativo por tipo |
| 5 | Existe documento MODEL-05-CLI-OAUTH.md com análise GO/NO-GO de viabilidade CLI via OAuth | VERIFIED | Arquivo em `.planning/MODEL-05-CLI-OAUTH.md`, 248 linhas; 5 perguntas de viabilidade respondidas; 4 Red Flags (A:ToS, B:expiração, C:confiabilidade, D:manutenção); recomendação explícita: NO-GO para session cookie e scraping, GO condicional para PKCE OpenRouter |

**Score:** 5/5 truths verified (evidência estática de código)

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|---------|--------|---------|
| `src/pages/AIProviders.jsx` | CRUD de providers sem campo de key (min 120 linhas) | VERIFIED | 330 linhas; CRUD create/update/deactivate/reactivate; 0 campos api_key/secret/password |
| `src/App.jsx` | Rota /ai-providers mapeada | VERIFIED | L41: `<Route path="/ai-providers" element={<AIProviders />} />` |
| `src/components/Layout.jsx` | NavLink para /ai-providers, adminOnly | VERIFIED | L23: `{ path: '/ai-providers', icon: Cpu, label: 'Modelos IA', adminOnly: true }` |
| `api/server.js` | `getActiveProvider()`, fallback, degradação, validators | VERIFIED | Todas as funções presentes e wired; syntax check: OK |
| `.planning/MODEL-05-CLI-OAUTH.md` | Spike GO/NO-GO (min 60 linhas) | VERIFIED | 248 linhas; contém "GO/NO-GO", ToS analysis, token expiry, OAuth, alternativas |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `AIProviders.jsx` | `ai_providers (PocketBase)` | `useCollection('ai_providers')`, `addItem`/`updateItem` | WIRED | L23: `useCollection('ai_providers')`; L74-75: addItem/updateItem calls |
| `Layout.jsx` | `/ai-providers` | navItems array | WIRED | L23: navItems entry confirmed |
| `server.js getActiveProvider()` | `ai_providers (PocketBase)` | fetch PB REST com cache 60s | WIRED | L72-83: fetch com `User-Agent: prompt-factory-api/1.0`; cache Map por tipo; TTL 60s |
| `server.js /api/generate-*` | `getActiveProvider()` | chamada no início de cada handler | WIRED | L270, L435, L553, L704 — 4 chamadas confirmadas |
| `getActiveProvider()` | `OPENAI_FALLBACK` | fallback quando sem provider ativo ou env var vazia | WIRED | L80-90: fallback quando `!record` ou `!apiKey` |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| `getActiveProvider()` | `record` | `fetch PB REST ai_providers?filter=is_active=true&&generation_type='${type}'` | Yes — DB query via PB REST | FLOWING |
| `generateBatch()` / 4 handlers | `provider.model`, `provider.baseURL` | `getActiveProvider(type)` | Yes — dynamic from PB record | FLOWING |
| `validateAndFilter*()` | array items | `JSON.parse(choice.message.content)` | Yes — LLM response | FLOWING (pós-parse) |
| `AIProviders.jsx` | `providers` | `useCollection('ai_providers')` | Yes — PB collection via SDK | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| server.js syntax valid | `node --check api/server.js` | syntax OK | PASS |
| getActiveProvider defined in server.js | grep | L61 found | PASS |
| getActiveProvider called in ≥4 places | grep | L270, L435, L553, L704 (4 calls) | PASS |
| No api_key/apiKey/secret/password in AIProviders.jsx | grep | 0 occurrences | PASS |
| json_object fallback present in server.js | grep | `{ type: 'json_object' }` in 4 handlers | PASS |
| validateAndFilter functions present | grep | validateAndFilterSpeeches/Captions/Scenarios/Outfits defined L137-186 | PASS |
| supportsStructuredOutput guards all 4 handlers | grep | `provider.supportsStructuredOutput` gating in all 4 | PASS |
| VALID_GENERATION_TYPES allow-list (CR-01 fix) | grep | L47 + L63: allow-list check before PB filter interpolation | PASS |
| MODEL-05 document has GO/NO-GO | grep | "NO-GO", "GO condicional" present in doc | PASS |
| MODEL-05 document has 5 viability questions | read | Seção 2 "As 5 Perguntas de Viabilidade" — todas respondidas | PASS |

---

### Probe Execution

Step 7c: SKIPPED — no probe scripts declared in PLAN files; no conventional `scripts/*/tests/probe-*.sh` found for this phase.

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|---------|
| MODEL-01 | 28-01 | Cadastrar providers OpenAI-compat (nome, base_url, model, env-key ref, enable/disable) | SATISFIED | `AIProviders.jsx` CRUD completo; rota + nav registrados |
| MODEL-02 | 28-02 | Escolher provider/model por tipo de geração; fallback OpenAI | SATISFIED (code) | `getActiveProvider(type)` com cache 60s wired nos 4 endpoints; OPENAI_FALLBACK implementado — exercício E2E requer human verification |
| MODEL-03 | 28-01 | API keys no env do servidor; nunca expostas ao frontend | SATISFIED | Schema PB sem campo api_key; AIProviders.jsx sem campo key; server.js nunca serializa apiKey em respostas HTTP |
| MODEL-04 | 28-02 | Degradação json_object + validação pós-parse para providers sem json_schema | SATISFIED (code) | `inferStructuredOutputSupport()` + `json_object` path + 4 `validateAndFilter*()` functions — exercício E2E requer human verification |
| MODEL-05 | 28-03 | Spike GO/NO-GO CLI via OAuth | SATISFIED | `.planning/MODEL-05-CLI-OAUTH.md` 248 linhas; NO-GO para session cookie e scraping; GO condicional PKCE OpenRouter; Seção 5 explicita recomendação ativa |

**Orphaned requirements check:** REQUIREMENTS.md mapeia MODEL-01 a MODEL-05 para Phase 28. REQUIREMENTS.md traceability lista MODEL-02 e MODEL-04 como "Pending" mas isso reflete o estado do _checkbox_ de alto nível — a implementação de código existe em `api/server.js` conforme verificado acima. A discrepância é um artefato de o REQUIREMENTS.md não ter sido atualizado com o checkbox marcado, não ausência de implementação.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `api/server.js` | L791 | `model: 'gpt-4o-mini'` hardcoded no health endpoint | Info | Health endpoint retorna modelo fixo mesmo quando provider dinâmico ativo — não afeta geração, mas pode induzir monitoramento errado (WR-03 do review) |
| `api/server.js` | L405, 504, 641, 775 | `estimated_cost` usa rates fixas gpt-4o-mini mesmo para providers não-OpenAI | Warning | Custo reportado é incorreto para providers alternativos (WR-03 do review) — não é dado gravado no PB, apenas campo de resposta |
| `api/server.js` | L161 | `VALID_TIME_OF_DAY` redefinida localmente dentro de `validateAndFilterScenarios`; duplicada em L532 e schema L584 | Warning | Três cópias da mesma lista de 11 valores — risco de drift (WR-06 do review). Não bloqueia o objetivo da fase. |

**Debt marker gate:** Nenhum TBD/FIXME/XXX encontrado em arquivos modificados por esta fase.

**CR-01 (BLOCKER do review) — status pós-fix:** O allow-list `VALID_GENERATION_TYPES` está implementado em L47 e verificado em L63 antes da interpolação no filtro PB. O fix foi aplicado no commit pós-review (11c2646 conforme orchestrator). BLOCKER RESOLVIDO.

---

### Human Verification Required

#### 1. Criação de Provider e Listagem no App

**Test:** Acessar `/prompt-factory/ai-providers` com usuário admin. Clicar "Novo Provider". Preencher: Nome="OpenRouter Test", Base URL="https://openrouter.ai/api/v1", Modelo="openai/gpt-4o-mini", Variável de ambiente="OPENROUTER_API_KEY", Tipo=speeches. Salvar.
**Expected:** Card aparece na lista sem reload de página completo. Validação: tentar salvar com env_key_name="minha-key" (minúsculas) → erro inline "deve ser UPPERCASE_WITH_UNDERSCORES".
**Why human:** Comportamento de refetch reativo e validação de regex no client-side não são verificáveis via análise estática.

#### 2. Network Tab: Ausência de Campos de API Key

**Test:** Com DevTools Network aberto em `/prompt-factory/ai-providers`, observar a requisição ao PocketBase (`/api/collections/ai_providers/records`).
**Expected:** Payload JSON de resposta contém somente `name`, `base_url`, `model`, `env_key_name`, `generation_type`, `is_active`, `id`, `created`, `updated`. Nenhum campo `api_key`, `secret`, `token`, `password`.
**Why human:** Verificação do payload HTTP real exige inspeção direta do Network tab — confirma que o schema do PB (Phase 26) realmente não tem campo de key.

#### 3. Roteamento Dinâmico Sem Restart (MODEL-02 E2E)

**Test:** No PB admin (staging), ativar um provider para tipo=speeches com base_url diferente de api.openai.com. Disparar geração de speeches no app. Verificar logs do container Express.
**Expected:** Log do Express não mostra "using OpenAI fallback" — mostra baseURL/model do provider ativo. Geração retorna com sucesso usando o novo provider.
**Why human:** Requer deploy em staging, provider ativo no PB e chamada de API real ao provider configurado.

#### 4. Degradação json_object E2E (MODEL-04 E2E)

**Test:** Ativar um provider com base_url não correspondente a `api.openai.com` ou `azure.com` (ex: OpenRouter). Disparar geração de speeches. Verificar logs do Express.
**Expected:** Log mostra "[provider] json_schema not supported — using json_object fallback for speeches". Resposta contém speeches com campos válidos. Nenhum item corrompido (campo ausente ou valor de enum inválido) retornado.
**Why human:** Requer provider real configurado e ativo no ambiente para exercitar o branch `supportsStructuredOutput=false`.

---

### Gaps Summary

Nenhum gap de implementação encontrado. Todos os 5 success criteria têm evidência de código suficiente para verificação estática. Os 4 itens em "Human Verification Required" representam exercício E2E das funcionalidades já implementadas — o código está presente e wired, mas o comportamento runtime em staging não foi validado nesta verificação.

O REQUIREMENTS.md lista MODEL-02 e MODEL-04 como "Pending" no checkbox de traceability — isso é inconsistência de documentação, não ausência de implementação. A implementação existe em `api/server.js` e foi verificada acima.

---

_Verified: 2026-06-13T18:00:00Z_
_Verifier: Claude (gsd-verifier)_
