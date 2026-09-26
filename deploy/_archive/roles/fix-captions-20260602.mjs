// One-shot fix: regenerate real Reels captions for today's generated_prompts
// whose final_prompt still carries the placeholder. Backs up originals first.
//
// Usage:
//   set -a; . ./.env; set +a
//   node fix-captions-20260602.mjs --dry   # process only 1 record, no write
//   node fix-captions-20260602.mjs         # process + write all

import PocketBase from 'pocketbase'
import { writeFileSync } from 'node:fs'

const DRY = process.argv.includes('--dry')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const API_URL = 'https://prompt-factory.readclarito.com'
const MARKER = '**📱 LEGENDA PARA O REELS:**'
const PLACEHOLDER_START = '[Legenda gerada com IA'
const PROD_FROM = '2026-06-02 00:00:00'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(process.env.PB_SUPERUSER_EMAIL, process.env.PB_SUPERUSER_PASSWORD)

// speeches map for emotion category (better caption hints)
const speeches = await pb.collection('speeches').getFullList()
const emoById = new Map(speeches.map(s => [s.id, s.emotion_category || s.category || 'conexión emocional']))

const all = await pb.collection('generated_prompts').getFullList({ filter: `production_date >= "${PROD_FROM}"` })
const targets = all.filter(p => {
  const idx = (p.final_prompt || '').indexOf(MARKER)
  if (idx === -1) return false
  const cap = p.final_prompt.substring(idx + MARKER.length).split('\n---\n')[0].trim()
  return cap.startsWith(PLACEHOLDER_START)
})
console.log(`today records: ${all.length} | placeholder targets: ${targets.length}`)

// backup originals
const backup = targets.map(p => ({ id: p.id, final_prompt: p.final_prompt }))
const backupPath = `./caption-fix-backup-20260602.json`
writeFileSync(backupPath, JSON.stringify(backup, null, 2))
console.log(`backup written: ${backupPath} (${backup.length} records)`)

function extractFala(fp) {
  const m = fp.match(/\*\*fala:\*\*\n"([^]*?)"/)
  return m ? m[1] : null
}

const work = (DRY ? targets.slice(0, 1) : targets).map(p => ({
  id: p.id,
  fp: p.final_prompt,
  fala: extractFala(p.final_prompt),
  emotion: emoById.get(p.speech_id) || 'conexión emocional',
}))

const noFala = work.filter(w => !w.fala)
if (noFala.length) console.log(`WARN: ${noFala.length} records without extractable fala — will be skipped`)
const ready = work.filter(w => w.fala)

// generate captions in batches of 20 (same endpoint the app uses)
const BATCH = 20
let updated = 0, failed = 0
for (let i = 0; i < ready.length; i += BATCH) {
  const slice = ready.slice(i, i + BATCH)
  const resp = await fetch(`${API_URL}/api/generate-captions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ speeches: slice.map(w => ({ speech_text: w.fala, emotion_category: w.emotion })) }),
  })
  if (!resp.ok) { console.log(`batch ${i} FAILED http ${resp.status}`); failed += slice.length; continue }
  const data = await resp.json()
  for (let j = 0; j < slice.length; j++) {
    const c = data.captions[j]
    if (!c) { failed++; continue }
    const w = slice[j]
    const formatted = `${c.hook}\n\n${c.cta}\n\n.\n.\n.\n${c.hashtags}`
    const markerNL = MARKER + '\n'
    const mIdx = w.fp.indexOf(markerNL)
    if (mIdx === -1) { console.log(`record ${w.id}: marker+NL not found, skip`); failed++; continue }
    const newFp = w.fp.substring(0, mIdx + markerNL.length) + formatted

    if (DRY) {
      console.log('=== DRY before/after (id=' + w.id + ') ===')
      console.log('--- OLD caption ---')
      console.log(w.fp.substring(mIdx + markerNL.length))
      console.log('--- NEW caption ---')
      console.log(formatted)
    } else {
      await pb.collection('generated_prompts').update(w.id, { final_prompt: newFp })
      updated++
    }
  }
}
console.log(DRY ? 'DRY done (no writes)' : `DONE: updated=${updated}, failed=${failed}, skipped(no fala)=${noFala.length}`)
