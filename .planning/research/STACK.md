# Stack Research — v4.0 Gestão de Inteligência Artificial

**Domain:** Adições incrementais a React 18 + Vite + PocketBase 0.38.2 + Express + openai@6.42.0
**Researched:** 2026-06-12
**Confidence:** HIGH para (a), (b), (c). MEDIUM para (d) — fatos enumerados, decisão GO/NO-GO não tomada.

---

## (a) openai npm SDK — suporte a baseURL por provedor

### Mecanismo de override

O SDK `openai` para Node.js (v6.42.0 em prod) aceita `baseURL` no construtor:

```javascript
const client = new OpenAI({ apiKey: '...', baseURL: 'https://openrouter.ai/api/v1' })
```

**Não existe override per-request de `baseURL`.** A issue #282 (`openai-node`) foi fechada como "not planned". A abordagem correta é **instanciar um cliente por provedor** e selecionar o cliente no momento da chamada. Isso é leve: um objeto JS por entrada na tabela de provedores configurados.

```javascript
// provider-registry.js — padrão recomendado
function buildClient({ base_url, api_key }) {
  return new OpenAI({ baseURL: base_url, apiKey: api_key })
}
```

Nenhuma abstração adicional é necessária além de uma função `buildClient(config)` + cache de instâncias keyed por `provider_config_id`.

---

### Provedores: base URLs e quirks confirmados

#### OpenAI (existente, referência)
- **baseURL:** não passar (usa default `https://api.openai.com/v1`)
- **Auth:** `Authorization: Bearer <OPENAI_API_KEY>` — padrão
- **Structured Outputs:** suporte nativo completo (`response_format: { type: 'json_schema', json_schema: { strict: true, schema: ... } }`)
- **Model ID format:** ex. `gpt-4o-mini`, `gpt-4o`
- **Quirks:** nenhum — é o baseline

#### OpenRouter
- **baseURL:** `https://openrouter.ai/api/v1`
- **Auth:** `Authorization: Bearer <OPENROUTER_API_KEY>` — mesmo formato, campo `apiKey` do construtor
- **Structured Outputs:** suportado — `response_format: { type: 'json_object' }` (JSON mode) e `{ type: 'json_schema' }` (strict schema, modelos compatíveis). Disponibilidade por modelo: verificar coluna "Structured Outputs" na página de modelos do OpenRouter. Modelos OpenAI roteados pelo OpenRouter herdam suporte; modelos de outros provedores variam.
- **Model ID format:** `provider/model-name` — ex. `openai/gpt-4o-mini`, `google/gemini-2.0-flash`, `minimax/minimax-01`. Isso é diferente do format direto de cada provedor.
- **Quirks:**
  - Headers opcionais mas recomendados: `HTTP-Referer` e `X-Title` para identificação no dashboard do OpenRouter
  - Parâmetros não suportados pelo modelo alvo são ignorados silenciosamente (ex: `logit_bias` em modelos não-OpenAI)
  - OpenRouter é útil como fallback único que agrega todos os provedores — pode ser a única entrada configurada no v4 em vez de configurar cada provedor diretamente

#### Google Gemini (endpoint OpenAI-compat)
- **baseURL:** `https://generativelanguage.googleapis.com/v1beta/openai/`
  - Nota: a barra final é necessária (conforme documentação oficial)
- **Auth:** `Authorization: Bearer <GEMINI_API_KEY>` — chave obtida no Google AI Studio (aistudio.google.com), sem formatação especial
- **Structured Outputs:** suportado via `client.beta.chat.completions.parse()` com Zod schemas (TypeScript) ou equivalente. O endpoint `/v1beta/openai/chat/completions` aceita `response_format: { type: 'json_schema' }`.
- **Model ID format:** `gemini-2.0-flash`, `gemini-2.5-pro-preview-05-06`, etc. Sem prefixo de provedor.
- **Quirks:**
  - Funcionalidades Gemini-específicas (grounding, caching, thinking config) requerem `extra_body` — não disponíveis via params padrão OpenAI
  - File upload/batch requer o SDK nativo `@google/genai`, não o endpoint OpenAI-compat
  - Endpoint permanece em beta com expansão contínua de features

#### Minimax
- **baseURL:** `https://api.minimax.io/v1`
  - Endpoint China (se necessário): `https://api.minimaxi.com/v1`
- **Auth:** `Authorization: Bearer <MINIMAX_API_KEY>` — padrão OpenAI
- **Structured Outputs:** **não confirmado**. A documentação oficial do endpoint OpenAI-compat da Minimax não menciona `response_format`, JSON mode ou json_schema. Usar Minimax com Structured Outputs é RISCO — validar na fase de execução.
- **Model ID format:** `minimax-m1`, `minimax-text-01`, etc.
- **Quirks:**
  - `presence_penalty`, `frequency_penalty`, `logit_bias` são ignorados
  - Parâmetro `n` aceita apenas valor `1`
  - `function_call` depreciado — usar `tools`
  - Pensamento em cadeia: `<think>` tags no `content` por padrão; `reasoning_split=True` separa em `reasoning_details`

---

### Conclusão (a)

O `openai` npm SDK já instalado suporta múltiplos provedores sem nenhuma dependência adicional. A única camada necessária é uma função `buildClient(config)` que instancia `new OpenAI({ baseURL, apiKey })` e cacheia por `provider_config_id`. Zero npm adds.

---

## (b) Schema PocketBase para configurações editáveis

### Recomendação: 3 collections distintas + 1 collection de configuração singleton

**Não usar uma única collection key-value genérica** para tudo. O padrão "settings JSON field em único record" funciona para config global simples, mas quebra a validação de schema e o API rules granulares quando o conteúdo é heterogêneo (prompts de texto livre vs configs de provider com secrets vs templates com arrays ordenados).

#### Collection `ai_system_prompts`

Um registro por tipo de geração. Schema:

| Campo | Tipo PB | Obrigatório | Notas |
|-------|---------|-------------|-------|
| `generation_type` | Text (único) | sim | enum: `speeches`, `captions`, `scenarios`, `outfits`, `veo3_template` |
| `prompt_text` | Text (multilinha) | sim | o system prompt editável |
| `default_text` | Text (multilinha) | sim | valor de fábrica — nunca editável pela UI, só restaura |
| `updated_by` | Relation → users | não | audit trail leve |

5 registros fixos (um por tipo). A API rule de List/View é `@request.auth.id != ""` (qualquer autenticado pode ler); Update é `@request.auth.record.role = "admin"`.

O Express lê em startup + cacheia com TTL de 60s (ou lê por request se quiser sempre fresh):

```javascript
let promptCache = {}
async function getSystemPrompt(type) {
  if (!promptCache[type] || Date.now() - promptCache[type].ts > 60_000) {
    const rec = await pb.collection('ai_system_prompts').getFirstListItem(`generation_type="${type}"`)
    promptCache[type] = { text: rec.prompt_text, ts: Date.now() }
  }
  return promptCache[type].text
}
```

#### Collection `ai_provider_configs`

Uma linha por provedor configurado (pode haver múltiplos, ex: "OpenRouter para captions", "Gemini para cenários").

| Campo | Tipo PB | Obrigatório | Notas |
|-------|---------|-------------|-------|
| `name` | Text | sim | label de exibição, ex: "OpenRouter (main)" |
| `base_url` | URL | sim | ex: `https://openrouter.ai/api/v1` |
| `api_key` | Text | sim | guardar aqui — PB criptografa nada automaticamente, mas é server-only; ver Nota de segurança |
| `model_id` | Text | sim | ex: `openai/gpt-4o-mini` |
| `is_active` | Bool | sim | pode desativar sem deletar |

Nota de segurança: PocketBase não criptografa campos Text automaticamente. A `api_key` fica legível para qualquer superuser. Para v4 isso é aceitável (operação interna single-tenant, Alex é o superuser). Se necesssário depois: `--encryptionEnv` na v5.

API rules: List/View apenas para admin (`@request.auth.record.role = "admin"`). **Nunca expor ao frontend** — o Express lê diretamente via SDK com token admin.

#### Collection `ai_generation_routing`

Liga tipo de geração ao provider_config. Schema mínimo:

| Campo | Tipo PB | Notas |
|-------|---------|-------|
| `generation_type` | Text (único) | mesmo enum de `ai_system_prompts` |
| `provider_config` | Relation → `ai_provider_configs` | qual provedor usar |
| `reviewer_enabled` | Bool | liga/desliga IA revisora para este tipo |
| `reviewer_provider` | Relation → `ai_provider_configs` (nullable) | provedor separado para o revisor (pode ser o mesmo) |

5 registros fixos. Admin edita via UI; Express lê no momento da geração.

#### Collection `export_templates`

| Campo | Tipo PB | Notas |
|-------|---------|-------|
| `name` | Text | label do template |
| `is_default` | Bool | template padrão para export |
| `parts` | JSON | array ordenado de objetos `{key, label, included, separator}` |

O campo `parts` como JSON array é o padrão recomendado pela comunidade PocketBase para estruturas ordenadas que não precisam de query granular por elemento. Cada parte tem `key` (ex: `"scene"`, `"speech"`, `"caption"`), `included` (bool) e `separator` (string, ex: `"\n\n"`). A ordenação é a ordem do array.

API rules: List/View para qualquer autenticado; Create/Update/Delete para admin.

#### collection `banned_words`

| Campo | Tipo PB | Notas |
|-------|---------|-------|
| `word` | Text (único) | a palavra ou frase proibida |
| `context` | Text (nullable) | nota de por que foi banida |
| `active` | Bool | permite desativar sem deletar |

Lista consultada pelo IA Revisor. Simples, sem relação com outras collections.

---

### Integração com `storage.js`

As 4 collections novas **não precisam passar pelo `storage.js`**. O wrapper `storage.js` serve as páginas do frontend para entidades de negócio (personas, pages, etc.). Configurações de IA são lidas pelo Express no server-side. A UI de admin para editar prompts/providers é uma página nova que chama PB SDK diretamente, sem passar pelo wrapper existente — mantém o contrato público do wrapper intocado.

---

## (c) Bibliotecas de frontend novas

### Drag-to-reorder para export templates

**Recomendação: `@dnd-kit/core` + `@dnd-kit/sortable` (versão legacy estável)**

- `@dnd-kit/core` — versão npm atual: **6.3.1** (estável, React 18 compatível)
- `@dnd-kit/sortable` — versão npm atual: **10.0.0** (estável, preset para listas ordenáveis)

Existe uma reescrita em andamento (`@dnd-kit/react` v0.5.0, `@the-metrics/dnd-kit`), mas está em beta/preview com APIs instáveis. Para v4, usar os pacotes legacy que são amplamente usados em prod (2500+ dependentes no npm).

Instalação:

```bash
npm install @dnd-kit/core @dnd-kit/sortable
```

Uso mínimo para reordenar partes de template:

```jsx
import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
```

O `arrayMove` utilitário está incluído em `@dnd-kit/sortable` — não precisa de `@dnd-kit/utilities`.

**Alternativa sem dependência:** Para uma lista de 5-10 partes, HTML5 drag-and-drop nativo (`draggable="true"` + `onDragStart`/`onDrop`) é viável e zero-dep. Funciona para listas simples mas sem animações de reorder. Decisão: se a tela de templates é interna/admin e UX polida não é prioridade, pular dnd-kit e usar HTML5 nativo.

**Outros fronts (prompts, providers, banned_words):** plain React basta. `<textarea>` para edição de prompts, `<input>` para providers, `<ul>` + botão delete para banned_words. Sem libs extras.

---

## (d) Fatos para spike GO/NO-GO — CLI de IA headless via OAuth no servidor

Esta seção enumera os fatos técnicos. A decisão GO/NO-GO fica com o Alex.

### Claude Code CLI

**Autenticação disponível sem OAuth:**
- `ANTHROPIC_API_KEY` env var funciona com `claude -p` (modo não-interativo). Confirmado na documentação oficial (code.claude.com/docs/en/headless).
- `claude --bare -p "..."` pula leitura de hooks/MCP/CLAUDE.md local e também pula OAuth/keychain. Exige `ANTHROPIC_API_KEY` ou `apiKeyHelper` via `--settings`.
- **Interactive mode** (sem `-p`) ignora `ANTHROPIC_API_KEY` e força browser OAuth — não aplicável a uso no servidor.

**Limitações OAuth no servidor (se tentado sem API key):**
- Tokens OAuth expiram em ~6 horas. Refresh automático via `refreshToken` **não funciona** em servidores headless sem display (issue #50743, fechado como duplicata).
- O endpoint de refresh `POST https://platform.claude.com/v1/oauth/token` retorna HTTP 403 quando chamado de servidores Linux sem browser — bloqueado pelo WAF Cloudflare (issue #47754, aberto em abril 2026, sem resolução confirmada).
- Workaround de credential file transfer (scp `auth.json`) funciona até o próximo expire (~6h).
- `CLAUDE_CODE_OAUTH_TOKEN` env var existe mas retorna "OAuth is not currently supported" em algumas versões.

**Invocação não-interativa:**
- Flag: `claude -p "<prompt>" --output-format json --allowedTools "..." --bare`
- Output em JSON via `--output-format json` — campo `result` contém a resposta; `total_cost_usd` disponível.
- Streaming: `--output-format stream-json` com `--verbose --include-partial-messages`
- Stdin pipe: `cat file.txt | claude -p "analyze this"` — stdin capped em 10 MB
- `--json-schema` para structured output: `--output-format json --json-schema '{"type":"object",...}'` → resposta em `structured_output`

**Billing (mudança em vigor 15/06/2026):**
- `claude -p` em planos de subscription passa a consumir "Agent SDK credit" mensal separado do crédito interativo. Uso em servidor com API key via `ANTHROPIC_API_KEY` paga por token (modelo pay-per-use), sem mudança.

**Caminho headless viável com API key:**
```bash
export ANTHROPIC_API_KEY=sk-ant-...
claude --bare -p "faça X" --output-format json --allowedTools "Bash,Read"
```

Sem OAuth, sem browser, sem estado persistente entre execuções (a menos que `--resume session_id`).

---

### Gemini CLI

**Autenticação disponível sem OAuth:**
- `GEMINI_API_KEY` env var — documentado como método headless válido. Chave obtida no Google AI Studio.
- Vertex AI via ADC (Application Default Credentials) também funciona headless se o servidor tiver credenciais GCP configuradas.

**Limitações OAuth no servidor:**
- OAuth interativo requer browser — inviável em servidor SSH. Issue #1696 (fechado como duplicata de #1439) confirma que o flow OAuth trava em headless sem solução embutida.
- Gemini CLI não suporta device code flow nem URL-no-terminal para OAuth alternativo (ao contrário de `gh auth login`).

**Invocação não-interativa:**
- Flag: `gemini -p "<prompt>"` ou `gemini --prompt "<prompt>"`
- Output formats: `text` (default) ou `json` (inclui response, statistics, metadata)
- `--yolo`/`--approval-mode` para auto-aprovar ações
- Stdin: aceita via `--prompt` ou stdin pipe

**Caminho headless viável com API key:**
```bash
export GEMINI_API_KEY=AIza...
gemini -p "faça X" --output-format json
```

---

### Fatos materiais para o GO/NO-GO

| Fato | Claude Code | Gemini CLI |
|------|-------------|-----------|
| Funciona headless com API key? | SIM — `ANTHROPIC_API_KEY` + `claude -p` documentado | SIM — `GEMINI_API_KEY` documentado |
| Funciona headless com OAuth apenas? | NÃO confiável — token expira em 6h, refresh bloqueado por Cloudflare WAF | NÃO — OAuth requer browser interativo |
| Output capturável por script? | SIM — `--output-format json` ou `stream-json` | SIM — `--output-format json` |
| Structured output | SIM — `--json-schema` flag | NÃO documentado (verificar na execução) |
| Custo com API key | Pay-per-token (Anthropic API) | Pay-per-token (Google AI API) |
| Custo com subscription OAuth | Teria que resolver o refresh bug primeiro | Fora de questão (browser obrigatório) |
| Token storage em disco | `~/.claude/` (credentials.json) se OAuth; env var se API key | `~/.gemini/` se OAuth; env var se API key |
| Risco de breaking change | MÉDIO — Claude Code pré-1.0, --bare vai virar default para -p | BAIXO — Gemini CLI mais estável em headless com API key |

**O que o spike precisa validar na execução:**
1. `ANTHROPIC_API_KEY` de produção (pago) disponível? Ou apenas assinatura Claude Max?
2. Custo por invocação aceitável para o volume esperado?
3. O caso de uso real requer ferramentas do agentic loop (Read/Bash/Edit) ou é apenas um LLM call simples?
   - Se é apenas "chamar um LLM e pegar a resposta", a stack (a) do `openai` SDK já cobre via Anthropic API diretamente sem precisar do CLI.
   - CLI headless vale apenas se precisar do agentic loop (ler arquivos, executar comandos) no servidor.

---

## Recommended Stack — Resumo das adições v4

### Core Technologies (sem alteração)

| Technology | Version | Purpose | Status |
|------------|---------|---------|--------|
| React + Vite | existente | Frontend | Sem mudança |
| PocketBase JS SDK | ^0.27.0 | Cliente PB | Sem mudança |
| PocketBase server | 0.38.2 | Backend + 4 collections novas | Sem mudança de versão |
| Express + openai npm | openai@6.42.0 | API de geração | Sem mudança de versão |

### Adições por Feature

| Feature | Adição | Impacto |
|---------|--------|---------|
| Editable prompts | Collection `ai_system_prompts` no PB + leitura no Express | Zero npm adds |
| Model management | Collections `ai_provider_configs` + `ai_generation_routing` + função `buildClient()` | Zero npm adds |
| Reviewer AI | Segundo cliente OpenAI apontado ao provider do revisor + Collection `banned_words` | Zero npm adds |
| Export templates | Collection `export_templates` (parts como JSON) + `@dnd-kit/core` + `@dnd-kit/sortable` | 2 npm packages (opcional — HTML5 nativo é alternativa) |

### Supporting Libraries (novas)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@dnd-kit/core` | 6.3.1 | Drag-and-drop engine para React | Apenas na tela de edição de export templates |
| `@dnd-kit/sortable` | 10.0.0 | Preset de lista ordenável sobre dnd-kit/core | Junto com @dnd-kit/core |

---

## What NOT to Use

| Evitar | Por quê | Use em vez disso |
|--------|---------|-----------------|
| Collection key-value genérica para toda configuração | Perde validação de tipo, API rules granulares, admin UI tipada | 3 collections distintas com schema próprio |
| Lib de gerenciamento de secrets (Vault, dotenv-vault, etc.) | Single-tenant interno, PB admin acessível só ao Alex | api_key em campo Text no PB server-side, inacessível ao frontend |
| Múltiplas instâncias OpenAI sem cache | Cada `new OpenAI()` aloca memória; providers mudam raramente | Cache de instâncias keyed por `provider_config_id`, rebuild apenas quando config muda |
| Claude Code CLI via OAuth no servidor | Token expira em 6h, refresh bloqueado por Cloudflare WAF (issue ativo sem resolução) | ANTHROPIC_API_KEY + `claude --bare -p` se CLI for necessário; ou chamada direta à API Anthropic via openai SDK com baseURL do endpoint Anthropic |
| `@dnd-kit/react` (v0.5.0, rewrite) | Beta com APIs instáveis; documentação escassa para React 18 | `@dnd-kit/core` + `@dnd-kit/sortable` (legacy estável) |
| Minimax com Structured Outputs sem validar | Documentação oficial não confirma suporte a `response_format` json_schema | Testar no spike antes de definir Minimax como provedor para geração que usa JSON schema |

---

## Version Compatibility

| Package | Version | Compatível com | Notas |
|---------|---------|----------------|-------|
| `openai` npm | 6.42.0 (em prod) | Todos os providers via baseURL override | API estável; nenhuma versão nova necessária para v4 |
| `@dnd-kit/core` | 6.3.1 | React 18.3.1 | Compatível; última versão da linha legacy |
| `@dnd-kit/sortable` | 10.0.0 | `@dnd-kit/core` 6.x | Par correto para a linha legacy |
| PocketBase server | 0.38.2 | SDK 0.27.0 | Sem mudança; 4 collections novas são schema-only |

---

## Installation

```bash
# Backend — zero adds. Express já tem openai@6.42.0.

# Frontend — apenas se drag-to-reorder for implementado (opcional):
npm install @dnd-kit/core @dnd-kit/sortable
```

---

## Sources

- `openai-node` GitHub issue #282 — baseURL dinâmico fechado "not planned"; abordagem multi-instância confirmada; HIGH confidence
- openai npm page — versão 6.42.0 confirmada via `npm show openai version`; HIGH confidence
- OpenRouter docs (openrouter.ai/docs) — baseURL `https://openrouter.ai/api/v1`, structured output via json_schema, model ID format `provider/model`; HIGH confidence
- Google AI for Developers — [Gemini OpenAI Compatibility](https://ai.google.dev/gemini-api/docs/openai) — baseURL `https://generativelanguage.googleapis.com/v1beta/openai/`, API key do AI Studio, structured outputs via beta endpoint; HIGH confidence
- MiniMax API Docs (platform.minimax.io) — baseURL `https://api.minimax.io/v1`, parâmetros ignorados, sem menção a structured outputs; HIGH confidence (para o que diz) / LOW confidence (para o que não diz sobre json_schema)
- OpenRouter Structured Outputs docs — `response_format json_schema` e `json_object` suportados, suporte varia por modelo; HIGH confidence
- `@dnd-kit/core` npm — versão 6.3.1 via `npm show @dnd-kit/core version`; HIGH confidence
- `@dnd-kit/sortable` npm — versão 10.0.0 via `npm show @dnd-kit/sortable version`; HIGH confidence
- dndkit.com (nova versão) — `@dnd-kit/react` v0.5.0 (the-metrics fork) ainda em preview; HIGH confidence
- Claude Code headless docs (code.claude.com/docs/en/headless) — `ANTHROPIC_API_KEY` funciona com `claude -p`, `--bare` pula OAuth; HIGH confidence
- Claude Code issue #47754 — Cloudflare WAF bloqueia refresh OAuth de servidores headless, sem resolução; HIGH confidence
- Claude Code issue #28827 — token expira em ~6h, refresh não funciona em modo não-interativo; HIGH confidence
- Gemini CLI auth docs (google-gemini.github.io) — `GEMINI_API_KEY` funciona headless, OAuth requer browser; HIGH confidence
- Gemini CLI headless docs (google-gemini.github.io/gemini-cli/docs/cli/headless.html) — flags `-p`, `--output-format json`, `--yolo` confirmados; HIGH confidence
- Gemini CLI issue #1696 — OAuth falha em headless/SSH, fechado como duplicata sem workaround; HIGH confidence
- PocketBase community discussion — padrão "settings JSON field em único record" para configuração simples; MEDIUM confidence

---

*Stack research for: prompt-factory-db v4.0 — Gestão de Inteligência Artificial*
*Researched: 2026-06-12*
