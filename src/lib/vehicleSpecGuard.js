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
  // filha e o pai é mudo). Ver docs/plans/PF3B-family-moment.plan.md.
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
export const SELFIE_CAMERA_TYPES = ['standard', 'companion', 'family']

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

  // Aviso (não é conflito): spec ativa com camera_type VAZIO cujo nome sugere um
  // formato não-selfie. O passo 1 de pickCompatibleTechSpec não a alcança, mas
  // ela é candidata a ser canonizada — e aí a guarda passa a valer.
  const warnings = []
  for (const spec of activeSpecs) {
    const cam = String(spec?.camera_type || '').trim()
    if (cam) continue
    const name = String(spec?.name || '')
    if (/vehicle|car|cockpit|driving|veículo|veiculo/i.test(name)) {
      warnings.push(`spec ativa "${name}" tem camera_type vazio mas nome de veículo — ` +
        `ao preencher camera_type='vehicle', reauditar os cenários vehicle antes.`)
    }
  }

  return {
    ok: conflicts.length === 0,
    activeNonSelfieCameras: [...specByCamera.keys()].sort(),
    conflicts,
    warnings,
  }
}
