/**
 * PF-3B — formato "Family Moment": o protagonista fala em selfie com UM familiar
 * em quadro (mudo, sem endereçar a câmera).
 *
 * Testa o MÓDULO REAL (`src/lib/promptEngine.js`) empacotado por esbuild — mesmo
 * padrão de `promptEngine.daughterPool.test.js` (o módulo não importa em node puro
 * por causa da cadeia Vite `./storage` → `./pb`). Nada de réplica inline: o que é
 * exercitado aqui é `generateSlotPrompt`/`buildPrompt`/`resolveSpeaker` de verdade.
 *
 * Invariante sob teste (plano §7): sob a spec `family`, quem fala é o
 * PROTAGONISTA — a fala vem do pool GERAL, nunca do daughterPool, e o prompt sai
 * sem marcação de acompanhante. É o oposto da Daughter Selfie, e é por isso que os
 * 33 `FAM-*` não cabiam lá.
 *
 * Casos: (a) gera com fala do pool geral · (b) resolveSpeaker → 'main' ·
 * (c) classifyScenarioPool → 'general' · (d) blocos do prompt · (e) fallback sem a
 * spec (degrada para standard e AINDA gera) · (f) isNonSolo → true (a cota) ·
 * (g) sem regressão na Daughter Selfie.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'pe3b-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')

execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])

const {
  generateSlotPrompt, buildPrompt, resolveSpeaker, classifyScenarioPool,
  isNonSolo, NON_SOLO_SCENARIO_TYPES, pickCompatibleTechSpec,
} = await import(bundle)

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

// ── Fixtures ───────────────────────────────────────────────────────────────
const persona = {
  id: 'p1', persona_code: 'P01', persona_name: 'Sol', archetype: 'A',
  appearance: 'Latin man, 55.', negative_rules: 'no other people visible',
}
const page = { id: 'pg1', language: 'Spanish', persona_id: 'p1' }
const outfits = [{ id: 'o1', outfit_description: 'linen shirt', status: 'active', archetype: 'A' }]

const SPEC_STD = { id: 't_std', name: 'Standard Veo3 Selfie', camera_type: 'standard', status: 'active', technical_text: 'std' }
const SPEC_DAU = { id: 't_dau', name: 'Daughter Selfie', camera_type: 'companion', status: 'active', technical_text: 'dau' }
const SPEC_FAM = { id: 't_fam', name: 'Family Moment Selfie', camera_type: 'family', status: 'active', technical_text: 'fam' }
const technicalSpecs = [SPEC_STD, SPEC_DAU, SPEC_FAM]
// Mundo sem a spec nova (o de hoje, e o de um rollout invertido) — §2 do plano.
const SEM_FAMILY = [SPEC_STD, SPEC_DAU]

const scn = (o) => ({
  scenario_name: 'cena', scenario_description: 'descrição da cena',
  status: 'active', archetype: 'A', ...o,
})
// Os 33 FAM-*: speaker vazio (ou 'main'), o protagonista fala, um familiar em quadro.
const FAM_VAZIO = scn({ id: 'sc_fam', scenario_type: 'family_moment', speaker: '' })
const FAM_MAIN  = scn({ id: 'sc_fam_m', scenario_type: 'family_moment', speaker: 'main' })
const SIT_COMPANION = scn({ id: 'sc_comp', scenario_type: 'situational_character', speaker: 'companion' })

const male = (id, extra = {}) => ({
  id, speech_code: id, speech_text: `Te espero, mi amor (${id}).`, language: 'Spanish',
  status: 'active', archetype: 'A', intensity_level: 2, emotion_category: 'conexão emocional',
  use_count: 0, last_used_at: '', ...extra,
})
const daughter = (id, extra = {}) => male(id, { speech_role: 'daughter', speech_text: `Mi papá es mi ejemplo (${id}).`, ...extra })

const MALES = [male('m1'), male('m2'), male('m3'), male('m4'), male('m5')]
const DAUGHTERS = [daughter('d1'), daughter('d2'), daughter('d3')]

const base = {
  persona, page, outfits, technicalSpecs,
  intensities: [2], usedScenarioCount: {}, emotionCategories: [],
}
const gen = (o) => generateSlotPrompt({ ...base, usedSpeechIds: new Set(), ...o })
const N = 60
const many = (o) => Array.from({ length: N }, () => gen(o))

// ── (b) resolveSpeaker: family_moment cai em 'main' (o protagonista fala) ───
// Não há mudança de código aqui — é a asserção que TRAVA o default. Se alguém
// acrescentar family_moment ao ramo companion de resolveSpeaker, o pai emudece
// nas 33 cenas cujo texto diz que ele fala.
assert('(b) resolveSpeaker: family_moment sem speaker → main',
  resolveSpeaker({ scenario_type: 'family_moment' }) === 'main')
assert('(b) resolveSpeaker: family_moment com speaker vazio → main',
  resolveSpeaker({ scenario_type: 'family_moment', speaker: '' }) === 'main')
assert('(b) sem regressão: situational_character sem speaker → companion',
  resolveSpeaker({ scenario_type: 'situational_character' }) === 'companion')

// ── (f) isNonSolo: a COTA do formato (plano §3.2) ──────────────────────────
// BulkGenerator força entre TARGET_NON_SOLO_MIN e MAX cenários não-solo por run.
// Sem family_moment aqui, o formato fica no ~1% histórico e não haverá dado
// novo para julgá-lo — é a condição de valor da entrega.
assert('(f) isNonSolo(family_moment) === true',
  isNonSolo({ scenario_type: 'family_moment' }) === true)
assert('(f) NON_SOLO_SCENARIO_TYPES inclui family_moment',
  NON_SOLO_SCENARIO_TYPES.includes('family_moment'))
assert('(f) sem regressão: solo continua fora e os outros três continuam dentro',
  isNonSolo({ scenario_type: 'solo' }) === false
  && ['situational_character', 'vehicle', 'movement'].every(t => NON_SOLO_SCENARIO_TYPES.includes(t)))

// ── (c) classifyScenarioPool: pool GERAL (voz do protagonista) ─────────────
assert('(c) classifyScenarioPool(family_moment) === general',
  classifyScenarioPool(FAM_VAZIO, technicalSpecs) === 'general')
assert('(c) family_moment com speaker=main explícito também é general (nunca conflict)',
  classifyScenarioPool(FAM_MAIN, technicalSpecs) === 'general')
assert('(c) sem a spec family, o fallback standard mantém o pool geral',
  classifyScenarioPool(FAM_VAZIO, SEM_FAMILY) === 'general')

// ── o motor entrega a spec certa ───────────────────────────────────────────
assert('(pick) family_moment → spec family quando ela existe',
  pickCompatibleTechSpec('family_moment', technicalSpecs)?.id === 't_fam')

// ── (d) buildPrompt: blocos do formato ─────────────────────────────────────
const bpFam = buildPrompt({
  persona, scenario: FAM_VAZIO, speech: MALES[0], outfit: outfits[0], technicalSpec: SPEC_FAM,
})
assert('(d) tipo declara cena de família com o familiar mudo',
  /\*\*tipo:\*\* cena de família \(um familiar em quadro, mudo; o protagonista fala em selfie\)/.test(bpFam.prompt))
assert('(d) camera_style é o selfie de família',
  bpFam.prompt.includes('**camera_style:** family selfie — protagonist and one family member in frame'))
assert('(d) a fala sai SEM marcação de acompanhante (é o protagonista que fala)',
  bpFam.prompt.includes('**fala:**') && !bpFam.prompt.includes('**fala (companion):**'))
assert('(d) o bloco **companion:** NÃO é emitido',
  !bpFam.prompt.includes('**companion:**'))
// E não vaza para os outros formatos: a spec standard continua "solo".
const bpStd = buildPrompt({
  persona, scenario: scn({ id: 's', scenario_type: 'solo' }), speech: MALES[0],
  outfit: outfits[0], technicalSpec: SPEC_STD,
})
assert('(d) sem regressão: spec standard continua tipo=solo / camera_style=selfie',
  bpStd.prompt.includes('**tipo:** solo') && bpStd.prompt.includes('**camera_style:** selfie'))
// Mesmo com speaker='main' explícito o resultado é idêntico (nada de companion).
const bpFamMain = buildPrompt({
  persona, scenario: FAM_MAIN, speech: MALES[0], outfit: outfits[0], technicalSpec: SPEC_FAM,
})
assert('(d) speaker=main explícito → mesmo prompt, sem bloco companion',
  bpFamMain.prompt.includes('**fala:**') && !bpFamMain.prompt.includes('(companion)'))

// ── (a) geração: sempre gera, sempre com fala do pool GERAL ────────────────
const resA = many({ scenarios: [FAM_VAZIO], speeches: [...MALES, ...DAUGHTERS] })
assert('(a) family_moment: sempre gera (nenhum null)', resA.every(r => r !== null))
assert('(a) family_moment: a spec sorteada é a Family Moment Selfie',
  resA.every(r => r.techSpec.id === 't_fam'))
assert('(a) family_moment: NENHUMA fala do daughterPool é emitida',
  resA.every(r => r.speech.speech_role !== 'daughter'))
assert('(a) family_moment: nenhum prompt traz "Mi papá" (voz da filha)',
  resA.every(r => !r.prompt.includes('Mi papá')))
assert('(a) family_moment: todo prompt marca a fala como do protagonista',
  resA.every(r => r.prompt.includes('**fala:**') && !r.prompt.includes('(companion)')))

// ── (e) fallback: sem a spec family ativa, degrada para standard e AINDA gera ─
// É a rede de segurança do plano §2 (e o rollout invertido: cenários patchados
// antes de a spec existir). O modo de falha tem que ser degradar, não quebrar.
const resE = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, technicalSpecs: SEM_FAMILY, scenarios: [FAM_VAZIO],
  speeches: [...MALES, ...DAUGHTERS], usedSpeechIds: new Set(),
}))
assert('(e) sem spec family: continua gerando (nenhum null)', resE.every(r => r !== null))
assert('(e) sem spec family: cai na standard', resE.every(r => r.techSpec.id === 't_std'))
assert('(e) sem spec family: a fala continua vindo do pool geral',
  resE.every(r => r.speech.speech_role !== 'daughter'))
// Espelho perigoso: a spec family INATIVA não pode ser escolhida.
const resE2 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, technicalSpecs: [SPEC_STD, SPEC_DAU, { ...SPEC_FAM, status: 'inactive' }],
  scenarios: [FAM_VAZIO], speeches: [...MALES], usedSpeechIds: new Set(),
}))
assert('(e) spec family inativa → fallback standard, sem null',
  resE2.every(r => r !== null && r.techSpec.id === 't_std'))

// ── (g) sem regressão: a Daughter Selfie continua exigindo o daughterPool ──
const resG = many({ scenarios: [SIT_COMPANION], speeches: [...MALES, ...DAUGHTERS] })
assert('(g) situational_character + speaker=companion → fala da filha',
  resG.every(r => r !== null && r.speech.speech_role === 'daughter'))
assert('(g) …e o prompt marca o acompanhante como dono da fala',
  resG.every(r => r.prompt.includes('**fala (companion):**')))
const resG2 = many({ scenarios: [SIT_COMPANION], speeches: MALES })
assert('(g) fail-closed preservado: companion sem daughterPool → null',
  resG2.every(r => r === null))

// ── convivência: os dois formatos no mesmo sorteio não se contaminam ───────
const resMix = many({ scenarios: [FAM_VAZIO, SIT_COMPANION], speeches: [...MALES, ...DAUGHTERS] })
assert('(mix) cena de família nunca recebe fala da filha, cena da filha nunca recebe fala do pai',
  resMix.every(r => r !== null
    && (r.scenario.id === 'sc_fam'
      ? r.speech.speech_role !== 'daughter'
      : r.speech.speech_role === 'daughter')))
assert('(mix) os dois cenários são efetivamente sorteados (o family não é excluído)',
  resMix.some(r => r.scenario.id === 'sc_fam') && resMix.some(r => r.scenario.id === 'sc_comp'))

rmSync(dir, { recursive: true, force: true })
console.log('\npromptEngine.familyMoment.test.js:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
