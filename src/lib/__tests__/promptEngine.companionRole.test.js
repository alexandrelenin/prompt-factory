/**
 * PF-3C — Voz do acompanhante: o pool de fala e a spec seguem o PAPEL do acompanhante.
 *
 * Testa o MÓDULO REAL (`src/lib/promptEngine.js` e `src/lib/imageEngine.js`)
 * empacotado por esbuild — mesmo padrão de `promptEngine.daughterPool.test.js`
 * (o módulo não importa em node puro por causa da cadeia Vite `./storage` → `./pb`).
 *
 * Invariante sob teste (plano §2, generalização da PF-3): **sob spec companion, toda
 * fala emitida pertence ao pool do PAPEL do acompanhante daquela cena.** Nunca uma
 * fala de filha na boca da mãe, nunca uma fala de mãe na boca da filha, nunca uma
 * fala de acompanhante na boca do protagonista.
 *
 * O defeito que este arquivo existe para impedir (§3.2 do plano): se
 * `isCompanionSpeech` continuar testando `=== 'daughter'`, as 15 falas de mãe vazam
 * para o pool geral e o protagonista passa a dizer "Mi hijo es mi orgullo" numa cena
 * solo. Foi a MESMA causa raiz de 5 dos 7 achados do Codex na PF-3.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'pe3c-'))

function bundleOf(src, out) {
  const file = path.join(dir, out)
  execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
    path.join(root, src),
    '--bundle', '--format=esm', '--platform=node', `--outfile=${file}`,
    `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
  ])
  return file
}

const {
  generateSlotPrompt, resolveCompanionRole, isCompanionSpeech, isDaughterSpeech,
  pickCompatibleTechSpec, classifyScenarioPool, poolsInPlay, capacityPool, validatePromptSelection, companionRoleOfSpec,
} = await import(bundleOf('src/lib/promptEngine.js', 'promptEngine.bundle.mjs'))
const { generateImageSlotPrompt } = await import(bundleOf('src/lib/imageEngine.js', 'imageEngine.bundle.mjs'))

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
const SPEC_DAU = { id: 't_dau', name: 'Daughter Selfie', camera_type: 'companion', companion_role: 'daughter', status: 'active', technical_text: 'dau' }
const SPEC_MOM = { id: 't_mom', name: 'Mother Selfie', camera_type: 'companion', companion_role: 'mother', status: 'active', technical_text: 'mom' }
// Spec companion LEGADA: `companion_role` vazio = daughter por default (§2 do plano).
const SPEC_DAU_LEGADA = { id: 't_leg', name: 'Daughter Selfie', camera_type: 'companion', status: 'active', technical_text: 'leg' }
const technicalSpecs = [SPEC_STD, SPEC_DAU, SPEC_MOM]

const scn = (o) => ({
  scenario_name: 'cena', scenario_description: 'descrição da cena',
  status: 'active', archetype: 'A', ...o,
})
const CENA_FILHA = scn({ id: 'sc_dau', scenario_type: 'situational_character', speaker: 'companion', companion_role: 'daughter' })
const CENA_MAE = scn({ id: 'sc_mom', scenario_type: 'situational_character', speaker: 'companion', companion_role: 'mother' })
const CENA_SEM_PAPEL = scn({ id: 'sc_vazio', scenario_type: 'situational_character', speaker: 'companion', companion_role: '' })
const SOLO = scn({ id: 'sc_solo', scenario_type: 'solo', speaker: '' })

const male = (id, extra = {}) => ({
  id, speech_code: id, speech_text: `Te espero, mi amor (${id}).`, language: 'Spanish',
  status: 'active', archetype: 'A', intensity_level: 2, emotion_category: 'conexão emocional',
  use_count: 0, last_used_at: '', ...extra,
})
const daughter = (id, extra = {}) => male(id, { speech_role: 'daughter', speech_text: `Mi papá es mi ejemplo (${id}).`, ...extra })
const mother = (id, extra = {}) => male(id, { speech_role: 'mother', speech_text: `Mi hijo es mi orgullo (${id}).`, ...extra })

const MALES = [male('m1'), male('m2'), male('m3')]
const DAUGHTERS = [daughter('d1'), daughter('d2'), daughter('d3')]
const MOTHERS = [mother('o1'), mother('o2'), mother('o3')]

const base = {
  persona, page, outfits, technicalSpecs,
  intensities: [2], usedScenarioCount: {}, emotionCategories: [],
}
const gen = (o) => generateSlotPrompt({ ...base, usedSpeechIds: new Set(), ...o })
const N = 60
const many = (o) => Array.from({ length: N }, () => gen(o))

// ═══════════════════════════════════════════════════════════════════════════
// (A) O predicado generalizado — a causa raiz dos 5 achados do Codex na PF-3
// ═══════════════════════════════════════════════════════════════════════════

assert('(A1) isCompanionSpeech: fala de filha conta', isCompanionSpeech(DAUGHTERS[0]) === true)
assert('(A1) isCompanionSpeech: fala de MÃE conta (o vazamento que o plano avisa)', isCompanionSpeech(MOTHERS[0]) === true)
assert('(A1) isCompanionSpeech: fala do protagonista NÃO conta', isCompanionSpeech(MALES[0]) === false)
assert('(A1) isCompanionSpeech: papel futuro qualquer conta (não é lista fechada)',
  isCompanionSpeech({ speech_role: 'son' }) === true)
assert('(A1) isCompanionSpeech: null-safe', !isCompanionSpeech(null) && !isCompanionSpeech(undefined) && !isCompanionSpeech({}))
assert('(A1) isDaughterSpeech continua exportado (alias, para não quebrar import)',
  typeof isDaughterSpeech === 'function' && isDaughterSpeech(MOTHERS[0]) === true)

assert('(A2) resolveCompanionRole: vazio → daughter (default retrocompatível)',
  resolveCompanionRole({ companion_role: '' }) === 'daughter')
assert('(A2) resolveCompanionRole: ausente → daughter', resolveCompanionRole({}) === 'daughter')
assert('(A2) resolveCompanionRole: mother explícito vence', resolveCompanionRole({ companion_role: 'mother' }) === 'mother')
assert('(A2) resolveCompanionRole: trim', resolveCompanionRole({ companion_role: '  mother  ' }) === 'mother')
assert('(A2) resolveCompanionRole: null-safe',
  resolveCompanionRole(null) === 'daughter' && resolveCompanionRole(undefined) === 'daughter')

// ── (A3) motor: cena SOLO nunca emite fala de acompanhante (teste (j) da PF-3,
// generalizado para a mãe). Determinístico: só há falas de mãe no recordset, então
// o pool geral tem que ficar VAZIO e o motor devolver null — jamais "Mi hijo…".
const soloSoMaes = Array.from({ length: N }, () => gen({ scenarios: [SOLO], speeches: [...MOTHERS] }))
assert('(A3) cena solo com só falas de mãe → null (nunca a mãe na boca do protagonista)',
  soloSoMaes.every(r => r === null))
const soloMisto = many({ scenarios: [SOLO], speeches: [...MALES, ...MOTHERS, ...DAUGHTERS] })
assert('(A3) cena solo em pool misto nunca emite fala com speech_role preenchido',
  soloMisto.every(r => r && !r.speech.speech_role))
const soloRepetidas = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [SOLO], speeches: [...MALES, ...MOTHERS],
  usedSpeechIds: new Set(MALES.map(m => m.id)), allowRepeat: true,
}))
assert('(A3) camada de repetidas do pool geral também não devolve fala de mãe',
  soloRepetidas.every(r => r && !r.speech.speech_role))

// ── (A4) fila de IMAGEM: a citação é do protagonista sozinho — fala de mãe fora.
const imgArgs = {
  persona, page, kind: 'quote',
  scenarios: [{ id: 'is1', scenario_description: 'praia', status: 'active', archetype: 'A' }],
  outfits: [{ id: 'io1', outfit_description: 'linen', status: 'active', archetype: 'A', dress_code: 'casual' }],
  gestures: [{ id: 'g1', gesture_description: 'sorri', status: 'active' }],
  imageSpecs: [{ id: 'isp1', name: 'std', status: 'active', technical_text: 'img' }],
  intensities: [2],
}
const imgSoMaes = Array.from({ length: N }, () => generateImageSlotPrompt({ ...imgArgs, speeches: [...MOTHERS] }))
assert('(A4) imagem de citação com só falas de mãe → sem fala (nunca overlay "Mi hijo…")',
  imgSoMaes.every(r => r === null || !r.speech))
const imgMisto = Array.from({ length: N }, () => generateImageSlotPrompt({
  ...imgArgs, speeches: [...MOTHERS, ...DAUGHTERS, ...MALES],
}))
assert('(A4) imagem de citação nunca sorteia fala com speech_role preenchido',
  imgMisto.every(r => r === null || !r.speech || !r.speech.speech_role))
assert('(A4) sem regressão: a fila de imagem continua sorteando fala comum',
  imgMisto.some(r => r && r.speech))

// ── (A5) telas: os dois pontos de vazamento que não são testáveis por bundle
// (ImageStudio é componente React; a lista de citação é local ao componente).
// A asserção é de FONTE: a tela tem que usar o predicado generalizado — usar
// `isDaughterSpeech` ali deixaria a leitura errada mesmo com o alias apontando
// para a função certa, e a próxima pessoa "consertaria" o alias de volta.
const imageStudioSrc = readFileSync(path.join(root, 'src/pages/ImageStudio.jsx'), 'utf8')
assert('(A5) ImageStudio filtra a lista de citação com isCompanionSpeech',
  /isCompanionSpeech/.test(imageStudioSrc) && !/isDaughterSpeech/.test(imageStudioSrc))
const bulkSrc = readFileSync(path.join(root, 'src/pages/BulkGenerator.jsx'), 'utf8')
assert('(A5) BulkGenerator não usa mais o predicado só-de-filha',
  /isCompanionSpeech/.test(bulkSrc) && !/isDaughterSpeech/.test(bulkSrc))

// ═══════════════════════════════════════════════════════════════════════════
// (B) A SPEC segue o papel — com duas specs companion ativas, "a primeira ativa"
//     virava loteria: metade das cenas de mãe sairia com o texto da Daughter Selfie
//     ("filmed by the DAUGHTER … a beautiful young woman 25-32").
// ═══════════════════════════════════════════════════════════════════════════

const SIT = 'situational_character'
assert('(B1) papel mother → Mother Selfie',
  pickCompatibleTechSpec(SIT, technicalSpecs, 'mother')?.id === 't_mom')
assert('(B1) papel daughter → Daughter Selfie',
  pickCompatibleTechSpec(SIT, technicalSpecs, 'daughter')?.id === 't_dau')
assert('(B1) sem papel (assinatura antiga, 2 args) → Daughter Selfie (default)',
  pickCompatibleTechSpec(SIT, technicalSpecs)?.id === 't_dau')
assert('(B1) papel vazio/null → default daughter',
  pickCompatibleTechSpec(SIT, technicalSpecs, '')?.id === 't_dau'
  && pickCompatibleTechSpec(SIT, technicalSpecs, null)?.id === 't_dau')
assert('(B2) spec companion LEGADA (companion_role vazio) vale como daughter',
  pickCompatibleTechSpec(SIT, [SPEC_STD, SPEC_DAU_LEGADA], 'daughter')?.id === 't_leg')
assert('(B2) papel sem spec própria cai na de papel vazio/daughter (§3.3), não em outra companion',
  pickCompatibleTechSpec(SIT, [SPEC_STD, SPEC_DAU_LEGADA], 'mother')?.id === 't_leg')
assert('(B2) sem NENHUMA spec companion → fallback standard (comportamento atual)',
  pickCompatibleTechSpec(SIT, [SPEC_STD], 'mother')?.id === 't_std')
// Passo 2 (transitório): specs com camera_type vazio são reconhecidas por nome.
const SPEC_MOM_SEM_TIPO = { id: 't_mom2', name: 'Mother Selfie', camera_type: '', status: 'active', technical_text: 'mom' }
assert('(B2) camera_type vazio: "Mother Selfie" é achada por nome quando o papel é mother',
  pickCompatibleTechSpec(SIT, [SPEC_STD, SPEC_DAU_LEGADA, SPEC_MOM_SEM_TIPO], 'mother')?.id === 't_mom2')
assert('(B2) spec INATIVA nunca é escolhida',
  pickCompatibleTechSpec(SIT, [SPEC_STD, { ...SPEC_MOM, status: 'inactive' }], 'mother')?.id === 't_std')
// Sem regressão nos outros scenario_types (a assinatura de 2 args é a de sempre).
assert('(B3) sem regressão: solo continua caindo na standard',
  pickCompatibleTechSpec('solo', technicalSpecs)?.id === 't_std')

// (B5) e a Mother Selfie sem camera_type tem que ser reconhecida como COMPANION —
// senão ela é escolhida pelo passo 2 e classificada como não-companion, e a cena da
// mãe cai no pool geral (o protagonista falando sob a spec que diz "a voz da mãe é a
// única"). É o vazamento da PF-3 entrando por outra porta.
const cenaMaeSemTipo = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, technicalSpecs: [SPEC_STD, SPEC_MOM_SEM_TIPO], scenarios: [CENA_MAE],
  speeches: [...MALES, ...MOTHERS], usedSpeechIds: new Set(),
}))
assert('(B5) Mother Selfie sem camera_type → cena da mãe usa o pool da MÃE, nunca o geral',
  cenaMaeSemTipo.every(r => r && r.speech.speech_role === 'mother'))

// ── (B4) no motor: o cenário escolhe a spec do seu papel ───────────────────
const specMae = many({ scenarios: [CENA_MAE], speeches: [...MALES, ...DAUGHTERS, ...MOTHERS] })
assert('(B4) cena de mãe → spec Mother Selfie', specMae.every(r => r && r.techSpec.id === 't_mom'))
const specFilha = many({ scenarios: [CENA_FILHA], speeches: [...MALES, ...DAUGHTERS, ...MOTHERS] })
assert('(B4) cena de filha → spec Daughter Selfie', specFilha.every(r => r && r.techSpec.id === 't_dau'))
const specVazio = many({ scenarios: [CENA_SEM_PAPEL], speeches: [...MALES, ...DAUGHTERS, ...MOTHERS] })
assert('(B4) cena companion sem papel declarado → Daughter Selfie (sem regressão PF-3)',
  specVazio.every(r => r && r.techSpec.id === 't_dau'))

// ═══════════════════════════════════════════════════════════════════════════
// (C) O POOL segue o papel — invariante do §2: sob spec companion, toda fala
//     emitida pertence ao pool do papel do acompanhante DAQUELA cena.
// ═══════════════════════════════════════════════════════════════════════════

const todasAsFalas = [...MALES, ...DAUGHTERS, ...MOTHERS]

const resMae = many({ scenarios: [CENA_MAE], speeches: todasAsFalas })
assert('(C1) cena de mãe: sempre gera', resMae.every(r => r !== null))
assert('(C1) cena de mãe: TODA fala vem do pool de mãe', resMae.every(r => r.speech.speech_role === 'mother'))
assert('(C1) cena de mãe: nenhuma fala de filha ("Mi papá…" na boca da mãe)',
  resMae.every(r => !r.prompt.includes('Mi papá')))
assert('(C1) cena de mãe: nenhuma fala do protagonista', resMae.every(r => !r.prompt.includes('mi amor')))
assert('(C1) cena de mãe: o prompt marca o dono da fala',
  resMae.every(r => r.prompt.includes('**fala (companion):**')))

const resFilha = many({ scenarios: [CENA_FILHA], speeches: todasAsFalas })
assert('(C2) cena de filha: TODA fala vem do pool da filha (sem regressão da PF-3)',
  resFilha.every(r => r && r.speech.speech_role === 'daughter'))
const resSemPapel = many({ scenarios: [CENA_SEM_PAPEL], speeches: todasAsFalas })
assert('(C2) cena companion sem papel declarado → pool da filha (default)',
  resSemPapel.every(r => r && r.speech.speech_role === 'daughter'))

// (C3) fail-closed por PAPEL: papel sem pool devolve null, nunca cai em OUTRO pool.
const maeSemPool = Array.from({ length: N }, () => gen({ scenarios: [CENA_MAE], speeches: [...MALES, ...DAUGHTERS] }))
assert('(C3) cena de mãe sem fala de mãe → null (não usa a fala da filha nem a do pai)',
  maeSemPool.every(r => r === null))
const filhaSemPool = Array.from({ length: N }, () => gen({ scenarios: [CENA_FILHA], speeches: [...MALES, ...MOTHERS] }))
assert('(C3) cena de filha sem fala de filha → null (não usa a fala da mãe)',
  filhaSemPool.every(r => r === null))

// (C4) dedup e repetidas ficam DENTRO do papel.
const maeDedup = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [CENA_MAE], speeches: todasAsFalas, usedSpeechIds: new Set(['o1', 'o2']),
}))
assert('(C4) dedup: só a fala de mãe não usada é sorteada', maeDedup.every(r => r && r.speech.id === 'o3'))
const MAES_USADAS = [mother('o1', { use_count: 5 }), mother('o2', { use_count: 1 }), mother('o3', { use_count: 9 })]
const maeRepetidas = Array.from({ length: N }, () => generateSlotPrompt({
  ...base, scenarios: [CENA_MAE], speeches: [...MALES, ...DAUGHTERS, ...MAES_USADAS],
  usedSpeechIds: new Set(MAES_USADAS.map(m => m.id)), allowRepeat: true,
}))
assert('(C4) repetidas: vêm do pool de MÃE, menos usada primeiro',
  maeRepetidas.every(r => r !== null && r.speech.speech_role === 'mother' && r.speech.id === 'o2'))

// (C5) com as duas cenas no sorteio, cada uma puxa o seu pool — nunca cruza.
const misto = many({ scenarios: [CENA_MAE, CENA_FILHA, SOLO], speeches: todasAsFalas })
assert('(C5) cada cena puxa o pool do SEU papel (zero cruzamento em 60 sorteios)',
  misto.every(r => r && (
    r.scenario.id === 'sc_mom' ? r.speech.speech_role === 'mother'
      : r.scenario.id === 'sc_dau' ? r.speech.speech_role === 'daughter'
        : !r.speech.speech_role)))
// E o motor não gasta o sorteio numa cena cujo pool está vazio (viabilidade por papel).
const soMaes = Array.from({ length: N }, () => gen({ scenarios: [CENA_MAE, CENA_FILHA], speeches: [...MOTHERS] }))
assert('(C5) só há fala de mãe → sempre a cena de mãe, nunca null',
  soMaes.every(r => r !== null && r.scenario.id === 'sc_mom'))

// ═══════════════════════════════════════════════════════════════════════════
// (D) classifyScenarioPool devolve o PAPEL, e o preflight do Bulk conta por papel.
//     Classificador único: motor e Bulk têm que concordar (5 achados do Codex na
//     PF-3 nasceram de cópias divergentes da mesma regra).
// ═══════════════════════════════════════════════════════════════════════════

assert('(D1) classifyScenarioPool: cena de mãe → companion:mother',
  classifyScenarioPool(CENA_MAE, technicalSpecs) === 'companion:mother')
assert('(D1) classifyScenarioPool: cena de filha → companion:daughter',
  classifyScenarioPool(CENA_FILHA, technicalSpecs) === 'companion:daughter')
assert('(D1) classifyScenarioPool: companion sem papel → companion:daughter (default)',
  classifyScenarioPool(CENA_SEM_PAPEL, technicalSpecs) === 'companion:daughter')
assert('(D1) classifyScenarioPool: cena solo → general',
  classifyScenarioPool(SOLO, technicalSpecs) === 'general')
assert('(D1) classifyScenarioPool: speaker=main sob spec companion → conflict',
  classifyScenarioPool(scn({ id: 'x', scenario_type: SIT, speaker: 'main', companion_role: 'mother' }), technicalSpecs) === 'conflict')
assert('(D1) classifyScenarioPool: sem spec nenhuma → none',
  classifyScenarioPool(SOLO, []) === 'none')

const emJogo = poolsInPlay([SOLO, CENA_MAE, CENA_FILHA], technicalSpecs)
assert('(D2) poolsInPlay: enxerga o pool geral e os DOIS papéis',
  emJogo.general === true && emJogo.companionRoles.includes('mother') && emJogo.companionRoles.includes('daughter'))
const soMae = poolsInPlay([CENA_MAE], technicalSpecs)
assert('(D2) poolsInPlay: página só com cena de mãe não conta o pool geral nem o da filha',
  soMae.general === false && soMae.companionRoles.length === 1 && soMae.companionRoles[0] === 'mother')
assert('(D2) poolsInPlay: conflito e none não contam capacidade',
  poolsInPlay([scn({ id: 'x', scenario_type: SIT, speaker: 'main' })], technicalSpecs).companionRoles.length === 0)

// (D3) capacityPool — o preflight do BulkGenerator conta o pool CERTO por papel.
// Subcontar abre o modal de repetição à toa; supercontar promete slot que não sai.
const capMae = capacityPool({ speeches: todasAsFalas, scenarios: [CENA_MAE], technicalSpecs, archetype: 'A' })
assert('(D3) capacityPool: página só com cena de mãe conta SÓ as falas de mãe',
  capMae.length === MOTHERS.length && capMae.every(s => s.speech_role === 'mother'))
const capMista = capacityPool({ speeches: todasAsFalas, scenarios: [SOLO, CENA_MAE], technicalSpecs, archetype: 'A' })
assert('(D3) capacityPool: geral + mãe conta os dois, e NUNCA a filha',
  capMista.length === MALES.length + MOTHERS.length && capMista.every(s => s.speech_role !== 'daughter'))
assert('(D3) capacityPool: sem cenário viável, capacidade zero',
  capacityPool({ speeches: todasAsFalas, scenarios: [], technicalSpecs, archetype: 'A' }).length === 0)
const capOutroArch = capacityPool({
  speeches: [...MOTHERS, mother('oB', { archetype: 'B' }), mother('oG', { archetype: '' })],
  scenarios: [CENA_MAE], technicalSpecs, archetype: 'A',
})
assert('(D3) capacityPool: respeita archetype (específicas + genéricas, nunca de outra persona)',
  capOutroArch.length === MOTHERS.length + 1 && !capOutroArch.some(s => s.archetype === 'B'))

assert('(D4) BulkGenerator usa o classificador único (capacityPool), sem cópia local da regra',
  /capacityPool\(\{/.test(bulkSrc) && /poolsInPlay\(/.test(bulkSrc) && !/'daughter'/.test(bulkSrc))

// ═══════════════════════════════════════════════════════════════════════════
// (E) Caminho MANUAL (PromptGenerator): a fala escolhida à mão também tem que
//     bater com o papel. A tela lista falas só por language — depois do import
//     das 15 falas de mãe, casar "Mi hijo es mi orgullo" com a Daughter Selfie
//     numa cena de filha é um clique. É o achado P2 do Codex na PF-3, com papel.
// ═══════════════════════════════════════════════════════════════════════════

const erroPapel = e => e.some(m => /speech_role=/.test(m))
const sel = (o) => validatePromptSelection({ persona, outfit: outfits[0], ...o })

assert('(E1) fala de mãe + Mother Selfie + cena de mãe → aceito',
  !erroPapel(sel({ speech: MOTHERS[0], scenario: CENA_MAE, technicalSpec: SPEC_MOM })))
assert('(E1) fala de mãe + spec NÃO-companion → recusado',
  erroPapel(sel({ speech: MOTHERS[0], scenario: CENA_MAE, technicalSpec: SPEC_STD })))
assert('(E1) fala de mãe + cena SOLO → recusado',
  erroPapel(sel({ speech: MOTHERS[0], scenario: SOLO, technicalSpec: SPEC_MOM })))
assert('(E2) fala de mãe numa cena de FILHA → recusado (papel trocado)',
  erroPapel(sel({ speech: MOTHERS[0], scenario: CENA_FILHA, technicalSpec: SPEC_DAU })))
assert('(E2) fala de filha numa cena de MÃE → recusado (papel trocado)',
  erroPapel(sel({ speech: DAUGHTERS[0], scenario: CENA_MAE, technicalSpec: SPEC_MOM })))
assert('(E3) sem regressão: fala de filha + Daughter Selfie + cena de filha → aceito',
  !erroPapel(sel({ speech: DAUGHTERS[0], scenario: CENA_FILHA, technicalSpec: SPEC_DAU })))
assert('(E3) sem regressão: fala de filha + cena companion sem papel → aceito',
  !erroPapel(sel({ speech: DAUGHTERS[0], scenario: CENA_SEM_PAPEL, technicalSpec: SPEC_DAU })))
assert('(E3) sem regressão: fala comum + spec companion NÃO é bloqueada (decisão §2.4 da PF-3)',
  sel({ speech: MALES[0], scenario: CENA_MAE, technicalSpec: SPEC_MOM }).length === 0)
assert('(E3) sem regressão: obrigatórios continuam sendo checados', validatePromptSelection({}).length === 5)
assert('(E4) a mensagem diz QUAL papel está errado',
  sel({ speech: MOTHERS[0], scenario: CENA_FILHA, technicalSpec: SPEC_DAU })
    .some(m => /speech_role=mother/.test(m) && /daughter/.test(m)))

// ── (E4) [P2 do Codex] a SPEC também tem que casar com o papel da cena ────
// Fala e cenário podem concordar e a spec discordar: mãe falando numa cena de mãe,
// mas sob a Daughter Selfie — o texto técnico desenharia "a beautiful young woman
// (25-32)" no lugar da mãe idosa e mandaria a filha ser a única voz.
const erroSpec = e => e.some(m => /texto técnico descreveria o acompanhante errado/.test(m))

assert('(E4) fala+cena de mãe sob Daughter Selfie → recusado',
  erroSpec(sel({ speech: MOTHERS[0], scenario: CENA_MAE, technicalSpec: SPEC_DAU })))
assert('(E4) fala+cena de mãe sob Mother Selfie → aceito',
  !erroSpec(sel({ speech: MOTHERS[0], scenario: CENA_MAE, technicalSpec: SPEC_MOM })))
assert('(E4) fala+cena de filha sob Mother Selfie → recusado',
  erroSpec(sel({ speech: DAUGHTERS[0], scenario: CENA_FILHA, technicalSpec: SPEC_MOM })))
assert('(E4) fala+cena de filha sob Daughter Selfie → aceito',
  !erroSpec(sel({ speech: DAUGHTERS[0], scenario: CENA_FILHA, technicalSpec: SPEC_DAU })))
// Spec legada (sem companion_role) conta como da filha — retrocompatível.
assert('(E4) spec legada sem companion_role serve à cena de filha',
  !erroSpec(sel({ speech: DAUGHTERS[0], scenario: CENA_FILHA, technicalSpec: SPEC_DAU_LEGADA })))
assert('(E4) companionRoleOfSpec: vazio → daughter, explícito vence, null-safe',
  companionRoleOfSpec(SPEC_DAU_LEGADA) === 'daughter'
  && companionRoleOfSpec(SPEC_MOM) === 'mother'
  && companionRoleOfSpec(undefined) === 'daughter')

rmSync(dir, { recursive: true, force: true })
console.log('\nResult:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
