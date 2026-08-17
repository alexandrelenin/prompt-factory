/**
 * PF-3 — Daughter Selfie: pool de falas da filha.
 *
 * Testa o MÓDULO REAL (`src/lib/promptEngine.js`) empacotado por esbuild — mesmo
 * padrão de `generateCaption.test.js` (o módulo não importa em node puro por causa
 * da cadeia Vite `./storage` → `./pb`). Nada de réplica inline da lógica: o que é
 * exercitado aqui é `generateSlotPrompt`/`buildPrompt`/`resolveSpeaker` de verdade.
 *
 * Invariante sob teste (plano §2.4): **sob spec companion, toda fala emitida
 * pertence ao daughterPool.** Nunca, em nenhuma camada, uma fala masculina em 1ª
 * pessoa sai atribuída à filha.
 *
 * Casos (plano §4): (a) companion → daughterPool · (b) companion sem pool → null ·
 * (c) speaker vazio em situational_character → companion · (d) speaker vazio em
 * solo/vehicle/movement → main (sem regressão) · (e) speaker='main' + spec companion
 * → null · (f) pool esgotado sem allowRepeat → null · (g) esgotado com allowRepeat →
 * repetidas DO daughterPool · (h) dedup · (i) archetype esgotado → daughter genérico.
 * (j) é adição desta execução (ver handoff): fala da filha não vaza para o pool geral.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'pe3-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')

execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])

const { generateSlotPrompt, buildPrompt, resolveSpeaker, isCompanionSpec, validatePromptSelection, classifyScenarioPool } = await import(bundle)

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
const technicalSpecs = [SPEC_STD, SPEC_DAU]

const scn = (o) => ({
  scenario_name: 'cena', scenario_description: 'descrição da cena',
  status: 'active', archetype: 'A', ...o,
})
const SIT_COMPANION = scn({ id: 'sc_comp', scenario_type: 'situational_character', speaker: 'companion' })
const SIT_VAZIO     = scn({ id: 'sc_vazio', scenario_type: 'situational_character', speaker: '' })
const SIT_MAIN      = scn({ id: 'sc_main', scenario_type: 'situational_character', speaker: 'main' })
const SOLO_VAZIO    = scn({ id: 'sc_solo', scenario_type: 'solo', speaker: '' })
const VEHICLE_VAZIO = scn({ id: 'sc_veh', scenario_type: 'vehicle', speaker: '' })
const MOVE_VAZIO    = scn({ id: 'sc_mov', scenario_type: 'movement', speaker: '' })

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

// N sorteios (o motor usa Math.random): usado para provar invariantes, não sorte.
const N = 60
const many = (o) => Array.from({ length: N }, () => gen(o))

// ── resolveSpeaker (§2.1) ──────────────────────────────────────────────────
assert('resolveSpeaker: valor explícito vence', resolveSpeaker({ speaker: 'companion', scenario_type: 'solo' }) === 'companion')
assert('resolveSpeaker: main explícito preservado', resolveSpeaker({ speaker: 'main', scenario_type: 'situational_character' }) === 'main')
assert('resolveSpeaker: vazio + situational_character → companion', resolveSpeaker({ speaker: '', scenario_type: 'situational_character' }) === 'companion')
assert('resolveSpeaker: ausente + situational_character → companion', resolveSpeaker({ scenario_type: 'situational_character' }) === 'companion')
assert('resolveSpeaker: vazio + solo → main', resolveSpeaker({ speaker: '', scenario_type: 'solo' }) === 'main')
assert('resolveSpeaker: vazio + vehicle → main', resolveSpeaker({ speaker: '  ', scenario_type: 'vehicle' }) === 'main')
assert('resolveSpeaker: vazio + movement → main', resolveSpeaker({ scenario_type: 'movement' }) === 'main')
assert('resolveSpeaker: null-safe', resolveSpeaker(null) === 'main' && resolveSpeaker(undefined) === 'main')

// buildPrompt: speaker vazio em situational_character + spec companion já marca dono da fala.
const bp = buildPrompt({
  persona, scenario: SIT_VAZIO, speech: DAUGHTERS[0], outfit: outfits[0], technicalSpec: SPEC_DAU,
})
assert('buildPrompt: speaker vazio + spec companion → **fala (companion):**', bp.prompt.includes('**fala (companion):**'))
assert('buildPrompt: speaker vazio + spec companion → bloco companion presente', bp.prompt.includes('**companion:**'))
const bpSolo = buildPrompt({
  persona, scenario: SOLO_VAZIO, speech: MALES[0], outfit: outfits[0], technicalSpec: SPEC_STD,
})
assert('buildPrompt: solo com speaker vazio → **fala:** sem dono companion',
  bpSolo.prompt.includes('**fala:**') && !bpSolo.prompt.includes('(companion)'))

// ── (a) cena companion → daughterPool mesmo com pool masculino cheio ───────
const resA = many({ scenarios: [SIT_COMPANION], speeches: [...MALES, ...DAUGHTERS] })
assert('(a) companion: sempre gera (nenhum null)', resA.every(r => r !== null))
assert('(a) companion: spec sorteada é a Daughter Selfie', resA.every(r => r.techSpec.id === 't_dau'))
assert('(a) companion: toda fala vem do daughterPool', resA.every(r => r.speech.speech_role === 'daughter'))
assert('(a) companion: nenhuma fala masculina emitida', resA.every(r => !r.prompt.includes('mi amor')))
assert('(a) companion: prompt marca o dono da fala', resA.every(r => r.prompt.includes('**fala (companion):**')))

// ── (b) companion SEM pool de filha → null (fail-closed) ───────────────────
const resB = many({ scenarios: [SIT_COMPANION], speeches: MALES })
assert('(b) companion sem daughterPool → null (500 falas masculinas não entram)', resB.every(r => r === null))

// ── (c) speaker vazio em situational_character → daughterPool ──────────────
const resC = many({ scenarios: [SIT_VAZIO], speeches: [...MALES, ...DAUGHTERS] })
assert('(c) speaker vazio + situational_character → fala da filha', resC.every(r => r && r.speech.speech_role === 'daughter'))
assert('(c) speaker vazio + situational_character → **fala (companion):**', resC.every(r => r.prompt.includes('**fala (companion):**')))

// ── (d) speaker vazio em solo/vehicle/movement → pool normal (sem regressão) ─
for (const [label, s] of [['solo', SOLO_VAZIO], ['vehicle', VEHICLE_VAZIO], ['movement', MOVE_VAZIO]]) {
  const res = many({ scenarios: [s], speeches: [...MALES, ...DAUGHTERS] })
  assert(`(d) ${label} com speaker vazio → gera normalmente`, res.every(r => r !== null))
  assert(`(d) ${label} com speaker vazio → fala do pool masculino`, res.every(r => r.speech.speech_role !== 'daughter'))
  assert(`(d) ${label} com speaker vazio → **fala:** sem dono companion`, res.every(r => !r.prompt.includes('(companion)')))
}

// ── (e) speaker='main' explícito + spec companion → fail-closed null ───────
const warns = []
const realWarn = console.warn
console.warn = (...a) => warns.push(a.join(' '))
const resE = many({ scenarios: [SIT_MAIN], speeches: [...MALES, ...DAUGHTERS] })
console.warn = realWarn
assert('(e) speaker=main + spec companion → null (conflito de dados)', resE.every(r => r === null))
assert('(e) conflito é avisado com o id do cenário', warns.some(w => w.includes('sc_main')))

// ── (f) daughterPool esgotado + allowRepeat=false → null ───────────────────
const usadas = () => new Set(DAUGHTERS.map(d => d.id))
const resF = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: usadas(), allowRepeat: false,
}))
assert('(f) daughterPool esgotado sem allowRepeat → null (nunca fala masculina)', resF.every(r => r === null))

// ── (g) esgotado + allowRepeat=true → repetidas DO daughterPool ────────────
const DAU_USADAS = [daughter('d1', { use_count: 5 }), daughter('d2', { use_count: 1 }), daughter('d3', { use_count: 9 })]
const resG = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [...MALES, ...DAU_USADAS],
  usedSpeechIds: new Set(DAU_USADAS.map(d => d.id)), allowRepeat: true,
}))
assert('(g) allowRepeat: gera (não null)', resG.every(r => r !== null))
assert('(g) allowRepeat: repetidas vêm do daughterPool', resG.every(r => r.speech.speech_role === 'daughter'))
assert('(g) allowRepeat: menos usada primeiro (use_count crescente)', resG.every(r => r.speech.id === 'd2'))

// ── (h) dedup: fala da filha já usada não volta sem allowRepeat ────────────
const resH = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: new Set(['d1', 'd2']),
}))
assert('(h) dedup: só a fala da filha não usada é sorteada', resH.every(r => r && r.speech.id === 'd3'))

// ── (i) daughter com archetype esgotado → daughter genérico (top-up) ───────
const DAU_ESP = daughter('dA', { archetype: 'A' })
const DAU_GEN = daughter('dG', { archetype: '' })
const resI1 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [...MALES, DAU_ESP, DAU_GEN], usedSpeechIds: new Set(),
}))
assert('(i) específica-primeiro: com archetype fresco, a genérica não entra', resI1.every(r => r && r.speech.id === 'dA'))
const resI2 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [...MALES, DAU_ESP, DAU_GEN], usedSpeechIds: new Set(['dA']),
}))
assert('(i) archetype esgotado → cai na daughter genérica', resI2.every(r => r && r.speech.id === 'dG'))

// ── (j) [adição desta execução] fala da filha NÃO vaza para o pool geral ───
// Sem isto, uma fala 'Mi papá…' pode sair como fala do protagonista numa cena solo —
// o mesmo defeito da PF-3, espelhado. Ver handoff (desvios).
const resJ = many({ scenarios: [SOLO_VAZIO], speeches: [...MALES, ...DAUGHTERS] })
assert('(j) cena solo nunca emite fala com speech_role=daughter',
  resJ.every(r => r && r.speech.speech_role !== 'daughter'))
const resJ2 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SOLO_VAZIO], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: new Set(MALES.map(m => m.id)), allowRepeat: true,
}))
assert('(j) camada de repetidas do pool geral também não devolve fala da filha',
  resJ2.every(r => r && r.speech.speech_role !== 'daughter'))

// ── contrato: shape do retorno inalterado ──────────────────────────────────
const shape = gen({ scenarios: [SIT_COMPANION], speeches: [...MALES, ...DAUGHTERS] })
assert('contrato: retorno mantém { speech, scenario, outfit, techSpec, prompt, caption }',
  ['speech', 'scenario', 'outfit', 'techSpec', 'prompt', 'caption'].every(k => k in shape))

// ── (k) [achado P2 do Codex, 16/08] caminho MANUAL: fala da filha × spec ───
// O gerador manual lista falas só por language — depois do import, uma fala da
// filha pode ser casada à mão com uma spec não-companion. buildPrompt a emitiria
// como `**fala:**` do protagonista. validatePromptSelection recusa antes disso.
const sel = { persona, scenario: SIT_COMPANION, outfit: outfits[0] }
const erroDaughter = e => e.some(m => /speech_role=daughter/.test(m))

assert('(k) fala da filha + spec NÃO-companion → recusado',
  erroDaughter(validatePromptSelection({ ...sel, speech: DAUGHTERS[0], technicalSpec: SPEC_STD })))
assert('(k) fala da filha + spec companion → aceito',
  !erroDaughter(validatePromptSelection({ ...sel, speech: DAUGHTERS[0], technicalSpec: SPEC_DAU })))
assert('(k) fala comum + spec padrão → aceito (sem regressão)',
  validatePromptSelection({ ...sel, speech: MALES[0], technicalSpec: SPEC_STD }).length === 0)
// A direção inversa segue DELIBERADAMENTE liberada (plano §2.4: corrigida por dado).
assert('(k) fala comum + spec companion → NÃO bloqueado (decisão do plano §2.4)',
  validatePromptSelection({ ...sel, speech: MALES[0], technicalSpec: SPEC_DAU }).length === 0)
// Campos obrigatórios continuam sendo checados antes de tudo.
assert('(k) seleção vazia continua acusando os obrigatórios',
  validatePromptSelection({}).length === 5)

// ── (l) isCompanionSpec: regra única, usada por buildPrompt e generateSlotPrompt ──
// Existia duplicada e divergente: buildPrompt normalizava com toLowerCase, o
// gerador comparava a string crua. 'Companion' decidia diferente em cada caminho.
assert('(l) camera_type canônico', isCompanionSpec(SPEC_DAU) && !isCompanionSpec(SPEC_STD))
assert('(l) camera_type com caixa diferente conta como companion',
  isCompanionSpec({ camera_type: 'Companion', name: 'x' }))
assert('(l) fallback por nome só quando camera_type é vazio',
  isCompanionSpec({ camera_type: '', name: 'Daughter Selfie' })
  && !isCompanionSpec({ camera_type: 'standard', name: 'Daughter Selfie' }))
assert('(l) null-safe', !isCompanionSpec(undefined) && !isCompanionSpec({}))

// E o caminho automático concorda com o helper: spec companion por NOME (camera_type
// vazio) também exige o daughterPool — antes o gerador dizia não, buildPrompt dizia sim.
const SPEC_DAU_SEM_TIPO = { id: 't_dau2', name: 'Daughter Selfie', camera_type: '', status: 'active', technical_text: 'dau' }
const resL = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, technicalSpecs: [SPEC_DAU_SEM_TIPO], scenarios: [SIT_COMPANION],
  speeches: [...MALES, ...DAUGHTERS], usedSpeechIds: new Set(),
}))
assert('(l) spec companion só por nome também cai no daughterPool',
  resL.every(r => r && r.speech.speech_role === 'daughter'))

// ── (n) [2ª rodada do Codex] P1: fala da filha exige spec companion E cenário ──
// Spec companion + cenário solo faz buildPrompt cair no `**fala:**` simples: a fala
// da filha sairia na boca do protagonista mesmo com a spec certa.
assert('(n) fala da filha + spec companion + cenário SOLO → recusado',
  erroDaughter(validatePromptSelection({
    persona, outfit: outfits[0], speech: DAUGHTERS[0],
    scenario: SOLO_VAZIO, technicalSpec: SPEC_DAU })))
assert('(n) fala da filha + spec companion + cenário companion → aceito',
  !erroDaughter(validatePromptSelection({
    persona, outfit: outfits[0], speech: DAUGHTERS[0],
    scenario: SIT_COMPANION, technicalSpec: SPEC_DAU })))

// ── (o) [2ª rodada do Codex] P2: não gastar o sorteio em cenário sem pool ──
// A janela real: deploy feito, import das 20 falas ainda não — daughterPool vazio.
// Sem o filtro, sortear o cenário companion devolve null e o slot é perdido.
const resO = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION, SOLO_VAZIO], speeches: [...MALES], usedSpeechIds: new Set(),
}))
assert('(o) daughterPool vazio: sempre gera pelo cenário solo, nunca null',
  resO.every(r => r !== null))
assert('(o) e o que sai é sempre fala comum, jamais da filha',
  resO.every(r => r.speech.speech_role !== 'daughter'))
// Espelho: só pool da filha disponível → escolhe o cenário companion.
const resO2 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION, SOLO_VAZIO], speeches: [...DAUGHTERS], usedSpeechIds: new Set(),
}))
assert('(o) só daughterPool: sempre gera pelo cenário companion, nunca null',
  resO2.every(r => r !== null && r.speech.speech_role === 'daughter'))
// Sem candidato viável, o fail-closed continua valendo (não inventa fala).
const resO3 = generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [...MALES], usedSpeechIds: new Set(),
})
assert('(o) nenhum candidato viável → null (fail-closed preservado)', resO3 === null)

// ── (p) [3ª rodada do Codex] viabilidade tem que ser por DEDUP, não por length ──
// O caso que uma checagem por pool.length erraria: os dois pools TÊM falas, mas as
// do pool geral já foram todas usadas. O cenário solo é inviável na prática; sem
// olhar o dedup, ele seria sorteado e derrubaria o slot em ~metade das vezes.
const resP = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION, SOLO_VAZIO], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: new Set(MALES.map(m => m.id)),
}))
assert('(p) pool geral esgotado por dedup: gera pelo companion, nunca null',
  resP.every(r => r !== null && r.speech.speech_role === 'daughter'))
// Espelho: pool da filha esgotado por dedup → vai pelo solo.
const resP2 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION, SOLO_VAZIO], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: new Set(DAUGHTERS.map(d => d.id)),
}))
assert('(p) daughterPool esgotado por dedup: gera pelo solo, nunca null',
  resP2.every(r => r !== null && r.speech.speech_role !== 'daughter'))

// ── (q) [4ª rodada do Codex] cenário em CONFLITO não gasta o sorteio ──────
// speaker='main' sob spec companion nunca gera (fail-closed). Mantê-lo no sorteio
// derrubava slots à toa — e o preflight do Bulk contava capacidade por ele.
const CONFLITO = scn({ id: 'sx', scenario_type: 'situational_character', speaker: 'main' })
// PF-3C (§3.4): o rótulo do pool companion passou a carregar o PAPEL —
// 'daughter' virou 'companion:daughter'. 'conflict'/'general' não mudaram.
assert('(q) classifyScenarioPool rotula o conflito',
  classifyScenarioPool(CONFLITO, technicalSpecs) === 'conflict'
  && classifyScenarioPool(SIT_COMPANION, technicalSpecs) === 'companion:daughter'
  && classifyScenarioPool(SOLO_VAZIO, technicalSpecs) === 'general')
const resQ = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [CONFLITO, SOLO_VAZIO], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: new Set(),
}))
assert('(q) havendo cenário viável, o conflito nunca é sorteado (zero slot dropado)',
  resQ.every(r => r !== null && r.scenario.id === SOLO_VAZIO.id))
// Sozinho, o conflito continua chegando no guard: null + warn (o dado errado aparece).
const resQ2 = generateSlotPrompt({
  ...base, scenarios: [CONFLITO], speeches: [...MALES, ...DAUGHTERS], usedSpeechIds: new Set(),
})
assert('(q) conflito sozinho → null (guard preservado)', resQ2 === null)

// ── (r) [5ª rodada do Codex] viabilidade DENTRO do ladder de bucket ────────
// Bucket exato só com cena companion sem fala de filha: antes a seleção ficava
// presa nele e devolvia null, mesmo havendo cena adjacente gerável.
const cenaBucket = (id, tod, extra) => scn({ id, time_of_day: tod, ...extra })
const COMP_MANHA = cenaBucket('bc', 'morning', { scenario_type: 'situational_character', speaker: 'companion' })
const SOLO_TARDE = cenaBucket('bs', 'afternoon', { scenario_type: 'solo', speaker: '' })
const resR = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [COMP_MANHA, SOLO_TARDE], speeches: [...MALES],
  usedSpeechIds: new Set(), slotBucket: 'manhã',
}))
assert('(r) bucket exato inviável → cai no adjacente viável em vez de null',
  resR.every(r => r !== null && r.scenario.id === 'bs'))
// Com fala de filha disponível, o bucket exato volta a vencer (coerência preservada).
const resR2 = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [COMP_MANHA, SOLO_TARDE], speeches: [...MALES, ...DAUGHTERS],
  usedSpeechIds: new Set(), slotBucket: 'manhã',
}))
assert('(r) bucket exato viável continua tendo preferência sobre o adjacente',
  resR2.every(r => r !== null && r.scenario.id === 'bc'))

// ── (s) [6ª rodada do Codex] repetidas da filha respeitam o archetype ──────
// O pool geral repete sobre match ∪ fallback (já filtrado por archetype). O caminho
// da filha passava o daughterPool cru: deixava voltar, na camada de repetidas, a
// fala de OUTRA persona que as duas ladders acima tinham acabado de excluir.
// use_count menor faz a fala do archetype errado ordenar PRIMEIRO em repeatOrder —
// sem isso o empate mantinha a ordem do array e o teste passaria mesmo com o bug.
const DAU_OUTRA = daughter('dX', { archetype: 'B', use_count: 1 })
const DAU_MINHA = daughter('d1', { archetype: 'A', use_count: 9 })
const resS = generateSlotPrompt({
  ...base, scenarios: [SIT_COMPANION], speeches: [DAU_MINHA, DAU_OUTRA],
  usedSpeechIds: new Set(['d1', 'dX']), allowRepeat: true,
})
assert('(s) repetidas da filha não trazem fala de outro archetype',
  resS !== null && resS.speech.id === 'd1')

// ── (m) [2ª rodada do Codex, 16/08] fila de IMAGEM não pega fala da filha ──
// A imagem de citação é do protagonista sozinho — imageEngine nem tem camera_type.
// Sem o filtro, o import faria "Mi papá…" virar overlay na foto do próprio pai.
// Testado contra o imageEngine REAL (o imageEngine.test.js usa um espelho da
// lógica, então uma asserção lá não provaria nada sobre este filtro).
const imgBundle = path.join(dir, 'imageEngine.bundle.mjs')
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/imageEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${imgBundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])
const { generateImageSlotPrompt } = await import(imgBundle)

const imgArgs = {
  persona, page, kind: 'quote',
  scenarios: [{ id: 'is1', scenario_description: 'praia', status: 'active', archetype: 'A' }],
  outfits: [{ id: 'io1', outfit_description: 'linen', status: 'active', archetype: 'A', dress_code: 'casual' }],
  gestures: [{ id: 'g1', gesture_description: 'sorri', status: 'active' }],
  imageSpecs: [{ id: 'isp1', name: 'std', status: 'active', technical_text: 'img' }],
  intensities: [2],
}
// Pool onde a ÚNICA fala de archetype 'A' é da filha: sem o filtro ela seria sorteada.
const resM = Array.from({ length: N }, () => generateImageSlotPrompt({
  ...imgArgs, speeches: [...DAUGHTERS, ...MALES],
}))
assert('(m) imagem de citação nunca sorteia fala com speech_role=daughter',
  resM.every(r => r === null || !r.speech || r.speech.speech_role !== 'daughter'))
assert('(m) sem regressão: a fila de imagem continua sorteando fala comum',
  resM.some(r => r && r.speech))
// Só falas da filha disponíveis → nenhuma citação (fail-closed), nunca uma delas.
const resM2 = Array.from({ length: N }, () => generateImageSlotPrompt({
  ...imgArgs, speeches: [...DAUGHTERS],
}))
assert('(m) só com falas da filha, a citação fica sem fala em vez de usar uma',
  resM2.every(r => r === null || !r.speech))

rmSync(dir, { recursive: true, force: true })
console.log('\nResult:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
