/**
 * retag-scenarios.mjs
 *
 * One-shot script that backfills scenario_type on all active scenarios
 * with no scenario_type value.
 *
 * Classification source: scripts/scenario-type-map.json
 * This map was generated via Claude classification (development session 2026-06-12).
 * Each scenario was classified by reading scenario_name + scenario_description and
 * applying the following rules:
 *   solo               — protagonist alone (selfie, seated, standing, passive exterior)
 *   movement           — protagonist actively moving (walking, running, horse riding,
 *                        cycling, surfing, hiking, flying exterior)
 *   vehicle            — scene INSIDE a vehicle (car interior, jet/helicopter cockpit,
 *                        yacht cabin)
 *   situational_character — scene with another human character present
 *
 * Edge cases applied:
 *   - Horse galloping/jumping → movement; seated on still horse → solo
 *   - Car parked, protagonist inside → vehicle; moving exterior → movement
 *   - Boat/yacht exterior deck → solo or movement; interior → vehicle
 *   - Dog/animal present (not human) → solo (not situational_character)
 *
 * Usage:
 *   PB_URL=... PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node scripts/retag-scenarios.mjs [--dry-run] [--force]
 *   PB_URL=... PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node scripts/retag-scenarios.mjs --dry-run
 *   PB_URL é obrigatório (sem default); prod = https://prompt-factory-pb.readclarito.com
 *
 * Flags:
 *   --dry-run  Log what would be patched, skip actual PATCH calls
 *   --force    Re-process records that already have scenario_type set
 *   --map <path>  Path to classification JSON (default: scripts/scenario-type-map.json)
 */

import PocketBase from 'pocketbase'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join, resolve } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))

// ── Flags ──────────────────────────────────────────────────────────────────
const DRY   = process.argv.includes('--dry-run')
const FORCE = process.argv.includes('--force')
const mapFlagIdx = process.argv.indexOf('--map')
// WR-05: --map sem valor (ou seguido de outra flag) crashava com TypeError cru
// em resolve(undefined), ou consumia silenciosamente a flag seguinte como path.
const mapArg = mapFlagIdx !== -1 ? process.argv[mapFlagIdx + 1] : null
if (mapFlagIdx !== -1 && (!mapArg || mapArg.startsWith('--'))) {
  console.error('--map requires a path argument')
  console.error('Usage: node scripts/retag-scenarios.mjs --map <path> [--dry-run] [--force]')
  process.exit(1)
}
const mapPath = mapArg ? resolve(mapArg) : join(__dir, 'scenario-type-map.json')

// ── Env guard ──────────────────────────────────────────────────────────────
// Sem default de propósito: o antigo (pb.institutosintonia.com.br) está morto e o único PB vivo é a prod.
const PB_URL  = process.env.PB_URL
const EMAIL   = process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_ADMIN_PASSWORD
if (!PB_URL || !EMAIL || !PASSWORD) {
  console.error('Missing env vars: PB_URL, PB_ADMIN_EMAIL and PB_ADMIN_PASSWORD are required.')
  console.error('Usage: PB_URL=... PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node scripts/retag-scenarios.mjs')
  process.exit(1)
}

// ── Valid enum values ─────────────────────────────────────────────────────
const VALID_TYPES = new Set(['solo', 'movement', 'vehicle', 'situational_character'])

// ── Load classification map ───────────────────────────────────────────────
let classificationMap
try {
  const raw = JSON.parse(readFileSync(mapPath, 'utf8'))
  classificationMap = new Map(raw.map(r => [r.id, r.scenario_type]))
  console.log(`Loaded ${classificationMap.size} classifications from ${mapPath}`)
} catch (err) {
  console.error(`Failed to load classification map: ${err.message}`)
  process.exit(1)
}

// Validate all enum values in the map
let invalidCount = 0
for (const [id, type] of classificationMap.entries()) {
  if (!VALID_TYPES.has(type)) {
    console.warn(`  INVALID type "${type}" for id ${id} — will fallback to "solo"`)
    classificationMap.set(id, 'solo')
    invalidCount++
  }
}
if (invalidCount > 0) {
  console.warn(`  ${invalidCount} invalid values replaced with "solo"`)
}

// ── PocketBase setup ──────────────────────────────────────────────────────
const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

console.log(`Authenticating as ${EMAIL} ...`)
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
console.log('Auth OK.')

// ── Fetch scenarios to process ────────────────────────────────────────────
const filter = FORCE
  ? 'status = "active"'
  : 'scenario_type = "" && status = "active"'

console.log(`Fetching scenarios (filter: ${filter}) ...`)
const scenarios = await pb.collection('scenarios').getFullList({
  filter,
  fields: 'id,scenario_code,scenario_name,scenario_type',
  requestKey: null,
})
console.log(`${scenarios.length} cenários para classificar`)

if (DRY) {
  console.log('[DRY-RUN] Preview of patches:')
}

// ── Apply classifications ─────────────────────────────────────────────────
let saved  = 0
let errors = 0
let skipped = 0
let notInMap = 0

for (const scenario of scenarios) {
  const newType = classificationMap.get(scenario.id)

  if (!newType) {
    console.warn(`  NO MAP ENTRY for ${scenario.scenario_code} (${scenario.id}) "${scenario.scenario_name}" — skipping`)
    notInMap++
    continue
  }

  if (!FORCE && scenario.scenario_type && scenario.scenario_type !== '') {
    // Already classified; --force not set → skip
    skipped++
    continue
  }

  if (DRY) {
    console.log(`  [DRY] ${scenario.scenario_code} (${scenario.id}) "${scenario.scenario_name}" → ${newType}`)
    saved++
    continue
  }

  try {
    await pb.collection('scenarios').update(scenario.id, { scenario_type: newType })
    saved++
    if (saved % 50 === 0) {
      console.log(`  ${saved} / ${scenarios.length} classificados ...`)
    }
  } catch (err) {
    console.error(`  ERROR ${scenario.scenario_code} (${scenario.id}):`, err.message)
    errors++
  }
}

// ── Summary ───────────────────────────────────────────────────────────────
console.log(`\nResults:`)
console.log(`  Saved:      ${saved}`)
console.log(`  Skipped:    ${skipped} (already classified, use --force to re-process)`)
console.log(`  No map entry: ${notInMap}`)
console.log(`  Errors:     ${errors}`)

if (DRY) {
  console.log('\n[DRY-RUN] No PATCHes applied. Re-run without --dry-run to apply.')
  process.exit(0)
}

// ── Verification query ────────────────────────────────────────────────────
console.log('\nVerifying ...')
const remaining = await pb.collection('scenarios').getList(1, 1, {
  filter: 'scenario_type = "" && status = "active"',
  requestKey: null,
})
const remainingCount = remaining.totalItems
console.log(`Cenários ativos sem scenario_type: ${remainingCount}`)

if (remainingCount > 0) {
  console.warn(`WARNING: ${remainingCount} cenários ativos ainda sem scenario_type.`)
  console.warn('         Check --force flag or ensure all IDs are in the map.')
  if (errors > 0) process.exit(1)
} else {
  console.log('SUCCESS: All active scenarios have scenario_type set.')
}

if (errors > 0) process.exit(1)
