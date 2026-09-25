/**
 * generate-scenarios-batch.js
 *
 * Persists batch-generated scenarios to PocketBase prod (status=active).
 *
 * DEVIATION (user directive 2026-06-05): content generation is performed by a Claude
 * subagent (NOT the gpt-4o-mini /api/generate-scenarios endpoint) to avoid OpenAI spend.
 * This script is the persistence layer: it reads generated-scenarios.json (written by the
 * subagent) and creates each record via the PocketBase SDK.
 *
 * Safety: validates required fields + valid time_of_day vocabulary (D-14-01) + valid archetype
 * before any write. --dry-run shows what would be created without writing.
 *
 * Usage:
 *   cp .env.example .env  (PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD = superuser creds)
 *   node generate-scenarios-batch.js [--dry-run]
 */
import 'dotenv/config'
import PocketBase from 'pocketbase'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY = process.argv.includes('--dry-run')

const VALID_ARCHETYPES = ['rancheiro','magnata','capitao','medico','vinhateiro','escritor','bombeiro','chef','musico','carpinteiro','arquiteto']
const VALID_TOD = ['sunrise','morning','midday','afternoon','sunset','dusk','golden hour','twilight','early evening','evening','night']

const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const EMAIL = process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_ADMIN_PASSWORD
if (!EMAIL || !PASSWORD) { console.error('Missing env: PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD'); process.exit(1) }

const items = JSON.parse(readFileSync(join(__dir, 'generated-scenarios.json'), 'utf8'))
console.log(`Loaded ${items.length} generated scenarios.`)

// Validate before touching PB
const seenCodes = new Set()
for (const s of items) {
  for (const f of ['scenario_code','scenario_name','scenario_description','archetype','time_of_day','categoria_variedade']) {
    if (!s[f] || String(s[f]).trim() === '') throw new Error(`Scenario ${s.scenario_code || '?'}: missing required field "${f}"`)
  }
  if (!VALID_ARCHETYPES.includes(s.archetype)) throw new Error(`Scenario ${s.scenario_code}: invalid archetype "${s.archetype}"`)
  if (!VALID_TOD.includes(s.time_of_day)) throw new Error(`Scenario ${s.scenario_code}: invalid time_of_day "${s.time_of_day}"`)
  if (seenCodes.has(s.scenario_code)) throw new Error(`Duplicate scenario_code in batch: ${s.scenario_code}`)
  seenCodes.add(s.scenario_code)
}
console.log('All entries validated.')

if (DRY) {
  const byArch = {}
  for (const s of items) byArch[s.archetype] = (byArch[s.archetype]||0)+1
  console.log('[DRY-RUN] Would create by archetype:', byArch)
  process.exit(0)
}

const pb = new PocketBase(PB_URL); pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
let created = 0, errors = 0
for (const s of items) {
  try {
    await pb.collection('scenarios').create({
      scenario_code: s.scenario_code,
      scenario_name: s.scenario_name,
      scenario_description: s.scenario_description,
      environment_type: s.environment_type || 'outdoor',
      time_of_day: s.time_of_day,
      visual_mood: s.visual_mood || '',
      categoria_variedade: s.categoria_variedade,
      archetype: s.archetype,
      status: 'active',
    })
    created++
  } catch (err) { console.error(`ERROR ${s.scenario_code}:`, err.message); errors++ }
}
console.log(`\nCreated: ${created} | Errors: ${errors}`)
if (errors > 0) process.exit(1)
console.log('Done.')
