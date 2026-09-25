/**
 * generate-outfits-batch.js
 *
 * Persists batch-generated outfits to PocketBase prod (status=active).
 *
 * DEVIATION (user directive 2026-06-05): content generation is performed by a Claude
 * subagent (NOT the gpt-4o-mini /api/generate-outfits endpoint) to avoid OpenAI spend.
 * This script reads generated-outfits.json (written by the subagent) and creates records.
 *
 * Safety: validates required fields + valid dress_code + valid archetype before any write.
 *
 * Usage:
 *   cp .env.example .env  (PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD = superuser creds)
 *   node generate-outfits-batch.js [--dry-run]
 */
import 'dotenv/config'
import PocketBase from 'pocketbase'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY = process.argv.includes('--dry-run')

const VALID_ARCHETYPES = ['rancheiro','magnata','capitao','medico','vinhateiro','escritor','bombeiro','chef','musico','carpinteiro','arquiteto']
const VALID_DRESS = ['casual','smart-casual','formal','black-tie']

const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const EMAIL = process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_ADMIN_PASSWORD
if (!EMAIL || !PASSWORD) { console.error('Missing env: PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD'); process.exit(1) }

const items = JSON.parse(readFileSync(join(__dir, 'generated-outfits.json'), 'utf8'))
console.log(`Loaded ${items.length} generated outfits.`)

const seenCodes = new Set()
for (const o of items) {
  for (const f of ['outfit_code','outfit_description','archetype','dress_code']) {
    if (!o[f] || String(o[f]).trim() === '') throw new Error(`Outfit ${o.outfit_code || '?'}: missing required field "${f}"`)
  }
  if (!VALID_ARCHETYPES.includes(o.archetype)) throw new Error(`Outfit ${o.outfit_code}: invalid archetype "${o.archetype}"`)
  if (!VALID_DRESS.includes(o.dress_code)) throw new Error(`Outfit ${o.outfit_code}: invalid dress_code "${o.dress_code}"`)
  if (seenCodes.has(o.outfit_code)) throw new Error(`Duplicate outfit_code in batch: ${o.outfit_code}`)
  seenCodes.add(o.outfit_code)
}
console.log('All entries validated.')

if (DRY) {
  const byArch = {}
  for (const o of items) byArch[o.archetype] = (byArch[o.archetype]||0)+1
  console.log('[DRY-RUN] Would create by archetype:', byArch)
  process.exit(0)
}

const pb = new PocketBase(PB_URL); pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
let created = 0, errors = 0
for (const o of items) {
  try {
    await pb.collection('outfits').create({
      outfit_code: o.outfit_code,
      outfit_description: o.outfit_description,
      color_palette: o.color_palette || '',
      style: o.style || '',
      dress_code: o.dress_code,
      archetype: o.archetype,
      status: 'active',
    })
    created++
  } catch (err) { console.error(`ERROR ${o.outfit_code}:`, err.message); errors++ }
}
console.log(`\nCreated: ${created} | Errors: ${errors}`)
if (errors > 0) process.exit(1)
console.log('Done.')
