/**
 * apply-triage-scenarios.js
 *
 * APPLY path: PATCHes status=active + archetype for scenarios approved in scenario-suggestions.json.
 *
 * Prerequisites:
 *   1. scenario-suggestions.json has been reviewed by Alex
 *   2. Each entry Alex wants to activate has "approved": true
 *   3. Entries with "approved": false or null are SKIPPED (never activated)
 *
 * CRITICAL SAFETY: never activates a scenario without a valid archetype (Armadilha 3).
 * If archetype is empty for an approved entry, the script throws and stops.
 *
 * Usage:
 *   cp .env.example .env && edit .env with credentials
 *   node apply-triage-scenarios.js [--dry-run]
 *
 * With --dry-run: shows what would be patched without writing anything.
 *
 * Classification performed by Claude subagent (no gpt-4o-mini) per user directive 2026-06-05.
 */

import 'dotenv/config'
import PocketBase from 'pocketbase'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY = process.argv.includes('--dry-run')

const VALID_ARCHETYPES = [
  'rancheiro', 'magnata', 'capitao', 'medico', 'vinhateiro',
  'escritor', 'bombeiro', 'chef', 'musico', 'carpinteiro', 'arquiteto',
]

const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const EMAIL = process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_ADMIN_PASSWORD

if (!EMAIL || !PASSWORD) {
  console.error('Missing env: PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD')
  process.exit(1)
}

// Load suggestions
const suggestionsPath = join(__dir, 'scenario-suggestions.json')
let suggestions
try {
  suggestions = JSON.parse(readFileSync(suggestionsPath, 'utf8'))
} catch (err) {
  console.error(`Cannot read ${suggestionsPath}:`, err.message)
  process.exit(1)
}

const approved = suggestions.filter(s => s.approved === true)
const skipped = suggestions.filter(s => s.approved !== true)

console.log(`Loaded ${suggestions.length} entries from scenario-suggestions.json`)
console.log(`  Approved: ${approved.length}`)
console.log(`  Skipped (not approved): ${skipped.length}`)

if (approved.length === 0) {
  console.log('\nNothing to apply — no entries marked "approved": true.')
  console.log('Edit scenario-suggestions.json and set "approved": true for each scenario to activate.')
  process.exit(0)
}

// Validate all approved entries before touching PB
console.log('\nValidating approved entries...')
for (const entry of approved) {
  if (!entry.suggested_archetype || entry.suggested_archetype === '') {
    throw new Error(
      `ID ${entry.id} (${entry.current_name}): archetype is empty — cannot activate without archetype (Armadilha 3)`
    )
  }
  if (!VALID_ARCHETYPES.includes(entry.suggested_archetype)) {
    throw new Error(
      `ID ${entry.id}: archetype "${entry.suggested_archetype}" is not in the valid list: ${VALID_ARCHETYPES.join(', ')}`
    )
  }
}
console.log('All approved entries validated.')

if (DRY) {
  console.log('\n[DRY-RUN] Would activate:')
  for (const entry of approved) {
    console.log(`  ${entry.id} "${entry.current_name}" → archetype=${entry.suggested_archetype}`)
  }
  console.log('\n[DRY-RUN] No records modified.')
  process.exit(0)
}

// Authenticate
const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

console.log(`\nAuthenticating as ${EMAIL}...`)
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
console.log('Authenticated.')

// Apply PATCHes
let activated = 0
let errors = 0

console.log(`\nActivating ${approved.length} scenarios...`)
for (const entry of approved) {
  try {
    await pb.collection('scenarios').update(entry.id, {
      status: 'active',
      archetype: entry.suggested_archetype,
    })
    console.log(`  Ativado: [${entry.id}] "${entry.current_name}" → ${entry.suggested_archetype}`)
    activated++
  } catch (err) {
    console.error(`  ERROR: [${entry.id}] "${entry.current_name}":`, err.message)
    errors++
  }
}

console.log(`\nSummary:`)
console.log(`  Activated: ${activated}`)
console.log(`  Errors: ${errors}`)
console.log(`  Skipped (not approved): ${skipped.length}`)

if (errors > 0) {
  console.error('\nSome records failed to update. Check the errors above.')
  process.exit(1)
}

console.log('\nDone.')
