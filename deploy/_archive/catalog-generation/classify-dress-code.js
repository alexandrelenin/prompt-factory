/**
 * classify-dress-code.js
 *
 * Backfills dress_code on pre-existing active outfits (those created before the dress_code
 * field existed). Splits by confidence: high → PATCH directly; medium/low → review file.
 *
 * DEVIATION (user directive 2026-06-05): classification performed by a Claude subagent
 * (NOT gpt-4o-mini), written to dress-code-classification.json. This script is the
 * persistence layer: it validates, PATCHes high-confidence, and writes the needs_review list.
 *
 * Safety: only PATCHes confidence==='high' with a valid dress_code value. Never auto-saves
 * medium/low — those go to dress-code-review.json for Alex's manual UI review (D-15-06).
 *
 * Usage:
 *   cp .env.example .env  (PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD = superuser creds)
 *   node classify-dress-code.js [--dry-run]
 */
import 'dotenv/config'
import PocketBase from 'pocketbase'
import { readFileSync, writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY = process.argv.includes('--dry-run')
const VALID_DRESS = ['casual', 'smart-casual', 'formal', 'black-tie']

const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const EMAIL = process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_ADMIN_PASSWORD
if (!EMAIL || !PASSWORD) { console.error('Missing env: PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD'); process.exit(1) }

const rows = JSON.parse(readFileSync(join(__dir, 'dress-code-classification.json'), 'utf8'))
console.log(`Loaded ${rows.length} classifications.`)

// Validate
for (const r of rows) {
  if (!r.id || !VALID_DRESS.includes(r.dress_code)) throw new Error(`Bad row ${r.outfit_code || r.id}: dress_code=${r.dress_code}`)
  if (!['high', 'medium', 'low'].includes(r.confidence)) throw new Error(`Bad confidence ${r.outfit_code}: ${r.confidence}`)
}
const high = rows.filter(r => r.confidence === 'high')
const review = rows.filter(r => r.confidence !== 'high')
console.log(`  high (auto-save): ${high.length} | needs_review (medium/low): ${review.length}`)

// Always (re)write the review file
writeFileSync(join(__dir, 'dress-code-review.json'), JSON.stringify(review, null, 2))
console.log('Wrote dress-code-review.json')

if (DRY) { console.log('[DRY-RUN] No PATCHes applied.'); process.exit(0) }

const pb = new PocketBase(PB_URL); pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
let saved = 0, errors = 0
for (const r of high) {
  try {
    await pb.collection('outfits').update(r.id, { dress_code: r.dress_code })
    saved++
  } catch (err) { console.error(`ERROR ${r.outfit_code} (${r.id}):`, err.message); errors++ }
}
console.log(`\nSaved (high-confidence): ${saved} | Errors: ${errors} | needs_review: ${review.length}`)
if (errors > 0) process.exit(1)
console.log('Done.')
