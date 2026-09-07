# Provedores plugáveis no prompt-factory — referência extraída do catálogo OmniRoute

> Origem: catálogo do repo `diegosouzapw/OmniRoute` v3.8.50 (349 providers), arquivo
> `PROVIDER_REFERENCE.md`, extraído em 2026-08-24. Este doc NÃO recomenda usar o OmniRoute em si —
> só usa o catálogo dele como fonte de candidatos. Software sob MIT, mas o modelo de negócio do
> kernel (free-tier via cookie/OAuth/TLS-impersonation + MITM) é risco de ToS/ban. Os candidatos
> abaixo são a via limpa: API key + OpenAI-compatible.

## Como o prompt-factory consome provedor (fonte da verdade: código, não doc)

`api/server.js`:
- Provedores moram na coleção `ai_providers` (PocketBase). Campos usados: `model`, `env_key_name`,
  `baseURL`, `supportsStructuredOutput` (bool que controla json_schema vs json_object fallback).
- Cliente: `new OpenAI({ baseURL, apiKey })` — ou seja, só funciona com quem tem endpoint
  OpenAI-compatible `/chat/completions` e autoriza por **Bearer key simples** (via env var).
- PF precisa de **saída estruturada (JSON)** para captions e speeches. Provedor sem
  `supportsStructuredOutput` cai no fallback `json_object`; sem nenhum suporte, quebra.
- Fallback OpenAI já previsto: `ALLOW_OPENAI_FALLBACK=true` + `OPENAI_API_KEY`.

## Critérios de elegibilidade (o que NÃO roda no PF e por quê)

- ❌ **Web Cookie / OAuth / No-auth** (70+ do catálogo: gemini-web, chatgpt-web, claude-web,
  qwen-web, grok-web, copilot, zai-web, etc.) — exigem sessão/token de app web, scraping, ou o
  transporte especial do OmniRoute. Fora do modelo OpenAI-SDK do PF. Não usar.
- ❌ **MITM / TLS-impersonation / browser-pool** — mecanismo do OmniRoute pra interceptar CLI
  (Claude Code/Codex/Cursor). Não tem equivalente no PF e é a parte de risco.
- ❌ **Local** (ollama/llama.cpp/vllm/lm-studio/etc.) — rodam na sua máquina; se quiser, pluga
  direto no PF com baseURL local.
- ❌ **Search / Audio-only / Cloud Agent / Upstream** — não são chat completions.
- ⚠️ **Deprecados** no catálogo: `galadriel`, `monsterapi`, `predibase`.

## ✅ TIER A — já em uso / confirmado no seu setup

| PF role | Provider OmniRoute id | baseURL | env var | nota |
|---|---|---|---|---|
| Principal geração | `opencode-go` | (já configurado) | `OPENCODE_GO_API_KEY` | json_object ok. É o provedor principal do PF. |
| Secundário p/ código | `nvidia` | `https://integrate.api.nvidia.com/v1` | `NVIDIA_API_KEY` | você usa z-ai/glm-5.2; ~40 RPM free, 70+ modelos. |
| Fallback | `openai` | `https://api.openai.com/v1` | `OPENAI_API_KEY` | só se `ALLOW_OPENAI_FALLBACK=true`. |
| Título (Hermes aux) | `openai-codex` (gpt-5.5) | — | — | fora do PF, uso auxiliar do Hermes. |

## ✅ TIER B — plug direto, limpos (API key + OpenAI-compatible) e com free tier

Candidatos sérios. BaseURL exposta onde o catálogo consta; senão, padrão do provedor (marcado *).

| OmniRoute id | Nome | baseURL | Free tier (catálogo) | JSON estruturado |
|---|---|---|---|---|
| `groq` | Groq | `https://api.groq.com/openai/v1` * | 30 RPM / 14.4K RPD, sem cartão | 👍 bom |
| `cerebras` | Cerebras | `https://api.cerebras.ai/v1` * | 1M tok/dia, 5 RPM | 👍 |
| `deepseek` | DeepSeek | `https://api.deepseek.com/v1` * | 5M tok signup | 👍 |
| `mistral` | Mistral | `https://api.mistral.ai/v1` * | Experiment tier rate-limited | 👍 |
| `xai` | xAI (Grok) | `https://api.x.ai/v1` * | formal | 👍 |
| `openrouter` | OpenRouter | `https://openrouter.ai/api/v1` | modelos `:free`, 20RPM/200RPD | 👍 |
| `together` | Together AI | `https://api.together.xyz/v1` * | trial | 👍 |
| `fireworks` | Fireworks | `https://api.fireworks.ai/inference/v1` * | $1 starter | 👍 |
| `deepinfra` | DeepInfra | `https://api.deepinfra.com/v1/openai` * | créditos signup | 👍 |
| `sambanova` | SambaNova | `https://api.sambanova.ai/v1` * | $5 trial 30d | 👍 |
| `gemini` | Gemini (AI Studio) | `https://generativelanguage.googleapis.com/v1beta/openai` | free (quotas regionais) | 👍 |
| `nous-research` | Nous Research | `https://inference-api.nousresearch.com/v1` (catálogo) | seu portal | 👍 |
| `glm` | Z.AI GLM | `https://open.bigmodel.cn/api/paas/v4` | planos | 👍 |
| `minimax` | Minimax (intl) | `https://api.minimax.io/v1` | — | 👍 |

> `*` baseURL padrão do provedor (documentação oficial); não consta literal no catálogo OmniRoute.

## ⚠️ TIER C — OpenAI-compatible, mas "aggregator/reseller" (free tier com ressalvas)

Funcionam no PF (Bearer + `/v1`), mas são gateways/revendas: ToS, estabilidade e privacidade a
seu critério. Use em conta separada, nunca pra carga sensível do op-1.

- `freemodel-dev` — $300 créditos signup; expõe GPT-5.4/5.5 via OpenAI-compatible.
- `bai` → `https://api.b.ai/v1` · `bazaarlink` (sk-bl-) → `https://bazaarlink.ai/api/v1`
- `dit` → `https://api.dit.ai/v1` (drop-in) · `kenari` (kn-) → `https://kenari.id/v1`
- `openadapter` → `https://api.openadapter.in/v1` · `sumopod` (sk-) → `https://ai.sumopod.com/v1`
- `tokenrouter` → `https://api.tokenrouter.com/v1` · `x5lab` (x5-) → `https://api.x5lab.dev/v1`
- `zenmux` → `https://zenmux.ai/api/v1` · `token-kiosk` → `https://agent-router.gaib.ai/v1`
- `thebai`, `chutes`, `empower`, `factory`, `fenayai`, `poe`, `reka` (→ `https://api.reka.ai/v1`)
- `clarifai` (→ `/v2/ext/openai/v1`, auth `Authorization: Key`), `ant-ling` (→ `https://api.ant-ling.com/v1`)

Verificar ANTES de plugar: (1) suporta `json_object`/`json_schema` (senão PF quebra nas captions);
(2) ToS permite uso API; (3) quota numericamente honesta (o catálogo sinaliza vários com quota
"não confirmada": `helixmind`, `helyxai`, `mixlayer`, `void-ai`, `yolo-auto`, `ofoxai`, `naga-ai`).

## ❌ TIER D — NÃO dá pra plugar no PF direto

Tudo que depende de sessão de app web / OAuth tool-local / no-auth anônimo / captcha / TLS
impersonation — só funciona dentro do ecossistema OmniRoute (ele tem o transporte especial).
Para esses, "usar no PF" exigiria rodar o OmniRoute como intermediário, o que reintroduz o risco
descrito no topo. Não recomendado para produção do op-1.

## Resumo executivo

- Pra PF, o caminho limpo são os **Tier B** (API key oficial + OpenAI-compatible) — Groq, DeepSeek,
  Mistral, Cerebras, Together, OpenRouter, Gemini e o já-ativo NVIDIA/OpenCode Go.
- O valor do catálogo OmniRoute pro seu setup é a **curadoria de free tiers**, não o kernel dele.
- Antes de plugar qualquer novo: testar num slot/collection descartável no PF (roda a geração de
  captions/speeches) — provar `supportsStructuredOutput` ao vivo, não assumir.