/**
 * vehicleSpecGuard.js — guarda de coerência spec×cenário (PF-2 / FIX 1).
 *
 * Módulo PURO (sem deps de storage/pb), no padrão de `formality.js`: dá para
 * importar tanto do bundle do app quanto de um script `.mjs` em node puro.
 *
 * ── Por que existe ────────────────────────────────────────────────────────
 * A PF-2 manteve (`keep`) os 26 cenários ativos `scenario_type='vehicle'` que
 * têm linguagem de selfie na descrição. A decisão foi correta **sob uma
 * condição**: não existe nenhuma `technical_specs` ATIVA com
 * `camera_type='vehicle'`, então `pickCompatibleTechSpec('vehicle', …)` cai no
 * fallback e entrega a spec `standard` — que É um selfie. Coerente.
 *
 * No dia em que alguém cadastrar/ativar uma spec `vehicle`, esses 26 cenários
 * passam a receber "POV de dentro do veículo" com a descrição pedindo selfie —
 * o mesmo defeito que a PF-2 corrigiu nos `movement`. A revisão de código
 * (REVISAO-CODIGO-PF-2026-08-15, §PF-2) apontou que a condição estava só
 * documentada, sem guarda operacional. Este módulo é a guarda.
 *
 * A regra é genérica, não só `vehicle`: para QUALQUER spec ativa cujo
 * `camera_type` não seja de selfie, os cenários ativos daquele tipo não podem
 * ter linguagem de selfie na descrição.
 */

/**
 * scenario_type → camera_type (mapeamento canônico, Phase 20 / VAR-05).
 * Vive aqui (e não em promptEngine.js) para que a guarda e o motor leiam do
 * MESMO lugar; `promptEngine` importa e re-exporta, preservando a API pública.
 */
export const SCENARIO_TYPE_TO_CAMERA_TYPE = {
  'solo': 'standard',
  'situational_character': 'companion',
  // PF-3B — terceiro formato de selfie: o protagonista segura o telefone e FALA,
  // com UM familiar em quadro, mudo e sem endereçar a câmera. Existe porque os 33
  // cenários `FAM-*` descrevem isso e não a `Daughter Selfie` (onde quem fala é a
  // filha e o pai é mudo). Ver docs/plans/archive/PF3B-family-moment.plan.md.
  'family_moment': 'family',
  'vehicle': 'vehicle',
  'movement': 'walk',
}

/**
 * Camera types que SÃO um selfie por definição — nestes, linguagem de selfie na
 * descrição do cenário é coerente, não conflito:
 *   standard  → o protagonista segura o telefone (selfie clássico)
 *   companion → a acompanhante segura o telefone (selfie do casal/pai-filha)
 *   family    → o protagonista segura o telefone com UM familiar em quadro (PF-3B)
 * Os demais (`walk`, `vehicle`, `dialogue`) são câmera externa/POV: a spec manda
 * `NEVER show any phone or device`, então a descrição não pode pedir selfie.
 *
 * ⚠️ `family` PRECISA estar aqui. As descrições dos 33 cenários `FAM-*` dizem
 * "looks to the phone" / "laughs toward the phone"; sem esta entrada, ativar a
 * spec "Family Moment Selfie" faz a guarda acusar os 33 de uma vez.
 */
export const SELFIE_CAMERA_TYPES = ['standard', 'companion', 'family', 'vehicle']

/**
 * ⚠️ `vehicle` entrou em 2026-08-18 e isso INVERTE a condição que a PF-2 deixou
 * escrita no topo deste arquivo. Leia antes de mexer.
 *
 * A PF-2 manteve os 26 cenários `vehicle` com linguagem de selfie *apoiada em* não
 * existir spec `vehicle` ativa — o fallback entregava a `standard`, que é selfie.
 * A decisão do Alex (18/08) foi criar a spec `Vehicle Selfie`: dentro do carro o
 * enquadramento **continua sendo selfie**, com a doutrina de MÃO ANCORADA (a mão
 * livre no volante/manche/câmbio) resolvendo o problema real do Veo — justificar
 * por que a mão dele não está segurando o telefone. É o movimento que o Weuker
 * adotou em 15/08 (~49 vídeos), aplicado onde rende mais.
 *
 * Consequência: as 26 descrições continuam VÁLIDAS e não foram reescritas — a spec
 * assume o selfie em vez de negá-lo. A guarda segue valendo integralmente para
 * `walk` e `dialogue`, que são de fato câmera externa.
 *
 * Se algum dia a spec `Vehicle Selfie` for trocada por um POV externo de verdade,
 * tire `vehicle` desta lista ANTES de ativar a spec nova — senão os 26 voltam a
 * pedir selfie sob uma spec que manda `NEVER show any phone`.
 */

/**
 * Linguagem de selfie/telefone na descrição. Mesma regex da auditoria da PF-2
 * (`scripts/pf2-fix-scenario-selfie.mjs` e `scripts/pf2-gen-classification.py`).
 */
export const SELFIE_LANGUAGE_RE = /\b(selfie|selfies|phone|iphone|smartphone|webcam|mirror|vlog|reel|filming|filmed|films|recording|footage|handheld)\b|camera held|holds? his phone|captures? (the moment|himself)|films himself/i

/**
 * "shot on iPhone" / "filmed on iPhone" é ESTÉTICA — o próprio SCENARIOS_FACTORY
 * pede "filmado en iPhone, nunca CGI". Não é instrução de enquadramento e não
 * conflita com câmera externa, então sai da medição (era o único falso positivo
 * da re-auditoria, em G15-VIN-01).
 */
export const AESTHETIC_IPHONE_RE = /\b(shot|filmed) on iphone\b/gi

/** true quando a descrição pede enquadramento de selfie/telefone. */
export function hasSelfieLanguage(description) {
  const text = String(description || '').replace(AESTHETIC_IPHONE_RE, '')
  return SELFIE_LANGUAGE_RE.test(text)
}

const isActive = r => r?.status === 'active'

/**
 * findSpecSelfieConflicts — pura.
 *
 * @param {Object}   input
 * @param {Array}    input.technicalSpecs — registros de `technical_specs`
 * @param {Array}    input.scenarios      — registros de `scenarios`
 * @returns {{
 *   ok: boolean,                  // false quando há conflito
 *   activeNonSelfieCameras: string[],  // camera_types não-selfie com spec ATIVA
 *   conflicts: Array<{ id, scenario_code, scenario_name, scenario_type, camera_type, spec_name }>,
 *   warnings: string[],
 * }}
 *
 * Um conflito exige as DUAS pontas: existir spec ativa com aquele `camera_type`
 * não-selfie E existir cenário ativo daquele tipo com linguagem de selfie. Sem a
 * spec, o motor cai no fallback selfie e não há contradição — é exatamente o
 * estado de hoje para `vehicle`.
 */
export function findSpecSelfieConflicts({ technicalSpecs = [], scenarios = [] } = {}) {
  const activeSpecs = (technicalSpecs || []).filter(isActive)

  // camera_type não-selfie → spec ativa que o implementa
  const specByCamera = new Map()
  for (const spec of activeSpecs) {
    const cam = String(spec?.camera_type || '').trim().toLowerCase()
    if (!cam || SELFIE_CAMERA_TYPES.includes(cam)) continue
    if (!specByCamera.has(cam)) specByCamera.set(cam, spec)
  }

  const conflicts = []
  for (const scenario of (scenarios || []).filter(isActive)) {
    const camera = SCENARIO_TYPE_TO_CAMERA_TYPE[scenario?.scenario_type]
    const spec = camera ? specByCamera.get(camera) : undefined
    if (!spec) continue
    if (!hasSelfieLanguage(scenario.scenario_description)) continue
    conflicts.push({
      id: scenario.id,
      scenario_code: scenario.scenario_code,
      scenario_name: scenario.scenario_name,
      scenario_type: scenario.scenario_type,
      camera_type: camera,
      spec_name: spec.name,
    })
  }

  // Aviso (não é conflito): spec ativa com camera_type VAZIO cujo nome sugere
  // veículo. O passo 1 de pickCompatibleTechSpec não a alcança — ela está inerte.
  // Preencher o camera_type a torna a spec de TODOS os cenários vehicle, então o
  // aviso existe para que ninguém faça isso com um texto de POV externo.
  const warnings = []
  for (const spec of activeSpecs) {
    const cam = String(spec?.camera_type || '').trim()
    if (cam) continue
    const name = String(spec?.name || '')
    if (/vehicle|car|cockpit|driving|veículo|veiculo/i.test(name)) {
      warnings.push(`spec ativa "${name}" tem camera_type vazio mas nome de veículo — ` +
        `ao preencher camera_type='vehicle' ela passa a receber TODOS os cenários ` +
        `vehicle; confirme que o texto dela é selfie de mão ancorada, não POV externo.`)
    }
  }

  return {
    ok: conflicts.length === 0,
    activeNonSelfieCameras: [...specByCamera.keys()].sort(),
    conflicts,
    warnings,
  }
}

// ── Enums canônicos ────────────────────────────────────────────────────────────
// Fonte ÚNICA dos valores válidos. Existiam copiados em api/server.js e
// src/pages/Scenarios.jsx, e o desvio D1 da PF-3B avisou que cópias divergem em
// silêncio. A UI importa daqui; a API mantém cópia (o container não tem src/lib —
// ver Dockerfile stage 2) e `enumSingleSource.test.js` falha se divergirem.

/** Tipos de cena aceitos. Derivado do mapa acima para não poder divergir dele. */
export const VALID_SCENARIO_TYPES = Object.keys(SCENARIO_TYPE_TO_CAMERA_TYPE)

/** Quem fala no vídeo. */
export const VALID_SPEAKERS = ['main', 'companion']

/**
 * Papel do acompanhante (PF-3C). Vazio é legítimo e significa `daughter` — é o
 * default do motor para spec/cena companion sem papel declarado.
 */
export const VALID_COMPANION_ROLES = ['daughter', 'mother']
