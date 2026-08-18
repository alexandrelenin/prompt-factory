/**
 * vehicleSpecGuard.test.js — guarda de coerência spec×cenário (PF-2).
 *
 * Node-puro (sem framework) — rode: node src/lib/__tests__/vehicleSpecGuard.test.js
 * Testa o módulo REAL src/lib/vehicleSpecGuard.js (puro, sem deps de storage/pb),
 * no mesmo padrão de formality.test.js.
 *
 * O que está sob teste: a condição que sustentou a decisão `keep` dos 26 cenários
 * `vehicle` com linguagem de selfie — **não existe spec ativa com
 * camera_type='vehicle'**. Se essa spec for criada, a guarda tem de acusar.
 *
 * O último bloco importa `SCENARIO_TYPE_TO_CAMERA_TYPE` do promptEngine REAL (via
 * bundle esbuild) e exige que seja o MESMO objeto do módulo puro — sem isso, o
 * motor e a guarda poderiam divergir em silêncio.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  findSpecSelfieConflicts,
  hasSelfieLanguage,
  SCENARIO_TYPE_TO_CAMERA_TYPE,
  SELFIE_CAMERA_TYPES,
} from '../vehicleSpecGuard.js'

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

// ── Fixtures: o estado REAL de staging/prod em 2026-08-16 ────────────────────
const SPECS_HOJE = [
  { id: 't1', name: 'Standard Veo3 Selfie', camera_type: 'standard', status: 'active' },
  { id: 't2', name: 'Daughter Selfie', camera_type: 'companion', status: 'active' },
  { id: 't3', name: 'Mini Scene Dialogue', camera_type: 'dialogue', status: 'active' },
  { id: 't4', name: 'Cinematic Walk / Action', camera_type: 'walk', status: 'active' },
]
const SPEC_VEHICLE = { id: 't5', name: 'Vehicle POV', camera_type: 'vehicle', status: 'active' }
// PF-3B — o terceiro formato de selfie: protagonista fala, UM familiar em quadro.
const SPEC_FAMILY = { id: 't6', name: 'Family Moment Selfie', camera_type: 'family', status: 'active' }

const S = (id, type, desc, status = 'active') => ({
  id, scenario_code: id, scenario_name: id, scenario_type: type,
  scenario_description: desc, status,
})

const CAR_SELFIE = S('CAR03', 'vehicle', 'Sitting inside a luxury Mercedes at night, selfie from driver seat.')
const CAR_LIMPO = S('CAR99', 'vehicle', 'Sitting inside a luxury Mercedes at night, dashboard glow on the face.')
const WALK_LIMPO = S('R05', 'movement', 'Walking through an open field, cinematic camera tracking alongside.')
const WALK_SELFIE = S('R06', 'movement', 'Walking through an open field, camera held at selfie angle.')
const COMPANION_SELFIE = S('WKS035', 'situational_character', 'Close personal selfie at the sushi bar with his daughter.')
const SOLO_SELFIE = S('S01', 'solo', 'Seated at home, intimate close selfie.')

// ── (1) hoje: sem spec vehicle ativa, cenário vehicle com selfie NÃO é conflito
const hoje = findSpecSelfieConflicts({
  technicalSpecs: SPECS_HOJE,
  scenarios: [CAR_SELFIE, CAR_LIMPO, WALK_LIMPO, COMPANION_SELFIE, SOLO_SELFIE],
})
assert('(1) estado de hoje → ok=true (nenhum conflito)', hoje.ok === true)
assert('(1) estado de hoje → conflicts vazio', hoje.conflicts.length === 0)
assert('(1) camera types não-selfie com spec ativa = dialogue, walk',
  JSON.stringify(hoje.activeNonSelfieCameras) === JSON.stringify(['dialogue', 'walk']))

// ── (2) INVERTIDO em 2026-08-18 — `vehicle` virou família selfie ─────────────
// Antes: ativar uma spec vehicle acusava os 26 cenários com linguagem de selfie.
// Agora a spec `Vehicle Selfie` ASSUME o selfie (mão ancorada no volante), então
// ativá-la não é conflito nenhum e as 26 descrições seguem válidas. A guarda
// continua inteira para `walk` e `dialogue` — ver bloco (4).
const comVehicle = findSpecSelfieConflicts({
  technicalSpecs: [...SPECS_HOJE, SPEC_VEHICLE],
  scenarios: [CAR_SELFIE, CAR_LIMPO, WALK_LIMPO, COMPANION_SELFIE, SOLO_SELFIE],
})
assert('(2) spec vehicle ativa → ok=true (vehicle é selfie desde 18/08)', comVehicle.ok === true)
assert('(2) cenário vehicle com linguagem de selfie NÃO é mais acusado',
  !comVehicle.conflicts.some(c => c.scenario_code === 'CAR03'))
assert('(2) vehicle sai de activeNonSelfieCameras',
  !comVehicle.activeNonSelfieCameras.includes('vehicle'))
assert('(2) a guarda NÃO afrouxou para walk/dialogue',
  JSON.stringify(comVehicle.activeNonSelfieCameras) === JSON.stringify(['dialogue', 'walk']))

// ── (3) specs de selfie nunca geram conflito (é o estilo delas) ──────────────
assert('(3) situational_character (spec companion = selfie da acompanhante) não é conflito',
  !comVehicle.conflicts.some(c => c.scenario_code === 'WKS035'))
assert('(3) solo (spec standard = selfie) não é conflito',
  !comVehicle.conflicts.some(c => c.scenario_code === 'S01'))
assert('(3) SELFIE_CAMERA_TYPES é standard + companion + family + vehicle',
  JSON.stringify([...SELFIE_CAMERA_TYPES].sort()) === JSON.stringify(['companion', 'family', 'standard', 'vehicle']))

// ── (4) movement: a spec walk JÁ existe, então selfie ali é conflito hoje ────
const comWalkSujo = findSpecSelfieConflicts({
  technicalSpecs: SPECS_HOJE, scenarios: [WALK_SELFIE, WALK_LIMPO],
})
assert('(4) movement com linguagem de selfie → conflito (spec walk é ativa hoje)',
  comWalkSujo.ok === false && comWalkSujo.conflicts[0].scenario_code === 'R06')
assert('(4) movement já corrigido não acusa',
  !comWalkSujo.conflicts.some(c => c.scenario_code === 'R05'))

// ── (5) só conta o que está ativo dos dois lados ─────────────────────────────
assert('(5) spec vehicle INATIVA segue sem disparar a guarda',
  findSpecSelfieConflicts({
    technicalSpecs: [...SPECS_HOJE, { ...SPEC_VEHICLE, status: 'inactive' }],
    scenarios: [CAR_SELFIE],
  }).ok === true)
assert('(5) cenário INATIVO não entra no conflito',
  findSpecSelfieConflicts({
    technicalSpecs: [...SPECS_HOJE, SPEC_VEHICLE],
    scenarios: [{ ...CAR_SELFIE, status: 'inactive' }],
  }).ok === true)

// ── (6) "shot on iPhone" é estética, não enquadramento ───────────────────────
assert('(6) "shot on iPhone" sozinho não conta como linguagem de selfie',
  hasSelfieLanguage('Walking between vine rows at sunrise, shot on iPhone.') === false)
assert('(6) "selfie" conta', hasSelfieLanguage('close selfie from driver seat') === true)
assert('(6) "films himself" conta', hasSelfieLanguage('The architect films himself in the museum') === true)
assert('(6) descrição limpa não conta',
  hasSelfieLanguage('Cinematic camera tracking alongside as he walks') === false)
assert('(6) vazio/nulo não quebra',
  hasSelfieLanguage('') === false && hasSelfieLanguage(undefined) === false)

// ── (7) entradas degeneradas não lançam ──────────────────────────────────────
assert('(7) sem argumento → ok=true', findSpecSelfieConflicts().ok === true)
assert('(7) listas vazias → ok=true', findSpecSelfieConflicts({ technicalSpecs: [], scenarios: [] }).ok === true)
assert('(7) scenario_type desconhecido é ignorado',
  findSpecSelfieConflicts({
    technicalSpecs: [...SPECS_HOJE, SPEC_VEHICLE],
    scenarios: [S('X', 'inexistente', 'close selfie')],
  }).ok === true)

// ── (8) aviso para spec de veículo ainda sem camera_type canonizado ──────────
const aviso = findSpecSelfieConflicts({
  technicalSpecs: [...SPECS_HOJE, { id: 't9', name: 'In-Vehicle POV', camera_type: '', status: 'active' }],
  scenarios: [CAR_SELFIE],
})
assert('(8) spec com nome de veículo e camera_type vazio → warning, não conflito',
  aviso.ok === true && aviso.warnings.length === 1 && /In-Vehicle POV/.test(aviso.warnings[0]))
assert('(8) estado de hoje não gera warning', hoje.warnings.length === 0)

// ── (9) o mapa é o MESMO que o motor usa (promptEngine real, via bundle) ─────
const dir = mkdtempSync(path.join(tmpdir(), 'vsg-'))
const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const bundle = path.join(dir, 'promptEngine.bundle.mjs')
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])
const { SCENARIO_TYPE_TO_CAMERA_TYPE: MAPA_DO_MOTOR, pickCompatibleTechSpec } = await import(bundle)
assert('(9) promptEngine re-exporta o MESMO mapa do módulo puro',
  JSON.stringify(MAPA_DO_MOTOR) === JSON.stringify(SCENARIO_TYPE_TO_CAMERA_TYPE))

// (9b) roteamento por camera_type. Até 18/08 não havia spec vehicle e o motor caía
// na `standard` — era isso que tornava a linguagem de selfie coerente nos 26. Com a
// `Vehicle Selfie` ativa o motor entrega ELA, e segue coerente: a spec é selfie.
assert('(9b) sem spec vehicle → pickCompatibleTechSpec("vehicle") devolve a standard',
  pickCompatibleTechSpec('vehicle', SPECS_HOJE)?.camera_type === 'standard')
assert('(9b) com spec vehicle → o motor entrega a vehicle (e a guarda NÃO acusa)',
  pickCompatibleTechSpec('vehicle', [...SPECS_HOJE, SPEC_VEHICLE])?.camera_type === 'vehicle')

// ── (10) PF-3B: o formato `family` É selfie ─────────────────────────────────
// ESTE É O TESTE QUE PROTEGE OS 33 `FAM-*`. As descrições deles dizem "looks to
// the phone" / "laughs toward the phone"; se `family` ficar de fora de
// SELFIE_CAMERA_TYPES, ativar a spec "Family Moment Selfie" faz a guarda acusar
// os 33 de uma vez — que é exatamente o erro mais provável desta mudança.
const FAM_SELFIE = S('FAM-MUS-01', 'family_moment',
  'In a warm living room at dusk, he guides his young son\'s fingers onto the frets and laughs toward the phone.')
const FAM_LIMPO = S('FAM-RAN-03', 'family_moment',
  'At the corral at sunrise, he lifts his small grandchild onto a gentle pony.')

assert('(10) family_moment mapeia para camera_type=family',
  SCENARIO_TYPE_TO_CAMERA_TYPE['family_moment'] === 'family')
assert('(10) "family" está em SELFIE_CAMERA_TYPES',
  SELFIE_CAMERA_TYPES.includes('family'))

const comFamily = findSpecSelfieConflicts({
  technicalSpecs: [...SPECS_HOJE, SPEC_FAMILY],
  scenarios: [FAM_SELFIE, FAM_LIMPO, CAR_SELFIE, SOLO_SELFIE],
})
assert('(10) spec family ativa + cenário family_moment com linguagem de selfie → NÃO é conflito',
  comFamily.ok === true && comFamily.conflicts.length === 0)
assert('(10) family não entra em activeNonSelfieCameras',
  !comFamily.activeNonSelfieCameras.includes('family'))

// E o motor entrega a spec certa (o mapa e o pick concordam).
assert('(10) com spec family ativa → pickCompatibleTechSpec("family_moment") devolve a family',
  pickCompatibleTechSpec('family_moment', [...SPECS_HOJE, SPEC_FAMILY])?.camera_type === 'family')
// Rede de segurança do plano §2: sem a spec, degrada para standard (não quebra).
assert('(10) sem spec family → cai no fallback standard (degrada, não quebra)',
  pickCompatibleTechSpec('family_moment', SPECS_HOJE)?.camera_type === 'standard')

rmSync(dir, { recursive: true, force: true })
console.log('\nvehicleSpecGuard.test.js:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
