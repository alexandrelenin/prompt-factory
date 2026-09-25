/**
 * distill-style-guide.js — One-shot distillation of 373 competitor_refs → JSON style-guide
 *
 * Fetches all competitor_refs from PocketBase, sends them to gpt-4o-mini
 * for structural pattern extraction, and writes the resulting style-guide to
 * /home/alex/projects/prompt-factory/src/lib/competitor-style-guide.json
 *
 * D-08 (non-negotiable): extracts STRUCTURAL PATTERNS only — never verbatim phrases.
 * temperature=0.3 for deterministic distillation.
 *
 * Usage:
 *   cd deploy/_archive/migration && node distill-style-guide.js --dry-run   (no OpenAI call)
 *   cd deploy/_archive/migration && node distill-style-guide.js              (real run, ~$0.01)
 */

import PocketBase from 'pocketbase'
import OpenAI from 'openai'
import { writeFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { config } from 'dotenv'

config({ path: join(dirname(fileURLToPath(import.meta.url)), '.env') })

// ─── Setup ────────────────────────────────────────────────────────────────────

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

// WR-02: hard caps on OpenAI input to prevent token/cost blowout as the
// competitor_refs collection grows. Without these, 373+ refs would be sent in a
// single call (~75k tokens). Per-ref truncation stays at 800 chars; these add a
// ceiling on the number of refs per type and on total combined characters.
const MAX_REFS_PER_TYPE = Number(process.env.MAX_REFS_PER_TYPE ?? 120)
const MAX_CHARS_PER_REF = 800
// ~4 chars/token → budget ~60k input chars (~15k tokens) leaves headroom under
// gpt-4o-mini's context window alongside the system prompt and 2000 max_tokens.
const MAX_TOTAL_INPUT_CHARS = Number(process.env.MAX_TOTAL_INPUT_CHARS ?? 60000)

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // Critical: prevents autocancellation in loops

// ─── Validate env ─────────────────────────────────────────────────────────────

if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  console.error('ERROR: PB_EMAIL and PB_PASSWORD environment variables are required.')
  console.error('Usage: PB_EMAIL=alex@... PB_PASSWORD=... node distill-style-guide.js [--dry-run]')
  process.exit(1)
}

if (!process.env.OPENAI_API_KEY && !DRY_RUN) {
  console.error('ERROR: OPENAI_API_KEY environment variable is required.')
  console.error('Set it in the .env file or export it before running this script.')
  process.exit(1)
}

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null

// ─── Output path ──────────────────────────────────────────────────────────────

// Escrito quando isto morava no repo irmão prompt-factory-db. Hoje o deploy/ está dentro do
// próprio repo: deploy/_archive/migration/ → deploy/_archive/ → deploy/ → raiz → src/lib
const APP_LIB_DIR = join(__dir, '../../../src/lib')
const OUTPUT_PATH = join(APP_LIB_DIR, 'competitor-style-guide.json')

// ─── System prompt (D-08: extract structural patterns only) ──────────────────

const SYSTEM_PROMPT = `Você é um especialista em análise de padrões de engajamento para Reels de Instagram.

Sua tarefa é analisar um conjunto de textos de um perfil competitor de sucesso e extrair PADRÕES ESTRUTURAIS de engajamento — não os textos em si.

REGRA CRÍTICA (D-08): Os valores do JSON devem descrever PADRÕES e ESTRUTURAS — NUNCA copiar frases ou fragmentos dos textos de entrada. O objetivo é um manual de estilo, não uma compilação. Se você copiar qualquer texto verbatim do input, a tarefa falha.

Exemplos do que é CORRETO:
- hook_pattern: "Pergunta que evoca memória específica e saudade" (descreve estrutura)
- cta_type: { type: "etiquetar alguém", example_structure: "¿Conoces a alguien que [característica genérica]?" } (usa placeholder genérico)

Exemplos do que é ERRADO:
- hook_pattern: "¿Recuerdas cuando tu madre te preparaba..." (texto verbatim — proibido)
- cta_type: { example_structure: "¿Conoces a alguien que nunca olvida un aniversario?" } (frase específica — proibido)

Produza um JSON object puro, sem markdown fences, sem explicações, só o JSON. Formato exato:
{
  "hook_patterns": ["descrição estrutural do padrão 1", ...],
  "cta_types": [{"type": "nome do tipo", "example_structure": "template genérico com [placeholders]"}, ...],
  "comment_triggers": ["descrição estrutural do gatilho 1", ...],
  "emotional_arc": ["descrição do arco emocional 1", ...],
  "tone_rules": ["regra de tom 1", ...],
  "language_note": "observação sobre idioma/estilo linguístico"
}`

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(DRY_RUN ? 'DRY RUN — OpenAI call will be skipped' : 'REAL RUN — will call gpt-4o-mini')
  console.log(`PB URL: ${PB_URL}`)
  console.log()

  // Auth
  try {
    await pb.collection('users').authWithPassword(
      process.env.PB_EMAIL,
      process.env.PB_PASSWORD
    )
    console.log(`Authenticated as ${process.env.PB_EMAIL}`)
  } catch (err) {
    console.error('ERROR: Authentication failed:', err.message)
    process.exit(1)
  }

  // Fetch all competitor_refs
  console.log('Fetching competitor_refs...')
  const allRefs = await pb.collection('competitor_refs').getFullList({ requestKey: null })

  const descriptions = allRefs.filter(r => r.type === 'description').map(r => r.text)
  const transcriptions = allRefs.filter(r => r.type === 'transcription').map(r => r.text)

  console.log(`${allRefs.length} refs fetched (${descriptions.length} description, ${transcriptions.length} transcription)`)

  if (DRY_RUN) {
    console.log()
    console.log('DRY_RUN — skip OpenAI call')
    console.log('Output would be written to:', OUTPUT_PATH)
    return
  }

  // Verify output directory exists before calling OpenAI
  if (!existsSync(APP_LIB_DIR)) {
    throw new Error(
      `Output directory does not exist: ${APP_LIB_DIR}\n` +
      `Make sure the prompt-factory repo is at /home/alex/projects/prompt-factory/`
    )
  }

  // WR-02: cap input before building the prompt. Truncate each ref to
  // MAX_CHARS_PER_REF, limit the number of refs per type, and enforce a total
  // combined-character budget. Dropped refs are logged so the operator knows the
  // sample is partial.
  function capRefs(texts, label) {
    let dropped = 0
    let capped = texts.map(t => t.substring(0, MAX_CHARS_PER_REF))
    if (capped.length > MAX_REFS_PER_TYPE) {
      dropped += capped.length - MAX_REFS_PER_TYPE
      capped = capped.slice(0, MAX_REFS_PER_TYPE)
    }
    if (dropped > 0) {
      console.log(`  [WR-02] ${label}: dropped ${dropped} refs over MAX_REFS_PER_TYPE=${MAX_REFS_PER_TYPE}`)
    }
    return capped
  }

  let cappedDescriptions = capRefs(descriptions, 'descriptions')
  let cappedTranscriptions = capRefs(transcriptions, 'transcriptions')

  // Enforce the total-character budget by trimming the larger list until under budget.
  const totalChars = () =>
    cappedDescriptions.reduce((n, t) => n + t.length, 0) +
    cappedTranscriptions.reduce((n, t) => n + t.length, 0)
  let budgetDropped = 0
  while (totalChars() > MAX_TOTAL_INPUT_CHARS &&
         (cappedDescriptions.length + cappedTranscriptions.length) > 0) {
    if (cappedTranscriptions.length >= cappedDescriptions.length && cappedTranscriptions.length > 0) {
      cappedTranscriptions.pop()
    } else if (cappedDescriptions.length > 0) {
      cappedDescriptions.pop()
    } else {
      break
    }
    budgetDropped++
  }
  if (budgetDropped > 0) {
    console.log(`  [WR-02] dropped ${budgetDropped} additional refs to stay under MAX_TOTAL_INPUT_CHARS=${MAX_TOTAL_INPUT_CHARS}`)
  }

  // Build user prompt with both sections
  const userPrompt = `Analise os textos do perfil "Corazones que Conectan" abaixo e extraia padrões estruturais de engajamento.

IMPORTANTE: Extraia APENAS padrões estruturais — NUNCA copie frases ou fragmentos dos textos. Descreva o TIPO de estratégia, não as palavras usadas.

Total enviado: ${cappedDescriptions.length} descrições em PT + ${cappedTranscriptions.length} transcrições em ES (amostra de ${allRefs.length} refs)

Produza:
- hook_patterns: 5-8 padrões estruturais de abertura (como a atenção é capturada)
- cta_types: 4-6 tipos de CTA com example_structure usando [placeholders genéricos]
- comment_triggers: 5-8 gatilhos que provocam comentários (descrever o mecanismo)
- emotional_arc: 2-4 arcos emocionais típicos do conteúdo (jornada emocional do espectador)
- tone_rules: 3-5 regras de tom (como o criador fala, o que evita, a voz)
- language_note: observação sobre geração em espanhol e nuances de idioma

---

DESCRIÇÕES (PT) — ${cappedDescriptions.length} textos:
${cappedDescriptions.join('\n---\n')}

TRANSCRIÇÕES (ES) — ${cappedTranscriptions.length} textos:
${cappedTranscriptions.join('\n---\n')}`

  console.log()
  console.log('Calling gpt-4o-mini for structural distillation...')
  const estimatedTokens = Math.round(userPrompt.length / 4)
  console.log(`Prompt size: ~${estimatedTokens} tokens estimated`)

  // WR-02: enforce the estimate as a hard guard before spending money / hitting
  // the model context window. gpt-4o-mini has a 128k context; keep input well
  // under that. Override with MAX_PROMPT_TOKENS if intentionally larger.
  const MAX_PROMPT_TOKENS = Number(process.env.MAX_PROMPT_TOKENS ?? 90000)
  if (estimatedTokens > MAX_PROMPT_TOKENS) {
    throw new Error(
      `Estimated prompt size (~${estimatedTokens} tokens) exceeds MAX_PROMPT_TOKENS=${MAX_PROMPT_TOKENS}. ` +
      `Lower MAX_REFS_PER_TYPE / MAX_TOTAL_INPUT_CHARS or raise MAX_PROMPT_TOKENS.`
    )
  }

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.3,   // low: deterministic distillation, not creative generation
    max_tokens: 2000,
    // WR-06: force a pure JSON object response so we can JSON.parse the whole
    // content directly — no greedy { ... } regex that could capture surrounding
    // prose. (The prompt already says "JSON object", satisfying json_object mode.)
    response_format: { type: 'json_object' },
  })

  const rawContent = completion.choices[0].message.content

  let parsed
  try {
    parsed = JSON.parse(rawContent)
  } catch (err) {
    console.error('Raw response:', rawContent)
    throw new Error(`JSON.parse failed: ${err.message}`)
  }

  // Validate required keys
  const REQUIRED_KEYS = ['hook_patterns', 'cta_types', 'comment_triggers', 'emotional_arc', 'tone_rules', 'language_note']
  const missing = REQUIRED_KEYS.filter(k => !parsed[k] || (Array.isArray(parsed[k]) && parsed[k].length === 0))
  if (missing.length > 0) {
    throw new Error(`Style guide is missing or empty keys: ${missing.join(', ')}`)
  }

  // Build final artifact with metadata
  const styleGuide = {
    generated_at: new Date().toISOString().split('T')[0],
    source: `Corazones que Conectan (${allRefs.length} refs)`,
    ...parsed,
    _usage: {
      prompt_tokens: completion.usage.prompt_tokens,
      completion_tokens: completion.usage.completion_tokens,
      estimated_cost_usd: (
        (completion.usage.prompt_tokens * 0.15 + completion.usage.completion_tokens * 0.6) / 1000000
      ).toFixed(6),
    },
  }

  writeFileSync(OUTPUT_PATH, JSON.stringify(styleGuide, null, 2))
  console.log()
  console.log(`Style-guide written to: ${OUTPUT_PATH}`)
  console.log(`Usage: ${completion.usage.prompt_tokens} prompt + ${completion.usage.completion_tokens} completion tokens`)
  console.log(`Estimated cost: $${styleGuide._usage.estimated_cost_usd}`)
  console.log()
  console.log('Keys generated:')
  for (const key of REQUIRED_KEYS) {
    const val = parsed[key]
    const count = Array.isArray(val) ? val.length : '(string)'
    console.log(`  ${key}: ${count} items`)
  }
}

main().catch((err) => {
  console.error('FATAL ERROR:', err.message || err)
  process.exit(1)
})
