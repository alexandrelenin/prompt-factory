/**
 * import-competitor-refs.js — One-shot idempotent import for competitor_refs
 *
 * Imports competitor reference texts (descriptions + transcriptions) from
 * competitor-data.json into PocketBase's competitor_refs collection.
 *
 * Idempotency: each record is keyed by text_hash (SHA-256 slice 16). Re-runs
 * skip already-imported records without error.
 *
 * Usage:
 *   cd deploy/_archive/competitor-import && npm install
 *   PB_EMAIL=... PB_PASSWORD=... node import-competitor-refs.js --dry-run
 *   PB_EMAIL=... PB_PASSWORD=... node import-competitor-refs.js
 */

import PocketBase from 'pocketbase'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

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
  console.error('Usage: PB_EMAIL=... PB_PASSWORD=... node import-competitor-refs.js [--dry-run]')
  process.exit(1)
}

// ─── Load dataset ─────────────────────────────────────────────────────────────

const data = JSON.parse(
  readFileSync(join(__dir, 'competitor-data.json'), 'utf-8')
)

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns a 16-char hex SHA-256 prefix of the text.
 * Used as the idempotency key stored in text_hash.
 */
function textHash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

// ─── Upsert (idempotent create-or-skip) ──────────────────────────────────────

/**
 * Checks if a record with the given text_hash already exists.
 * If found: skips (idempotent). If not found: creates (unless dry-run).
 */
async function upsertRef(ref, stats) {
  const hash = textHash(ref.text)

  let existing = null
  try {
    existing = await pb.collection('competitor_refs')
      .getFirstListItem(`text_hash = "${hash}"`, { requestKey: null })
  } catch (err) {
    if (err?.status !== 404) throw err
    existing = null
  }

  if (existing) {
    stats.skipped++
    return
  }

  if (DRY_RUN) {
    stats.imported++
    return
  }

  await pb.collection('competitor_refs').create(
    { ...ref, text_hash: hash },
    { requestKey: null }
  )
  stats.imported++
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(DRY_RUN ? 'DRY RUN — no writes will be performed' : 'REAL RUN — writing to PocketBase')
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

  // Build record arrays
  const descriptions = data.descriptions.map(text => ({
    text,
    type: 'description',
    source: 'Corazones que Conectan',
    imported_at: '2026-05-24 22:38:00.000Z',
  }))

  const transcriptions = data.transcriptions.map(text => ({
    text,
    type: 'transcription',
    source: 'Corazones que Conectan',
    imported_at: '2026-05-25 10:00:00.000Z',
  }))

  const allRefs = [...descriptions, ...transcriptions]
  const total = allRefs.length
  const stats = { imported: 0, skipped: 0 }

  console.log(`Processing ${total} records (${descriptions.length} descriptions + ${transcriptions.length} transcriptions)…`)
  console.log()

  let n = 0
  for (const ref of allRefs) {
    await upsertRef(ref, stats)
    n++
    if (n % 50 === 0) {
      console.log(`Progress: ${n}/${total} (imported=${stats.imported} skipped=${stats.skipped})`)
    }
  }

  console.log()
  console.log(`Done. imported=${stats.imported} skipped=${stats.skipped} total=${stats.imported + stats.skipped}`)

  // ─── Audit log ───────────────────────────────────────────────────────────────
  const logEntry = {
    run_at: new Date().toISOString(),
    dry_run: DRY_RUN,
    imported: stats.imported,
    skipped: stats.skipped,
    total: stats.imported + stats.skipped,
  }
  const logPath = join(__dir, `import-log-${Date.now()}.json`)
  writeFileSync(logPath, JSON.stringify(logEntry, null, 2))
  console.log(`Audit log written to: ${logPath}`)
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
