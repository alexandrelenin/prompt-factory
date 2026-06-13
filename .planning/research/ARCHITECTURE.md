# Architecture Research — v4.0 Gestão de Inteligência Artificial

**Domain:** React+Vite SPA / Express passthrough / PocketBase — integração de gestão de IA ao sistema v3 existente
**Researched:** 2026-06-12
**Confidence:** HIGH (baseado na leitura direta do código prod: server.js 539 linhas, promptEngine.js 716 linhas, exportUtils.js 31 linhas, storage.js 91 linhas — v3.0 final)

---

## System Overview (estado atual pós-v3 — ponto de partida da v4)

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Browser (React+Vite SPA)                         │
│  ┌──────────────┐  ┌───────────────┐  ┌──────────────┐  ┌──────────┐  │
│  │ ProductionQ  │  │ BulkGenerator │  │PromptGenerat.│  │ Speeches │  │
│  └──────┬───────┘  └──────┬────────┘  └──────┬───────┘  └─────┬────┘  │
│         │                 │                   │                │        │
│  ┌──────▼─────────────────▼───────────────────▼────────────────▼──┐    │
│  │ storage.js (PB SDK wrapper, API pública preservada)             │    │
│  │ promptEngine.js (lógica local pura: buildPrompt, generateSlot…) │    │
│  │ exportUtils.js (MD export + clipboard)                          │    │
│  └──────┬──────────────────────────────────────────────────────────┘    │
│         │ WebSocket realtime (generated_prompts, owner-scoped)           │
└─────────┼──────────────────────────────────────────────────────────────┘
          │ HTTPS + WSS
┌─────────▼──────────────────────┐   ┌──────────────────────────────────┐
│  PocketBase (pb.instituto…)     │   │  Express api/server.js           │
│  10 collections + API rules     │   │  /api/generate-speeches          │
│  SQLite + /app/pb_data volume   │   │  /api/generate-captions          │
└─────────────────────────────────┘   │  /api/generate-scenarios         │
                                      │  /api/generate-outfits           │
                                      │  4 constantes SYSTEM_PROMPT       │
                                      │  1 instância OpenAI global        │
                                      │  requireAuth → PB auth-refresh    │
                                      └──────────────────────────────────┘
```

**Ponto crítico:** o Express não fala com o PocketBase hoje além de validar o JWT no `requireAuth`. Toda persistência passa pelo client via SDK. A v4 muda isso: o Express precisará ler do PB (prompts e config de provedor) em cada request de geração.

---

## Análise de Integração por Feature v4

### Feature 1 — Gestão de Prompts (system prompts editáveis)

**O que muda no Express:**

Hoje: 4 constantes `SYSTEM_PROMPT`, `CAPTION_SYSTEM_PROMPT`, `SCENARIO_SYSTEM_PROMPT`, `OUTFIT_SYSTEM_PROMPT` declaradas no topo de `server.js` e usadas diretamente nas chamadas OpenAI. O template de montagem VEO3 (`buildPrompt`) é uma função pura em `promptEngine.js` no client.

V4: o Express precisa ler o prompt ativo do banco antes de cada chamada. O template VEO3 é diferente — ele não roda no Express, roda no client — então vive em uma collection separada ou na mesma com `target: 'client'`.

**Schema novo — collection `ai_prompts`:**

```
ai_prompts
  id          (PB auto)
  key         text  — enum: speeches | captions | scenarios | outfits | veo3_template
  label       text  — nome legível para a UI
  content     text  — corpo do prompt (plain text, multi-line)
  is_default  bool  — true = é o valor de fábrica; usado pelo restore-default
  is_active   bool  — o Express lê o registro com is_active=true para cada key
  created     (PB auto)
  updated     (PB auto)
```

Um registro por key. `is_active=true` = em uso. `is_default=true` = cópia imutável do padrão (ou flag — a UI usa para popular o campo com o valor original antes de salvar).

**Leitura no Express:**

```javascript
// No topo do server.js, substituir as 4 constantes por uma função de fetch com cache curto:
async function getPrompt(key) {
  const r = await fetch(`${PB_URL}/api/collections/ai_prompts/records?filter=(key='${key}'%26%26is_active=true)&limit=1`, {
    headers: { 'User-Agent': 'prompt-factory-api/1.0' }
  })
  const data = await r.json()
  return data.items?.[0]?.content ?? FALLBACK_PROMPTS[key]
}
```

O Express **não autentica no PB** além do `requireAuth`. A collection `ai_prompts` deve ter API rule de List/View aberta para `@request.auth.id != ''` (qualquer usuário autenticado pode ler — mas as chamadas de geração já vêm com o Bearer do usuário, então o Express pode repassá-lo). Alternativa mais simples: tornar `ai_prompts` read-public (sem autenticação no PB side), pois não contém dados sensíveis — são textos de instrução.

**Cache no Express:** um Map em memória com TTL de 60s por key evita uma round-trip ao PB em cada geração. Se o Alex editar o prompt, a mudança entra em até 60s sem restart.

**Restore-default:** a UI faz `updateItem('ai_prompts', id, { content: defaultContent })` usando o campo `is_default` do próprio registro como fonte da versão padrão (se `is_default=true` é a cópia imutável) — ou simplesmente reseta `content` para o valor hardcoded que o Express já conhece (FALLBACK_PROMPTS).

**O que NÃO muda:**
- O template VEO3 (`buildPrompt` em `promptEngine.js`) — roda no client, lê da collection `ai_prompts` com key `veo3_template` via `storage.js` e aplica a string como template. A assinatura de `buildPrompt` recebe o template como parâmetro opcional com fallback para a lógica atual.
- A API pública de `storage.js` — `getCollection`, `getById`, `addItem`, `updateItem`, `deleteItem` funcionam igual para `ai_prompts`.

**Arquivos modificados:** `api/server.js` (substituição das 4 constantes por fetch com cache), `src/lib/promptEngine.js` (buildPrompt aceita template opcional).

**Arquivo novo:** nenhum (só dados no PB via seed/migration).

**Página nova:** `src/pages/AIPrompts.jsx` — lista os 5 prompts, textarea editável por prompt, botão Salvar + Restaurar Padrão.

---

### Feature 2 — Gestão de Modelos/Provedores

**Decisão crítica: onde vivem as API keys**

**NUNCA no client.** As API keys de provedores OpenAI-compat (OpenRouter, Google, Minimax etc.) não podem aparecer em nenhuma resposta do PocketBase SDK porque o browser veria o token em plaintext no JSON de um `getOne` ou `getFullList`.

**Opções analisadas:**

| Abordagem | Segurança | Complexidade | Decisão |
|-----------|-----------|--------------|---------|
| PB field `api_key` (texto simples), sem List rule | Risco alto: qualquer bug de regra expõe a key no browser | Baixa | REJEITADO |
| PB field `api_key` (texto simples), List/View rule bloqueia client, Express lê via service account ou token fixo | Seguro se regras não vazarem | Média | VIÁVEL mas complexo |
| PB field `api_key` vazio, key apenas em `.env` no Express como `PROVIDER_KEY_<name>` | Sem risco de vazamento pelo PB | Baixa | RECOMENDADO para v4 |
| PB `--encryptionEnv` para campos sensíveis | Protege dados em repouso, não protege tráfego API | Média | Não resolve o problema |

**Recomendação: keys em `.env` do Express, config de provedor (base_url, model, nome) no PB.**

```
ai_providers
  id          (PB auto)
  name        text  — "OpenAI", "OpenRouter", "Google Gemini", "Minimax"
  base_url    text  — endpoint OpenAI-compat (ex: https://openrouter.ai/api/v1)
  model       text  — model ID (ex: openai/gpt-4o-mini, gemini-2.0-flash)
  is_active   bool  — somente 1 ativo por generation_type
  generation_type  select — speeches | captions | scenarios | outfits | all
  env_key_name     text  — nome da var de ambiente no Express (ex: OPENROUTER_API_KEY)
  created, updated (PB auto)
```

O campo `env_key_name` permite ao Express saber qual `process.env[envKeyName]` usar para construir o cliente OpenAI. A key em si nunca entra no PB. Para adicionar um provedor, o Alex:
1. Adiciona a key no `.env` do Express e faz restart (ou via variável de ambiente no Coolify — sem rebuild de container).
2. Cria o registro em `ai_providers` com `env_key_name` correspondente.

**Leitura no Express por request:**

```javascript
async function getActiveProvider(generationType) {
  // busca provider ativo para o tipo, com fallback para 'all'
  const r = await fetch(`${PB_URL}/api/collections/ai_providers/records?filter=(is_active=true%26%26(generation_type='${generationType}'||generation_type='all'))&limit=1`, {
    headers: { 'User-Agent': 'prompt-factory-api/1.0' }
  })
  const data = await r.json()
  const provider = data.items?.[0]
  if (!provider) return null
  const apiKey = process.env[provider.env_key_name]
  if (!apiKey) return null
  return { baseURL: provider.base_url, model: provider.model, apiKey }
}
```

O Express constrói o cliente OpenAI-compat por request (ou via cache de 60s igual ao prompt):

```javascript
const { baseURL, model, apiKey } = await getActiveProvider('speeches') ?? DEFAULT_PROVIDER
const client = new OpenAI({ apiKey, baseURL })
// passa model como parâmetro para o chat.completions.create()
```

**Structured Outputs:** o OpenAI `response_format: { type: 'json_schema', strict: true }` é suportado pelo SDK OpenAI quando a `baseURL` é OpenAI. Para provedores alternativos, `strict: true` pode não ser suportado — o Express deve detetar erros de format e degradar para `{ type: 'json_object' }` se necessário. Isso é um pitfall a testar.

**O que NÃO muda:**
- `requireAuth` — continua igual.
- A estrutura das 4 funções de endpoint — recebem body do client, chamam LLM, retornam JSON.
- A API pública de `storage.js` — `ai_providers` é uma collection como qualquer outra para leitura de metadados (sem keys) na UI.

**Arquivo modificado:** `api/server.js` (substituição do `const openai = new OpenAI(...)` global por `getActiveProvider()` por request, com fallback para a instância OpenAI existente).

**Página nova:** `src/pages/AIProviders.jsx` — lista provedores, form de criação (name, base_url, model, env_key_name, generation_type), toggle ativo/inativo, aviso de que a API key vai no `.env`.

---

### Feature 3 — IA Revisora

**Onde roda: Express (server-side), não no client.**

Justificativa:
1. A API key do LLM revisor não pode ficar exposta no client.
2. O revisor consome o resultado de geração que já passou pelo Express — a cadeia natural é: Express gera → Express revisa → Express retorna `{ result, review }`.
3. O client não precisa saber qual provedor faz a revisão. Recebe apenas o veredicto.
4. Se o revisor roda no client, o client teria que guardar a key, fazer uma segunda chamada HTTPS para o LLM externo e lidar com CORS — complexidade sem benefício.

**Protocolo de integração:**

O revisor é uma segunda chamada LLM feita dentro dos endpoints existentes (speeches, captions, scenarios, outfits — ou só nos que o Alex configurar), condicionada a um flag de configuração (`reviewer_enabled`) lido do PB.

```
ai_reviewer_config
  id                   (PB auto)
  enabled              bool
  generation_types     json  — array de tipos que devem ser revisados (["speeches","scenarios"])
  provider_id          relation → ai_providers (qual LLM faz a revisão)
  forbidden_words      json  — array de strings proibidas (português + espanhol)
  max_repetition_days  int   — janela para detecção de repetição (default: 7)
  created, updated     (PB auto)
```

**Como o veredicto se anexa ao item gerado:**

Caminho A (inline no response): o endpoint retorna cada item com um campo `review` adicional:
```json
{ "speech_text": "...", "emotion_category": "...", "review": { "pass": true, "score": 8, "reason": null } }
```
O client salva o item no PB com um campo `review_result` (JSON) em `generated_prompts` se o item foi salvo, ou não persiste se foi rejeitado.

Caminho B (campo na collection): adicionar `reviewer_pass` (bool), `reviewer_score` (int), `reviewer_reason` (text) em `generated_prompts` como campos opcionais (null quando revisor desligado).

**Recomendação: Caminho B (campos na collection).** Permite filtrar na ProductionQueue por "revisados e aprovados", auditar histórico, e não quebra a estrutura de response existente (o Express só adiciona campos ao objeto antes de retornar).

**Schema change em `generated_prompts`:**
```
+ reviewer_pass    bool (null = não revisado)
+ reviewer_score   int  (0-10, null = não revisado)
+ reviewer_reason  text (null = passou sem ressalvas)
```

**O que o revisor verifica:**
- Palavras proibidas (lista configurável em `ai_reviewer_config.forbidden_words`).
- Repetição de fala: compara com falas recentes da mesma página (Express busca `generated_prompts` recentes — requer o Express autenticado no PB com token de service ou o client enviar a lista como já faz com `existingSpeeches`).
- Contexto condizente: o LLM revisor recebe o par (fala, cenário, emoção esperada) e retorna aprovação/nota/justificativa.

Para a verificação de repetição, o **client continua passando `existingSpeeches`** no body (já faz isso). O Express repassa essa lista ao revisor. Evita o problema de autenticação do Express no PB.

**Fluxo de dados com revisor ativo:**

```
POST /api/generate-speeches { quantity, existingSpeeches, ... }
    ↓
Express: getActiveProvider('speeches') → client LLM gerador
    ↓
LLM gerador retorna [{speech_text, emotion_category, ...}]
    ↓
Express: getReviewerConfig() → enabled=true?
    ↓ (se sim)
Express: monta prompt de revisão com a lista gerada + existingSpeeches + forbidden_words
    ↓
LLM revisor (provider_id da config) retorna [{item_idx, pass, score, reason}]
    ↓
Express: merge review fields nos itens gerados
    ↓
res.json({ speeches: [...com review fields...], usage: {...} })
    ↓
Client: salva itens aprovados (reviewer_pass=true ou null) em generated_prompts via storage.js
```

**Arquivos modificados:** `api/server.js` (adiciona `getReviewerConfig()`, função `reviewBatch(items, config)`, chamada condicional após cada geração).

**Schema change:** `generated_prompts` + 3 campos opcionais.

**Página nova:** `src/pages/AIReviewer.jsx` — toggle on/off, lista de palavras proibidas (textarea), seletor de provedor, seletor de quais tipos revisar.

**UI na ProductionQueue/GeneratedPrompts:** badge de aprovação/rejeição nos itens com `reviewer_pass` não-null.

---

### Feature 4 — Templates de Exportação

**O que muda:** `exportUtils.js` hoje tem 3 funções fixas: `copyToClipboard`, `exportAsMarkdown`, `exportAllAsMarkdown`. O `buildMarkdown` que formata o conteúdo do Flow (com slot, cena, fala etc.) está inline em `ProductionQueue.jsx`.

A feature requer templates configuráveis com partes selecionáveis (nome da página, slot, separador, cena, fala...) que o Alex pode criar, nomear e marcar como padrão.

**Schema novo — collection `export_templates`:**

```
export_templates
  id          (PB auto)
  name        text  — nome do template ("Flow Agent", "Simples", "Com legenda")
  parts       json  — array ordenado de partes: [{key, label, include, separator}]
  is_default  bool  — template marcado como padrão (usado quando não há seleção explícita)
  created, updated (PB auto)
```

Exemplo de `parts`:
```json
[
  { "key": "slot", "label": "Slot", "include": true, "prefix": "📍 " },
  { "key": "scene", "label": "Cena", "include": true },
  { "key": "speech", "label": "Fala", "include": true },
  { "key": "caption", "label": "Legenda", "include": false },
  { "key": "separator", "label": "Separador", "value": "\n---\n" }
]
```

**Integração com `exportUtils.js`:**

A função `exportAllAsMarkdown` (e o `buildMarkdown` do ProductionQueue) recebe um template como parâmetro opcional. A lógica de rendering do template é uma função pura nova em `exportUtils.js`:

```javascript
export function renderTemplate(prompt, template) {
  // itera template.parts em ordem, inclui os com include=true,
  // aplica prefixos e separadores
}
```

O `buildMarkdown` existente no ProductionQueue torna-se o "template padrão hardcoded" que continua funcionando quando nenhum template está selecionado — preservando backward-compat.

**Como chega ao client:**

O template ativo é carregado via `storage.js` (`getCollection('export_templates')`) + seletor na UI. O template padrão (`is_default=true`) é carregado automaticamente. Nenhuma mudança na API pública de `storage.js`.

**Arquivos modificados:** `src/lib/exportUtils.js` (adiciona `renderTemplate()`), `src/pages/ProductionQueue.jsx` (usa template selecionado no copyNext5 e exportAll), `src/pages/GeneratedPrompts.jsx` (idem).

**Página nova:** `src/pages/ExportTemplates.jsx` — lista templates, editor de partes (drag-to-reorder ou checkboxes ordenados), marcar padrão, preview ao vivo.

---

## Mapa de Mudanças por Arquivo

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          v4.0 — Mudanças por arquivo                             │
├───────────────────────────────┬─────────────────────────────────────────────────┤
│     MODIFICADO                │     NOVO                                         │
├───────────────────────────────┼─────────────────────────────────────────────────┤
│ api/server.js                 │ src/pages/AIPrompts.jsx                          │
│   - 4 constantes SYSTEM_PROMPT│   Gestão de system prompts editáveis             │
│     → fetch com cache 60s do  │                                                  │
│     PB (collection ai_prompts)│ src/pages/AIProviders.jsx                        │
│   - const openai global       │   Config de provedores (base_url, model, env_key)│
│     → getActiveProvider() por │                                                  │
│     request (ai_providers PB) │ src/pages/AIReviewer.jsx                         │
│   - Adiciona reviewBatch()    │   Toggle revisor, palavras proibidas, provedor   │
│     condicional pós-geração   │                                                  │
│                               │ src/pages/ExportTemplates.jsx                    │
│ src/lib/promptEngine.js       │   CRUD de templates de exportação                │
│   - buildPrompt() aceita param│                                                  │
│     templateStr opcional (VEO3│ PocketBase collections (via migration/seed):     │
│     template vem do PB)       │   ai_prompts (5 registros iniciais)              │
│                               │   ai_providers (provedores configurados)          │
│ src/lib/exportUtils.js        │   ai_reviewer_config (1 registro de config)      │
│   - Adiciona renderTemplate() │   export_templates (templates de exportação)     │
│     (renderiza prompt baseado │                                                  │
│     num template configurado) │                                                  │
│                               │                                                  │
│ src/pages/ProductionQueue.jsx │                                                  │
│   - copyNext5 e exportAll usam│                                                  │
│     template selecionado      │                                                  │
│                               │                                                  │
│ src/pages/GeneratedPrompts.jsx│                                                  │
│   - Exibição de badge de      │                                                  │
│     revisão (reviewer_pass)   │                                                  │
│   - Export usa template       │                                                  │
│                               │                                                  │
│ schema generated_prompts      │                                                  │
│   + reviewer_pass (bool null) │                                                  │
│   + reviewer_score (int null) │                                                  │
│   + reviewer_reason (text)    │                                                  │
├───────────────────────────────┼─────────────────────────────────────────────────┤
│     INALTERADO                │                                                  │
├───────────────────────────────┴─────────────────────────────────────────────────┤
│ src/lib/storage.js        — API pública preservada; novas collections são        │
│                             consumidas com as mesmas 5 funções                   │
│ src/lib/pb.js             — instância PB singleton, sem mudança                 │
│ src/lib/realtime.js       — sem mudança                                         │
│ src/lib/useCollection.js  — sem mudança                                         │
│ src/lib/pbError.js        — sem mudança                                         │
│ requireAuth middleware    — sem mudança                                          │
│ Structured Outputs schema — inalterado para provedores OpenAI compatíveis        │
│ Todas as outras 10 páginas — sem mudança (Personas, Pages, Scenarios, Speeches, │
│                              Outfits, TechnicalSpecs, Slots, Dashboard, Login,  │
│                              ProductionCalendar, BulkGenerator)                 │
│ PocketBase infra / Coolify   — sem mudança de container ou volume                │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## Fluxo de Dados Principal (v4 — geração com prompts + provedor configuráveis)

```
[Alex clica "Gerar falas" no Speeches.jsx]
    ↓
POST /api/generate-speeches
  Authorization: Bearer <pb_token>
  Body: { quantity, existingSpeeches, pegaMode, ... }
    ↓
requireAuth → PB auth-refresh (igual ao v3)
    ↓
getPrompt('speeches')           → PB ai_prompts (cache 60s)
getActiveProvider('speeches')   → PB ai_providers (cache 60s) → process.env[env_key_name]
getReviewerConfig()             → PB ai_reviewer_config (cache 60s)
    ↓
new OpenAI({ apiKey, baseURL }) → chamada LLM gerador com SYSTEM_PROMPT do PB
    ↓
(se reviewer.enabled && 'speeches' in reviewer.generation_types)
  reviewBatch(items, config)    → segunda chamada LLM revisor
    ↓
res.json({ speeches: [...com reviewer fields se revisado...], usage })
    ↓
Client: salva aprovados em generated_prompts via storage.addItem()
```

```
[Alex edita template VEO3 em AIPrompts.jsx]
    ↓
storage.updateItem('ai_prompts', id, { content: novoTemplate })
    ↓
PocketBase persiste
    ↓
promptEngine.buildPrompt() lê o template via useCollection('ai_prompts')
  (ou é passado como prop de PromptGenerator.jsx que já carrega a collection)
    ↓
template string substitui a lógica de montagem hardcoded
```

```
[Alex exporta 5 prompts na ProductionQueue]
    ↓
storage.getCollection('export_templates') → templates disponíveis
  → template is_default=true selecionado automaticamente
    ↓
exportUtils.renderTemplate(prompts, template)
  → monta markdown com as partes configuradas (slot, cena, fala, legenda...)
    ↓
copyToClipboard(markdown) + updateItem status video_ready (igual v3)
```

---

## Secrets / API Keys — Decisão Definitiva

**Regra: API keys nunca entram no PocketBase.**

| Local | O que armazena | Quem lê |
|-------|----------------|---------|
| `api/.env` (Express) | `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `MINIMAX_API_KEY`, etc. | Express, em `process.env` |
| PB `ai_providers.env_key_name` | Nome da variável de ambiente (string sem valor) | Express, para saber qual `process.env` usar |
| PB `ai_providers.base_url`, `.model` | Config do provedor (não-sensível) | Express + UI client |

**Como o client conhece o estado do provedor sem ver a key:**

A UI de `AIProviders.jsx` lê `ai_providers` via `storage.getCollection('ai_providers')` — obtém `name`, `base_url`, `model`, `env_key_name`, `is_active`, `generation_type`. O campo `env_key_name` é o nome da variável, não o valor. O client exibe "OpenRouter — gpt-4o-mini — ativo para speeches" sem nunca ver a key.

**Rotação de key:** Alex edita o `.env` no Coolify (env var na UI do Coolify, sem rebuild de imagem) e reinicia o container do Express. O PB não precisa ser tocado.

**Por que não PB field com View rule bloqueando client:** as API rules do PB operam por collection/operação — não há como retornar um campo para o Express e ocultá-lo do client na mesma query. Seria necessário uma collection "shadow" separada acessível só por service account, adicionando complexidade de credencial de service account no Express — que não existe hoje e exigiria deploy de um segundo usuário admin.

---

## Como o `storage.js` Preserva sua API Pública com as Novas Collections

Não há mudança em `storage.js`. As novas collections (`ai_prompts`, `ai_providers`, `ai_reviewer_config`, `export_templates`) são consumidas pelas novas páginas usando as mesmas 5 funções:

```javascript
// Exemplo de uso em AIPrompts.jsx (sem mudança em storage.js):
const prompts = await getCollection('ai_prompts')
await updateItem('ai_prompts', id, { content: novoConteudo })
```

A única consideração é o `OWNED` set em `storage.js` — as novas collections **não devem ser adicionadas ao OWNED** pois não têm campo `owner` (são configurações globais, não dados por usuário). O comportamento atual de `injectOwner` ignora collections fora do OWNED, que é correto.

Para `ai_reviewer_config` que é um singleton (1 registro), o caller faz `getCollection('ai_reviewer_config')` e pega `[0]` — nenhuma função nova necessária.

---

## Como o Express Seleciona Prompt + Provedor por Request sem Quebrar Structured Outputs

**Fluxo atual (v3):** o `openai` global é uma instância `OpenAI({ apiKey: process.env.OPENAI_API_KEY })` construída no boot. O model é hardcoded como `'gpt-4o-mini'` em cada endpoint.

**V4:** por request, o Express:
1. Chama `getActiveProvider(generationType)` — retorna `{ baseURL, model, apiKey }` do PB + `.env`.
2. Cria `new OpenAI({ apiKey, baseURL })` — o SDK da OpenAI aceita `baseURL` para provedores alternativos.
3. Passa `model` como parâmetro no `chat.completions.create({ model, ... })`.

**Structured Outputs e provedores alternativos:**

O `response_format: { type: 'json_schema', strict: true }` é específico da OpenAI. Para provedores que não suportam (OpenRouter com alguns modelos, Minimax etc.), a call vai retornar erro `400` ou ignorar o campo.

Estratégia de degradação no Express:
```javascript
try {
  // tenta com json_schema strict (OpenAI nativa)
  completion = await client.chat.completions.create({ ..., response_format: { type: 'json_schema', strict: true, ... } })
} catch (err) {
  if (err.status === 400 && err.message.includes('json_schema')) {
    // fallback para json_object (suportado pela maioria dos provedores OpenAI-compat)
    completion = await client.chat.completions.create({ ..., response_format: { type: 'json_object' }, ... })
    // + instruções de formato no system prompt como backup
  } else {
    throw err
  }
}
```

Isso preserva o Structured Outputs para OpenAI e degrada graciosamente para outros. O `requireAuth` e o Bearer token de validação do PB não são afetados — continuam iguais.

---

## Build Order — Dependências Obrigatórias

```
Phase A: Schema + seed (PB migrations)
  ↓ (bloqueia tudo — as features leem collections que precisam existir)
Phase B: Gestão de Prompts
  ↓ (bloqueia Phase D — o revisor precisa de um provedor configurável para funcionar)
Phase C: Gestão de Provedores/Modelos
  ↓ (bloqueia Phase D)
Phase D: IA Revisora (depende de B para prompts do revisor + C para o provedor do revisor)
Phase E: Templates de Exportação (independente de B/C/D — pode ser paralela a C)
```

**Sequência recomendada:**

| Ordem | Feature | Dependência | Risco |
|-------|---------|-------------|-------|
| 1 | Schema PB (4 novas collections) + migrations + seed com valores padrão | Nenhuma | Baixo — migrations aditivas, não quebram collections existentes |
| 2 | Gestão de Prompts (Express cache + AIPrompts.jsx) | Schema | Médio — Express passa a depender de PB para operar; o fallback FALLBACK_PROMPTS garante que o Express funciona mesmo sem PB |
| 3 | Gestão de Provedores (Express getActiveProvider + AIProviders.jsx) | Schema | Médio — validar Structured Outputs com cada provedor antes de marcar como ativo |
| 4 | IA Revisora (reviewBatch + AIReviewer.jsx + campos em generated_prompts) | 2 e 3 | Alto — segunda chamada LLM aumenta latência e custo por request; testar com revisor desligado primeiro |
| 5 | Templates de Exportação (renderTemplate + ExportTemplates.jsx) | Schema | Baixo — puramente client-side + exportUtils, zero toque no Express |

**O que pode ser paralelo:**
- Phase 3 (Provedores) e Phase 5 (Templates) não têm dependência entre si — podem ir em paralelo se houver capacidade.
- A UI das 4 páginas novas pode ser scaffoldada em paralelo com os backends correspondentes.

**O que NÃO pode ser paralelo:**
- Phase 4 (Revisor) exige Phase 2 (prompts do revisor no PB) e Phase 3 (provedor do revisor).
- Phase 2 (Gestão de Prompts no Express) exige Phase 1 (schema da collection `ai_prompts` populada com valores padrão) — sem os registros, o fallback entra mas a feature não funciona.

---

## Pitfalls de Integração

**Cache de prompts no Express vs restart do container:**

O cache em memória (Map com TTL 60s) é zerado a cada restart do container. Isso é aceitável — na inicialização, o Express faz o primeiro fetch ao PB e popula o cache. Se o PB estiver down no boot, o Express usa `FALLBACK_PROMPTS` (as constantes hardcoded atuais). O operador não percebe degradação.

**Structured Outputs com provedores alternativos:**

OpenRouter expõe `response_format: json_schema` para alguns modelos (Claude, GPT-4o via proxy) mas não para todos. Minimax tem seu próprio schema de response_format. Testar cada provedor antes de ativar em produção é obrigatório. A degradação para `json_object` + instrução no prompt é o fallback seguro.

**`buildPrompt` e o template VEO3:**

A função `buildPrompt` em `promptEngine.js` hoje tem a lógica de montagem hardcoded (sections array, condicional de leanMode, blocos de companionBlock etc.). Torná-la "template-driven" é uma refatoração não trivial — o template string precisaria de placeholders (ex: `{{persona}}`, `{{cenario}}`, `{{fala}}`) que o render engine substitui. Isso quebra a lógica condicional atual (speakerIsCompanion, leanMode, handle do Flow Character). 

**Recomendação de escopo:** para v4, o "template VEO3" editável deve ser o bloco de instruções **além** da estrutura fixa (ex: instruções de estilo, regras de filmagem, negative_rules extras), não o template de montagem completo. A estrutura `# Prompt Veo3 — persona | scenario \n **persona:** ... \n **cenario:** ...` permanece hardcoded. O campo editável substitui apenas as seções configuráveis (equivalente ao `FALLBACK_PROMPTS` do Express).

**API rules para `ai_prompts` e `ai_providers`:**

- `ai_prompts`: List/View = `@request.auth.id != ''` (qualquer usuário logado lê), Update/Create/Delete = `@request.auth.role = 'admin'`.
- `ai_providers`: idem (sem keys, então leitura segura para funcionários).
- `ai_reviewer_config`: idem.
- `export_templates`: idem.

Essas regras se encaixam no padrão admin-write / auth-read já usado para `scenarios` e `outfits`.

**Express lendo PB sem autenticação de service account:**

As collections `ai_prompts`, `ai_providers`, `ai_reviewer_config` precisam ter List rule que permita leitura sem token de usuário (o Express não tem um Bearer de usuário ao buscar config). Duas opções:
1. Tornar `@request.auth.id != ''` — mas o Express chamaria o PB sem Authorization header e receberia 403.
2. Tornar a rule `''` (pública) — sem risco, pois não há dados sensíveis nessas collections.

**Recomendação: List/View rule = `''` (pública) para as 4 novas collections de configuração.** São textos de instrução e metadados de provedor — não confidenciais. Apenas Create/Update/Delete requerem admin.

**Latência adicional por request:**

Com cache de 60s, o overhead em um request "quente" é zero (Map lookup local). Em um request "frio" (primeira chamada ou após TTL), o Express faz 1-3 fetches ao PB antes de chamar o LLM. O PB está no mesmo host (druska), então a latência é <5ms por fetch. Não é perceptível.

**Schema change em `generated_prompts`:**

Os 3 novos campos do revisor (`reviewer_pass`, `reviewer_score`, `reviewer_reason`) são opcionais (null por padrão). Registros existentes não são afetados. A migration é aditiva. A ProductionQueue e GeneratedPrompts.jsx precisam de guards `?.reviewer_pass` antes de renderizar badges.

---

## Sources

- Leitura direta: `/home/alex/projects/prompt-factory/api/server.js` (539 linhas, v3.0 prod — 4 constantes, 1 instância OpenAI global, requireAuth, Structured Outputs)
- Leitura direta: `/home/alex/projects/prompt-factory/src/lib/storage.js` (91 linhas, v3.0 — API pública, OWNED set, requestKey: null pattern)
- Leitura direta: `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` (716 linhas, v3.0 — buildPrompt, generateSlotPrompt, captionTemplates)
- Leitura direta: `/home/alex/projects/prompt-factory/src/lib/exportUtils.js` (31 linhas, v3.0 — copyToClipboard, exportAsMarkdown, exportAllAsMarkdown)
- Contexto de projeto: `.planning/PROJECT.md` — v4.0 requirements, histórico de decisões, constraints
- ARCHITECTURE.md v3: `.planning/research/ARCHITECTURE.md` — pesquisa arquitetural v3 (análise do Express stateless, padrão de options passados por body)
- Confiança: HIGH — baseado em código real e histórico de decisões documentado

---
*Architecture research para: prompt-factory v4.0 — Gestão de Inteligência Artificial*
*Researched: 2026-06-12*
