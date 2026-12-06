// Adaptador Anthropic (PF10).
//
// As rotas do server.js falam o formato chat.completions da OpenAI. Quando o provider
// ativo em ai_providers é a Anthropic, getProviderClient devolve este adaptador: ele
// chama a Messages API pelo SDK oficial e devolve a resposta no formato que as rotas
// já leem (choices[0].message.content / finish_reason).
//
// Não usamos a camada de compatibilidade OpenAI da Anthropic: a doc diz que ela é para
// teste, recusa json_object e, no Opus 5.5, qualquer temperature < 1.

import Anthropic from '@anthropic-ai/sdk'

// O raciocínio do Opus 5.5 conta dentro do max_tokens (não dá para desligar), então os
// tetos pequenos das rotas (350 no revisor) truncariam. É teto, não gasto.
const MIN_MAX_TOKENS = 16000
const EFFORT = 'medium'
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'
const SDK_TIMEOUT_MS = 90_000
const SDK_MAX_RETRIES = 1

const FINISH = { end_turn: 'stop', stop_sequence: 'stop', max_tokens: 'length', refusal: 'content_filter' }

export function isAnthropicBaseURL(url) {
  if (!url) return false
  try { return new URL(url).hostname === 'api.anthropic.com' } catch { return false }
}

// Restrições que o structured outputs da Anthropic recusa com 400 (doc "JSON Schema
// limitations"). Saem do schema enviado e vão para a description, como fazem os helpers do
// SDK; quem precisa da regra continua validando no código (ex.: o revisor faz clamp 0–10).
const UNSUPPORTED = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'maxItems']

export function sanitizeSchema(node) {
  if (Array.isArray(node)) return node.map(sanitizeSchema)
  if (!node || typeof node !== 'object') return node
  const out = {}
  const dropped = {}
  for (const [k, v] of Object.entries(node)) {
    if (UNSUPPORTED.includes(k) && typeof v !== 'object') dropped[k] = v
    else if (k === 'minItems' && v > 1) dropped[k] = v
    else if (k === 'enum' || k === 'const' || k === 'required') out[k] = v
    else out[k] = sanitizeSchema(v)
  }
  if (Object.keys(dropped).length) {
    const note = JSON.stringify(dropped)
    out.description = out.description ? `${out.description} ${note}` : note
  }
  return out
}

function toAnthropicBody(params) {
  const rf = params.response_format
  if (rf && rf.type !== 'json_schema') {
    throw new Error(`adaptador Anthropic: response_format '${rf.type}' não é suportado (só json_schema); json_object não existe na API da Anthropic`)
  }
  const system = params.messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n')
  const messages = params.messages
    .filter(m => m.role !== 'system')
    .map(m => ({ role: m.role, content: m.content }))

  const body = {
    model: params.model,
    max_tokens: Math.max(params.max_tokens ?? 0, MIN_MAX_TOKENS),
    messages,
    output_config: { effort: EFFORT },
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
  }
  if (system) body.system = system
  if (rf) body.output_config.format = { type: 'json_schema', schema: sanitizeSchema(rf.json_schema.schema) }
  return body
}

function toOpenAIShape(msg) {
  // Com o fallback de recusa, o que vem antes do último bloco 'fallback' é a saída parcial do
  // modelo que recusou; só o que vem depois é a resposta do modelo que assumiu.
  const blocks = msg.content ?? []
  let start = 0
  blocks.forEach((b, i) => { if (b.type === 'fallback') start = i + 1 })
  const text = blocks.slice(start).filter(b => b.type === 'text').map(b => b.text).join('')
  const refusal = msg.stop_reason === 'refusal' ? (msg.stop_details?.explanation || 'refusal') : null
  return {
    choices: [{
      index: 0,
      message: { role: 'assistant', content: text, refusal },
      finish_reason: FINISH[msg.stop_reason] ?? msg.stop_reason,
    }],
    usage: {
      prompt_tokens: msg.usage?.input_tokens ?? 0,
      completion_tokens: msg.usage?.output_tokens ?? 0,
    },
  }
}

export function createAnthropicChatClient({ apiKey, baseURL, client } = {}) {
  // O SDK monta /v1/... sozinho: um base_url cadastrado com /v1 viraria /v1/v1.
  // Timeout curto: as rotas ficam atrás do corte de ~100s do Cloudflare; o padrão do SDK
  // (10 min, 2 retries) deixaria o servidor gastando tokens depois de o usuário ver 524.
  const sdk = client ?? new Anthropic({
    apiKey,
    baseURL: baseURL ? new URL(baseURL).origin : undefined,
    timeout: SDK_TIMEOUT_MS,
    maxRetries: SDK_MAX_RETRIES,
  })
  return {
    sdk,
    chat: {
      completions: {
        async create(params) {
          const body = toAnthropicBody(params)
          return toOpenAIShape(await sdk.beta.messages.create(body))
        },
      },
    },
  }
}
