/**
 * pf2-fix-scenario-selfie.mjs — PF-2 (FIX 1): casar a spec técnica com o cenário.
 *
 * Aplica, **só por PATCH in place**, o mapa de classificação revisado pelo Alex
 * (`docs/plans/PF2-fix1-3-classification.json`) sobre a coleção `scenarios`:
 *
 *   action=reclassify → PATCH { scenario_type: <scenario_type_new> }
 *   action=edit_desc  → PATCH { scenario_description: <new_description> }
 *   action=keep       → nada
 *   action=inactive   → PATCH { status: 'inactive' } — SÓ com --allow-inactive
 *                       (nenhum registro nasce com essa ação; exige OK explícito)
 *
 * Regras duras (plano §5.4):
 *   - NUNCA delete. Os ids `c_<id>` são compartilhados com o autopost.
 *   - Só toca `scenario_type`, `scenario_description`, `status`. Nada mais.
 *   - Guarda de drift: antes de escrever, confere que o valor ATUAL no banco é o
 *     que o mapa registrou como "antes". Divergiu → não escreve, conta como skip.
 *   - `--dry-run` é o padrão; escrever exige `--commit` explícito.
 *   - PRODUÇÃO exige `PF2_PROD_OK=sim` no env (mesmo padrão do PF1_PROD_OK do PF-1) —
 *     sem isso o script recusa escrever quando PB_URL aponta para a prod
 *     (prompt-factory-pb.readclarito.com).
 *
 * Uso:
 *   set -a; . ~/.secrets/pb-superuser-staging.env; set +a
 *   PB_URL=https://staging-prompt-factory-pb.readclarito.com \
 *   node scripts/pf2-fix-scenario-selfie.mjs --map docs/plans/PF2-fix1-3-classification.json --dry-run
 *   # ... Alex aprova o diff ...
 *   node scripts/pf2-fix-scenario-selfie.mjs --map ... --commit
 *
 * Env: PB_URL + (PB_SUPERUSER_EMAIL|PB_ADMIN_EMAIL) + (PB_SUPERUSER_PASSWORD|PB_ADMIN_PASSWORD).
 */

import PocketBase from 'pocketbase'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// ── Flags ──────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2)
const COMMIT = argv.includes('--commit')
const ALLOW_INACTIVE = argv.includes('--allow-inactive')
const mapIdx = argv.indexOf('--map')
const mapArg = mapIdx !== -1 ? argv[mapIdx + 1] : null
if (mapIdx === -1 || !mapArg || mapArg.startsWith('--')) {
  console.error('--map <path> é obrigatório (JSON de classificação).')
  process.exit(1)
}
const mapPath = resolve(mapArg)

// ── Env guard ──────────────────────────────────────────────────────────────
const PB_URL = process.env.PB_URL
const EMAIL = process.env.PB_SUPERUSER_EMAIL ?? process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_SUPERUSER_PASSWORD ?? process.env.PB_ADMIN_PASSWORD
if (!PB_URL || !EMAIL || !PASSWORD) {
  console.error('Faltam env vars: PB_URL + PB_SUPERUSER_EMAIL/PB_ADMIN_EMAIL + senha.')
  process.exit(1)
}
// Gate técnico de produção (exigência da revisão de código 15/08):
// escrever na prod exige PF2_PROD_OK=sim — mesma proteção do PF1_PROD_OK.
const IS_PROD = /prompt-factory-pb\.readclarito\.com/.test(PB_URL)
if (COMMIT && IS_PROD && process.env.PF2_PROD_OK !== 'sim') {
  console.error('BLOQUEADO: PB_URL aponta para PRODUÇÃO. Escrever exige PF2_PROD_OK=sim no env ' +
                '(e aprovação explícita do Alex). Use --dry-run para conferir antes.')
  process.exit(1)
}

const VALID_TYPES = new Set(['solo', 'movement', 'vehicle', 'situational_character'])
const VALID_ACTIONS = new Set(['reclassify', 'edit_desc', 'keep', 'inactive'])

// ── Carrega e valida o mapa ────────────────────────────────────────────────
const entries = JSON.parse(readFileSync(mapPath, 'utf8'))
if (!Array.isArray(entries)) {
  console.error('Mapa inválido: esperado um array.')
  process.exit(1)
}
const fatal = []
for (const e of entries) {
  if (!e.id) fatal.push(`entrada sem id: ${JSON.stringify(e).slice(0, 120)}`)
  if (!VALID_ACTIONS.has(e.action)) fatal.push(`${e.scenario_code}: action inválida "${e.action}"`)
  if (e.action === 'reclassify' && !VALID_TYPES.has(e.scenario_type_new)) {
    fatal.push(`${e.scenario_code}: scenario_type_new inválido "${e.scenario_type_new}"`)
  }
  if (e.action === 'edit_desc' && (!e.old_description || !e.new_description)) {
    fatal.push(`${e.scenario_code}: edit_desc exige old_description e new_description`)
  }
  if (e.action === 'edit_desc' && e.old_description === e.new_description) {
    fatal.push(`${e.scenario_code}: edit_desc sem mudança (old === new)`)
  }
  if (e.action === 'inactive' && !ALLOW_INACTIVE) {
    fatal.push(`${e.scenario_code}: action=inactive exige --allow-inactive (OK explícito do Alex)`)
  }
}
if (fatal.length) {
  console.error('Mapa rejeitado:')
  for (const f of fatal) console.error('  ' + f)
  process.exit(1)
}
const counts = entries.reduce((a, e) => ({ ...a, [e.action]: (a[e.action] || 0) + 1 }), {})
console.log(`Mapa: ${entries.length} entradas — ${JSON.stringify(counts)}`)
console.log(`Alvo: ${PB_URL}`)
console.log(COMMIT ? '*** MODO --commit: vai ESCREVER ***' : '[dry-run] nada será escrito')

// ── PocketBase ─────────────────────────────────────────────────────────────
const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)
// Cloudflare na frente do PB público bloqueia UA de script (403/1010).
pb.beforeSend = (url, options) => {
  options.headers = {
    ...options.headers,
    'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  }
  return { url, options }
}
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
console.log('Auth OK.')

// ── Aplica ─────────────────────────────────────────────────────────────────
let patched = 0, kept = 0, drift = 0, missing = 0, errors = 0, noop = 0

for (const e of entries) {
  if (e.action === 'keep') { kept++; continue }

  let rec
  try {
    rec = await pb.collection('scenarios').getOne(e.id, { requestKey: null })
  } catch (err) {
    console.error(`  AUSENTE ${e.scenario_code} (${e.id}): ${err.message}`)
    missing++
    continue
  }

  let patch = null
  if (e.action === 'reclassify') {
    if (rec.scenario_type === e.scenario_type_new) { noop++; continue }
    if (rec.scenario_type !== e.scenario_type) {
      console.warn(`  DRIFT ${e.scenario_code}: scenario_type no banco é "${rec.scenario_type}", mapa esperava "${e.scenario_type}" — pulando`)
      drift++
      continue
    }
    patch = { scenario_type: e.scenario_type_new }
  } else if (e.action === 'edit_desc') {
    if (rec.scenario_description === e.new_description) { noop++; continue }
    if (rec.scenario_description !== e.old_description) {
      console.warn(`  DRIFT ${e.scenario_code}: scenario_description no banco difere do old_description do mapa — pulando`)
      drift++
      continue
    }
    patch = { scenario_description: e.new_description }
  } else if (e.action === 'inactive') {
    if (rec.status === 'inactive') { noop++; continue }
    patch = { status: 'inactive' }
  }

  const preview = Object.entries(patch)
    .map(([k, v]) => `${k}=${String(v).slice(0, 90)}${String(v).length > 90 ? '…' : ''}`)
    .join(' | ')
  console.log(`  ${COMMIT ? 'PATCH' : '[dry]'} ${e.scenario_code} (${e.id}) ${e.action}: ${preview}`)

  if (!COMMIT) { patched++; continue }
  try {
    await pb.collection('scenarios').update(e.id, patch, { requestKey: null })
    patched++
  } catch (err) {
    console.error(`  ERRO ${e.scenario_code} (${e.id}): ${err.message}`)
    errors++
  }
}

console.log('\nResultado:')
console.log(`  ${COMMIT ? 'Patched' : 'A patchear'}: ${patched}`)
console.log(`  Keep (sem ação):  ${kept}`)
console.log(`  Já no estado alvo: ${noop}`)
console.log(`  Drift (pulados):  ${drift}`)
console.log(`  Ausentes:         ${missing}`)
console.log(`  Erros:            ${errors}`)

// ── Re-auditoria: cenários ATIVOS não-solo com linguagem de selfie ─────────
const SELFIE_LANG = /\b(selfie|selfies|phone|iphone|smartphone|webcam|mirror|vlog|reel|filming|filmed|films|recording|footage|handheld)\b|camera held|holds? his phone|captures? (the moment|himself)|films himself/i
// "shot on iPhone" / "filmed on iPhone" é ESTÉTICA (o próprio SCENARIOS_FACTORY pede
// "filmado en iPhone, nunca CGI") — não é instrução de enquadramento selfie e não
// conflita com a spec de tracking. Sai da medição para não virar falso positivo.
const AESTHETIC = /\b(shot|filmed) on iphone\b/gi

const nonSolo = await pb.collection('scenarios').getFullList({
  filter: 'status = "active" && (scenario_type = "movement" || scenario_type = "vehicle" || scenario_type = "situational_character")',
  fields: 'id,scenario_code,scenario_type,scenario_description',
  requestKey: null,
})
const hits = nonSolo.filter(s => SELFIE_LANG.test((s.scenario_description || '').replace(AESTHETIC, '')))
const byType = hits.reduce((a, s) => ({ ...a, [s.scenario_type]: (a[s.scenario_type] || 0) + 1 }), {})
console.log(`\nRe-auditoria — não-solo ativos: ${nonSolo.length} | com linguagem de selfie: ${hits.length} ${JSON.stringify(byType)}`)
console.log('  (vehicle e situational_character são "keep" aprovados — ver o campo `reason` no mapa)')
const movementHits = hits.filter(s => s.scenario_type === 'movement')
console.log(`  movement remanescentes (alvo: 0): ${movementHits.length}${movementHits.length ? ' → ' + movementHits.map(s => s.scenario_code).join(', ') : ''}`)

if (errors > 0) process.exit(1)
