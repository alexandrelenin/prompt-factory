/**
 * pf2-guard-vehicle-spec.mjs — gate de coerência spec×cenário (PF-2 / FIX 1).
 *
 * Lê `technical_specs` + `scenarios` de um PocketBase e aplica
 * `findSpecSelfieConflicts` (src/lib/vehicleSpecGuard.js). **Só leitura** — este
 * script nunca escreve nada.
 *
 * Sai com **código 1** quando existe spec ATIVA de câmera não-selfie
 * (`walk`, `vehicle`, `dialogue`) e cenários ATIVOS daquele tipo com linguagem de
 * selfie na descrição. É o gate que a revisão de código pediu: hoje passa porque
 * não há spec `camera_type='vehicle'`; no dia em que alguém criar uma, este
 * comando falha e aponta os cenários a reauditar (os 26 `vehicle` do mapa da PF-2).
 *
 * Uso (rodar antes de promover deploy, ou por cron, contra os dois ambientes):
 *   set -a; . ~/.secrets/pb-superuser-staging.env; set +a
 *   PB_URL=https://staging-prompt-factory-pb.readclarito.com node scripts/pf2-guard-vehicle-spec.mjs
 *
 *   set -a; . ~/.secrets/pb-superuser-prod.env; set +a
 *   PB_URL=https://prompt-factory-pb.readclarito.com node scripts/pf2-guard-vehicle-spec.mjs
 *
 * Env: PB_URL + (PB_SUPERUSER_EMAIL|PB_ADMIN_EMAIL) + (PB_SUPERUSER_PASSWORD|PB_ADMIN_PASSWORD).
 * Flags: --json (saída legível por máquina, para alerta/cron).
 */

import PocketBase from 'pocketbase'
import { findSpecSelfieConflicts } from '../src/lib/vehicleSpecGuard.js'

const JSON_OUT = process.argv.includes('--json')

const PB_URL = process.env.PB_URL
const EMAIL = process.env.PB_SUPERUSER_EMAIL ?? process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_SUPERUSER_PASSWORD ?? process.env.PB_ADMIN_PASSWORD
if (!PB_URL || !EMAIL || !PASSWORD) {
  console.error('Faltam env vars: PB_URL + PB_SUPERUSER_EMAIL/PB_ADMIN_EMAIL + senha.')
  process.exit(2)
}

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

const technicalSpecs = await pb.collection('technical_specs').getFullList({
  fields: 'id,name,camera_type,status', requestKey: null,
})
const scenarios = await pb.collection('scenarios').getFullList({
  filter: 'status = "active"',
  fields: 'id,scenario_code,scenario_name,scenario_type,scenario_description,status',
  requestKey: null,
})

const result = findSpecSelfieConflicts({ technicalSpecs, scenarios })

if (JSON_OUT) {
  console.log(JSON.stringify({ pb_url: PB_URL, ...result }, null, 2))
} else {
  console.log(`Alvo: ${PB_URL}`)
  console.log(`Specs: ${technicalSpecs.length} (${technicalSpecs.filter(s => s.status === 'active').length} ativas) | cenários ativos: ${scenarios.length}`)
  console.log(`Câmeras não-selfie com spec ATIVA: ${result.activeNonSelfieCameras.join(', ') || '(nenhuma)'}`)
  for (const w of result.warnings) console.warn(`AVISO: ${w}`)
  if (result.ok) {
    console.log('\nOK — nenhum cenário ativo com linguagem de selfie recebe spec de câmera não-selfie.')
  } else {
    const porTipo = result.conflicts.reduce((a, c) => ({ ...a, [c.scenario_type]: (a[c.scenario_type] || 0) + 1 }), {})
    console.error(`\nFALHA — ${result.conflicts.length} cenário(s) em conflito ${JSON.stringify(porTipo)}:`)
    for (const c of result.conflicts) {
      console.error(`  ${c.scenario_code} (${c.id}) [${c.scenario_type} → ${c.camera_type} / ${c.spec_name}] ${c.scenario_name}`)
    }
    console.error('\nA spec de câmera não-selfie passou a valer para esses cenários — reauditar as')
    console.error('descrições (padrão: docs/plans/PF2-fix1-3-classification.json + scripts/pf2-fix-scenario-selfie.mjs)')
    console.error('ANTES de promover. Ver docs/plans/archive/PF2-execucao-handoff.md §4.')
  }
}

process.exit(result.ok ? 0 : 1)
