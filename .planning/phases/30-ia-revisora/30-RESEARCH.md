# Phase 30: IA Revisora — Research

**Researched:** 2026-06-13
**Domain:** Express endpoint + PocketBase write-from-server / Spanish text matching / LLM-as-judge structured output
**Confidence:** HIGH — baseado em leitura direta de server.js (806 linhas v4), BulkGenerator.jsx, PromptGenerator.jsx, storage.js, migration 1700000015, AIProviders.jsx, ProductionQueue.jsx, GeneratedPrompts.jsx + migration live no container PB

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Revisão em duas camadas: (a) palavras proibidas = determinístico, roda automático inline no save (grátis, sem LLM). (b) revisão LLM (nota/repetição/coerência) = roda só via botão manual "Revisar pendentes".
- **D-02:** Isso suaviza SC4 do ROADMAP (disparo automático). "Assíncrono/não-bloqueante" = saves normais; review LLM é passo manual.
- **D-03:** Botão "Revisar pendentes" processa itens com `reviewer_pass = null`. Botão global na página do Revisor IA como home principal; contextual na Queue/GeneratedPrompts é opcional.
- **D-04:** Flag aprovar/rejeitar = threshold sobre a nota: `reviewer_pass = (reviewer_score >= score_threshold)`.
- **D-05:** `score_threshold` configurável na página do Revisor → campo aditivo novo em `ai_reviewer_config`. Default 7.
- **D-06:** Palavra proibida = reprovação terminal: `reviewer_pass=false`, `reviewer_reason="palavra proibida: <termo>"`, item não vai pro LLM.
- **D-07:** Badge UX: rejeitado = badge vermelho com nota + justificativa; pendente = indicador sutil "não revisado"; aprovado = nada (ou check discreto).
- **D-08:** Match determinístico: word-boundary + case-insensitive + accent-insensitive (espanhol).
- **D-09:** Lista única `ai_reviewer_config.forbidden_words` para falas e captions.
- **D-10:** Uma única chamada LLM estruturada por item → retorna `{score, reason}` cobrindo repetição (REVIEW-04) e coerência (REVIEW-05) juntas. `temperature: 0`.
- **D-11:** Repetição (REVIEW-04): compara com falas da mesma página/feed, últimos `max_repetition_days` (=7, default fase 26).
- **D-12:** Coerência (REVIEW-05): revisor recebe arquétipo/persona + slot/intensidade esperada como contexto.

### Claude's Discretion

- Local exato do botão "Revisar pendentes" (global vs contextual).
- Onde a checagem determinística roda (client no save lendo `forbidden_words` do PB, vs Express).
- Alvo da review: campo dos `reviewer_*` em `generated_prompts` — confirmar o que é revisado (fala embutida no final_prompt ou texto raw da speech).
- Contrato estruturado exato do retorno do revisor (json_object vs json_schema — depende do provider).
- Formato/tom da justificativa (`reviewer_reason`).

### Deferred Ideas (OUT OF SCOPE)

- Override manual de rejeição do revisor → v4.1.
- Disparo automático em background ao salvar → rejeitado para v4.0 (D-01).
- Revisão de scenarios/outfits → fora de escopo permanente.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REVIEW-01 | Toggle global liga/desliga revisão IA | Seção "Schema Additions" — campo `enabled` já no schema fase 26; lido via cache Express |
| REVIEW-02 | Revisão produz nota (0–10) + flag + justificativa | Seção "LLM Call Pattern" — structured output `{score, reason}` + D-04 para flag |
| REVIEW-03 | Checagem de palavras proibidas via lista configurável, match determinístico | Seção "Forbidden-Word Match" — NFD normalize + \b regex |
| REVIEW-04 | Checagem semântica de repetição de fala | Seção "Reviewer Prompt Shape" — falas recentes mesma página, `max_repetition_days` |
| REVIEW-05 | Checagem de coerência de contexto | Seção "Reviewer Prompt Shape" — arquétipo/slot/intensidade no context block |
| REVIEW-06 | Modelo dedicado configurável via slot `review` | Seção "Provider Routing Reuse" — `getActiveProvider('review')` já existe em server.js |
| REVIEW-07 | Revisão nunca bloqueia o salvamento | Seção "Data Flow — Two-Layer Model" — D-01 garante: camada LLM é passo manual separado |
</phase_requirements>

---

## Summary

A Phase 30 adiciona a IA Revisora ao `prompt-factory`: um segundo agente LLM que processa `generated_prompts` pendentes via botão manual, combinando checagem determinística de palavras proibidas (grátis, roda no save no client) com uma chamada LLM estruturada única por item (cobertura de repetição + coerência). O toggle global, threshold, lista de palavras proibidas e provider dedicado ficam configuráveis via página `AIReviewer.jsx` nova.

**Unidade de revisão:** um `generated_prompts` contém `speech_id` (FK para `speeches`), `caption` (texto inline), `final_prompt` (markdown montado) e campos `reviewer_*`. A revisão LLM opera sobre o `speech_text` da speech referenciada + o `caption` inline do registro — não sobre `final_prompt` (que é markdown de composição para o Veo3). O Express precisa buscar o `speech_text` real via join/expand no PB para montar o contexto do revisor.

**O Express não escrevia no PB até esta fase.** Toda persistência até agora é feita pelo client via `storage.js` / PB SDK. A fase 30 introduz a primeira escrita Express→PB: o endpoint `POST /api/review-pending` busca registros `generated_prompts` com `reviewer_pass=null` (via fetch com token admin), executa a revisão e faz PATCH de volta os campos `reviewer_pass/score/reason`. Isso requer um token de admin PocketBase disponível no Express via variável de ambiente.

**Primary recommendation:** a camada determinística de palavras proibidas roda no client (ao salvar em BulkGenerator/PromptGenerator), lendo `forbidden_words` via `useCollection('ai_reviewer_config')`. A camada LLM roda 100% no Express via endpoint manual `POST /api/review-pending`, reusando `getActiveProvider('review')` com `temperature: 0` e structured output `{score, reason}`. O Express autentica no PB com `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` (vars de ambiente já no Coolify) para buscar e escrever registros.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Checagem de palavras proibidas | Browser / Client | — | Single-user trust model; `forbidden_words` é dado não-sensível; zero latência; não requer API key |
| Revisão LLM (nota/repetição/coerência) | API / Backend (Express) | — | API keys de LLM nunca no client (MODEL-03); repetição requer busca de falas recentes com filtro de owner scoped |
| Persistência `reviewer_*` em generated_prompts | API / Backend (Express) | — | O Express escreve os resultados diretamente no PB com token admin (novo nesta fase) |
| Config do revisor (toggle, threshold, forbidden_words) | Browser / Client | — | `ai_reviewer_config` é public-read; client lê e renderiza a página AIReviewer.jsx |
| Badge de revisão na Queue/GeneratedPrompts | Browser / Client | — | Campos `reviewer_pass/score/reason` já estão no registro retornado pelo PB SDK |
| Seed do singleton `ai_reviewer_config` | Database / Storage (migration) | — | Migration aditiva JSVM em `pb_migrations/` — padrão fase 26 |

---

## Standard Stack

Esta fase não instala pacotes novos no frontend nem no backend. O stack existente cobre tudo:

### Core (já instalado)
| Library | Version | Purpose | How Used in Phase 30 |
|---------|---------|---------|----------------------|
| `openai` (npm) | já em uso | SDK OpenAI-compat no Express | `getActiveProvider('review')` + `chat.completions.create` com `temperature: 0` |
| `pocketbase` (npm) | 0.27.0 | PB SDK no client | `useCollection('ai_reviewer_config')` na AIReviewer.jsx |
| `express` | já em uso | HTTP server | Novo endpoint `POST /api/review-pending` |

### Sem novas instalações

A fase 30 reusa o stack existente integralmente. Nenhum `npm install` necessário.

### Alternativas Consideradas

| Em vez de | Poderia usar | Tradeoff |
|-----------|-------------|---------|
| Fetch nativo no Express para escrever no PB | PB JS SDK no servidor | SDK adicionaria uma dependência ao bundle do Express container; fetch simples é suficiente para as 2-3 operações necessárias |
| Client-side forbidden-word check | Express-side check | Express-side exige round-trip extra no save (viola REVIEW-07 intent); client-side é instantâneo e suficiente dado o trust model single-user |

---

## Package Legitimacy Audit

> Nenhum pacote novo instalado nesta fase. Seção não aplicável.

---

## Architecture Patterns

### System Architecture Diagram (Phase 30 additions)

```
                          CLIENT SIDE
                    ─────────────────────
  Save (BulkGen / PromptGen)
          │
          ├─ checkForbiddenWords(text, forbidden_words) ── local JS ──► se match:
          │     addItem('generated_prompts', {..., reviewer_pass: false,
          │                                       reviewer_reason: "palavra proibida: X"})
          │
          └─ (sem match): addItem('generated_prompts', {...}) ── reviewer_pass = null


  AIReviewer.jsx
       │
       ├─ useCollection('ai_reviewer_config') ── PB SDK ──► config (toggle, threshold, forbidden_words)
       │
       └─ Botão "Revisar pendentes" ──► POST /api/review-pending  ──────────────────►
                                                                                      │
                          SERVER SIDE                                                 │
                    ─────────────────────────────────────────────                     │
                                                                                      ▼
                              Express POST /api/review-pending (requireAuth)
                                           │
                                           ├─ getReviewerConfig() ── fetch PB ai_reviewer_config (cache 60s)
                                           │     enabled? generation_types? score_threshold? forbidden_words?
                                           │
                                           ├─ PB admin auth ── fetch PB /api/collections/users/auth-refresh
                                           │     (usa PB_ADMIN_EMAIL + PB_ADMIN_PASSWORD env vars)
                                           │
                                           ├─ fetch generated_prompts WHERE reviewer_pass=null (owner-scoped)
                                           │     ?expand=speech_id  → traz speech_text inline
                                           │
                                           └─ para cada item:
                                                 ├─ forbidden_words double-check (determinístico) → se match:
                                                 │     PATCH reviewer_pass=false, reason="palavra proibida: X"
                                                 │
                                                 └─ getActiveProvider('review') → LLM call (temperature: 0)
                                                       input: speech_text + caption + archetype + slot + recent_speeches
                                                       output: { score, reason }
                                                       PATCH reviewer_pass=(score >= threshold), reviewer_score, reviewer_reason
                                                       │
                                                       res.json({ reviewed: N, approved: M, rejected: K, estimated_cost })
```

### Recommended Project Structure (additions only)

```
prompt-factory/
├── api/
│   └── server.js          # +getReviewerConfig(), +reviewItem(), +POST /api/review-pending
├── src/
│   └── pages/
│       └── AIReviewer.jsx # NOVO — toggle, forbidden_words, score_threshold, provider
├── pb_migrations/
│   └── 1700000016_reviewer_seed.js  # NOVO — seed ai_reviewer_config + score_threshold field
```

### Pattern 1: Express Escrevendo no PB (NOVO nesta fase)

O Express até a fase 29 usa o PB apenas para leitura de config (fetch GET) e para validar JWT do usuário (requireAuth). A fase 30 introduz a primeira escrita Express→PB.

**Estratégia recomendada:** autenticação com email/password de admin (token de sessão) em vez de API key fixa. O PB permite autenticação de usuário do `_superusers` (admin collection) via POST `/api/collections/_superusers/auth-with-password`. O token retornado tem validade longa e pode ser cacheado em memória no Express.

```javascript
// [ASSUMED — baseado no padrão PB 0.38.x; verificar em docs]
// Cache do token admin para escrita no PB (phase 30 — reviewer write-back)
let _pbAdminToken = null
let _pbAdminTokenTs = 0
const PB_ADMIN_TOKEN_TTL = 30 * 60 * 1000 // 30 min

async function getPbAdminToken() {
  if (_pbAdminToken && Date.now() - _pbAdminTokenTs < PB_ADMIN_TOKEN_TTL) {
    return _pbAdminToken
  }
  const r = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'prompt-factory-api/1.0' },
    body: JSON.stringify({
      identity: process.env.PB_ADMIN_EMAIL,
      password: process.env.PB_ADMIN_PASSWORD,
    }),
  })
  if (!r.ok) throw new Error(`PB admin auth failed: ${r.status}`)
  const data = await r.json()
  _pbAdminToken = data.token
  _pbAdminTokenTs = Date.now()
  return _pbAdminToken
}
```

**Alternativa mais simples:** usar a `users` collection com `role=admin` (não `_superusers`) — mesmo endpoint `/api/collections/users/auth-with-password`. Evita usar superuser para operações que as API rules já cobrem. Preferível porque o superuser bypass todas as API rules; um `users` admin exercita as mesmas regras que a UI usa.

```javascript
// Recomendado: usar users admin, não _superusers
const r = await fetch(`${PB_URL}/api/collections/users/auth-with-password`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'User-Agent': 'prompt-factory-api/1.0' },
  body: JSON.stringify({
    identity: process.env.PB_REVIEWER_EMAIL,    // e.g. alex@institutosintonia.com.br (role=admin)
    password: process.env.PB_REVIEWER_PASSWORD,
  }),
})
```

**Usar `generated_prompts` update rule:** a update rule atual do `generated_prompts` exige `@request.auth.id = owner` (padrão de collections OWNED). O Express com token de usuário admin precisa que esse usuário seja o owner dos registros. Alternativa: a update rule pode aceitar `@request.auth.role = 'admin' || @request.auth.id = owner`. Verificar a rule atual antes de planejar. [ASSUMED — update rule exata não lida diretamente nesta pesquisa]

### Pattern 2: Fetch com expand do speech_text

O `generated_prompts` armazena `speech_id` (FK para `speeches`), não o texto da fala inline. Para o revisor LLM ter o texto bruto, o Express precisa do `expand`.

```javascript
// Buscar generated_prompts pendentes com speech text expandido
const filter = encodeURIComponent(
  `reviewer_pass = null && owner = "${ownerUserId}" && generation_types_filter`
)
const url = `${PB_URL}/api/collections/generated_prompts/records?filter=${filter}&expand=speech_id&perPage=50`
const r = await fetch(url, {
  headers: { 'Authorization': `Bearer ${adminToken}`, 'User-Agent': 'prompt-factory-api/1.0' },
})
// record.expand?.speech_id?.speech_text → texto da fala
```

**Caveat:** `reviewer_pass` é `BoolField(required:false)`. No SQLite do PB, BoolField não revisado é armazenado como `false` (Go zero value), não `null`. Isso é o gotcha documentado na migration (30-CONTEXT D-12 da fase 26, nota "reviewer_pass false = not-reviewed OR rejected; use reviewer_score IS NULL"). O filtro correto para "não revisados" é: `reviewer_score = null` (não `reviewer_pass = null`).

```javascript
// CORRETO — usa reviewer_score ausente para identificar não-revisados
const filter = encodeURIComponent(`reviewer_score = null`)
// ERRADO — reviewer_pass=null nunca acontece no SQLite/Go (BoolField zero value = false)
// const filter = encodeURIComponent(`reviewer_pass = null`)
```

**[VERIFIED: leitura direta da migration 1700000015 + comentário explícito no código]**

### Pattern 3: Forbidden-Word Match (D-08)

Match determinístico, accent-insensitive, word-boundary para texto em espanhol.

```javascript
// Normaliza NFD e strip diacríticos — roda no client (browser) e no Express
function stripDiacritics(str) {
  // Usa a mesma abordagem já em uso em normalizeEmotion() no server.js
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function checkForbiddenWords(text, forbiddenWords) {
  if (!text || !forbiddenWords?.length) return null
  const normalizedText = stripDiacritics(text.toLowerCase())
  for (const word of forbiddenWords) {
    if (!word?.trim()) continue
    const normalizedWord = stripDiacritics(word.trim().toLowerCase())
    // \b funciona para ASCII; para boundary após diacrítico normalizado, é seguro
    // após NFD+strip (o output é sempre ASCII ou letra base sem acento)
    const regex = new RegExp(`\\b${normalizedWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    if (regex.test(normalizedText)) return word.trim()
  }
  return null
}

// Uso no save (BulkGenerator / PromptGenerator):
// const hit = checkForbiddenWords(speech.speech_text + ' ' + caption, reviewerConfig.forbidden_words)
// if (hit) promptData = { ...promptData, reviewer_pass: false, reviewer_reason: `palavra proibida: ${hit}` }
```

**Nota:** server.js já usa `\p{Diacritic}` com flag `/u` em `normalizeEmotion()` (linha ~208) — o mesmo pattern é reutilizado aqui. [VERIFIED: leitura direta de server.js linha 208]

**Onde roda:** client-side, no save. Justificativa:
1. REVIEW-07: não pode bloquear o save com round-trip ao Express.
2. `forbidden_words` é dado público (public-read collection), sem risco de exposição.
3. `useCollection('ai_reviewer_config')` já estará carregado na AIReviewer.jsx; BulkGenerator/PromptGenerator podem consumir via hook.
4. Express faz double-check antes do LLM (defesa em profundidade, custo zero).

### Pattern 4: LLM Call com structured output (D-10)

Reusa o padrão de `supportsStructuredOutput` já em todos os endpoints de geração.

```javascript
async function reviewItem(item, config, provider, recentSpeeches) {
  const client = getProviderClient(provider)

  // Contexto: texto a revisar
  const speechText = item.expand?.speech_id?.speech_text ?? ''
  const captionText = item.caption ?? ''
  const archetype = item.expand?.persona_id?.archetype ?? ''
  const slotIntensity = item.expand?.speech_id?.intensity_level ?? ''
  const recentList = recentSpeeches.slice(0, 20).map(s => `- "${s}"`).join('\n')

  const systemPrompt = `Eres un revisor de calidad de contenido para Reels de Instagram en español.
Evalúa el contenido según estos criterios:

COHERENCIA DE CONTEXTO (0-4 puntos):
- El texto condice con el arquetipo/perfil del personaje (${archetype})
- El tono y la intensidad (nivel ${slotIntensity}) son apropiados para el slot
- El contenido es genuino, no forzado

ORIGINALIDAD / NO REPETICIÓN (0-3 puntos):
- La frase NO es paráfrasis/sinónimo de las falas recientes (lista abajo)
- El ángulo emocional es distinto de los usados recientemente

CALIDAD LINGÜÍSTICA (0-3 puntos):
- Español correcto y natural
- Impacto emocional claro en las primeras palabras
- Longitud apropiada (máximo ~25 palabras para fala, ~2 líneas para caption)

FALAS RECIENTES (para checagem de repetición):
${recentList || '(sin falas recientes)'}

Responde SOLO con JSON: {"score": <número 0-10>, "reason": "<justificativa curta en português, máx 120 chars>"}`

  const userPrompt = `FALA: "${speechText}"
CAPTION: "${captionText}"`

  const responseFormat = provider.supportsStructuredOutput
    ? {
        type: 'json_schema',
        json_schema: {
          name: 'review_result',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              score: { type: 'integer', minimum: 0, maximum: 10 },
              reason: { type: 'string' },
            },
            required: ['score', 'reason'],
            additionalProperties: false,
          },
        },
      }
    : { type: 'json_object' }

  const completion = await client.chat.completions.create({
    model: provider.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0,           // D-10: máximo determinismo
    max_tokens: 200,          // score + reason curta
    response_format: responseFormat,
  })

  const choice = completion.choices[0]
  if (choice.message.refusal) throw new Error('reviewer refused')

  const raw = JSON.parse(choice.message.content)
  const score = typeof raw.score === 'number' ? Math.min(10, Math.max(0, Math.round(raw.score))) : null
  const reason = typeof raw.reason === 'string' ? raw.reason.slice(0, 120) : ''
  return { score, reason, usage: completion.usage }
}
```

### Pattern 5: Schema Migration Aditiva (fase 30)

A fase 26 criou `ai_reviewer_config` sem o campo `score_threshold` (D-05 da fase 30). Uma nova migration aditiva o adiciona + semeia o singleton.

```javascript
// pb_migrations/1700000016_reviewer_seed.js

migrate((app) => {
  // 1. Adicionar score_threshold à ai_reviewer_config (aditivo, idempotente)
  const col = app.findCollectionByNameOrId("ai_reviewer_config")
  if (!col.fields.getByName("score_threshold")) {
    col.fields.add(new NumberField({
      name: "score_threshold",
      required: false,
      min: 0,
      max: 10,
    }))
    app.save(col)
  }

  // 2. Seed do singleton (upsert — se já existe, atualiza)
  let rec
  try {
    rec = app.findFirstRecordByFilter("ai_reviewer_config", "id != ''", {})
  } catch (_) {
    rec = new Record(app.findCollectionByNameOrId("ai_reviewer_config"))
  }
  rec.set("enabled", false)           // off por padrão até Alex calibrar
  rec.set("generation_types", ["speeches", "captions"])
  rec.set("forbidden_words", [])
  rec.set("max_repetition_days", 7)
  rec.set("score_threshold", 7)
  // provider_id: null — Alex configura via AIReviewer.jsx após fase
  app.save(rec)
}, (app) => {
  // down: remove score_threshold
  try {
    const col = app.findCollectionByNameOrId("ai_reviewer_config")
    if (col.fields.getByName("score_threshold")) col.fields.removeByName("score_threshold")
    app.save(col)
  } catch (_) {}
})
```

**Número da migration:** usar `1700000016` (sequência após a fase 26 `1700000015`).

### Anti-Patterns a Evitar

- **reviewer_pass IS NULL como filtro:** PB BoolField required:false armazena `false` (não NULL) para registros existentes — o filtro correto para "não revisados" é `reviewer_score = null`.
- **Express escrever no PB como superuser para todas as operações:** usar `users` admin (não `_superusers`) — exercita as mesmas API rules da UI.
- **Chamar o revisor para itens já com `reviewer_pass != null` (false OU true):** o filtro do endpoint deve excluir esses.
- **LLM para forbidden-word check:** não-determinístico, pago, lento — usar regex sempre (D-08).
- **Bloquear o save esperando a revisão LLM:** REVIEW-07 exige que o save seja separado (D-01).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Accent-insensitive match em espanhol | String processing custom | `str.normalize('NFD').replace(/\p{Diacritic}/gu, '')` + `\b` regex | Mesmo pattern já em `normalizeEmotion()` no server.js — testado em prod |
| Auth Express→PB | Cliente PB no Express | fetch direto com email/password → token cacheado | PB JS SDK não está no bundle Express; fetch simples é suficiente para 2 endpoints |
| Cache de config do revisor | Qualquer state management externo | Map em memória com TTL 60s (mesmo padrão dos providers) | Já estabelecido em `_providerCache` + `promptCacheData` no server.js |
| Structured output fallback | Validação custom por provider | `supportsStructuredOutput` + degradação `json_object` já implementado | Fase 28 resolveu isso; reusar exato padrão |

---

## Runtime State Inventory

> Fase greenfield de feature — não é rename/refactor. Seção reduzida.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `ai_reviewer_config` — 0 registros (schema existe, sem seed) | Migration 1700000016 semeia singleton |
| Stored data | `generated_prompts` — registros existentes têm `reviewer_score = null` (BoolField false, NumberField null) | Nenhum — campos são nullable, registros existentes ficam como "não revisados" |
| Live service config | Express em produção sem `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD` env vars | Adicionar via Coolify UI antes de deploy |
| OS-registered state | Nenhum | — |
| Secrets/env vars | `PB_REVIEWER_EMAIL` + `PB_REVIEWER_PASSWORD` — novas vars necessárias no Express env | Adicionar no Coolify |
| Build artifacts | Nenhum | — |

---

## Key Research Findings (as respostas às 8 perguntas)

### Q1: Como `getActiveProvider('review')` funciona e como os endpoints de geração chamam o LLM

**[VERIFIED: leitura direta de server.js]**

`getActiveProvider(type)` (linhas 61-103 de server.js) já aceita `'review'` — está na `VALID_GENERATION_TYPES` allow-list (linha 47). A função:
1. Valida o tipo contra a allow-list (proteção contra injeção no filtro PB).
2. Checa o Map `_providerCache` com TTL de 60s.
3. Faz fetch GET ao PB: `ai_providers?filter=(is_active=true&&(generation_type='review'||generation_type='all'))&perPage=1`.
4. Lê `record.env_key_name` → `process.env[env_key_name]`.
5. Retorna `{ baseURL, apiKey, model, supportsStructuredOutput }`.
6. `supportsStructuredOutput` = `base_url.includes('api.openai.com') || base_url.includes('azure.com')`.
7. Fallback: `OPENAI_FALLBACK` (gpt-4o-mini com OpenAI padrão) se não houver provider ativo ou env var não setada.

Os endpoints de geração (speeches/captions/scenarios/outfits) seguem exatamente o mesmo padrão:
- Chamam `getActiveProvider(type)` + `getProviderClient(provider)`.
- Se `supportsStructuredOutput=true`: usa `response_format: { type: 'json_schema', strict: true, schema: {...} }`.
- Se false: usa `response_format: { type: 'json_object' }` + instrução de formato no user prompt.
- Parse: `JSON.parse(choice.message.content)`.
- Validação pós-parse: `validateAndFilter*()` para json_object; apenas normalização de acento para json_schema.
- `temperature`: 0.95 para speeches, 0.9 para captions/scenarios/outfits.

**Para o revisor:** usar exato mesmo padrão com `temperature: 0` (D-10) e schema `{ score: integer, reason: string }`.

### Q2: Onde o revisor roda + fluxo do botão "Revisar pendentes"

**[VERIFIED: leitura direta de server.js + storage.js + BulkGenerator.jsx + PromptGenerator.jsx]**

O Express **não escreve no PB em nenhum endpoint atual** (além de validar JWT no requireAuth). Toda persistência é do client via `storage.js → pb.collection(name).create/update()`.

A fase 30 introduz a primeira escrita Express→PB via endpoint `POST /api/review-pending`:

1. `requireAuth` valida o JWT do usuário logado (padrão existente).
2. Express faz login com credenciais admin (`PB_REVIEWER_EMAIL` / `PB_REVIEWER_PASSWORD`) → obtém token admin cacheado.
3. Busca `generated_prompts` com `reviewer_score = null` + `expand=speech_id,persona_id` (para ter `speech_text` e `archetype`).
4. Filtra apenas tipos habilitados em `ai_reviewer_config.generation_types`.
5. Para cada item: forbidden-word double-check → se hit: PATCH imediato; se não: `reviewItem()` com LLM → PATCH.
6. Retorna `{ reviewed, approved, rejected, estimated_cost }` ao client.

O client mostra toast com o resultado. `refetch()` atualiza os badges.

**REVIEW-07 satisfeito trivialmente:** o save do item (no BulkGenerator/PromptGenerator) é completamente separado do endpoint de revisão. O usuário salva normalmente; o botão de revisão é acionado depois, manualmente.

### Q3: Alvo da review — o que é revisado

**[VERIFIED: leitura direta de PromptGenerator.jsx + BulkGenerator.jsx]**

`generated_prompts` tem os seguintes campos salvos pelo client:
- `speech_id` (FK para `speeches` collection — onde vive `speech_text`, `emotion_category`, `intensity_level`)
- `caption` (texto inline do caption gerado pelo `/api/generate-captions`)
- `final_prompt` (markdown montado pelo `buildPrompt()` — para o Veo3, inclui persona/scenario/wardrobe/technical specs)
- `persona_id`, `scenario_id`, `outfit_id`, `technical_id` (FKs)

**O revisor não deve usar `final_prompt`** — é markdown de composição longo para o agente Veo3, não o texto que aparece no Reel. O revisor deve operar sobre:
- `speech_text` (via expand de `speech_id`) — a fala de até 25 palavras em espanhol
- `caption` (inline) — hook + cta + hashtags em espanhol

A checagem de palavras proibidas roda contra a concatenação de `speech_text + ' ' + caption`. A revisão LLM recebe ambos separados para avaliar coerência e repetição.

**Para repetição (D-11):** buscar falas recentes da mesma `persona_id` nos últimos `max_repetition_days`. O filtro PB: `persona_id = ${item.persona_id} && created >= ${cutoffDate}`. O join via expand de `speech_id` retorna `speech_text` de cada registro.

### Q4: Forbidden-word match — implementação concreta

**[VERIFIED: padrão normalizeEmotion() em server.js linha 208 + D-08]**

```javascript
function stripDiacritics(str) {
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function checkForbiddenWords(text, forbiddenWords) {
  if (!text || !Array.isArray(forbiddenWords) || !forbiddenWords.length) return null
  const normalizedText = stripDiacritics(text.toLowerCase())
  for (const word of forbiddenWords) {
    if (!word?.trim()) continue
    const escaped = stripDiacritics(word.trim().toLowerCase())
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')  // escape regex special chars
    const regex = new RegExp(`\\b${escaped}\\b`, 'i')
    if (regex.test(normalizedText)) return word.trim()
  }
  return null
}
```

**Onde roda:** client-side (BulkGenerator + PromptGenerator) ao salvar. Lê `reviewerConfig.forbidden_words` de `useCollection('ai_reviewer_config')[0]`.

**Double-check no Express:** o endpoint `POST /api/review-pending` faz o mesmo check antes de chamar o LLM — economiza a chamada paga se algum item passou pelo save sem o check client (e.g., salvo antes de a feature existir).

**Limitação conhecida:** `\b` funciona para ASCII e letras latinas base. Após `stripDiacritics()`, "puta" e "púta" ambos normalizam para "puta" → `\b` funciona. Palavras compostas ou com hifens podem precisar de ajuste manual (Alex adiciona variantes na lista conforme necessário — D-08).

### Q5: Prompt shape e structured output schema (D-10/D-12)

O prompt do revisor recebe:
- Rubrica de pontuação explícita (0-4 coerência + 0-3 originalidade + 0-3 qualidade = 0-10)
- Arquétipo/persona como contexto de coerência (D-12)
- Intensidade esperada do slot como contexto
- Lista de falas recentes da mesma página/persona (D-11, últimos `max_repetition_days`)
- `speech_text` e `caption` como objetos de revisão

Output schema: `{ score: integer(0-10), reason: string }` — reason em português, máximo ~120 chars para caber em badge hover.

**Degradação json_object:** se o provider do revisor não suporta `json_schema`, usar `json_object` + instrução de formato no system prompt (igual a todos os outros endpoints). Validar `typeof raw.score === 'number'` após parse.

### Q6: Migrations PB — padrão da fase 26

**[VERIFIED: leitura direta da migration 1700000015 no container PB]**

O padrão está estabelecido:
- Arquivo em `/app/pb_migrations/` no container (montado via Coolify volume mount — já configurado na fase 26).
- Identificador: timestamp Unix como prefixo (ex: `1700000016`).
- API JSVM: `new Collection({...})`, `app.save()`, `app.findCollectionByNameOrId()`, `app.findFirstRecordByFilter()`.
- Campos via `col.fields.add(new NumberField({...}))` em collections existentes.
- Idempotente: `try { app.findCollectionByNameOrId() } catch(_) { criar }`.
- Deploy: `docker cp pb_migrations/1700000016_*.js druska:<container>:/app/pb_migrations/` + `docker restart`.

A fase 30 precisa de:
1. `score_threshold` (NumberField, required:false, min:0, max:10) na collection `ai_reviewer_config` (já existe).
2. Seed do singleton `ai_reviewer_config` (1 registro: enabled=false, generation_types=["speeches","captions"], forbidden_words=[], max_repetition_days=7, score_threshold=7).

### Q7: UI — página AIReviewer + badges

**[VERIFIED: leitura direta de AIProviders.jsx + GeneratedPrompts.jsx + STATUS_COLORS/LABELS]**

**`AIReviewer.jsx` (NOVO):** seguir o padrão de `AIProviders.jsx` (useCollection + form inline). Campos:
- Toggle `enabled` (checkbox ou switch)
- `score_threshold` (input number, 0-10)
- `forbidden_words` (textarea, uma palavra por linha → parse para array)
- `provider_id` (select com `useCollection('ai_providers')` filtrado por `generation_type='review'` ou `all`)
- Botão "Revisar pendentes" (global)

**Badges em `GeneratedPrompts.jsx`:** o arquivo já tem `STATUS_COLORS` e `STATUS_LABELS` (linhas 13-25). Estender com estado "reviewer":

```javascript
// Derivar estado do reviewer do item (sem nova collection — já está nos campos)
function getReviewerBadge(prompt) {
  if (prompt.reviewer_score === null || prompt.reviewer_score === undefined) return null  // não revisado
  if (!prompt.reviewer_pass) {
    return { label: `Rejeitado (${prompt.reviewer_score}/10)`, color: 'bg-brand-red/10 text-brand-red', reason: prompt.reviewer_reason }
  }
  return { label: `Aprovado (${prompt.reviewer_score}/10)`, color: 'bg-brand-green/10 text-brand-green', reason: null }
}
```

**Badge de pendente (reviewer_score is null):** indicador sutil — um círculo cinza ou ícone de relógio. Não aplicar o badge se `reviewer_pass=false` sem `reviewer_score` (palavra proibida — esse caso já tem `reviewer_reason`).

**Distinção entre `reviewer_pass=false` por palavra proibida vs. por score:** ambos têm `reviewer_reason` populado. Palavra proibida terá `reviewer_score=null` (não passou pelo LLM). Score baixo terá `reviewer_score < score_threshold`. O badge pode omitir a nota para palavra proibida e exibi-la para score.

**Em `ProductionQueue.jsx`:** badge mais compacto (a Queue já tem layout apertado). Ícone vermelho no card para rejeitados, cinza claro para pendentes. Detalhes no modal de view.

### Q8: Pitfalls adicionais para esta fase

**[VERIFIED: leitura direta de PITFALLS.md + code]**

**Pitfalls já cobertos pelas decisões:**
- Pitfall 5 (reviewer síncrona): evitado por D-01 (botão manual).
- Pitfall 6 (non-determinismo): evitado por D-08 (regex) + `temperature: 0`.
- Pitfall 7 (custo oculto): o endpoint retorna `estimated_cost`; botão manual = controle de quando roda.

**Pitfalls adicionais identificados nesta pesquisa:**

**P-NEW-1: BoolField `reviewer_pass=false` é ambíguo**
- Registros não-revisados têm `reviewer_pass=false` (Go zero value) E registros rejeitados também têm `reviewer_pass=false`.
- Filtro correto para "não revisados": `reviewer_score = null`.
- Filtro para "rejeitados": `reviewer_pass = false && reviewer_score != null`.
- O badge de "pendente" não deve aparecer em itens rejeitados por LLM.

**P-NEW-2: expand de speech_id pode retornar registros deletados**
- Se a `speeches` collection permitir delete, um `generated_prompts` pode ter `speech_id` apontando para registro deletado. `expand=speech_id` retornará `null` para esse campo.
- O revisor deve tratar `item.expand?.speech_id?.speech_text` como potencialmente nulo e pular o item (ou revisar só o caption).

**P-NEW-3: Express auth no PB com token de sessão expira**
- Tokens PB de usuários da collection `users` têm validade de 30 dias por padrão. O cache de 30 min na memória do Express é seguro — mas após restart do container o token é perdido e precisa ser renovado.
- Implementar: se PATCH retornar 401, invalidar o token cacheado e renovar antes de retry.

**P-NEW-4: Filtro `generation_types` do reviewer config**
- `ai_reviewer_config.generation_types` é um JSON array `["speeches","captions"]`.
- O Express precisa filtrar `generated_prompts` por speech_id != null (= é fala) ou caption != null (= tem legenda).
- Na prática: todos os `generated_prompts` têm `speech_id`; `caption` pode ser vazio string. Revisar sempre que o tipo do gerado corresponde ao `generation_types` — speech_id presente = tipo "speeches"; caption não-vazio = tipo "captions". Um item pode ser ambos.

**P-NEW-5: Performance — não revisar histórico inteiro**
- `reviewer_score = null` pode retornar centenas de registros históricos.
- O endpoint deve ter `perPage=20` (ou parâmetro configurável) e processar em lote, retornando quantos foram processados.
- Futuramente pode ter paginação, mas para v4.0 um teto fixo de 20 itens por clique é seguro.

---

## Common Pitfalls

### Pitfall 1: reviewer_pass=null nunca existe no SQLite/PB BoolField

**What goes wrong:** filtrar `generated_prompts?filter=reviewer_pass=null` retorna 0 itens mesmo para registros não revisados. Registro salvo sem `reviewer_pass` tem o valor `false` (Go zero value de bool).

**How to avoid:** usar `reviewer_score = null` como critério de "não revisado". A migration já documenta isso.

**Warning signs:** botão "Revisar pendentes" diz "0 itens pendentes" mesmo com prompts não revisados.

### Pitfall 2: Express não tem PB SDK — escrever via fetch direto com auth header

**What goes wrong:** implementar o write-back usando PB JS SDK no Express (não instalado); ou fazer PATCH sem autenticação (API rule de update requer auth).

**How to avoid:** usar `fetch()` nativo (Node.js 18+) com `Authorization: Bearer <adminToken>`. Autenticar com usuário admin da collection `users` (não superuser).

### Pitfall 3: Score threshold comparado errado

**What goes wrong:** `reviewer_pass = (reviewer_score > score_threshold)` em vez de `>=`. Com threshold=7, score=7 deveria aprovar mas não aprova.

**How to avoid:** usar `>=` conforme D-04. Explicit em código + teste.

### Pitfall 4: expand de persona_id não disponível em generated_prompts

**What goes wrong:** `generated_prompts` tem `persona_id` mas a API rule de View pode não ter a relation configurada para expand.

**How to avoid:** verificar que a API rule do `generated_prompts` permite expand. Alternativa: buscar a persona separadamente via `GET /api/collections/personas/records/{id}` se o expand falhar.

---

## Code Examples

### getReviewerConfig() — padrão cache existente

```javascript
// [ASSUMED — adaptar do padrão getSystemPrompt/getActiveProvider já verificados]
const REVIEWER_CACHE_TTL = 60_000
let _reviewerConfig = null
let _reviewerConfigTs = 0

async function getReviewerConfig() {
  if (_reviewerConfig && Date.now() - _reviewerConfigTs < REVIEWER_CACHE_TTL) {
    return _reviewerConfig
  }
  try {
    const r = await fetch(`${PB_URL}/api/collections/ai_reviewer_config/records?perPage=1`, {
      headers: { 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) return null
    const data = await r.json()
    const rec = (data.items ?? [])[0]
    if (!rec) return null
    _reviewerConfig = rec
    _reviewerConfigTs = Date.now()
    return rec
  } catch {
    return null
  }
}
```

### PATCH reviewer fields no PB via fetch

```javascript
// [ASSUMED — baseado no padrão PB REST API]
async function patchReviewerFields(recordId, patch, adminToken) {
  const r = await fetch(`${PB_URL}/api/collections/generated_prompts/records/${recordId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`,
      'User-Agent': 'prompt-factory-api/1.0',
    },
    body: JSON.stringify(patch),
  })
  if (r.status === 401) throw Object.assign(new Error('token expired'), { status: 401 })
  if (!r.ok) throw new Error(`PB PATCH failed: ${r.status}`)
  return r.json()
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Express stateless (só lê PB para auth) | Express escreve no PB (reviewer write-back) | Fase 30 | Novo padrão: Express como escrivão do PB para operações batch server-side |
| Todo reviewer review inline no save | Revisão manual via botão "Revisar pendentes" | Fase 30 (D-01) | Custo controlado, sem bloqueio do save |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `users` collection auth com `role=admin` pode fazer PATCH em `generated_prompts` com API rule `@request.auth.role = 'admin' || @request.auth.id = owner` | Pattern 1 | Precisa ajustar a update rule do `generated_prompts` — atualmente pode ser só `@request.auth.id = owner`. Planner deve verificar a rule atual e incluir task de ajuste. |
| A2 | `expand=speech_id` funciona no endpoint de listagem de `generated_prompts` sem configuração adicional de relation | Pattern 2 | Pode retornar campo vazio; fallback: buscar speech separado. |
| A3 | `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` podem ser adicionados ao env do Express no Coolify sem rebuild | Runtime State | Requer restart do Express container após adição — incluir na task de deploy. |
| A4 | `reviewer_score = null` funciona como filtro PB para campo NumberField(required:false) | Pattern 2 | Se PB armazena 0 em vez de null para NumberField required:false, o filtro não funciona. Testar no PB admin UI ou verificar docs. |
| A5 | `reviewer_pass = false` é armazenado como false (não null) para registros criados antes da migration | Pattern 2 | Documentado na migration 1700000015 com nota explícita — HIGH confidence. |
| A6 | Update rule atual do `generated_prompts` é `@request.auth.id = owner` (não permite admin override) | Q2 | Se a rule não permite o token admin do Express escrever, o PATCH retornará 404. Planner deve verificar via PB Admin UI. |

---

## Open Questions (RESOLVED)

1. **Update rule atual do `generated_prompts`** — RESOLVIDO
   - O que sabemos: a collection está em `OWNED` e o padrão da fase 5 é `@request.auth.id = owner` + rejeitar `owner` no body.
   - **Resolução:** Usar `PB_REVIEWER_EMAIL = alexandre.lenin@gmail.com` (conforme project memory: é o owner de todos os `generated_prompts` de prod). A update rule existente `@request.auth.id = owner` é satisfeita automaticamente porque o token do Express pertence ao mesmo usuário que é owner dos registros. **Não é necessário modificar a API rule na maioria dos casos.** A task de deploy (Plan 05, Task 1) DEVE verificar empiricamente que o campo `owner` dos registros existentes bate com `PB_REVIEWER_EMAIL` antes de prosseguir — se não bater, estender a rule para `@request.auth.role = "admin" || @request.auth.id = owner` via PB Admin UI como fallback.

2. **`reviewer_score = null` como filtro PB para NumberField(required:false)** — RESOLVIDO
   - O que sabemos: campos required:false no PB SQLite podem armazenar null.
   - **Resolução:** A sintaxe `reviewer_score = null` é a correta para filtros PB em campos NumberField(required:false). Este filtro DEVE ser verificado empiricamente no deploy (Plan 05, Task 1) via curl contra o PB Admin API, confirmando que retorna registros reais (totalItems > 0). Se retornar 0 itens mesmo com registros não-revisados, investigar antes de prosseguir (silent `{reviewed:0}` mascararia um filtro errado). O pre-check usa header `User-Agent: prompt-factory-api/1.0` para evitar o bloqueio do Cloudflare WAF (conforme memory: Prod PB API Cloudflare UA).

3. **Botão contextual na ProductionQueue vs. apenas global** — RESOLVIDO
   - **Resolução (discretion):** Botão global na página AIReviewer basta para v4.0. Não implementar botão contextual na Queue (D-03: "contextual é opcional"; planner decide — global é suficiente para o fluxo de uso de Alex).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PocketBase 0.38.2 | reviewer write-back | ✓ | 0.38.2 | — |
| Express + OpenAI SDK | LLM call do revisor | ✓ | em uso | — |
| PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD | Auth Express→PB | ✗ (nova var) | — | Adicionar via Coolify antes de deploy |
| `review` slot em `ai_providers` | getActiveProvider('review') | ✓ (VALID_GENERATION_TYPES já inclui 'review') | — | Fallback OpenAI se provider não configurado |

**Missing dependencies com fallback:**
- Provider `generation_type='review'` não configurado: fallback automático para `OPENAI_FALLBACK` (gpt-4o-mini). Funciona out-of-the-box sem configuração extra.

**Missing dependencies sem fallback:**
- `PB_ADMIN_EMAIL` + `PB_ADMIN_PASSWORD`: o endpoint não consegue escrever no PB sem elas. **Adicionar via Coolify UI antes do primeiro deploy da fase 30.**

---

## Security Domain

> `security_enforcement` não está explicitamente configurado como false — aplicar.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | sim | requireAuth existente; token admin PB cacheado em memória (nunca exposto ao client) |
| V3 Session Management | parcial | token admin PB tem TTL 30 dias; renovação automática ao receber 401 |
| V4 Access Control | sim | endpoint `POST /api/review-pending` protegido por requireAuth; escrita no PB requer token admin |
| V5 Input Validation | sim | `score_threshold`, `generation_types` validados no Express antes de usar; `forbidden_words` é só lista de strings |
| V6 Cryptography | não | sem crypto nesta fase |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Injeção no filtro PB via `reviewer_score = null` filter string | Tampering | Não interpolar valores do usuário no filtro — filtro é fixo no código do Express |
| Exposição do token admin PB via response JSON | Information Disclosure | Token nunca retornado ao client; só usado internamente no Express para PATCH |
| Spam do botão "Revisar pendentes" para inflar custo LLM | Elevation of Privilege | `requireAuth` exige usuário logado; `perPage=20` limita itens por call; Alex é o único usuário |
| SSRF via `forbidden_words` lista com URLs | Tampering | match determinístico não faz requests — sem risco de SSRF |

---

## Sources

### Primary (HIGH confidence)
- Leitura direta: `/home/alex/projects/prompt-factory/api/server.js` (806 linhas, v4 pós-fase 28) — `getActiveProvider()`, `supportsStructuredOutput`, `json_object` degradação, `requireAuth`, padrão de cache
- Leitura direta: `/home/alex/projects/prompt-factory-db/.planning/phases/30-ia-revisora/30-CONTEXT.md` — todas as decisões D-01..D-12
- Leitura direta: `docker exec s85n...` `/app/pb_migrations/1700000015_v4_schema_foundation.js` — schema live, padrão JSVM, nota sobre BoolField zero value
- Leitura direta: `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` + `BulkGenerator.jsx` — `promptData` shape, `speech_id`, `caption` inline, confirm que Express não escreve no PB
- Leitura direta: `/home/alex/projects/prompt-factory/src/pages/AIProviders.jsx` — padrão de UI para AIReviewer.jsx
- Leitura direta: `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` — STATUS_COLORS/LABELS, padrão de badge existente
- Leitura direta: `/home/alex/projects/prompt-factory/src/lib/storage.js` — OWNED set, confirm que `ai_reviewer_config` não entra no OWNED
- Leitura direta: `.planning/research/PITFALLS.md` — Pitfall 5, 6, 7 + Integration Gotchas

### Secondary (MEDIUM confidence)
- `.planning/research/ARCHITECTURE.md` — fluxo de dados v4, secrets pattern, API rules
- `.planning/phases/26-schema-foundation/26-CONTEXT.md` — schema `ai_reviewer_config` (sem `score_threshold`), campos `reviewer_*`

### Tertiary (ASSUMED — marcar para validação)
- Update rule atual de `generated_prompts` (A1, A6) — verificar no PB Admin UI
- Sintaxe exata de filtro `reviewer_score = null` no PB (A4) — verificar no PB Admin UI

---

## Metadata

**Confidence breakdown:**
- Provider routing reuse: HIGH — leitura direta do código em prod
- Forbidden-word match: HIGH — reutiliza pattern já testado (normalizeEmotion) + padrão JS NFD/\p{Diacritic}
- Express write-back to PB: MEDIUM — padrão PB REST API é documentado mas não havia uso anterior neste projeto
- Migration pattern: HIGH — leitura direta da migration 1700000015 live no container
- Schema additions: HIGH — schema fase 26 lido + `score_threshold` aditivo simples
- reviewer_score=null filter: MEDIUM — BoolField behavior verificado, NumberField filter syntax assumed
- Update rule do generated_prompts: LOW — não lida diretamente; assume padrão OWNED sem override de admin

**Research date:** 2026-06-13
**Valid until:** 2026-07-13 (stack estável — PB 0.38.x; verificar se nova minor version do PB mudar JSVM API)
