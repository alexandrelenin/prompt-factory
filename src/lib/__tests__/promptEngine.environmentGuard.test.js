/**
 * PF-2 (FIX 1/3) — testes de buildEnvironmentGuard + buildPrompt.
 *
 * Cobre as três mudanças de montagem do prompt:
 *  (1) `**environment_guard:**` — environment_type + time_of_day do cenário passam a
 *      entrar no prompt (anti-alucinação de clima/luz), inclusive em leanMode;
 *  (2) `**camera_style:**` — deixa de ser dead code e é emitido;
 *  (3) disclaimer "100% fictional character" no cabeçalho.
 *
 * Importa as funções REAIS via bundle esbuild — `promptEngine.js` não importa em Node
 * puro por causa da cadeia Vite (`./storage` → `./pb`). Mesmo padrão de
 * generateCaption.test.js. A enumeração de time_of_day vem do próprio módulo
 * (`TIME_OF_DAY_TO_BUCKET`), nunca de uma cópia local.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'pe-eg-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')

execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])

const {
  buildEnvironmentGuard,
  buildPrompt,
  TIME_OF_DAY_TO_BUCKET,
  LIGHT_BY_BUCKET,
} = await import(bundle)

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

const DISCLAIMER = '**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**'

// ── (1) buildEnvironmentGuard ────────────────────────────────────────────────

const gIndoor = buildEnvironmentGuard({ environment_type: 'indoor', time_of_day: 'evening' })
assert('(1) indoor → proíbe clima externo', gIndoor.includes('NEVER add rain, snow, wind'))
assert('(1) indoor → não contém cláusula outdoor', !gIndoor.includes('Outdoor environment'))

const gSunset = buildEnvironmentGuard({ environment_type: 'outdoor', time_of_day: 'sunset' })
assert('(2) outdoor+sunset → luz de golden hour', gSunset.includes('golden hour light'))
assert('(2) outdoor+sunset → cláusula de ambiente aberto', gSunset.includes('Outdoor environment'))

const gNight = buildEnvironmentGuard({ environment_type: 'outdoor', time_of_day: 'night' })
assert('(3) outdoor+night → luz noturna', gNight.includes('evening/night light'))
const gMorning = buildEnvironmentGuard({ environment_type: 'outdoor', time_of_day: 'morning' })
assert('(3) outdoor+morning → luz da manhã', gMorning.includes('early morning light'))

// (4) loop pela enumeração única do módulo — os 11 valores de time_of_day.
const TODS = Object.keys(TIME_OF_DAY_TO_BUCKET)
assert('(4) TIME_OF_DAY_TO_BUCKET tem 11 valores', TODS.length === 11)
let todOk = 0
for (const tod of TODS) {
  const bucket = TIME_OF_DAY_TO_BUCKET[tod]
  const expectedLight = LIGHT_BY_BUCKET[bucket]
  let guard
  try {
    guard = buildEnvironmentGuard({ environment_type: 'outdoor', time_of_day: tod })
  } catch {
    guard = null
  }
  if (expectedLight && guard && guard.includes(expectedLight) && guard.includes(`Time of day: ${tod}`)) todOk++
  else console.error('  ↳ falhou para time_of_day =', tod, '| bucket =', bucket)
}
assert(`(4) todos os ${TODS.length} time_of_day → bucket+luz corretos, sem exceção`, todOk === TODS.length)
assert('(4) todo bucket do mapa tem luz definida',
  [...new Set(Object.values(TIME_OF_DAY_TO_BUCKET))].every(b => !!LIGHT_BY_BUCKET[b]))

// (5) time_of_day desconhecido/vazio → só a cláusula de ambiente, sem crash
const gUnknown = buildEnvironmentGuard({ environment_type: 'outdoor', time_of_day: 'siesta' })
assert('(5) time_of_day desconhecido → só ambiente, sem crash',
  gUnknown === 'Outdoor environment — natural open-air setting, open sky, no ceiling or walls.')
assert('(5) time_of_day vazio → só ambiente',
  buildEnvironmentGuard({ environment_type: 'indoor', time_of_day: '' }).includes('Indoor environment'))
assert('(5) normaliza case/espaço',
  buildEnvironmentGuard({ environment_type: ' INDOOR ', time_of_day: ' Sunset ' })
    .includes('golden hour light'))

// (6) sem os campos → null (linha não emitida)
assert('(6) sem environment_type e sem time_of_day → null', buildEnvironmentGuard({}) === null)
assert('(6) scenario undefined → null (não lança)', buildEnvironmentGuard(undefined) === null)
assert('(6) environment_type inválido sem time_of_day → null',
  buildEnvironmentGuard({ environment_type: 'space', time_of_day: '' }) === null)
assert('(6) só time_of_day → emite só a luz',
  buildEnvironmentGuard({ time_of_day: 'midday' }) === 'Time of day: midday — bright midday/afternoon light — clear natural sunlight.')

// ── buildPrompt (módulo real) ────────────────────────────────────────────────

const PERSONA = {
  persona_name: 'Marco',
  persona_code: 'P01',
  appearance: 'mature man, silver hair',
  negative_rules: 'no text on screen',
}
const OUTFIT = { outfit_description: 'linen shirt' }
const SPEECH = { speech_text: 'Hola, ¿cómo estás?', language: 'es', emotion_category: 'romance', id: 'sp1' }
const SPEC = { technical_text: 'Cinematic tracking shot, 9:16', camera_type: 'walk', name: 'Cinematic Walk' }
const SCENARIO = {
  scenario_name: 'Campo ao pôr do sol',
  scenario_description: 'a mature man walking through an open field',
  environment_type: 'outdoor',
  time_of_day: 'sunset',
  scenario_type: 'movement',
}

const build = (over = {}) => buildPrompt({
  persona: PERSONA, outfit: OUTFIT, speech: SPEECH, technicalSpec: SPEC, scenario: SCENARIO, ...over,
})

const { prompt: full } = build()

// (7) disclaimer
assert('(7) prompt contém o disclaimer exato', full.includes(DISCLAIMER))
assert('(7) disclaimer é a 2ª linha não-vazia',
  full.split('\n').filter(l => l.trim() !== '')[1] === DISCLAIMER)

// (8) camera_style por camera_type
const CAMERA_CASES = [
  ['walk', 'cinematic tracking shot'],
  ['vehicle', 'in-vehicle intimate POV shot'],
  ['companion', 'companion selfie — both in frame'],
  ['dialogue', 'cinematic close-up dialogue scene'],
  ['standard', 'selfie'],
  ['', 'selfie'],
]
let camOk = 0
for (const [cameraType, expected] of CAMERA_CASES) {
  const { prompt } = build({ technicalSpec: { ...SPEC, camera_type: cameraType, name: 'Standard Selfie' } })
  if (prompt.includes(`**camera_style:** ${expected}`)) camOk++
  else console.error('  ↳ camera_type', JSON.stringify(cameraType), 'esperava', expected)
}
assert('(8) camera_style correto para todos os camera_type', camOk === CAMERA_CASES.length)

// (9) ordem final em leanMode
const { prompt: lean } = build({ leanMode: true })
const posLean = label => lean.indexOf(label)
const LEAN_ORDER = [
  '# Prompt Veo3 —',
  DISCLAIMER,
  '**persona_id:**',
  '**tipo:**',
  '**camera_style:**',
  '**persona:**',
  '**cenario:**',
  '**wardrobe:**',
  '**idioma:**',
  '**fala:**',
  '**environment_guard:**',
]
let leanOrdered = true
for (let i = 0; i < LEAN_ORDER.length; i++) {
  const p = posLean(LEAN_ORDER[i])
  if (p === -1) { leanOrdered = false; console.error('  ↳ ausente em lean:', LEAN_ORDER[i]); continue }
  if (i > 0 && p < posLean(LEAN_ORDER[i - 1])) {
    leanOrdered = false
    console.error('  ↳ fora de ordem em lean:', LEAN_ORDER[i - 1], '→', LEAN_ORDER[i])
  }
}
assert('(9) leanMode: ordem dos blocos correta (título → … → environment_guard)', leanOrdered)
assert('(9) leanMode: sem technical_specifications', !lean.includes('**technical_specifications:**'))
assert('(9) leanMode: sem negative_rules', !lean.includes('**negative_rules:**'))
assert('(9) leanMode: environment_guard com a luz do bucket', lean.includes('golden hour light'))

// (10) ordem final em !leanMode
const FULL_ORDER = [
  ...LEAN_ORDER.slice(0, LEAN_ORDER.length - 1),
  '**technical_specifications:**',
  '**environment_guard:**',
  '**negative_rules:**',
]
let fullOrdered = true
for (let i = 0; i < FULL_ORDER.length; i++) {
  const p = full.indexOf(FULL_ORDER[i])
  if (p === -1) { fullOrdered = false; console.error('  ↳ ausente em full:', FULL_ORDER[i]); continue }
  if (i > 0 && p < full.indexOf(FULL_ORDER[i - 1])) {
    fullOrdered = false
    console.error('  ↳ fora de ordem em full:', FULL_ORDER[i - 1], '→', FULL_ORDER[i])
  }
}
assert('(10) !leanMode: ordem … fala → technical_specifications → environment_guard → negative_rules', fullOrdered)

// (10b) companionBlock continua por último quando speaker=companion
const { prompt: comp } = build({
  technicalSpec: { ...SPEC, camera_type: 'companion', name: 'Daughter Selfie' },
  scenario: { ...SCENARIO, scenario_type: 'situational_character', speaker: 'companion' },
})
assert('(10b) companion: bloco **companion:** é o último', comp.trimEnd().endsWith(']'))
assert('(10b) companion: vem depois de negative_rules',
  comp.indexOf('**companion:**') > comp.indexOf('**negative_rules:**'))
assert('(10b) companion: fala atribuída ao acompanhante', comp.includes('**fala (companion):**'))
assert('(10b) companion: environment_guard ainda presente', comp.includes('**environment_guard:**'))

// (11) cenário sem os campos → linha environment_guard não emitida, sem crash
const { prompt: noEnv } = build({ scenario: { scenario_name: 'X', scenario_description: 'y' } })
assert('(11) cenário sem environment_type/time_of_day → sem linha environment_guard',
  !noEnv.includes('**environment_guard:**'))
assert('(11) cenário sem os campos → camera_style e disclaimer seguem presentes',
  noEnv.includes('**camera_style:**') && noEnv.includes(DISCLAIMER))

// (12) indoor não vaza clima externo para o prompt
const { prompt: indoorPrompt } = build({
  scenario: { ...SCENARIO, environment_type: 'indoor', time_of_day: 'night' },
})
assert('(12) indoor: guard proíbe chuva/neve/vento',
  /\*\*environment_guard:\*\*.*NEVER add rain, snow, wind/.test(indoorPrompt))

// ── (13) preservação das 3 linhas nos dois caminhos de EXPORT ────────────────
// A revisão de código (REVISAO-CODIGO-PF-2026-08-15, §PF-2) classificou como
// **Importante** o fato de `renderTemplate` descartar disclaimer e `camera_style`
// (caíam em `header`/`meta`). Disclaimer e estilo de câmera são requisitos do
// prompt entregue ao Veo3, não partes editáveis do template — então `exportUtils.js`
// passou a reconhecê-los no parse e a emiti-los SEMPRE, logo após o cabeçalho.
// Estes asserts exigem a preservação nos dois caminhos:
//   • legacy `formatPromptForExport` (ProductionQueue.jsx:99-118, réplica abaixo —
//     mesmo padrão de exportUtils.test.js:12-14);
//   • `renderTemplate` (usado quando há export_templates cadastrados).
const euBundle = path.join(dir, 'exportUtils.bundle.mjs')
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/exportUtils.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${euBundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])
const { renderTemplate, DEFAULT_TEMPLATE_PARTS, parsePromptBlocks } = await import(euBundle)

// réplica do formatPromptForExport (fonte: ProductionQueue.jsx:99-118)
function formatPromptForExport(finalPrompt, seq, slot) {
  let text = finalPrompt || ''
  for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
    const idx = text.indexOf(marker)
    if (idx !== -1) text = text.slice(0, idx)
  }
  const header = slot ? `# ${slot} - Prompt ${seq}` : `# Prompt ${seq}`
  const out = []
  let headerDone = false
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '' || t === '---') continue
    if (t.startsWith('# ')) { out.push(header); headerDone = true; continue }
    if (t.startsWith('**persona_id:**') || t.startsWith('**tipo:**')) continue
    out.push(line)
  }
  if (!headerDone) out.unshift(header)
  return out.join('\n')
}

const legacy = formatPromptForExport(full, 1, '08:00')
assert('(13) export legacy mantém o disclaimer', legacy.includes(DISCLAIMER))
assert('(13) export legacy mantém camera_style', legacy.includes('**camera_style:** cinematic tracking shot'))
assert('(13) export legacy mantém environment_guard', legacy.includes('**environment_guard:** Outdoor environment'))

const templated = renderTemplate(
  { final_prompt: full, caption: 'CAP' },
  { parts: DEFAULT_TEMPLATE_PARTS },
  { seq: 1, slot: '08:00', pageName: 'P' },
)
assert('(13) renderTemplate não quebra com os blocos novos',
  templated.includes('**persona:**') && templated.includes('**negative_rules:**') && templated.endsWith('CAP'))
assert('(13) renderTemplate mantém environment_guard (acumulado no bloco técnico)',
  templated.includes('**environment_guard:** Outdoor environment'))
assert('(13) renderTemplate: environment_guard entre technical_specifications e negative_rules',
  templated.indexOf('**technical_specifications:**') < templated.indexOf('**environment_guard:**')
  && templated.indexOf('**environment_guard:**') < templated.indexOf('**negative_rules:**'))

// exigência da revisão de código: as 3 linhas TÊM de sobreviver ao export por template
assert('(13) renderTemplate PRESERVA o disclaimer', templated.includes(DISCLAIMER))
assert('(13) renderTemplate PRESERVA o camera_style',
  templated.includes('**camera_style:** cinematic tracking shot'))
const tLines = templated.split('\n')
assert('(13) renderTemplate: ordem cabeçalho → disclaimer → camera_style → resto',
  tLines[0].startsWith('# ') && tLines[1] === DISCLAIMER
  && tLines[2] === '**camera_style:** cinematic tracking shot'
  && tLines[3].startsWith('**persona:**'))
assert('(13) renderTemplate: disclaimer/camera_style não duplicam',
  templated.split(DISCLAIMER).length - 1 === 1
  && templated.split('**camera_style:**').length - 1 === 1)
assert('(13) renderTemplate: persona_id/tipo seguem fora do export',
  !templated.includes('**persona_id:**') && !templated.includes('**tipo:**'))

// as 3 linhas são always-on: saem mesmo com todas as partes do template desligadas
const noParts = renderTemplate(
  { final_prompt: full, caption: 'CAP' },
  { parts: DEFAULT_TEMPLATE_PARTS.map(p => ({ ...p, enabled: false })) },
  { seq: 1, slot: '08:00', pageName: 'P' },
)
assert('(13) always-on: disclaimer e camera_style saem mesmo sem nenhuma parte ligada',
  noParts.includes(DISCLAIMER) && noParts.includes('**camera_style:**')
  && !noParts.includes('**persona:**'))

// prompt antigo (sem as linhas novas) não ganha nada nem quebra
const legado = '# Prompt Veo3 — X | Y\n\n**persona_id:** P01\n**tipo:** solo\n\n**persona:** desc\n\n**cenario:** cena'
const templLegado = renderTemplate(
  { final_prompt: legado, caption: '' }, { parts: DEFAULT_TEMPLATE_PARTS }, { seq: 2, slot: '11:30' })
assert('(13) prompt legado sem as linhas novas → export inalterado',
  templLegado === '# 11:30 - Prompt 2\n**persona:** desc\n**cenario:** cena')

const parsed = parsePromptBlocks(full)
assert('(13) parsePromptBlocks segue lendo os 6 campos canônicos',
  parsed.persona.includes('silver hair')
  && parsed.cenario === SCENARIO.scenario_description
  && parsed.wardrobe === OUTFIT.outfit_description
  && parsed.speech === SPEECH.speech_text
  && parsed.technical === SPEC.technical_text
  && parsed.negative === PERSONA.negative_rules)

rmSync(dir, { recursive: true, force: true })
console.log('\nResult:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
