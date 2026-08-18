/**
 * prova-companion-role.mjs — prova ponta-a-ponta do PF-3C contra o DADO REAL de um ambiente.
 *
 * Equivale à prova de 3.000 sorteios do §6 do handoff, que rodou contra um
 * PocketBase local. Aqui o motor é o mesmo (bundle esbuild de src/lib/promptEngine.js),
 * mas os dados vêm de staging pela API.
 *
 * INVARIANTE SOB TESTE (plano §2): sob spec companion, toda fala emitida pertence ao
 * pool do PAPEL do acompanhante daquela cena. E fala de acompanhante NUNCA sai na boca
 * do protagonista.
 *
 * SOMENTE LEITURA — não escreve nada em ambiente nenhum. Ainda assim, apontar para
 * produção exige `PF3_PROD_READ=sim` no ambiente: pela doutrina do repo (commit 176c009)
 * tocar produção pede autorização explícita, mesmo só lendo.
 *
 * Uso:
 *   set -a; . ~/.secrets/pb-superuser-staging.env; set +a
 *   export PB_URL=https://staging-prompt-factory-pb.readclarito.com
 *   node scripts/prova-companion-role.mjs [sorteios]     # padrão: 3000
 *
 * Sai com 0 se a invariante se mantém, 1 se é violada — serve de gate antes de promover.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'


if (!process.env.PB_URL) {
  console.error('PB_URL é obrigatório (não há default — nada aponta para produção por omissão).')
  process.exit(2)
}
const PB = process.env.PB_URL.replace(/\/$/, '')

// Gate de leitura de produção — fail-closed, igual ao de scripts/pf3_pb.py:
// só host reconhecidamente de laboratório dispensa a autorização explícita.
const host = new URL(PB).hostname.toLowerCase()
const ehLaboratorio = /^(staging-|staging\.|test-|dev-)/.test(host) ||
  ['localhost', '127.0.0.1', '0.0.0.0', 'host.docker.internal', 'druska'].includes(host)
if (!ehLaboratorio && process.env.PF3_PROD_READ !== 'sim') {
  console.error(`BLOQUEADO: ${host} é tratado como PRODUÇÃO (fail-closed).`)
  console.error('Ler produção exige PF3_PROD_READ=sim no ambiente — autorização explícita do Alex, por vez.')
  process.exit(2)
}
console.log(`Alvo: ${PB}  (${ehLaboratorio ? 'laboratório' : 'PRODUÇÃO — leitura autorizada'})`)

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const dir = mkdtempSync(path.join(tmpdir(), 'prova-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])
const { generateSlotPrompt } = await import(bundle)

const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) prova-companion-role/1.0' }

const auth = await (await fetch(`${PB}/api/collections/_superusers/auth-with-password`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...UA },
  body: JSON.stringify({ identity: process.env.PB_SUPERUSER_EMAIL, password: process.env.PB_SUPERUSER_PASSWORD }),
})).json()

async function all(coll, filter) {
  const out = []
  for (let page = 1; ; page++) {
    const u = new URL(`${PB}/api/collections/${coll}/records`)
    u.searchParams.set('perPage', '500'); u.searchParams.set('page', String(page))
    if (filter) u.searchParams.set('filter', filter)
    const d = await (await fetch(u, { headers: { Authorization: auth.token, ...UA } })).json()
    out.push(...d.items)
    if (page >= d.totalPages) return out
  }
}

const [personas, scenarios, speeches, outfits, technicalSpecs] = await Promise.all([
  all('personas', 'status="active"'),
  all('scenarios', 'status="active"'),
  all('speeches', 'status="active"'),
  all('outfits', 'status="active"'),
  all('technical_specs', 'status="active"'),
])

console.log(`dados do ambiente: ${personas.length} personas | ${scenarios.length} cenas | ` +
  `${speeches.length} falas | ${outfits.length} roupas | ${technicalSpecs.length} specs`)
const porPapel = {}
for (const s of speeches) porPapel[s.speech_role || '(protagonista)'] = (porPapel[s.speech_role || '(protagonista)'] || 0) + 1
console.log('falas por papel:', porPapel)
console.log('specs:', technicalSpecs.map(t => `${t.name}[${t.camera_type}/${t.companion_role || '-'}]`).join(', '))

const companionScenes = scenarios.filter(s => s.speaker === 'companion')
console.log(`cenas de acompanhante: ${companionScenes.length} —`,
  companionScenes.map(s => `${s.scenario_code}:${s.companion_role || '(vazio→daughter)'}`).join('  '))
console.log()

const isCompanionSpec = (t) => t && (t.camera_type === 'companion' || /Daughter|Mother/i.test(t.name || ''))
const papelDaCena = (sc) => (sc.speaker === 'companion' ? (sc.companion_role || 'daughter') : null)

const N = Number(process.argv[2] || 3000)
let nulls = 0, cruzamentos = 0, vazamentoProtagonista = 0
const contagem = {}
const exemplos = []
const porTipo = {}   // scenario_type × spec escolhida — prova do family_moment (PF-3B)

for (let i = 0; i < N; i++) {
  const persona = personas[i % personas.length]
  const page = { id: 'pg', language: 'Spanish', persona_id: persona.id }
  const r = generateSlotPrompt({
    persona, page, scenarios,
    speeches: speeches.filter(s => s.language === 'Spanish'),
    outfits, technicalSpecs,
    intensities: [1, 2, 3], usedSpeechIds: new Set(), usedScenarioCount: {}, emotionCategories: [],
  })
  if (!r) { nulls++; continue }

  const papelCena = papelDaCena(r.scenario)
  const papelFala = r.speech?.speech_role || ''
  const spec = r.techSpec

  const chaveTipo = `${r.scenario.scenario_type || '(vazio)'} → ${spec?.name || '(sem spec)'}`
  porTipo[chaveTipo] = (porTipo[chaveTipo] || 0) + 1

  if (papelCena) {
    // Cena de acompanhante: a fala TEM que ser do papel da cena.
    if (papelFala !== papelCena) {
      cruzamentos++
      if (exemplos.length < 5) exemplos.push(
        `CRUZAMENTO cena=${r.scenario.scenario_code}(${papelCena}) fala=${r.speech?.speech_code}(${papelFala || 'protagonista'}) spec=${spec?.name}`)
    }
    if (!isCompanionSpec(spec)) {
      cruzamentos++
      if (exemplos.length < 5) exemplos.push(
        `SPEC ERRADA cena=${r.scenario.scenario_code}(${papelCena}) spec=${spec?.name}`)
    }
    const chave = `${r.scenario.scenario_code} [${spec?.name}]`
    contagem[chave] = contagem[chave] || { n: 0, papeis: new Set() }
    contagem[chave].n++
    contagem[chave].papeis.add(papelFala || 'protagonista')
  } else if (papelFala) {
    // Cena NÃO-acompanhante com fala de acompanhante = o vazamento da PF-3.
    vazamentoProtagonista++
    if (exemplos.length < 5) exemplos.push(
      `VAZAMENTO cena=${r.scenario.scenario_code}(protagonista) fala=${r.speech?.speech_code}(${papelFala}) spec=${spec?.name}`)
  }
}

console.log(`${N} sorteios | nulls: ${nulls} | CRUZAMENTOS papel×fala: ${cruzamentos} | ` +
  `falas de acompanhante na boca do protagonista: ${vazamentoProtagonista}`)
for (const [k, v] of Object.entries(contagem).sort((a, b) => b[1].n - a[1].n)) {
  console.log(`  ${String(v.n).padStart(4)} ${k.padEnd(46)} fala=${[...v.papeis].join(',')}`)
}
if (exemplos.length) { console.log('\nExemplos de falha:'); exemplos.forEach(e => console.log('  ' + e)) }

console.log('\nscenario_type → spec escolhida:')
for (const [k, n] of Object.entries(porTipo).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(n).padStart(4)}  ${k}`)
}

const ok = cruzamentos === 0 && vazamentoProtagonista === 0
console.log(`\n${ok ? '✅ INVARIANTE MANTIDA' : '❌ INVARIANTE VIOLADA'}`)
process.exit(ok ? 0 : 1)
