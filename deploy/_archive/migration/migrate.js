/**
 * migrate.js — One-shot localStorage → PocketBase migration script
 *
 * Imports Alex's snapshot (snapshot-alex.json) into PocketBase with:
 *   - Idempotency via legacy_id unique index (re-runs are safe)
 *   - --dry-run mode: reports counts without writing
 *   - Status remapping: legacy 'used' → 'video_ready'
 *   - Date normalization: YYYY-MM-DD → PB format
 *   - Orphan handling: skips prompts with unresolved parent refs
 *   - Canary seed deletion after import (real run only)
 *   - Local JSON audit log per run
 *
 * Usage:
 *   cd deploy/_archive/migration && npm install
 *   PB_EMAIL=alex@... PB_PASSWORD=... node migrate.js --dry-run
 *   PB_EMAIL=alex@... PB_PASSWORD=... node migrate.js
 */

import PocketBase from 'pocketbase'
import { readFileSync, writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

// ─── Setup ────────────────────────────────────────────────────────────────────

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // Critical: prevents autocancellation in sequential import loops

// ─── Validate env ─────────────────────────────────────────────────────────────

if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  console.error('ERROR: PB_EMAIL and PB_PASSWORD environment variables are required.')
  console.error('Usage: PB_EMAIL=alex@... PB_PASSWORD=... node migrate.js [--dry-run]')
  process.exit(1)
}

// ─── Load snapshot ────────────────────────────────────────────────────────────

const snapshot = JSON.parse(
  readFileSync(join(__dir, 'snapshot-alex.json'), 'utf-8')
)

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Strips double-quotes from a value used inside a filter string.
 * Legacy ids follow [a-z0-9-] pattern so this is a safety precaution only.
 */
function escapeFilter(val) {
  return String(val).replace(/"/g, '')
}

/**
 * Normalizes a date value to PocketBase's expected format: "YYYY-MM-DD HH:MM:SS.mmmZ"
 * Three input patterns:
 *   - Already PB format (space-separated): return as-is
 *   - ISO-8601 with T separator: replace T with space
 *   - Date-only YYYY-MM-DD: append " 00:00:00.000Z"
 */
function toPbDate(v) {
  if (!v) return null
  // Already PB format
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(v)) return v
  // ISO-8601 with T
  if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return v.replace('T', ' ')
  // Date-only YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v + ' 00:00:00.000Z'
  // Fallback: try Date.parse
  const d = new Date(v)
  if (!isNaN(d)) return d.toISOString().replace('T', ' ')
  return null
}

/**
 * Remaps legacy generated_prompts.status values to the PB schema enum.
 * Schema enum: ['generated', 'video_ready', 'posted']
 * Legacy value 'used' → 'video_ready' (D-04 / RESEARCH.md §Status Remapping)
 */
const STATUS_MAP = {
  generated: 'generated',
  video_ready: 'video_ready',
  posted: 'posted',
  used: 'video_ready', // legacy localStorage value → nearest enum member
}

function remapStatus(s) {
  return STATUS_MAP[s] ?? 'generated' // unknown → conservative default
}

// ─── Field allowlists (schema contract — strips unknown snapshot fields) ───────

const ALLOWLISTS = {
  personas: [
    'persona_name', 'persona_code', 'age', 'nationality', 'appearance',
    'hair', 'beard', 'eyes', 'body', 'skin_texture', 'emotional_energy',
    'voice_style', 'personality_rules', 'negative_rules', 'status',
    'owner', 'legacy_id',
  ],
  pages: [
    'page_name', 'niche', 'target_audience', 'language', 'persona_id',
    'daily_video_goal', 'status', 'owner', 'legacy_id',
  ],
  scenarios: [
    'scenario_code', 'scenario_name', 'scenario_description', 'persona_id',
    'environment_type', 'time_of_day', 'visual_mood', 'status', 'legacy_id',
    // NOTE: no 'owner' — scenarios is a shared catalog (D-08)
  ],
  outfits: [
    'outfit_code', 'outfit_description', 'persona_id', 'color_palette',
    'style', 'status', 'owner', 'legacy_id',
  ],
  technical_specs: [
    'name', 'technical_text', 'status', 'owner', 'legacy_id',
  ],
  speeches: [
    'speech_code', 'speech_text', 'language', 'emotion_category',
    'intensity_level', 'engagement_goal', 'target_audience', 'status',
    'owner', 'legacy_id',
  ],
  generated_prompts: [
    'page_id', 'persona_id', 'scenario_id', 'speech_id', 'outfit_id',
    'technical_id', 'final_prompt', 'production_date', 'post_slot',
    'status', 'used_at', 'notes', 'owner', 'legacy_id',
  ],
}

/** OWNED collections require owner = alexId; scenarios does not */
const OWNED = new Set([
  'pages', 'personas', 'outfits', 'technical_specs', 'speeches', 'generated_prompts',
])

/**
 * Picks only allowed fields from a snapshot record.
 */
function pickFields(record, collection) {
  const allowed = ALLOWLISTS[collection]
  const out = {}
  for (const key of allowed) {
    if (key in record) out[key] = record[key]
  }
  return out
}

// ─── Orphan detection for generated_prompts ───────────────────────────────────

/**
 * Resolves all 6 relation fields of a generated_prompts record through idMap.
 * Returns { resolved, unresolved } where:
 *   resolved: { field → pbId | null }  (null for fields absent/empty in snapshot)
 *   unresolved: ['field=legacyId', ...]  (non-null refs with no idMap entry)
 */
function resolveRelations(prompt, idMap) {
  const refs = {
    page_id:      { map: idMap.pages,           val: prompt.page_id },
    persona_id:   { map: idMap.personas,        val: prompt.persona_id },
    scenario_id:  { map: idMap.scenarios,       val: prompt.scenario_id },
    speech_id:    { map: idMap.speeches,        val: prompt.speech_id },
    outfit_id:    { map: idMap.outfits,         val: prompt.outfit_id },
    technical_id: { map: idMap.technical_specs, val: prompt.technical_id },
  }
  const unresolved = []
  const resolved = {}
  for (const [field, { map, val }] of Object.entries(refs)) {
    if (!val) {
      resolved[field] = null
      continue
    }
    if (!map[val]) {
      unresolved.push(`${field}=${val}`)
    } else {
      resolved[field] = map[val]
    }
  }
  return { resolved, unresolved }
}

// ─── Upsert (idempotent create-or-skip) ──────────────────────────────────────

/**
 * Looks up a record by legacy_id. If found, populates idMap and counts skip.
 * If not found, creates it (unless dry-run) and populates idMap.
 * BOTH paths must populate idMap — critical for relation resolution on re-runs.
 */
async function upsertRecord(collection, legacyId, payload, idMap, stats) {
  let existing = null
  try {
    existing = await pb.collection(collection)
      .getFirstListItem(`legacy_id = "${escapeFilter(legacyId)}"`, { requestKey: null })
  } catch (err) {
    if (err?.status !== 404) throw err
    existing = null
  }

  if (existing) {
    idMap[collection][legacyId] = existing.id // critical: populate idMap even on skip
    stats.skipped++
    return existing
  }

  if (DRY_RUN) {
    idMap[collection][legacyId] = `dry-run-${legacyId}` // placeholder for relation resolution
    stats.imported++
    return null
  }

  const created = await pb.collection(collection).create(payload, { requestKey: null })
  idMap[collection][legacyId] = created.id
  stats.imported++
  return created
}

// ─── Canary seed detection/deletion ──────────────────────────────────────────

/**
 * In real mode: deletes Phase-3 canary seeds (records with legacy_id = "").
 * In dry-run mode: counts them and reports without deleting.
 * Called AFTER import completes so canaries serve as baseline if import fails.
 */
async function handleCanarySeeds(log) {
  const collections = ['personas', 'pages', 'scenarios', 'generated_prompts']
  let totalCanaries = 0

  for (const col of collections) {
    let canaries = []
    try {
      canaries = await pb.collection(col)
        .getFullList({ filter: 'legacy_id = ""', requestKey: null })
    } catch (err) {
      // collection empty or filter returns nothing — not an error
      if (err?.status !== 404) throw err
    }

    if (DRY_RUN) {
      totalCanaries += canaries.length
      if (canaries.length > 0) {
        console.log(`  [canary] would delete ${canaries.length} canary seed(s) from ${col}`)
      }
    } else {
      for (const r of canaries) {
        await pb.collection(col).delete(r.id, { requestKey: null })
        console.log(`  [canary] deleted ${col} ${r.id}`)
        totalCanaries++
      }
    }
  }

  log.canary_seeds_deleted = DRY_RUN ? 0 : totalCanaries
  log.canary_seeds_would_delete = DRY_RUN ? totalCanaries : undefined
  return totalCanaries
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const runAt = new Date().toISOString()
  console.log(DRY_RUN ? 'DRY RUN — no writes will be performed' : 'REAL RUN — writing to PocketBase')
  console.log(`PB URL: ${PB_URL}`)
  console.log()

  // Auth
  let alexId
  try {
    await pb.collection('users').authWithPassword(
      process.env.PB_EMAIL,
      process.env.PB_PASSWORD
    )
    alexId = pb.authStore.record.id
    console.log(`Authenticated as ${process.env.PB_EMAIL} (id: ${alexId})`)
  } catch (err) {
    console.error('ERROR: Authentication failed:', err.message)
    process.exit(1)
  }

  // idMap: legacy_id → PB id, per collection (populated by both create and skip paths)
  const idMap = {
    personas:         {},
    pages:            {},
    scenarios:        {},
    outfits:          {},
    technical_specs:  {},
    speeches:         {},
    generated_prompts: {},
  }

  // Audit log structure
  const log = {
    run_at: runAt,
    dry_run: DRY_RUN,
    pb_url: PB_URL,
    completed_at: null,
    canary_seeds_deleted: 0,
    collections: {},
  }

  // ── 1. PERSONAS ──────────────────────────────────────────────────────────────
  {
    const collection = 'personas'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      const base = pickFields(record, collection)
      const payload = { ...base, legacy_id: record.id, owner: alexId }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
  }

  // ── 2. PAGES ─────────────────────────────────────────────────────────────────
  {
    const collection = 'pages'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      const base = pickFields(record, collection)
      // Resolve persona_id relation (optional field)
      if (base.persona_id) {
        base.persona_id = idMap.personas[base.persona_id] ?? null
      }
      const payload = { ...base, legacy_id: record.id, owner: alexId }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
  }

  // ── 3. SCENARIOS (no owner — shared catalog D-08) ────────────────────────────
  {
    const collection = 'scenarios'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      const base = pickFields(record, collection) // NO owner field in allowlist
      // Resolve optional persona_id
      if (base.persona_id) {
        base.persona_id = idMap.personas[base.persona_id] ?? null
      }
      const payload = { ...base, legacy_id: record.id }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
  }

  // ── 4. OUTFITS ───────────────────────────────────────────────────────────────
  {
    const collection = 'outfits'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      const base = pickFields(record, collection)
      // Resolve persona_id relation
      if (base.persona_id) {
        base.persona_id = idMap.personas[base.persona_id] ?? null
      }
      const payload = { ...base, legacy_id: record.id, owner: alexId }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
  }

  // ── 5. TECHNICAL_SPECS ───────────────────────────────────────────────────────
  {
    const collection = 'technical_specs'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      const base = pickFields(record, collection)
      const payload = { ...base, legacy_id: record.id, owner: alexId }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
  }

  // ── 6. SPEECHES ──────────────────────────────────────────────────────────────
  {
    const collection = 'speeches'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      const base = pickFields(record, collection)
      const payload = { ...base, legacy_id: record.id, owner: alexId }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
  }

  // ── 7. GENERATED_PROMPTS (last — depends on all parent idMaps) ───────────────
  {
    const collection = 'generated_prompts'
    const records = snapshot[collection] ?? []
    const stats = { source_count: records.length, imported_count: 0, skipped_count: 0, skipped_items: [] }
    console.log(`Importing ${collection} (${records.length} records)…`)

    for (const record of records) {
      // Resolve all 6 relation fields; skip the record if any non-null ref is unresolved (D-03)
      const { resolved, unresolved } = resolveRelations(record, idMap)
      if (unresolved.length > 0) {
        const entry = {
          legacy_id: record.id,
          reason: `unresolved refs: ${unresolved.join(', ')}`,
        }
        stats.skipped_items.push(entry)
        stats.skipped_count++
        console.log(`  [skip] ${record.id}: ${entry.reason}`)
        continue
      }

      const base = pickFields(record, collection)
      // Override relation fields with resolved PB ids
      Object.assign(base, resolved)
      // Apply status remap (legacy 'used' → 'video_ready')
      base.status = remapStatus(base.status)
      // Normalize date fields to PB format
      base.production_date = toPbDate(base.production_date)
      base.used_at = toPbDate(base.used_at)
      const payload = { ...base, legacy_id: record.id, owner: alexId }
      delete payload.id

      await upsertRecord(collection, record.id, payload, idMap, {
        get skipped() { return stats.skipped_count },
        set skipped(v) { stats.skipped_count = v },
        get imported() { return stats.imported_count },
        set imported(v) { stats.imported_count = v },
      })
    }

    log.collections[collection] = stats
    console.log(`  → imported: ${stats.imported_count}, skipped: ${stats.skipped_count}`)
    if (stats.skipped_items.length > 0) {
      console.log('  Skipped generated_prompts:')
      for (const item of stats.skipped_items) {
        console.log(`    - legacy_id="${item.legacy_id}" reason="${item.reason}"`)
      }
    }
  }

  // ── Canary seed cleanup (after import — D-10) ────────────────────────────────
  console.log()
  console.log('Checking for canary seeds (legacy_id = "")…')
  const canaryTotal = await handleCanarySeeds(log)

  // ── Dry-run summary table ────────────────────────────────────────────────────
  if (DRY_RUN) {
    console.log()
    console.log('DRY RUN — no writes performed')
    console.log('═══════════════════════════════════════════════════════════')
    console.log('Collection          Source  Would Import  Would Skip')
    console.log('───────────────────────────────────────────────────────────')
    let totalSource = 0, totalImport = 0, totalSkip = 0
    for (const [col, s] of Object.entries(log.collections)) {
      totalSource += s.source_count
      totalImport += s.imported_count
      totalSkip += s.skipped_count
      console.log(
        col.padEnd(20) +
        String(s.source_count).padStart(6) + '  ' +
        String(s.imported_count).padStart(12) + '  ' +
        String(s.skipped_count).padStart(10)
      )
    }
    console.log('═══════════════════════════════════════════════════════════')
    console.log(
      'Total'.padEnd(20) +
      String(totalSource).padStart(6) + '  ' +
      String(totalImport).padStart(12) + '  ' +
      String(totalSkip).padStart(10)
    )
    console.log()
    console.log(`Canary seeds that would be deleted: ${canaryTotal}`)

    const skipped = log.collections.generated_prompts?.skipped_items ?? []
    if (skipped.length > 0) {
      console.log()
      console.log('Skipped generated_prompts:')
      for (const item of skipped) {
        console.log(`  - legacy_id="${item.legacy_id}" reason="${item.reason}"`)
      }
    }
  }

  // ── Audit log ────────────────────────────────────────────────────────────────
  log.completed_at = new Date().toISOString()
  // Rename imported_count/skipped_count for audit log schema
  for (const [col, s] of Object.entries(log.collections)) {
    log.collections[col] = {
      source_count: s.source_count,
      imported_count: s.imported_count,
      skipped_count: s.skipped_count,
      skipped_items: s.skipped_items,
    }
  }
  const logPath = join(__dir, `migration-log-${Date.now()}.json`)
  writeFileSync(logPath, JSON.stringify(log, null, 2))
  console.log()
  console.log(`Audit log written to: ${logPath}`)

  if (!DRY_RUN) {
    console.log()
    console.log('Migration complete.')
  }
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
