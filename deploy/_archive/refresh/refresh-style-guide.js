/**
 * refresh-style-guide.js — Weekly cron to regenerate competitor-style-guide.json
 *
 * Fetches all competitor_refs from PocketBase, distills them via gpt-4o-mini,
 * writes the resulting style-guide to /tmp/competitor-style-guide.json, then
 * deploys it to the running app container via `docker cp` + `docker restart`.
 *
 * REF-01: replaces the frozen May 2026 style-guide so new competitor_refs
 * continuously influence Reel generation. Cadence: weekly (systemd timer).
 *
 * D-08 (non-negotiable): extracts STRUCTURAL PATTERNS only — never verbatim phrases.
 * D-09: server-to-server auth only — no user JWT.
 * D-12: generated_at + ref count logged on every run (PASS/FAIL).
 *
 * Usage:
 *   cd deploy/_archive/refresh && node refresh-style-guide.js --dry-run   (no OpenAI call)
 *   cd deploy/_archive/refresh && node refresh-style-guide.js              (real run, ~$0.01)
 *
 * Propagation mechanism (b): writes JSON to /tmp, then:
 *   docker cp /tmp/competitor-style-guide.json <CONTAINER_NAME>:/app/competitor-style-guide.json
 *   docker restart <CONTAINER_NAME>
 * This is the project-standard deploy pattern (STATE.md: "Deploy sem remote origin:
 * docker cp + docker restart"). No image rebuild required.
 */

import PocketBase from 'pocketbase'
import OpenAI from 'openai'
import { writeFileSync, appendFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { config } from 'dotenv'
import { execSync } from 'child_process'

const __dir = dirname(fileURLToPath(import.meta.url))
config({ path: join(__dir, '.env') })

// ─── Config ───────────────────────────────────────────────────────────────────

const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

// Container name for the app (docker cp target). Override via env if needed.
const CONTAINER_NAME = process.env.CONTAINER_NAME // sem default: o antigo era o container de STAGING do druska
const CONTAINER_PATH = '/app/competitor-style-guide.json'

// Temp path where the script writes the JSON before docker cp
const TMP_OUTPUT = '/tmp/competitor-style-guide-refresh.json'

// Append-only run log (cron-backup convention: tee -a)
const LOG_FILE = join(__dir, 'refresh.log')

// WR-02: hard caps on OpenAI input to prevent token/cost blowout as
// competitor_refs collection grows. See distill-style-guide.js for rationale.
const MAX_REFS_PER_TYPE = Number(process.env.MAX_REFS_PER_TYPE ?? 120)
const MAX_CHARS_PER_REF = 800
const MAX_TOTAL_INPUT_CHARS = Number(process.env.MAX_TOTAL_INPUT_CHARS ?? 60000)
const MAX_PROMPT_TOKENS = Number(process.env.MAX_PROMPT_TOKENS ?? 90000)

// ─── Logging (D-12) ───────────────────────────────────────────────────────────

function log(msg) {
  const ts = new Date().toISOString()
  const line = `[${ts}] ${msg}`
  console.log(line)
  appendFileSync(LOG_FILE, line + '\n')
}

function logResult(status, generatedAt, refCount, details) {
  const line = `${new Date().toISOString()} generated_at=${generatedAt ?? 'N/A'} refs=${refCount ?? 0} result=${status}${details ? ' | ' + details : ''}`
  appendFileSync(LOG_FILE, line + '\n')
}

// ─── PocketBase client ────────────────────────────────────────────────────────

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // Critical: prevents autocancellation in getFullList loops

// ─── OpenAI client ────────────────────────────────────────────────────────────

if (!process.env.OPENAI_API_KEY && !DRY_RUN) {
  log('ERROR: OPENAI_API_KEY environment variable is required.')
  log('Set it in deploy/_archive/refresh/.env or export it before running.')
  process.exit(1)
}

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null

// ─── Validate PB credentials ─────────────────────────────────────────────────

if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  log('ERROR: PB_EMAIL and PB_PASSWORD environment variables are required.')
  log('Set them in deploy/_archive/refresh/.env')
  process.exit(1)
}

// ─── System prompt (D-08: structural patterns only) ──────────────────────────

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

// ─── WR-02: input capping ─────────────────────────────────────────────────────

function capRefs(texts, label) {
  let dropped = 0
  let capped = texts.map(t => t.substring(0, MAX_CHARS_PER_REF))
  if (capped.length > MAX_REFS_PER_TYPE) {
    dropped += capped.length - MAX_REFS_PER_TYPE
    capped = capped.slice(0, MAX_REFS_PER_TYPE)
  }
  if (dropped > 0) {
    log(`  [WR-02] ${label}: dropped ${dropped} refs over MAX_REFS_PER_TYPE=${MAX_REFS_PER_TYPE}`)
  }
  return capped
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  log(DRY_RUN ? 'DRY RUN — OpenAI call will be skipped' : 'REAL RUN — will call gpt-4o-mini')
  log(`PB URL: ${PB_URL}`)
  log(`Container: ${CONTAINER_NAME}`)

  // Auth (D-09: server-to-server, not user JWT)
  try {
    await pb.collection('_superusers').authWithPassword(
      process.env.PB_EMAIL,
      process.env.PB_PASSWORD
    )
    log(`Authenticated as superuser ${process.env.PB_EMAIL}`)
  } catch (err) {
    const msg = `Authentication failed: ${err.message}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', null, 0, msg)
    process.exit(1)
  }

  // Fetch all competitor_refs
  log('Fetching competitor_refs...')
  let allRefs
  try {
    allRefs = await pb.collection('competitor_refs').getFullList({ requestKey: null })
  } catch (err) {
    const msg = `getFullList failed: ${err.message}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', null, 0, msg)
    process.exit(1)
  }

  const descriptions = allRefs.filter(r => r.type === 'description').map(r => r.text)
  const transcriptions = allRefs.filter(r => r.type === 'transcription').map(r => r.text)
  log(`${allRefs.length} refs fetched (${descriptions.length} description, ${transcriptions.length} transcription)`)

  if (DRY_RUN) {
    log('DRY_RUN — skipping OpenAI call and docker cp')
    log(`Output would be written to: ${TMP_OUTPUT}`)
    log(`Would deploy to container: ${CONTAINER_NAME}:${CONTAINER_PATH}`)
    logResult('DRY_RUN', new Date().toISOString().split('T')[0], allRefs.length, 'dry run only')
    return
  }

  // WR-02: cap input
  let cappedDescriptions = capRefs(descriptions, 'descriptions')
  let cappedTranscriptions = capRefs(transcriptions, 'transcriptions')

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
    log(`  [WR-02] dropped ${budgetDropped} additional refs to stay under MAX_TOTAL_INPUT_CHARS=${MAX_TOTAL_INPUT_CHARS}`)
  }

  // Build user prompt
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

  const estimatedTokens = Math.round(userPrompt.length / 4)
  log(`Prompt size: ~${estimatedTokens} tokens estimated`)

  if (estimatedTokens > MAX_PROMPT_TOKENS) {
    const msg = `Prompt exceeds MAX_PROMPT_TOKENS=${MAX_PROMPT_TOKENS} (~${estimatedTokens} est)`
    log(`ERROR: ${msg}`)
    logResult('FAIL', null, allRefs.length, msg)
    process.exit(1)
  }

  // OpenAI call
  log('Calling gpt-4o-mini for structural distillation...')
  let completion
  try {
    completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
    })
  } catch (err) {
    const msg = `OpenAI call failed: ${err.message}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', null, allRefs.length, msg)
    process.exit(1)
  }

  const rawContent = completion.choices[0].message.content

  let parsed
  try {
    parsed = JSON.parse(rawContent)
  } catch (err) {
    const msg = `JSON.parse failed: ${err.message}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', null, allRefs.length, msg)
    process.exit(1)
  }

  // Validate required keys
  const REQUIRED_KEYS = ['hook_patterns', 'cta_types', 'comment_triggers', 'emotional_arc', 'tone_rules', 'language_note']
  const missing = REQUIRED_KEYS.filter(k => !parsed[k] || (Array.isArray(parsed[k]) && parsed[k].length === 0))
  if (missing.length > 0) {
    const msg = `Missing/empty keys: ${missing.join(', ')}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', null, allRefs.length, msg)
    process.exit(1)
  }

  const generatedAt = new Date().toISOString().split('T')[0]

  const styleGuide = {
    generated_at: generatedAt,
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

  // Write to temp path
  writeFileSync(TMP_OUTPUT, JSON.stringify(styleGuide, null, 2))
  log(`Style-guide written to: ${TMP_OUTPUT}`)
  log(`Usage: ${completion.usage.prompt_tokens} prompt + ${completion.usage.completion_tokens} completion tokens`)
  log(`Estimated cost: $${styleGuide._usage.estimated_cost_usd}`)

  // Propagation mechanism (b): docker cp + docker restart
  log(`Deploying to container ${CONTAINER_NAME}:${CONTAINER_PATH}...`)
  try {
    execSync(`docker cp ${TMP_OUTPUT} ${CONTAINER_NAME}:${CONTAINER_PATH}`, { stdio: 'inherit' })
    log('docker cp: OK')
  } catch (err) {
    const msg = `docker cp failed: ${err.message}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', generatedAt, allRefs.length, msg)
    process.exit(1)
  }

  log(`Restarting container ${CONTAINER_NAME}...`)
  try {
    execSync(`docker restart ${CONTAINER_NAME}`, { stdio: 'inherit' })
    log('docker restart: OK')
  } catch (err) {
    const msg = `docker restart failed: ${err.message}`
    log(`ERROR: ${msg}`)
    logResult('FAIL', generatedAt, allRefs.length, msg)
    process.exit(1)
  }

  // Wait briefly then verify container is running and has the new file
  log('Waiting 8s for container to come back up...')
  await new Promise(r => setTimeout(r, 8000))

  try {
    // Use docker exec to verify the container is up and the new guide is in place
    const checkResult = execSync(
      `docker exec ${CONTAINER_NAME} cat /app/competitor-style-guide.json`,
      { encoding: 'utf8' }
    )
    const inside = JSON.parse(checkResult)
    if (inside.generated_at === generatedAt) {
      log(`Health check: OK — container running, generated_at=${inside.generated_at} confirmed inside container`)
    } else {
      log(`WARNING: generated_at mismatch — inside=${inside.generated_at}, expected=${generatedAt}`)
    }
  } catch (err) {
    log(`WARNING: Health check failed (container may still be starting): ${err.message}`)
  }

  log(`Keys generated:`)
  for (const key of REQUIRED_KEYS) {
    const val = parsed[key]
    const count = Array.isArray(val) ? val.length : '(string)'
    log(`  ${key}: ${count} items`)
  }

  logResult('PASS', generatedAt, allRefs.length, `cost=$${styleGuide._usage.estimated_cost_usd}`)
  log('Done.')
}

main().catch((err) => {
  const msg = err.message || String(err)
  log(`FATAL ERROR: ${msg}`)
  appendFileSync(LOG_FILE, `${new Date().toISOString()} generated_at=N/A refs=0 result=FAIL | FATAL: ${msg}\n`)
  process.exit(1)
})
