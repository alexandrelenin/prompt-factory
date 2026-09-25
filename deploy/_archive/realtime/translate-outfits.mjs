/**
 * translate-outfits.mjs — one-shot: traduz outfit_description PT→EN em prod.
 *
 * Por quê: o Veo3 renderiza melhor instrução visual em inglês. Roupas novas já
 * nascem em EN (server.js OUTFIT_SYSTEM_PROMPT). Este script converte as antigas.
 * Reversível: backup em deploy/_archive/cleanup/outfits-description-pt-backup.json.
 *
 * Rodar na DRUSKA (onde a OPENAI_API_KEY existe) a partir de deploy/realtime:
 *   OPENAI_API_KEY=sk-... PB_EMAIL=alexandre.lenin@gmail.com PB_PASSWORD=... \
 *     node translate-outfits.mjs [--dry-run]
 *
 * Usa o _superusers (schema) OU users-admin; aqui usa authWithPassword no
 * _superusers (passe PB_SUPERUSER=1) ou na collection users (default).
 */
import PocketBase from 'pocketbase'
import { writeFileSync } from 'fs'

const DRY = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const KEY = process.env.OPENAI_API_KEY
const EMAIL = process.env.PB_EMAIL
const PASSWORD = process.env.PB_PASSWORD
const SUPER = process.env.PB_SUPERUSER === '1'

if (!KEY || !EMAIL || !PASSWORD) {
  console.error('Faltam env: OPENAI_API_KEY, PB_EMAIL, PB_PASSWORD'); process.exit(1)
}

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)
await pb.collection(SUPER ? '_superusers' : 'users').authWithPassword(EMAIL, PASSWORD)

// Heurística simples de "está em português"
const looksPT = (t) => /\b(uma|com|de|em|por|para|tons|calças|sapatos|camisa|jaqueta|couro|visual|look)\b/i.test(t || '')

let items = [], page = 1
while (true) { const r = await pb.collection('outfits').getList(page, 200); items = items.concat(r.items); if (page >= r.totalPages) break; page++ }
const targets = items.filter(o => looksPT(o.outfit_description))
console.log(`outfits: ${items.length} | a traduzir (PT): ${targets.length}${DRY ? ' [DRY-RUN]' : ''}`)

// Backup self-contido dos alvos exatos ANTES de sobrescrever (reversível).
if (!DRY && targets.length > 0) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = new URL(`../cleanup/outfits-pt-backup-${stamp}.json`, import.meta.url).pathname
  writeFileSync(backupPath, JSON.stringify(targets.map(o => ({ id: o.id, outfit_code: o.outfit_code, outfit_description: o.outfit_description })), null, 2))
  console.log(`Backup salvo: ${backupPath} (${targets.length} registros)`)
}

async function translate(text) {
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        { role: 'system', content: 'Translate the fashion/wardrobe description to natural, cinematic English for a text-to-video model. Keep all clothing items, colors and materials. Reply with ONLY the translated description, no quotes, no preamble.' },
        { role: 'user', content: text }
      ]
    })
  })
  if (!resp.ok) throw new Error(`OpenAI ${resp.status}`)
  const data = await resp.json()
  return data.choices[0].message.content.trim()
}

let done = 0
for (const o of targets) {
  const en = await translate(o.outfit_description)
  console.log(`\n[${o.outfit_code}] ${o.outfit_description.slice(0, 60)}...\n   → ${en.slice(0, 60)}...`)
  if (!DRY) { await pb.collection('outfits').update(o.id, { outfit_description: en }); done++ }
}
console.log(`\n${DRY ? 'DRY-RUN: nada gravado.' : `Traduzidos e atualizados: ${done}/${targets.length}`}`)
