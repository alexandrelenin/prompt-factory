import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import OpenAI from 'openai'
import { randomUUID } from 'crypto'
import { config } from 'dotenv'
import { readFileSync, existsSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createV1Router } from './v1/router.js'
import { createPb } from './v1/pb.js'
import { createProviderWatch, createTelegramNotify } from './lib/providerWatch.js'
import { createAnthropicChatClient, isAnthropicBaseURL } from './lib/anthropicChat.js'

config()

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(cors())
app.use(express.json())

// CSP — production only. Dev (vite, local proxy) skips it because HMR needs unsafe-eval.
// PB origin must match the browser's VITE_PB_URL (build-time) per environment, else
// the browser's CSP blocks the login fetch ("Failed to fetch"). Derive it from env.
const PB_ORIGIN = process.env.VITE_PB_URL || process.env.PB_URL || 'https://prompt-factory-pb.readclarito.com'
if (process.env.NODE_ENV === 'production') {
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        connectSrc: ["'self'", PB_ORIGIN],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        frameAncestors: ["'none'"],
      },
    },
  }))
}

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

const PB_URL = process.env.PB_URL || 'https://prompt-factory-pb.readclarito.com'

// === Provider cache (Phase 28 / MODEL-02) ===
// Cache por tipo de geração, TTL 60s. Cada entrada: { data: record|null, ts: number }
const PROVIDER_CACHE_TTL = 60_000
const _providerCache = new Map()
// Allow-list de tipos válidos — fecha injeção no filtro PB (CR-01) e evita 400 silencioso.
const VALID_GENERATION_TYPES = ['speeches', 'captions', 'scenarios', 'outfits', 'image_scenes', 'review', 'all']

const OPENAI_FALLBACK = {
  baseURL: 'https://api.openai.com/v1',
  apiKey: process.env.OPENAI_API_KEY,
  model: 'gpt-4o-mini',
  supportsStructuredOutput: true,
  isFallback: true,
}

/**
 * O provider de IA é o OpenCode Go, cadastrado em `ai_providers` no PocketBase.
 * A conta OpenAI está FORA DE USO (sem crédito, e é decisão não recarregar), então
 * cair no OPENAI_FALLBACK não é "degradar": é quebrar em silêncio — o operador via
 * "provider rate limit" (429) sem nenhuma pista de que o provider real sumiu.
 *
 * Agora falha ALTO: erro com a causa exata, que as rotas já propagam no corpo do 500.
 * Quem quiser mesmo a OpenAI precisa pedir de propósito: ALLOW_OPENAI_FALLBACK=true.
 */
function resolveProviderFallback(reason, type) {
  if (process.env.ALLOW_OPENAI_FALLBACK === 'true' && process.env.OPENAI_API_KEY) {
    console.warn(`[provider] ${reason} — usando OPENAI_FALLBACK (ALLOW_OPENAI_FALLBACK=true)`)
    return OPENAI_FALLBACK
  }
  const err = new Error(
    `Provider de IA indisponível para '${type}': ${reason}. ` +
    `Cadastre/reative um provider em ai_providers (PocketBase) e confira a env var da chave no container. ` +
    `Para usar a OpenAI de propósito, defina ALLOW_OPENAI_FALLBACK=true.`
  )
  err.code = 'PROVIDER_NOT_CONFIGURED'
  console.error(`[provider] ${err.message}`)
  throw err
}

function inferStructuredOutputSupport(base_url) {
  if (!base_url) return false
  // PF10: a Anthropic tem structured outputs (json_schema) e NÃO tem json_object.
  if (isAnthropicBaseURL(base_url)) return true
  return base_url.includes('api.openai.com') || base_url.includes('azure.com')
}

// Modelos "reasoning" (ex: minimax-m3) antepõem um bloco <think>...</think> ao JSON de
// verdade, mesmo com finish_reason='stop' — sem isso, JSON.parse quebra em todo generate-*.
// Tira o bloco e, se ainda sobrar prosa em volta, corta pro primeiro '{'/'[' e último '}'/']'.
function parseModelJson(content) {
  let text = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  if (!text.startsWith('{') && !text.startsWith('[')) {
    const start = text.search(/[{[]/)
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'))
    if (start !== -1 && end !== -1) text = text.slice(start, end + 1)
  }
  return JSON.parse(text)
}

// Escapa um valor pra interpolação segura dentro de uma string de filtro PB (aspas simples).
// IDs do PB são alfanuméricos por estrutura, mas não dependemos disso.
function pbEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

// Custo estimado em USD a partir da contagem de tokens.
// ASSUME o pricing do gpt-4o-mini (input US$0,15 / output US$0,60 por 1M tokens).
// Se o modelo do gerador/revisor mudar, ajustar aqui — ou tornar model-aware
// adicionando campos de preço ao ai_providers (fora do escopo deste hardening).
function estimateCostUsd(promptTokens, completionTokens) {
  return ((promptTokens * 0.15 + completionTokens * 0.6) / 1_000_000).toFixed(6)
}

async function getActiveProvider(type) {
  // CR-01: só aceita tipos conhecidos antes de interpolar no filtro PB.
  if (!VALID_GENERATION_TYPES.includes(type)) {
    return resolveProviderFallback(`tipo de geração inválido '${type}'`, type)
  }
  const cached = _providerCache.get(type)
  if (cached && Date.now() - cached.ts < PROVIDER_CACHE_TTL) {
    return cached.data
  }

  let record
  try {
    const filter = encodeURIComponent(`(is_active=true&&(generation_type='${type}'||generation_type='all'))`)
    const url = `${PB_URL}/api/collections/ai_providers/records?filter=${filter}&perPage=1`
    const r = await fetch(url, {
      headers: { 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) throw new Error(`PB responded ${r.status}`)
    const data = await r.json()
    record = (data.items ?? [])[0]
  } catch (err) {
    // Só a consulta ao PB entra neste try — antes ele engolia TODOS os erros abaixo,
    // inclusive o de configuração, e devolvia a OpenAI sem ninguém perceber.
    return resolveProviderFallback(`falha ao consultar ai_providers em ${PB_URL} (${err.message})`, type)
  }

  if (!record) {
    return resolveProviderFallback('nenhum provider ativo em ai_providers', type)
  }
  const apiKey = process.env[record.env_key_name]
  if (!apiKey) {
    return resolveProviderFallback(
      `o provider '${record.name || record.model}' aponta para a env var ${record.env_key_name}, que não existe no container`, type)
  }
  const provider = {
    baseURL: record.base_url,
    apiKey,
    model: record.model,
    name: record.name,
    supportsStructuredOutput: inferStructuredOutputSupport(record.base_url),
    isFallback: false,
  }
  // Só sucesso é cacheado: erro de configuração deve reaparecer na chamada seguinte,
  // e a correção (reativar o registro / criar a env var) vale na hora.
  _providerCache.set(type, { data: provider, ts: Date.now() })
  return provider
}

// Middleware: validate the PB JWT the user already has (D-08).
// Calls PB auth-refresh with the raw token (no Bearer prefix — PB takes the cru token).
// User-Agent is mandatory: Cloudflare WAF 403s default lib UAs (memory: prod_pb_api_cloudflare_ua).
async function requireAuth(req, res, next) {
  const auth = req.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) return res.status(401).json({ error: 'unauthorized' })
  try {
    const r = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { 'Authorization': token, 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) return res.status(401).json({ error: 'unauthorized' })
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized' })
  }
}

// OpenCode Zen Go passou a exigir x-opencode-session em toda chamada ("Request is missing
// x-opencode-session and cannot be routed efficiently") — sem isso, generate-speeches/captions/
// scenarios/etc caem todos em 500. Um id estável por processo satisfaz a exigência.
const OPENCODE_SESSION_ID = randomUUID()

// Cria um cliente OpenAI para o provider. Reusa o global quando for OpenAI padrão.
// PF10: um adaptador por provider Anthropic (chave + base), reusado entre chamadas.
const _anthropicClients = new Map()

function getProviderClient(provider) {
  if (provider.baseURL === 'https://api.openai.com/v1') return openai
  if (isAnthropicBaseURL(provider.baseURL)) {
    const k = `${provider.baseURL}|${provider.apiKey}`
    if (!_anthropicClients.has(k)) {
      _anthropicClients.set(k, createAnthropicChatClient({ apiKey: provider.apiKey, baseURL: provider.baseURL }))
    }
    return _anthropicClients.get(k)
  }
  return new OpenAI({
    baseURL: provider.baseURL,
    apiKey: provider.apiKey,
    defaultHeaders: { 'x-opencode-session': OPENCODE_SESSION_ID },
  })
}

// Validação pós-parse para json_object fallback (MODEL-04)
// PF-1: 'experiencia' saiu — instruía o formato que a doutrina proíbe ("¿Alguna vez
// sentiste...?" pede resposta longa e MATA comentário). O valor CONTINUA no SelectField
// do PocketBase: 279 registros legados o usam e precisam seguir válidos. Isto aqui só
// governa o que a IA pode GERAR.
const VALID_CTA_TYPES = ['pergunta_ab', 'opiniao_direta', 'desafio']
const VALID_ENVIRONMENT_TYPES = ['indoor', 'outdoor']
const VALID_SPEAKERS = ['main', 'companion']
// PF-3C — papel do acompanhante. Vazio é legítimo e significa `daughter` (é o
// default do motor). Fonte única em src/lib/vehicleSpecGuard.js; esta cópia existe
// porque o container não tem src/lib (Dockerfile stage 2) e é guardada por
// src/lib/__tests__/enumSingleSource.test.js.
const VALID_COMPANION_ROLES = ['daughter', 'mother']
const VALID_DRESS_CODES = ['casual', 'smart-casual', 'formal', 'black-tie']
const VALID_INTENSITY_LEVELS = [1, 2, 3, 4]

// Decisão do Alex (08/10/2026): nenhuma fala e nenhuma legenda pede ação à
// espectadora (comentar, escrever, dime, compartilhar, guardar, seguir, like...).
// A Meta pune engagement bait. Fonte única em src/lib/semPedido.js; esta cópia
// existe porque o container não tem src/lib (Dockerfile stage 2) e é guardada por
// src/lib/__tests__/semPedido.test.js, que exige a MESMA regex.
// >>> PEDIDO_ACAO_RE (bloco copiado em api/server.js — mantenha idêntico)
// Fronteira Unicode: nada de letra/dígito colado antes nem depois.
const PA_INICIO = '(?<![\\p{L}\\p{N}])'
const PA_FIM = '(?![\\p{L}\\p{N}])'
// Sujeito/pronome/artigo logo antes → o verbo está no indicativo (narração) ou é
// substantivo ("la etiqueta"), não é imperativo dirigido a ela.
const PA_NAO_IMPERATIVO =
  '(?<!(?<![\\p{L}\\p{N}])(?:que|quien|se|me|te|le|les|lo|la|los|las|nos|él|ella|ellas|ellos|' +
  'nadie|siempre|nunca|también|no|un|una|sin|de|mi|su|tu|el)\\s+)'
// Verbos ambíguos: imperativo == 3ª pessoa do presente (ou substantivo).
const PA_AMBIGUOS = [
  'comenta', 'escribe', 'responde', 'contesta', 'comparte', 'reacciona', 'etiqueta',
  'd[eé]ja\\s+(?:un|una|unos|tu|tus)',
  'gu[aá]rda\\s+(?:este|esta|esto|el\\s+v[ií]deo|el\\s+reel)',
]
// Sempre pedido: enclítico, subjuntivo de pedido, plural, ou locução fixa.
const PA_SEMPRE = [
  'com[eé]nt(?:ame(?:lo)?|alo|ala|anos|ar(?:me|lo)?|arios?|en|es)',
  'escr[ií]b(?:eme(?:lo)?|elo|ela|enos|irme|irlo|as|an|anme|iendo|i[eé]ndome)',
  'd[eé]j(?:ame|anos|enme)\\s+(?:un|una|unos|tu|tus|saber|el|la)',
  'd[eé]jen\\s+(?:un|una|su|sus)',
  'd[ií]me(?:lo|la)?', 'dilo', 'd[ií]ganme(?:lo)?',
  'cu[eé]nt(?:ame(?:lo)?|anos|enme)',
  'resp[oó]nd(?:eme|elo|anme|an)', 'cont[eé]st(?:ame|anme|en)',
  'comp[aá]rt(?:elo|ela|elos|eme|an|anlo|irlo)',
  's[ií]gue(?:me|nos)', 's[ií]ganme', 'sigue\\s+(?:me|(?:la|mi|esta)\\s+p[aá]gina)',
  'etiqu[eé]ta(?:la|lo|las|los|me)', 'etiqueten',
  'dale\\s+(?:un\\s+)?(?:like|me\\s+gusta|coraz[oó]n(?:cito)?|\\p{Extended_Pictographic})',
  'likes?',
  'reaccionen', 'reacciona\\s+con',
  'm[aá]nd(?:ame|anos)\\s+(?:un|una|tu)', 'env[ií](?:ame|anos)',
  'suscr[ií]b(?:ete|anse)', 'hazme\\s+saber', 'reg[aá]l(?:ame|anos)\\s+(?:un|una|tu)',
  'quiero\\s+leer(?:te|\\s+tus?)',
  '\\u{1F447}', // 👇 — neste formato, a seta aponta os comentários
]
const PEDIDO_ACAO_RE = new RegExp(
  `(?:${PA_NAO_IMPERATIVO}${PA_INICIO}(?:${PA_AMBIGUOS.join('|')})${PA_FIM})` +
  `|(?:${PA_INICIO}(?:${PA_SEMPRE.join('|')})${PA_FIM})`,
  'iu',
)
/** true se o texto pede alguma ação à espectadora. NFC antes: acento decomposto
 *  (NFD) não casaria [eé]. Não-string → false. */
function pedeAcao(texto) {
  if (typeof texto !== 'string' || !texto) return false
  return PEDIDO_ACAO_RE.test(texto.normalize('NFC'))
}
// <<< PEDIDO_ACAO_RE

function validateAndFilterSpeeches(items) {
  return items.filter(item => {
    if (typeof item.speech_text !== 'string' || !item.speech_text.trim()) return false
    if (typeof item.engagement_goal !== 'string' || !item.engagement_goal.trim()) return false
    if (!VALID_INTENSITY_LEVELS.includes(Number(item.intensity_level))) return false
    if (!VALID_CTA_TYPES.includes(item.cta_type)) return false
    const normalized = normalizeEmotion(item.emotion_category)
    if (normalized === null) return false
    item.emotion_category = normalized
    return true
  })
}

function validateAndFilterCaptions(items) {
  return items.filter(item => {
    return (
      typeof item.hook === 'string' && item.hook.trim() &&
      typeof item.cta === 'string' && item.cta.trim() &&
      typeof item.hashtags === 'string' && item.hashtags.trim()
    )
  })
}

function validateAndFilterScenarios(items) {
  const VALID_TIME_OF_DAY = ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk', 'golden hour', 'twilight', 'early evening', 'evening', 'night']
  return items.filter(item => {
    return (
      typeof item.scenario_name === 'string' && item.scenario_name.trim() &&
      typeof item.scenario_description === 'string' && item.scenario_description.trim() &&
      VALID_ENVIRONMENT_TYPES.includes(item.environment_type) &&
      VALID_TIME_OF_DAY.includes(item.time_of_day) &&
      typeof item.visual_mood === 'string' && item.visual_mood.trim() &&
      typeof item.categoria_variedade === 'string' && item.categoria_variedade.trim() &&
      VALID_SCENARIO_TYPES.includes(item.scenario_type) &&
      VALID_SPEAKERS.includes(item.speaker)
    )
  })
}

function validateAndFilterOutfits(items) {
  return items.filter(item => {
    return (
      typeof item.outfit_code === 'string' && item.outfit_code.trim() &&
      typeof item.outfit_description === 'string' && item.outfit_description.trim() &&
      typeof item.color_palette === 'string' && item.color_palette.trim() &&
      typeof item.style === 'string' && item.style.trim() &&
      VALID_DRESS_CODES.includes(item.dress_code)
    )
  })
}

// Fase 4 (image-bulk-ai-backfill): valida cenas de IMAGEM (retrato foto).
// Guardrail do achado: a CENA descreve só ambiente+luz — NUNCA linguagem de
// vídeo/selfie/câmera/telefone (o motivo de NÃO reusar as cenas de vídeo). O
// json_schema garante campos/enum, mas não o conteúdo — por isso filtramos SEMPRE.
function validateAndFilterImageScenes(items) {
  const VALID_TIME_OF_DAY = ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk', 'golden hour', 'twilight', 'early evening', 'evening', 'night']
  const BANNED = /\b(selfies?|phones?|iphones?|smartphones?|cameras?|filming|filmed|videos?|reels?|vlog|webcam|mirror|recording|footage)\b/i
  return items.filter(item => {
    if (typeof item.scenario_name !== 'string' || !item.scenario_name.trim()) return false
    if (typeof item.scenario_description !== 'string' || !item.scenario_description.trim()) return false
    if (!VALID_TIME_OF_DAY.includes(item.time_of_day)) return false
    if (BANNED.test(item.scenario_description)) return false
    return true
  })
}

// Fonte de verdade dos emotion_category canônicos (D-16-01, D-16-04)
const CANONICAL_EMOTIONS = [
  'conexão emocional',
  'curiosidade',
  'romance',
  'sedução leve',
  'vulnerabilidade',
  'nostalgia',
  'pergunta direta',
  'pega',
]

// Rede de segurança leve: normaliza acento/trim antes de comparar (não cobre invenção — o strict cobre)
function normalizeEmotion(value) {
  if (typeof value !== 'string') return null
  const v = value.trim().normalize('NFC')
  if (CANONICAL_EMOTIONS.includes(v)) return v
  // comparação tolerante: normaliza NFD e remove diacríticos para matching residual
  // WR-02: usa a propriedade Unicode \p{Diacritic} em vez de um range literal de combining
  // marks no source — robusto a corrupção de encoding do arquivo por editores/ferramentas.
  const stripped = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const match = CANONICAL_EMOTIONS.find(c => stripped(c) === stripped(v))
  return match ?? null
}

// Style-guide path differs between local dev (api/ alongside src/lib/) and the
// production image (server.js at /app/, JSON copied next to it by the Dockerfile).
const styleGuidePath = [
  path.join(__dirname, '../src/lib/competitor-style-guide.json'), // local dev
  path.join(__dirname, 'competitor-style-guide.json'),           // container runtime
].find((p) => existsSync(p))
if (!styleGuidePath) {
  throw new Error('competitor-style-guide.json not found in any known location')
}
const styleGuide = JSON.parse(readFileSync(styleGuidePath, 'utf-8'))
const guideSection = `\n\nPADRÕES DO CONCORRENTE (estrutura de engajamento comprovado — usar como referência de estilo, NUNCA copiar):
HOOKS: ${styleGuide.hook_patterns.join(' | ')}
CTAs: ${styleGuide.cta_types.map(c => c.type).join(' | ')}
GATILHOS: ${styleGuide.comment_triggers.join(' | ')}
ARCO EMOCIONAL: ${styleGuide.emotional_arc[0]}
REGRA DE IDIOMA: ${styleGuide.language_note}`

const SPEECHES_FACTORY = `Eres un copywriter experto en Reels de Instagram.
Tu trabajo es crear frases cortas y poderosas en español, diseñadas para que un hombre maduro (silver fox, 44 años) diga directamente a la cámara, dirigido a mujeres 40+.

REGLAS ESTRICTAS:
- Máximo 25 palabras por frase
- Siempre en español
- Tono: íntimo, directo, cálido, emocional
- NUNCA uses vulgaridad o contenido sexual explícito
- NUNCA repitas frases que ya existen (se te proporcionará la lista)
- Cada frase debe provocar una respuesta emocional inmediata
- Incluye variedad: preguntas, afirmaciones, provocaciones, confesiones

CATEGORÍAS DISPONIBLES:
- conexão emocional: frases que crean vínculo emocional profundo
- curiosidade: frases que generan intriga y ganas de saber más
- romance: frases románticas que hacen suspirar
- sedução leve: frases con tensión sutil, sin ser explícitas
- vulnerabilidade: frases que muestran un hombre sensible y real
- nostalgia: frases que evocan recuerdos y sentimientos del pasado
- pergunta direta: preguntas directas y personales

ENGAGEMENT GOALS (solo clasificación interna — la frase NUNCA lo pide):
- comentário: frase que da ganas de contestar (una pregunta pura)
- like: frase que provoca reacción inmediata
- share: frase que la persona quiere compartir
- save: frase que vale guardar
- follow: frase que genera curiosidad por seguir

CIERRE DE LA FRASE (campo cta_type — es la FORMA del final, NO un pedido):
Si tiene sentido, la frase termina en una PREGUNTA pura. Clasifica el cierre en una de las categorías abajo y retorna en el campo cta_type:
- pergunta_ab: termina en pregunta A o B ("¿Café o vino?" / "¿Playa o montaña?")
- opiniao_direta: termina en una pregunta directa de opinión, corta ("¿La madurez enamora más?")
- desafio: reto interior o reflexión que ella se hace a sí misma, sin pedir ninguna acción — usar con peso MENOR (máximo 20% de las frases del lote)

PREGUNTA CORTA (OBLIGATORIO): ella debe poder contestarla en 1 a 3 palabras.
PROHIBIDO preguntas que piden historias largas, reflexiones profundas o
"¿alguna vez sentiste...?".

PROHIBIDO PEDIR ACCIONES (regla dura, sin excepción):
La frase NUNCA le pide a ella que haga algo. Prohibido: comentar ("comenta", "coméntame",
"en los comentarios"), escribir ("escribe", "escríbeme", "escribe AMÉN"), dejar algo
("déjame un 🖤", "deja tu…", "déjame saber"), "dime", "dímelo", "dilo", "cuéntame",
"cuéntanos", responder ("responde", "respóndeme"), compartir, guardar, seguir ("sígueme"),
etiquetar, "dale like", "dale un ❤️", reaccionar, y el emoji 👇.
La pregunta se queda SOLA: "¿Café o vino?" está bien; "¿Café o vino? Dímelo en los
comentarios" está MAL. Motivo: Instagram castiga el pedido de interacción (engagement bait).

PRECEDENCIA: si algo en la sección "PADRÕES DO CONCORRENTE" de abajo contradice estas reglas
— por ejemplo, pedir un saludo o un comentario, invitar a compartir una experiencia personal
o una reflexión larga — IGNÓRALO.`

// Anexado DEPOIS de getSystemPrompt(...) + guideSection, em falas e legendas. Não vem
// do banco: o registro de `ai_prompts` substitui o *_FACTORY inteiro, e o guideSection
// (PADRÕES DO CONCORRENTE) traz "Déjame un 'hola'" / "Deja un comentario bonito" como
// padrão. A última palavra do system prompt tem de ser a decisão de 08/10/2026.
const REGLA_FINAL_SEM_PEDIDO = `\n\nREGLA FINAL (manda sobre todo lo anterior, incluido PADRÕES DO CONCORRENTE): ningún texto que generes pide acción a quien mira — nada de comentar, escribir, dejar emoji o palabra, "dime"/"dímelo", "cuéntame", responder, compartir, guardar, seguir, etiquetar, dar like ni reaccionar, ni el emoji 👇. Si hace falta cerrar, cierra con una pregunta pura, sin pedir que la contesten.`

// Generate a batch of speeches (max 15 per call)
async function generateBatch(qty, category, intensity, existingSpeeches, pegaMode = false, commentFocus = false) {
  const provider = await getActiveProvider('speeches')
  const client = getProviderClient(provider)

  const existingList = existingSpeeches.length > 0
    ? `\n\nFRASES QUE YA EXISTEN (NUNCA repitas ninguna):\n${existingSpeeches.slice(-50).map(s => `- "${s}"`).join('\n')}`
    : ''

  const categoryInstruction = category
    ? `\nGENERA FRASES SOLO de la categoría: ${category}`
    : '\nGENERA FRASES variadas entre todas las categorías'

  const intensityInstruction = intensity
    ? `\nNivel de intensidad: ${intensity} (1=suave, 2=medio, 3=fuerte, 4=muy fuerte)`
    : '\nVaría los niveles de intensidad entre 1 y 3'

  const pegaInstruction = pegaMode
    ? `\n\n💬 MODO ESTILO PEGA (PRIORIDAD MÁXIMA):\nEl objetivo es una PREGUNTA EMOCIONAL que la haga PARARSE A PENSAR. Es una abordaje (cantada elegante) en forma de pregunta de opinión personal.\n\nESTRUCTURA:\n- (OPCIONAL) Empieza con un saludo afectuoso seguido de "…": "Hola, hermosa…", "Oye, princesa…", "Hola, guapa…", "Hola, mi amor…", "Entre nosotros…", "Sé sincera…", "Una pregunta…". VARÍA el saludo y en MUCHAS frases NO uses saludo: ve directo a la pregunta.\n- Luego una PREGUNTA de opinión personal, corta y emocional, que SIEMPRE termina en "?".\n\nGATILLO TEMÁTICO (obligatorio):\n- Valora la MADUREZ y la EXPERIENCIA por encima de la juventud y la apariencia.\n- Mezcla deseo + atracción + opinión personal + fantasía.\n- Ángulos: experiencia vs juventud, qué cualidad de un hombre te hace suspirar, si la madurez vuelve más seductor a un hombre, qué hace inolvidable a un hombre.\n\nTONO:\n- Provocativo pero ELEGANTE. NUNCA vulgar ni sexual explícito.\n- Máximo ~16 palabras. Debe sonar natural dicho en voz alta a cámara.\n\nREGLAS (OBLIGATORIAS):\n- En este modo, "engagement_goal" SIEMPRE debe ser "comentário".\n- En este modo, "emotion_category" SIEMPRE debe ser "pega".\n- Cada frase TERMINA con "?" y la pregunta va SOLA: NUNCA añadas "dímelo", "comenta", "en los comentarios" ni ningún otro pedido.`
    : ''

  // PF-1 → 08/10/2026: era o MODO FOCO EN COMENTARIOS, que mandava fechar a fala com
  // gatilho ("Comenta SÍ", "Déjame un 🖤", "Dímelo"). A decisão de 08/10 proibiu pedido
  // de ação (a Meta pune engagement bait), então o modo virou MODO PREGUNTA: só ficam os
  // formatos que são pergunta pura. O parâmetro segue `commentFocus` para não quebrar a
  // UI. Mutuamente exclusivo com pegaMode: o Pega já força pergunta + 'pega'.
  const commentFocusInstruction = commentFocus && !pegaMode
    ? `\n\n🎯 MODO PREGUNTA (PRIORIDAD MÁXIMA):\nCADA frase TERMINA en una PREGUNTA pura de BAJO ESFUERZO: ella la contesta en 1 segundo, SIN pensar, en 1 a 3 palabras.\n\nFORMATOS (varía entre ellos, NUNCA repitas siempre el mismo):\n1. Pregunta binaria: "¿Café o vino?" / "¿Playa o montaña?" / "¿De día o de noche?"\n2. Sí/no directo y personal: "¿Estás sola esta noche?" / "¿Me darías una oportunidad?"\n3. Identidad fácil: "¿Desde qué ciudad me ves?" / "¿De qué país eres?"\n\nREGLAS (OBLIGATORIAS):\n- La pregunta va SOLA al final: NUNCA añadas "dímelo", "comenta", "en los comentarios", "déjame un…", "responde" ni emoji pidiendo respuesta\n- PROHIBIDO preguntas que piden historias largas o reflexiones profundas\n- Debe sonar 100% natural dicha en voz alta a cámara, nunca forzada\n- En este modo, "engagement_goal" SIEMPRE debe ser "comentário" y "cta_type" es "pergunta_ab" u "opiniao_direta"`
    : ''

  const schemaExample = `{"speech_text":"frase","emotion_category":"categoría","intensity_level":1,"engagement_goal":"comentário","cta_type":"opiniao_direta"}`
  const jsonObjectHint = provider.supportsStructuredOutput
    ? ''
    : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"speeches":[${schemaExample}]}\n`

  const userPrompt = `Genera exactamente ${qty} frases nuevas y únicas.${categoryInstruction}${intensityInstruction}${commentFocusInstruction}${pegaInstruction}${existingList}${jsonObjectHint}

Responde con un objeto JSON { "speeches": [...] }. Formato de cada item:
{"speech_text":"frase","emotion_category":"categoría","intensity_level":1,"engagement_goal":"comentário","cta_type":"opiniao_direta"}`

  const responseFormat = provider.supportsStructuredOutput
    ? {
        type: 'json_schema',
        json_schema: {
          name: 'speeches_batch',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              speeches: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    speech_text: { type: 'string' },
                    emotion_category: { type: 'string', enum: CANONICAL_EMOTIONS },
                    intensity_level: { type: 'integer', enum: [1, 2, 3, 4] },
                    engagement_goal: { type: 'string' },
                    cta_type: { type: 'string', enum: VALID_CTA_TYPES },
                  },
                  required: ['speech_text', 'emotion_category', 'intensity_level', 'engagement_goal', 'cta_type'],
                  additionalProperties: false,
                },
              },
            },
            required: ['speeches'],
            additionalProperties: false,
          },
        },
      }
    : { type: 'json_object' }

  if (!provider.supportsStructuredOutput) {
    console.log('[provider] json_schema not supported — using json_object fallback for speeches')
  }

  const completion = await client.chat.completions.create({
    model: provider.model,
    messages: [
      { role: 'system', content: getSystemPrompt('speeches', SPEECHES_FACTORY) + guideSection + REGLA_FINAL_SEM_PEDIDO },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.95,
    max_tokens: 4000,
    response_format: responseFormat,
  })

  const choice = completion.choices[0]
  // Tratar refusal ou truncamento como erro de batch (re-tentativa pelo caller)
  if (choice.message.refusal || choice.finish_reason !== 'stop') {
    throw new Error(`batch refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
  }

  const result = parseModelJson(choice.message.content)
  const rawSpeeches = result.speeches ?? []

  // Para json_schema strict: rede de segurança leve de acento. Para json_object: validação completa.
  const speeches = provider.supportsStructuredOutput
    ? rawSpeeches.filter((item) => {
        const normalized = normalizeEmotion(item.emotion_category)
        if (normalized === null) return false
        item.emotion_category = normalized
        return true
      })
    : validateAndFilterSpeeches(rawSpeeches)

  // 08/10/2026: o prompt proíbe pedido de ação, mas o modelo escorrega. Fala que pede
  // ação (comenta/dímelo/déjame un…) é descartada aqui; a rota gera lote extra.
  const semPedido = speeches.filter(item => !pedeAcao(item.speech_text))
  const descartadas = speeches.length - semPedido.length
  if (descartadas > 0) {
    console.log(`[speeches] ${descartadas}/${speeches.length} fala(s) descartada(s) por pedido de ação`)
  }

  return {
    speeches: semPedido,
    descartadas,
    usage: completion.usage
  }
}

// Generate new speeches (handles large quantities via batching)
app.post('/api/generate-speeches', requireAuth, async (req, res) => {
  try {
    const { quantity = 10, category, intensity, existingSpeeches = [], pegaMode = false, commentFocus = false } = req.body
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return res.status(400).json({ error: 'quantity must be an integer between 1 and 100' })
    }
    if (!Array.isArray(existingSpeeches) || existingSpeeches.some(s => typeof s !== 'string')) {
      return res.status(400).json({ error: 'existingSpeeches must be an array of strings' })
    }
    const safeExisting = existingSpeeches.slice(0, 200)
    const BATCH_SIZE = 15
    // 08/10/2026: generateBatch descarta fala que pede ação (e a validação descarta fala
    // malformada). Faltou quantidade? Até MAX_LOTES_EXTRAS lotes a mais para completar —
    // teto, não meta: com o modelo obedecendo, nenhum extra roda. Pior caso numa fatia
    // de 45 do /bulk: 3 + 3 lotes ≈ 84s, ainda abaixo do corte de ~100s do Cloudflare.
    const MAX_LOTES_EXTRAS = 3
    const maxLotes = Math.ceil(quantity / BATCH_SIZE) + MAX_LOTES_EXTRAS

    let allSpeeches = []
    let totalPromptTokens = 0
    let totalCompletionTokens = 0
    let totalDescartadas = 0
    let lotes = 0

    while (allSpeeches.length < quantity && lotes < maxLotes) {
      const batchQty = Math.min(BATCH_SIZE, quantity - allSpeeches.length)
      const alreadyGenerated = allSpeeches.map(s => s.speech_text)
      const combined = [...safeExisting, ...alreadyGenerated]

      const result = await generateBatch(batchQty, category, intensity, combined, pegaMode, commentFocus)
      allSpeeches.push(...result.speeches)
      totalDescartadas += result.descartadas
      totalPromptTokens += result.usage.prompt_tokens
      totalCompletionTokens += result.usage.completion_tokens
      lotes++
    }
    // O modelo pode devolver mais que o pedido no lote; nunca passa de `quantity` (≤ 100).
    allSpeeches = allSpeeches.slice(0, quantity)
    if (totalDescartadas > 0 || allSpeeches.length < quantity) {
      console.log(`[speeches] pedidas ${quantity}, entregues ${allSpeeches.length}, descartadas por pedido de ação ${totalDescartadas}, lotes ${lotes}`)
    }

    res.json({
      speeches: allSpeeches,
      discarded_action_requests: totalDescartadas,
      usage: {
        prompt_tokens: totalPromptTokens,
        completion_tokens: totalCompletionTokens,
        estimated_cost: estimateCostUsd(totalPromptTokens, totalCompletionTokens)
      }
    })
  } catch (error) {
    console.error('Error generating speeches:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: speeches]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})

const CAPTIONS_FACTORY = `Eres un experto en copywriting para Instagram Reels. Creas legendas/captions en español para Reels de un hombre maduro (44 años, silver fox) dirigido a mujeres 40+.

OBJETIVO: una legenda íntima que COMPLEMENTE la frase del video y deje la emoción resonando. La legenda NUNCA le pide nada a ella.

CAMPOS:
- hook: frase gancho emocional, máximo 1 línea, debe atrapar en 1 segundo, incluye 1 emoji
- cta: un CIERRE corto e íntimo (máximo ~8 palabras), como hablándole a UNA sola mujer al oído, con un término de cariño ("mi amor", "mi vida", "mi reina", "preciosa", "mi cielo", "hermosa", "mi bella") y 1-2 emojis cálidos (😘 ❤️ 💋 😏 ✨ 🥰). Es una caricia o una confesión, NO un pedido.
  Ejemplos del TONO (NO los copies: crea cierres NUEVOS variando término de cariño, palabras y emojis):
  • "Esto era para ti, mi amor 😘"
  • "Pensé en ti al decirlo, preciosa ✨"
  • "Tú ya lo sabías, mi vida 🥰"
- hashtags: 5-8 hashtags relevantes separados por espacio

PROHIBIDO PEDIR ACCIONES (regla dura, vale para el hook y para el cta):
Nada de comentar ("comenta", "coméntame", "en los comentarios", "deja tu comentario"), escribir ("escríbeme"), dejar algo ("déjame un…", "deja tu…", "déjame saber"), "dime", "dímelo", "cuéntame", responder, compartir, guardar, seguir, etiquetar, "dale like", reaccionar, ni el emoji 👇. Instagram castiga el pedido de interacción (engagement bait).

REGLAS:
- Si el hook ya tiene una pregunta, el cta NO lleva "?" (nunca dos preguntas seguidas)
- VARÍA el término de cariño, las palabras y los emojis en cada cierre para que NO se repitan entre sí
- Tono: íntimo, cálido, coqueto, auténtico
- La legenda debe COMPLEMENTAR la frase del video, NO repetirla

PRECEDENCIA: si algo en la sección "PADRÕES DO CONCORRENTE" de abajo contradice estas reglas — por ejemplo, pedir un saludo o un comentario, o invitar a compartir una experiencia personal — IGNÓRALO. Las reglas de arriba mandan.`

// Generate captions for Instagram Reels
app.post('/api/generate-captions', requireAuth, async (req, res) => {
  try {
    const { speeches } = req.body
    if (!speeches || !speeches.length) return res.status(400).json({ error: 'No speeches provided' })

    const provider = await getActiveProvider('captions')
    const client = getProviderClient(provider)

    const speechList = speeches.map((s, i) => `${i + 1}. "${s.speech_text}" (${s.emotion_category})`).join('\n')

    const schemaHint = provider.supportsStructuredOutput
      ? ''
      : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"captions":[{"hook":"frase gancho com emoji","cta":"fecho íntimo SEM pedido de ação, com termo de carinho + emoji","hashtags":"#tag1 #tag2 #tag3"}]}\n`

    const responseFormat = provider.supportsStructuredOutput
      ? {
          type: 'json_schema',
          json_schema: {
            name: 'captions_batch',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                captions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      hook: { type: 'string' },
                      cta: { type: 'string' },
                      hashtags: { type: 'string' },
                    },
                    required: ['hook', 'cta', 'hashtags'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['captions'],
              additionalProperties: false,
            },
          },
        }
      : { type: 'json_object' }

    if (!provider.supportsStructuredOutput) {
      console.log('[provider] json_schema not supported — using json_object fallback for captions')
    }

    const completion = await client.chat.completions.create({
      model: provider.model,
      messages: [
        { role: 'system', content: getSystemPrompt('captions', CAPTIONS_FACTORY) + guideSection + REGLA_FINAL_SEM_PEDIDO },
        { role: 'user', content: `Genera una legenda de Instagram única para cada uno de estos Reels, en el MISMO orden. El cta es un cierre corto e íntimo (término de cariño + 1-2 emojis) que NO pide ninguna acción: nada de comentar, escribir, "déjame", "dime" ni 👇; y sin "?" si el hook ya tiene pregunta. VARÍA el término de cariño, las palabras y los emojis para que no se repitan entre sí:\n\n${speechList}${schemaHint}\n\nResponde con un objeto JSON { "captions": [...] } con campos separados:\n{"hook":"frase gancho con emoji","cta":"cierre íntimo sin pedido, con término de cariño + emoji","hashtags":"#tag1 #tag2 #tag3 #tag4 #tag5"}` }
      ],
      temperature: 0.9,
      // Fora do escopo da doutrina PF-1, mas necessário para ela ser testável:
      // provider de raciocínio (OpenCode Zen/Go) gasta ~1500 tokens PENSANDO antes de
      // escrever — medido: deepseek-v4-pro 1729 reasoning + ~250 de saída para 3 legendas.
      // Com o teto antigo (600 p/ 3 legendas) toda chamada morria em finish_reason=length.
      // max_tokens é TETO, não gasto: provider sem raciocínio não fica mais caro.
      max_tokens: Math.min(speeches.length * 200 + 2500, 8000),
      response_format: responseFormat,
    })

    const choice = completion.choices[0]
    if (choice.message.refusal || choice.finish_reason !== 'stop') {
      throw new Error(`captions refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
    }
    const result = parseModelJson(choice.message.content)
    const rawCaptions = result.captions ?? []
    // 08/10/2026: legenda inválida ou cujo hook/cta pede ação vira null NA MESMA POSIÇÃO.
    // A UI casa legenda e fala pelo índice (BulkGenerator), então um filter() — que era
    // o que o json_object fazia — desalinha todas as seguintes. null = a UI mantém a
    // legenda de template daquela fala.
    let descartadas = 0
    const captions = rawCaptions.map((c) => {
      const valida = c !== null && typeof c === 'object' &&
        (provider.supportsStructuredOutput || validateAndFilterCaptions([c]).length === 1)
      if (valida && !pedeAcao(c.hook) && !pedeAcao(c.cta)) return c
      if (valida) descartadas++
      return null
    })
    if (descartadas > 0) {
      console.log(`[captions] ${descartadas}/${rawCaptions.length} legenda(s) descartada(s) por pedido de ação`)
    }

    res.json({
      captions,
      discarded_action_requests: descartadas,
      usage: {
        prompt_tokens: completion.usage.prompt_tokens,
        completion_tokens: completion.usage.completion_tokens,
        estimated_cost: estimateCostUsd(completion.usage.prompt_tokens, completion.usage.completion_tokens)
      }
    })
  } catch (error) {
    console.error('Error generating captions:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: captions]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})

// Generate scenarios coherent with a persona archetype
const SCENARIOS_FACTORY = `Eres un director de arte y cinematógrafo experto en Reels verticales (9:16) para Instagram.
Diseñas ESCENARIOS/ambientes donde un hombre maduro (silver fox, 45-57 años) protagoniza un video vertical íntimo hablando a cámara, dirigido a mujeres 40+.

REGLAS ESTRICTAS:
- Cada escenario debe ser COHERENTE con el arquetipo/profesión del personaje indicado (ej: ranchero→campo/establo, médico→clínica/ciudad, capitán→puerto/mar, carpintero→taller).
- La descripción visual SIEMPRE en INGLÉS, cinematográfica, lista para un modelo de video (Veo3).
- Incluye: lugar, iluminación, atmósfera, estética premium pero realista (filmado en iPhone, nunca CGI).
- COHERENCIA DE ENCUADRE con el CAMPO scenario_type: el encuadre selfie vertical íntimo (protagonista con el teléfono en mano hablando a cámara) vale para scenario_type='solo' y para scenario_type='family_moment'. En 'family_moment' el protagonista TAMBIÉN sostiene el teléfono y habla a cámara, pero con UN familiar en el encuadre (hijo/a, nieto/a o su madre anciana), presente y cálido pero MUDO y sin dirigirse a la cámara; su mano libre puede actuar dentro del gesto familiar que la escena describe (guiar, sostener, abrazar, ajustar). Para 'movement' describe la cámara cinematográfica externa siguiendo al protagonista (tracking shot). Para 'vehicle' describe POV interior del vehículo. Para 'situational_character' describe el plano del acompañante junto al protagonista. En estos tres últimos casos NUNCA menciones selfie, teléfono, cámara en mano, ni que el protagonista se graba a sí mismo — describe el AMBIENTE y la LUZ, no el equipo de captura.
- Nada de texto en pantalla, nada explícito. Personas visibles: para 'solo'/'movement'/'vehicle' NINGUNA; para 'situational_character' exactamente UN personaje secundario (familia/amigo/colega) presente y coherente con la escena; para 'family_moment' exactamente UN familiar, con vínculo generacional (padre/abuelo con hijo o nieto, o hijo adulto con su madre anciana) — NUNCA pareja, NUNCA energía romántica.
- Varía lugares y mood. NUNCA repitas escenarios que ya existen (se te dará la lista).

LISTA DE VARIEDAD (cubrir a lo largo de las generaciones, según el arquetipo):
carros de lujo, aeronaves/jets privados, navíos/yates, hoteles/posadas de lujo, lagos/represas, esquí/montaña nevada, viajes/aeropuertos, parques/jardines privados, restaurantes/viñedos, caballos/haras, granjas/ranchos, montañas, estadios/arenas deportivas, polo/country club, helipuerto, estudio de música/escenario, galería de arte/atelier, taller/carpintería, cuartel/rescate, biblioteca/oficina, spa/clínica premium.

VOCABULARIO time_of_day (usa SOLO estos 11 valores, nada más):
sunrise, morning, midday, afternoon, sunset, dusk, golden hour, twilight, early evening, evening, night.
Distribuye los escenarios entre mañana (sunrise/morning), tarde (midday/afternoon), fin de tarde (sunset/dusk/golden hour) y noche (twilight/early evening/evening/night). Incluye SIEMPRE al menos uno de mañana.

CAMPO categoria_variedade: en cada escenario incluye "categoria_variedade" con el tema corto de la lista de variedad (ej: "carro", "iate", "fazenda", "hotel", "esqui", "restaurante", "musica", "galeria").

CAMPO environment_type: elige 'indoor' (interior: casa, taller, cabina, clínica, estudio) u 'outdoor' (exterior: campo, calle, lago, montaña, puerto) — SIEMPRE coherente con el lugar descrito.

CAMPO scenario_type: classifica o tipo de cena. Valores permitidos: solo (protagonista sozinho), movement (protagonista em movimento — correndo, andando, a cavalo, pedalando), vehicle (cena interior de veículo — carro, jato, iate, helicóptero), situational_character (cena com outro personagem presente — amigo, colega — em que o ACOMPANHANTE filma e fala), family_moment (cena de família: o PROTAGONISTA filma a selfie e fala, com UM familiar em quadro, mudo e sem endereçar a câmera — é selfie, sim, e o speaker continua 'main'). Escolha o valor mais adequado para cada cenário gerado.

CAMPO speaker: indica quem fala no vídeo. Valores permitidos: main (o protagonista fala — padrão para quase todos os cenários), companion (o acompanhante fala — usar SOMENTE quando scenario_type='situational_character' e o acompanhante é o foco da fala). Para todos os outros tipos de cena, use 'main' — inclusive em 'family_moment', onde o familiar em quadro NUNCA fala.

CAMPO companion_role: QUEM é o acompanhante que fala. Preencha SOMENTE quando scenario_type='situational_character' E speaker='companion'; em qualquer outro caso devolva "" (string vazia). Valores permitidos: daughter (a filha ADULTA do protagonista, 25-32 anos, que segura o telefone e fala dele) ou mother (a MÃE IDOSA do protagonista, que segura o telefone e fala do filho). O papel decide qual banco de falas o motor pode usar — errar aqui coloca a fala de uma filha na boca de uma senhora de 80 anos. Se a cena tem um amigo, colega ou outro personagem que não seja filha adulta nem mãe idosa, devolva "" e use speaker='main'.`

const VALID_SCENARIO_TYPES = ['solo', 'movement', 'vehicle', 'situational_character', 'family_moment']

app.post('/api/generate-scenarios', requireAuth, async (req, res) => {
  try {
    const { quantity = 8, persona = {}, existingScenarios = [], archetype = '' } = req.body
    // WR-03: espelha a validação de /api/generate-speeches — quantity não-numérico
    // produzia max_tokens=NaN e erro 500 opaco da OpenAI. UI permite no máximo 20.
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return res.status(400).json({ error: 'quantity must be an integer between 1 and 20' })
    }

    const provider = await getActiveProvider('scenarios')
    const client = getProviderClient(provider)

    const personaCtx = `PERSONAJE:\n- Nombre: ${persona.persona_name || '—'}\n- Arquetipo: ${archetype || persona.archetype || '—'}\n- Nacionalidad: ${persona.nationality || '—'}`
    const existingList = existingScenarios.length > 0
      ? `\n\nESCENARIOS QUE YA EXISTEN (NUNCA repitas ninguno):\n${existingScenarios.slice(-60).map(s => `- ${s}`).join('\n')}`
      : ''

    const schemaHint = provider.supportsStructuredOutput
      ? ''
      : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"scenarios":[{"scenario_name":"nome","scenario_description":"desc en inglés","environment_type":"indoor","time_of_day":"morning","visual_mood":"mood","categoria_variedade":"carro","scenario_type":"solo","speaker":"main"}]}\n`

    const userPrompt = `Genera exactamente ${quantity} escenarios NUEVOS, únicos y coherentes con el personaje.\n${personaCtx}${existingList}${schemaHint}`

    const responseFormat = provider.supportsStructuredOutput
      ? {
          type: 'json_schema',
          json_schema: {
            name: 'scenarios_batch',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                scenarios: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      scenario_name: { type: 'string' },
                      scenario_description: { type: 'string' },
                      environment_type: { type: 'string', enum: ['indoor', 'outdoor'] },
                      time_of_day: { type: 'string', enum: ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk', 'golden hour', 'twilight', 'early evening', 'evening', 'night'] },
                      visual_mood: { type: 'string' },
                      categoria_variedade: { type: 'string' },
                      scenario_type: { type: 'string', enum: VALID_SCENARIO_TYPES },
                      speaker: { type: 'string', enum: VALID_SPEAKERS },
                      // '' entra no enum porque o campo só se aplica a cena de
                      // acompanhante; em strict mode toda propriedade é required,
                      // então o modelo precisa de um valor para dizer "não se aplica".
                      companion_role: { type: 'string', enum: [...VALID_COMPANION_ROLES, ''] },
                    },
                    required: ['scenario_name', 'scenario_description', 'environment_type', 'time_of_day', 'visual_mood', 'categoria_variedade', 'scenario_type', 'speaker', 'companion_role'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['scenarios'],
              additionalProperties: false,
            },
          },
        }
      : { type: 'json_object' }

    if (!provider.supportsStructuredOutput) {
      console.log('[provider] json_schema not supported — using json_object fallback for scenarios')
    }

    const completion = await client.chat.completions.create({
      model: provider.model,
      messages: [
        { role: 'system', content: getSystemPrompt('scenarios', SCENARIOS_FACTORY) + guideSection },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.9,
      max_tokens: Math.min(4000, quantity * 240),
      response_format: responseFormat,
    })

    const choice = completion.choices[0]
    if (choice.message.refusal || choice.finish_reason !== 'stop') {
      throw new Error(`scenarios refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
    }
    const result = parseModelJson(choice.message.content)
    const rawScenarios = result.scenarios ?? []

    let scenarios
    if (provider.supportsStructuredOutput) {
      // WR-03: json_schema strict garante scenario_type dentro do enum; rede de segurança mantida
      scenarios = rawScenarios
      for (const s of scenarios) {
        if (!VALID_SCENARIO_TYPES.includes(s.scenario_type)) s.scenario_type = ''
        if (!VALID_SPEAKERS.includes(s.speaker)) s.speaker = 'main'
      }
    } else {
      scenarios = validateAndFilterScenarios(rawScenarios)
    }
    // PF-3C — `companion_role` só significa alguma coisa em cena de acompanhante
    // que FALA. Fora disso é ruído, e ruído aqui não é inofensivo: o motor lê papel
    // vazio como `daughter`, então um 'mother' perdido numa cena solo não faz nada,
    // mas um papel preenchido numa cena errada mente sobre quem está em quadro.
    for (const s of scenarios) {
      const aplicavel = s.scenario_type === 'situational_character' && s.speaker === 'companion'
      s.companion_role = aplicavel && VALID_COMPANION_ROLES.includes(s.companion_role)
        ? s.companion_role
        : ''
    }

    res.json({
      scenarios,
      usage: {
        prompt_tokens: completion.usage.prompt_tokens,
        completion_tokens: completion.usage.completion_tokens,
        estimated_cost: estimateCostUsd(completion.usage.prompt_tokens, completion.usage.completion_tokens)
      }
    })
  } catch (error) {
    console.error('Error generating scenarios:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: scenarios]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})

const IMAGE_SCENES_FACTORY = `Você é um diretor de arte especialista em FOTOS de retrato (não vídeo) para Instagram, voltadas a mulheres 40+.
Crie descrições de CENA + LUZ para um retrato fotorrealista, aconchegante e romântico, de um homem maduro atraente (silver fox, 45-57 anos), enquadrado do peito para cima (chest-up portrait).

REGRAS ESTRITAS:
- Escreva SEMPRE em INGLÊS.
- Cada "scenario_description" é uma FRASE PREPOSICIONAL curta de CENÁRIO + LUZ que completa a frase "Photorealistic portrait photograph of a man, <SUA FRASE>". Comece com preposição de lugar: "in a...", "on a...", "beside a...", "by a...", "at a...". Ex.: "in a cozy rustic kitchen with warm morning light and soft creamy bokeh".
- TEMA: aconchegante / romântico / íntimo — cozinhas rústicas, salas com lareira, jardins de rosas, varandas, vinhedos, cabanas, bibliotecas quentes, à luz de velas, golden hour em terraço. Luz SEMPRE quente e suave; foco raso (shallow depth of field), bokeh cremoso.
- PROIBIDO qualquer linguagem de VÍDEO / SELFIE / CÂMERA / TELEFONE: nada de "selfie", "phone", "iPhone", "camera", "filming", "recording", "vlog", "reel", "video", "webcam", "mirror". A cena descreve só o AMBIENTE e a LUZ — NUNCA a captura nem o equipamento.
- PROIBIDO mencionar outras pessoas, texto/letras na imagem, ou marcas.
- Varie os lugares e o mood. NUNCA repita cenas que já existem (a lista será fornecida).
- NUNCA copie nem adapte conteúdo de terceiros.

CAMPO time_of_day: escolha EXATAMENTE um de: sunrise, morning, midday, afternoon, sunset, dusk, golden hour, twilight, early evening, evening, night — coerente com a luz descrita. Distribua entre manhã, tarde, fim-de-tarde e noite.
CAMPO scenario_name: rótulo curto em inglês (2-4 palavras), ex. "Candlelit Living Room".

Output: array JSON de objetos com os campos scenario_name (string, inglês), scenario_description (string, inglês) e time_of_day (um dos valores acima).`

app.post('/api/generate-image-scenes', requireAuth, async (req, res) => {
  try {
    const { quantity = 8, existingScenes = [] } = req.body
    // Mesma validação de /api/generate-scenarios: quantity não-inteiro produz
    // max_tokens=NaN e 500 opaco. UI limita a 20.
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return res.status(400).json({ error: 'quantity must be an integer between 1 and 20' })
    }

    const provider = await getActiveProvider('image_scenes')
    const client = getProviderClient(provider)

    const existingList = existingScenes.length > 0
      ? `\n\nCENAS QUE JÁ EXISTEM (NUNCA repita nenhuma):\n${existingScenes.slice(-60).map(s => `- ${s}`).join('\n')}`
      : ''

    const schemaHint = provider.supportsStructuredOutput
      ? ''
      : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"scenes":[{"scenario_name":"nome","scenario_description":"in a cozy ... warm light","time_of_day":"morning"}]}\n`

    const userPrompt = `Gere exatamente ${quantity} cenas de retrato NOVAS, únicas, no estilo aconchegante/romântico descrito.${existingList}${schemaHint}`

    const responseFormat = provider.supportsStructuredOutput
      ? {
          type: 'json_schema',
          json_schema: {
            name: 'image_scenes_batch',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                scenes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      scenario_name: { type: 'string' },
                      scenario_description: { type: 'string' },
                      time_of_day: { type: 'string', enum: ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk', 'golden hour', 'twilight', 'early evening', 'evening', 'night'] },
                    },
                    required: ['scenario_name', 'scenario_description', 'time_of_day'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['scenes'],
              additionalProperties: false,
            },
          },
        }
      : { type: 'json_object' }

    if (!provider.supportsStructuredOutput) {
      console.log('[provider] json_schema not supported — using json_object fallback for image scenes')
    }

    const completion = await client.chat.completions.create({
      model: provider.model,
      messages: [
        { role: 'system', content: getSystemPrompt('image_scenes', IMAGE_SCENES_FACTORY) },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.9,
      max_tokens: Math.min(4000, quantity * 180),
      response_format: responseFormat,
    })

    const choice = completion.choices[0]
    if (choice.message.refusal || choice.finish_reason !== 'stop') {
      throw new Error(`image scenes refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
    }
    const result = parseModelJson(choice.message.content)
    const rawScenes = result.scenes ?? []
    // Filtra SEMPRE (mesmo no structured-output): o schema garante campos/enum,
    // mas o guardrail de linguagem-de-vídeo é conteúdo — só o validador pega.
    const scenes = validateAndFilterImageScenes(rawScenes)

    res.json({
      scenes,
      usage: {
        prompt_tokens: completion.usage.prompt_tokens,
        completion_tokens: completion.usage.completion_tokens,
        estimated_cost: estimateCostUsd(completion.usage.prompt_tokens, completion.usage.completion_tokens)
      }
    })
  } catch (error) {
    console.error('Error generating image scenes:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: image_scenes]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})

const OUTFITS_FACTORY = `Você é um estilista especialista em looks masculinos para Reels de Instagram voltados para mulheres 40+. Crie descrições de vestuário ORIGINAIS, coerentes com o arquétipo, que transmitam status, autenticidade e apelo. NUNCA copie nem adapte conteúdo de terceiros. NUNCA use textos de outros conteúdos. IMPORTANTE: escreva o campo "outfit_description" SEMPRE em INGLÊS (descrição visual cinematográfica para o modelo de vídeo Veo3); os campos color_palette e style também em inglês. CAMPO dress_code: inclua em cada look o campo "dress_code" classificando a formalidade em EXATAMENTE um destes 4 valores: "casual" (camiseta/jeans/look de fazenda/esportivo), "smart-casual" (blazer informal/camisa social sem gravata/malha refinada), "formal" (terno completo/camisa e gravata), "black-tie" (smoking/traje de gala). Output: array JSON com os campos outfit_code (string), outfit_description (string), color_palette (string), style (string), dress_code (casual|smart-casual|formal|black-tie).`

// === Prompt cache (Phase 27 / PROMPT-03) ===
// TTL ~60s: Express relê ai_prompts do PB sem restart.
// Fallback: se fetch falhar ou campo vazio, usa texto de fábrica (*_FACTORY).
const PROMPT_CACHE_TTL_MS = 60_000
let promptCacheData = null  // Map<key, string> | null
let promptCacheTs = 0       // timestamp do último fetch bem-sucedido

async function refreshPromptCache() {
  try {
    const url = `${PB_URL}/api/collections/ai_prompts/records?perPage=50`
    const r = await fetch(url, {
      headers: { 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) return  // mantém cache anterior ou null
    const data = await r.json()
    const map = new Map()
    for (const rec of (data.items ?? [])) {
      const text = (rec.content ?? '').trim()
      // PROMPT-05: ignora registros com content vazio — fallback ao *_FACTORY
      if (text) map.set(rec.key, text)
    }
    promptCacheData = map
    promptCacheTs = Date.now()
  } catch {
    // falha silenciosa — próxima chamada tentará de novo
  }
}

// Retorna o texto do prompt para uma dada key.
// Se cache expirou (>60s) dispara refresh assíncrono em background sem await
// (stale-while-revalidate: usa dado antigo enquanto refresca).
// PROMPT-05: se cache vazio ou key ausente, retorna factory string.
function getSystemPrompt(key, factory) {
  const now = Date.now()
  if (now - promptCacheTs > PROMPT_CACHE_TTL_MS) {
    refreshPromptCache()  // fire-and-forget
  }
  return promptCacheData?.get(key) ?? factory
}

// === Reviewer (Phase 30 / REVIEW-*) ===

// Cache da config do revisor (TTL 60s — mesmo padrão do prompt cache)
const REVIEWER_CACHE_TTL = 60_000
let _reviewerConfig = null
let _reviewerConfigTs = 0

async function getReviewerConfig(adminToken) {
  if (_reviewerConfig && Date.now() - _reviewerConfigTs < REVIEWER_CACHE_TTL) {
    return _reviewerConfig
  }
  try {
    const r = await fetch(`${PB_URL}/api/collections/ai_reviewer_config/records?perPage=1`, {
      headers: { 'Authorization': `Bearer ${adminToken}`, 'User-Agent': 'prompt-factory-api/1.0' },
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

// Cache do token admin PB (TTL 30min) — usa users collection, não _superusers
// (exercita as mesmas API rules que a UI, satisfazendo @request.auth.id = owner)
const PB_ADMIN_TOKEN_TTL = 30 * 60 * 1000
let _pbAdminToken = null
let _pbAdminTokenTs = 0

async function getPbAdminToken() {
  if (_pbAdminToken && Date.now() - _pbAdminTokenTs < PB_ADMIN_TOKEN_TTL) {
    return _pbAdminToken
  }
  const r = await fetch(`${PB_URL}/api/collections/users/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'prompt-factory-api/1.0' },
    body: JSON.stringify({
      identity: process.env.PB_REVIEWER_EMAIL,
      password: process.env.PB_REVIEWER_PASSWORD,
    }),
  })
  if (!r.ok) throw new Error(`PB admin auth failed: ${r.status}`)
  const data = await r.json()
  _pbAdminToken = data.token
  _pbAdminTokenTs = Date.now()
  return _pbAdminToken
}

// PATCH dos campos reviewer_* no PB via fetch com Bearer token admin
// Se 401: invalida cache do token (caller deve renovar e retry)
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
  if (r.status === 401) {
    _pbAdminToken = null  // invalida cache
    throw Object.assign(new Error('token expired'), { status: 401 })
  }
  if (!r.ok) throw new Error(`PB PATCH failed: ${r.status}`)
  return r.json()
}

// Checagem determinística de palavras proibidas (D-08)
// Accent-insensitive (NFD+strip) + word-boundary + case-insensitive
// Reusa o mesmo pattern de normalizeEmotion() (WR-02: \p{Diacritic} unicode property)
function stripDiacriticsReviewer(str) {
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function checkForbiddenWordsServer(text, forbiddenWords) {
  if (!text || !Array.isArray(forbiddenWords) || !forbiddenWords.length) return null
  const normalizedText = stripDiacriticsReviewer(text.toLowerCase())
  for (const word of forbiddenWords) {
    if (!word?.trim()) continue
    const escaped = stripDiacriticsReviewer(word.trim().toLowerCase())
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`\\b${escaped}\\b`, 'i')
    if (regex.test(normalizedText)) return word.trim()
  }
  return null
}

// Revisão LLM de um item via structured output (D-10: temperatura 0, 1 call por item)
// Cobre repetição (REVIEW-04) e coerência (REVIEW-05) numa única chamada
async function reviewItem(item, config, provider, recentSpeeches) {
  const client = getProviderClient(provider)

  const speechText = item.expand?.speech_id?.speech_text ?? ''
  const captionText = item.caption ?? ''
  const archetype = item.expand?.persona_id?.archetype ?? 'desconhecido'
  const slotIntensity = item.expand?.speech_id?.intensity_level ?? ''
  const recentList = (recentSpeeches ?? []).slice(0, 20).map(s => `- "${s}"`).join('\n')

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

  const jsonObjectHint = provider.supportsStructuredOutput
    ? ''
    : '\nRESPONDA APENAS COM JSON VÁLIDO: {"score": <0-10>, "reason": "<texto>"}\n'

  const userPrompt = `FALA: "${speechText}"
CAPTION: "${captionText}"${jsonObjectHint}`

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

  if (!provider.supportsStructuredOutput) {
    console.log('[reviewer] json_schema not supported — using json_object fallback')
  }

  const completion = await client.chat.completions.create({
    model: provider.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0,      // D-10: máximo determinismo
    max_tokens: 350,     // WR-03: 200 truncava JSON com reason longa; 350 cobre schema + 120-char reason com folga
    response_format: responseFormat,
  })

  // WR-03: espelhar padrão dos siblings (speeches/captions/scenarios/outfits) — finish_reason !== 'stop' é erro
  const choice = completion.choices[0]
  if (choice.message.refusal || choice.finish_reason !== 'stop') {
    throw new Error(`reviewer refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
  }

  const raw = parseModelJson(choice.message.content)
  const score = typeof raw.score === 'number' ? Math.min(10, Math.max(0, Math.round(raw.score))) : null
  const reason = typeof raw.reason === 'string' ? raw.reason.slice(0, 120) : ''
  return { score, reason, usage: completion.usage }
}

app.post('/api/generate-outfits', requireAuth, async (req, res) => {
  try {
    const { quantity = 6, archetype = '', existingOutfits = [] } = req.body
    const existingList = existingOutfits.length > 0
      ? `\n\nOUTFITS QUE JÁ EXISTEM (NUNCA repita nenhum):\n${existingOutfits.slice(-20).map(o => `- ${o}`).join('\n')}`
      : ''

    const provider = await getActiveProvider('outfits')
    const client = getProviderClient(provider)

    const schemaHint = provider.supportsStructuredOutput
      ? ''
      : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"items":[{"outfit_code":"code","outfit_description":"desc em inglês","color_palette":"palette","style":"style","dress_code":"casual"}]}\n`

    const userPrompt = `Arquétipo: ${archetype}. Gere exatamente ${quantity} looks distintos para esse personagem.${existingList}${schemaHint}`

    const responseFormat = provider.supportsStructuredOutput
      ? {
          type: 'json_schema',
          json_schema: {
            name: 'outfits_batch',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      outfit_code: { type: 'string' },
                      outfit_description: { type: 'string' },
                      color_palette: { type: 'string' },
                      style: { type: 'string' },
                      dress_code: { type: 'string', enum: ['casual', 'smart-casual', 'formal', 'black-tie'] },
                    },
                    required: ['outfit_code', 'outfit_description', 'color_palette', 'style', 'dress_code'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['items'],
              additionalProperties: false,
            },
          },
        }
      : { type: 'json_object' }

    if (!provider.supportsStructuredOutput) {
      console.log('[provider] json_schema not supported — using json_object fallback for outfits')
    }

    const completion = await client.chat.completions.create({
      model: provider.model,
      messages: [
        { role: 'system', content: getSystemPrompt('outfits', OUTFITS_FACTORY) + guideSection },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.9,
      max_tokens: Math.min(4000, quantity * 240),
      response_format: responseFormat,
    })

    const choice = completion.choices[0]
    if (choice.message.refusal || choice.finish_reason !== 'stop') {
      throw new Error(`outfits refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
    }
    const result = parseModelJson(choice.message.content)
    const rawItems = result.items ?? []
    const items = provider.supportsStructuredOutput
      ? rawItems
      : validateAndFilterOutfits(rawItems)

    res.json({
      items,
      usage: {
        prompt_tokens: completion.usage.prompt_tokens,
        completion_tokens: completion.usage.completion_tokens,
        estimated_cost: estimateCostUsd(completion.usage.prompt_tokens, completion.usage.completion_tokens)
      }
    })
  } catch (error) {
    console.error('Error generating outfits:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: outfits]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})

// Revisa generated_prompts pendentes (reviewer_score = null) via LLM + check determinístico
// Retorna { reviewed, approved, rejected, estimated_cost }
// REVIEW-07: nunca bloqueia o save — endpoint manual acionado pelo botão "Revisar pendentes"
app.post('/api/review-pending', requireAuth, async (req, res) => {
  try {
    // 1. Obter token admin do PB (usado tanto no fetch de config quanto nas escritas).
    // Buscar o token ANTES da config torna o fetch de config autenticado (fail-closed): se a
    // rule da coleção ai_reviewer_config passar a exigir auth, a config continua carregando em
    // vez de voltar vazia e desabilitar o revisor silenciosamente.
    let adminToken = await getPbAdminToken()

    // 2. Carregar config do revisor (fetch autenticado)
    const config = await getReviewerConfig(adminToken)
    if (!config || !config.enabled) {
      return res.json({ reviewed: 0, approved: 0, rejected: 0, skipped: 'reviewer disabled', estimated_cost: '0' })
    }

    // 3. Buscar itens pendentes: discriminador é reviewer_reason vazio.
    // Pre-existing records têm reviewer_score=0 (NumberField zero-value) e reviewer_pass=false
    // (BoolField zero-value), portanto reviewer_score = null não retorna nada. Após revisão,
    // reviewer_reason é sempre preenchido (razão LLM ou "palavra proibida: X").
    // perPage=20 — teto fixo por call (P-NEW-5: evita revisar histórico inteiro)
    const filter = encodeURIComponent('reviewer_reason = ""')
    const pendingUrl = `${PB_URL}/api/collections/generated_prompts/records?filter=${filter}&expand=speech_id,persona_id&perPage=20`
    const pendingR = await fetch(pendingUrl, {
      headers: { 'Authorization': `Bearer ${adminToken}`, 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!pendingR.ok) throw new Error(`PB fetch pending failed: ${pendingR.status}`)
    const pendingData = await pendingR.json()
    const items = pendingData.items ?? []

    if (!items.length) {
      return res.json({ reviewed: 0, approved: 0, rejected: 0, estimated_cost: '0' })
    }

    // 4. Carregar provider de revisão
    const provider = await getActiveProvider('review')

    // 5. Buscar falas recentes por persona_id para checagem de repetição (D-11)
    const generationTypes = Array.isArray(config.generation_types) ? config.generation_types : ['speeches', 'captions']
    const maxRepetitionDays = config.max_repetition_days ?? 7
    const cutoffDate = new Date(Date.now() - maxRepetitionDays * 86400000).toISOString().split('T')[0]

    // Coletar persona_ids distintos dos itens a revisar
    const personaIds = [...new Set(items.map(i => i.persona_id).filter(Boolean))]
    const recentSpeechesByPersona = {}

    for (const personaId of personaIds) {
      try {
        // WR-04: exclude items still being reviewed (pending → reviewer_pass=false)
        // and rejected history — count only APPROVED falas as "recent". This kills
        // the self-reference (the current batch is pending, so it no longer compares
        // an item against itself) and makes the window reflect content in circulation.
        const recentFilter = encodeURIComponent(`persona_id = '${pbEscape(personaId)}' && created >= '${cutoffDate}' && reviewer_pass = true`)
        const recentUrl = `${PB_URL}/api/collections/generated_prompts/records?filter=${recentFilter}&expand=speech_id&perPage=50`
        const recentR = await fetch(recentUrl, {
          headers: { 'Authorization': `Bearer ${adminToken}`, 'User-Agent': 'prompt-factory-api/1.0' },
        })
        if (recentR.ok) {
          const recentData = await recentR.json()
          recentSpeechesByPersona[personaId] = (recentData.items ?? [])
            .map(r => r.expand?.speech_id?.speech_text)
            .filter(Boolean)
        }
      } catch {
        recentSpeechesByPersona[personaId] = []
      }
    }

    // 6. Loop de revisão
    let reviewed = 0, approved = 0, rejected = 0
    let totalPromptTokens = 0, totalCompletionTokens = 0

    for (const item of items) {
      const speechText = item.expand?.speech_id?.speech_text ?? ''
      const captionText = item.caption ?? ''
      const personaId = item.persona_id

      // Verificar se o tipo do item está habilitado em generation_types (D-01/P-NEW-4)
      // WR-02: itens com tipo desabilitado NÃO são marcados permanentemente — eles devem
      // tornar-se revisáveis se Alex habilitar o tipo depois. Permanecem pending e são
      // re-buscados quando o tipo for re-habilitado.
      const hasSpeech = !!item.speech_id
      const hasCaption = !!captionText
      const typeEnabled = (hasSpeech && generationTypes.includes('speeches')) ||
                          (hasCaption && generationTypes.includes('captions'))
      if (!typeEnabled) continue

      // WR-02: sem conteúdo revisável é condição permanente (speech deletada + sem caption).
      // Marcar com sentinel para que o item saia do pending e não consuma slot de batch.
      if (!speechText && !captionText) {
        try {
          await patchReviewerFields(item.id, {
            reviewer_pass: false,
            reviewer_reason: 'sem conteúdo para revisar',
          }, adminToken)
        } catch (patchErr) {
          if (patchErr.status === 401) {
            adminToken = await getPbAdminToken()
            await patchReviewerFields(item.id, {
              reviewer_pass: false,
              reviewer_reason: 'sem conteúdo para revisar',
            }, adminToken)
          } else {
            throw patchErr
          }
        }
        rejected++
        reviewed++
        continue
      }

      // D-06: forbidden-word double-check determinístico (defesa em profundidade)
      const forbiddenWords = Array.isArray(config.forbidden_words) ? config.forbidden_words : []
      const hit = checkForbiddenWordsServer(speechText + ' ' + captionText, forbiddenWords)
      if (hit) {
        try {
          await patchReviewerFields(item.id, {
            reviewer_pass: false,
            reviewer_reason: `palavra proibida: ${hit}`,
          }, adminToken)
        } catch (patchErr) {
          // P-NEW-3: retry em 401 (token expirado)
          if (patchErr.status === 401) {
            adminToken = await getPbAdminToken()
            await patchReviewerFields(item.id, {
              reviewer_pass: false,
              reviewer_reason: `palavra proibida: ${hit}`,
            }, adminToken)
          } else {
            throw patchErr
          }
        }
        rejected++
        reviewed++
        continue
      }

      // D-10: chamada LLM estruturada (temperatura 0, 1 call por item)
      let result
      try {
        result = await reviewItem(item, config, provider, recentSpeechesByPersona[personaId] ?? [])
      } catch (llmErr) {
        console.warn(`[reviewer] reviewItem failed for ${item.id}: ${llmErr.message}`)
        continue  // pula item se LLM falhou
      }

      // WR-02: score inválido não deixa reviewer_reason vazio (re-enfileiraria item indefinidamente)
      if (result.score === null) {
        try {
          await patchReviewerFields(item.id, {
            reviewer_pass: false,
            reviewer_reason: 'revisão indisponível',
          }, adminToken)
        } catch (patchErr) {
          if (patchErr.status === 401) {
            adminToken = await getPbAdminToken()
            await patchReviewerFields(item.id, {
              reviewer_pass: false,
              reviewer_reason: 'revisão indisponível',
            }, adminToken)
          } else {
            throw patchErr
          }
        }
        rejected++
        reviewed++
        continue
      }

      // D-04: >= não > (score=7 com threshold=7 deve aprovar)
      const scoreThreshold = config.score_threshold ?? 7
      const reviewerPass = result.score >= scoreThreshold

      // WR-01: garantir invariante do discriminador — reviewer_reason nunca pode ser vazio após decisão.
      // Se o LLM devolveu reason vazia/whitespace, substituir por sentinel descritivo.
      const reviewerReason = result.reason?.trim()
        ? result.reason.slice(0, 120)
        : (reviewerPass ? 'aprovado' : 'rejeitado pela IA')

      try {
        await patchReviewerFields(item.id, {
          reviewer_pass: reviewerPass,
          reviewer_score: result.score,
          reviewer_reason: reviewerReason,
        }, adminToken)
      } catch (patchErr) {
        // P-NEW-3: retry em 401
        if (patchErr.status === 401) {
          adminToken = await getPbAdminToken()
          await patchReviewerFields(item.id, {
            reviewer_pass: reviewerPass,
            reviewer_score: result.score,
            reviewer_reason: reviewerReason,
          }, adminToken)
        } else {
          throw patchErr
        }
      }

      totalPromptTokens += result.usage?.prompt_tokens ?? 0
      totalCompletionTokens += result.usage?.completion_tokens ?? 0
      reviewed++
      if (reviewerPass) approved++
      else rejected++
    }

    const estimatedCost = estimateCostUsd(totalPromptTokens, totalCompletionTokens)
    res.json({ reviewed, approved, rejected, estimated_cost: estimatedCost })

  } catch (error) {
    console.error('Error in review-pending:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: reviewer]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})

// A07: vigia que autentica a chave do provider (ao subir e a cada 6h) e avisa no Telegram
// quando ela é recusada. Regras em api/lib/providerWatch.js.
const PROVIDER_WATCH_INTERVAL = 6 * 60 * 60 * 1000
const providerWatch = createProviderWatch({
  getProvider: () => getActiveProvider('captions'),
  notify: createTelegramNotify({ token: process.env.TELEGRAM_BOT_TOKEN, chatId: process.env.TELEGRAM_CHAT_ID }),
})
providerWatch.check()
setInterval(() => providerWatch.check(), PROVIDER_WATCH_INTERVAL).unref()

// Health check
// O 'model' daqui era a string literal 'gpt-4o-mini', que continuava sendo devolvida
// mesmo com outro provider ativo — e fazia parecer que o app estava na OpenAI quando não
// estava. Agora reporta o provider REAL. Nunca lança: `status` segue 'ok' para o
// healthcheck do container mesmo com o provider quebrado; quem diz isso é `provider.ok`.
// `provider.ok` só confere a configuração; `key` diz se a chave autentica (última checagem
// do vigia). Com a chave recusada, `provider.ok` vira false — antes ficava verde (A07).
app.get('/api/health', async (req, res) => {
  let provider = { ok: false, error: null, model: null, base_url: null, name: null, fallback: null }
  try {
    const p = await getActiveProvider('captions')
    provider = {
      ok: true,
      error: null,
      model: p.model,
      base_url: p.baseURL,
      name: p.name ?? null,
      fallback: p.isFallback === true,
    }
  } catch (err) {
    provider.error = err.message
  }
  const key = providerWatch.state()
  if (provider.ok && key.status === 'auth_failed') {
    provider.ok = false
    provider.error = `chave recusada pelo provider (${key.error})`
  }
  res.json({ status: 'ok', model: provider.model, provider, key })
})

// API v1 de leitura para os agentes (plano 011; contrato em docs/API.md; chaves na tela /api-keys).
app.use('/api/v1', createV1Router({
  pb: createPb({ pbUrl: PB_URL, email: process.env.PB_API_EMAIL, password: process.env.PB_API_PASSWORD }),
}))

// Serve the front-end build (same origin as the API)
app.use('/prompt-factory', express.static(path.join(__dirname, 'public')))
// SPA fallback — React Router handles /queue, /personas, etc. on the client
app.get('/prompt-factory/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
})
app.get('/', (req, res) => res.redirect('/prompt-factory/'))

const PORT = process.env.PORT || 3050
app.listen(PORT, () => {
  console.log(`🚀 Prompt Factory API running on port ${PORT}`)
})
