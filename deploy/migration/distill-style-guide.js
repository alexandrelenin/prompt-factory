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
 *   cd deploy/migration && node distill-style-guide.js --dry-run   (no OpenAI call)
 *   cd deploy/migration && node distill-style-guide.js              (real run, ~$0.01)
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
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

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

// The prompt-factory repo is a sibling of prompt-factory-db
// deploy/migration/ → deploy/ → prompt-factory-db/ → projects/ → prompt-factory/
const APP_LIB_DIR = join(__dir, '../../../prompt-factory/src/lib')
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

  // Build user prompt with both sections
  const userPrompt = `Analise os textos do perfil "Corazones que Conectan" abaixo e extraia padrões estruturais de engajamento.

IMPORTANTE: Extraia APENAS padrões estruturais — NUNCA copie frases ou fragmentos dos textos. Descreva o TIPO de estratégia, não as palavras usadas.

Total: ${allRefs.length} textos (${descriptions.length} descrições em PT + ${transcriptions.length} transcrições em ES)

Produza:
- hook_patterns: 5-8 padrões estruturais de abertura (como a atenção é capturada)
- cta_types: 4-6 tipos de CTA com example_structure usando [placeholders genéricos]
- comment_triggers: 5-8 gatilhos que provocam comentários (descrever o mecanismo)
- emotional_arc: 2-4 arcos emocionais típicos do conteúdo (jornada emocional do espectador)
- tone_rules: 3-5 regras de tom (como o criador fala, o que evita, a voz)
- language_note: observação sobre geração em espanhol e nuances de idioma

---

DESCRIÇÕES (PT) — ${descriptions.length} textos:
${descriptions.map(t => t.substring(0, 800)).join('\n---\n')}

TRANSCRIÇÕES (ES) — ${transcriptions.length} textos:
${transcriptions.map(t => t.substring(0, 800)).join('\n---\n')}`

  console.log()
  console.log('Calling gpt-4o-mini for structural distillation...')
  console.log(`Prompt size: ~${Math.round(userPrompt.length / 4)} tokens estimated`)

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.3,   // low: deterministic distillation, not creative generation
    max_tokens: 2000,
  })

  const rawContent = completion.choices[0].message.content
  const jsonMatch = rawContent.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    console.error('Raw response:', rawContent)
    throw new Error('Failed to parse style guide JSON — model did not return a JSON object')
  }

  let parsed
  try {
    parsed = JSON.parse(jsonMatch[0])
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
