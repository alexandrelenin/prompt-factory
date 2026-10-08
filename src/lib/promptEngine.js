import { getCollection } from './storage'
import pb from './pb'
import { personaAppearance } from './personaText.js'
import { pedeAcao } from './semPedido.js'
import { filterByFormality, getAdjacentFormality, FORMALITY_ORDER } from './formality.js'
// Plan 003: lógica de formalidade movida p/ formality.js (puro, testável). Re-export
// preserva a superfície pública (getAdjacentFormality/FORMALITY_ORDER eram exportados daqui).
export { getAdjacentFormality, FORMALITY_ORDER }
// PF-2: SCENARIO_TYPE_TO_CAMERA_TYPE movido p/ vehicleSpecGuard.js (puro, testável em
// node puro) para que motor e guarda leiam o mesmo mapa. Re-export preserva a API.
import { SCENARIO_TYPE_TO_CAMERA_TYPE } from './vehicleSpecGuard.js'
export { SCENARIO_TYPE_TO_CAMERA_TYPE }

// Bulk/auto paths usam SEMPRE a spec padrão (selfie) de forma determinística;
// formatos alternativos (daughter/dialogue/walk) são escolhidos manualmente no PromptGenerator.
export function pickDefaultTechSpec(technicalSpecs) {
  const active = (technicalSpecs || []).filter(t => t.status === 'active')
  return active.find(t => /standard/i.test(t.name || '')) || active[0] || null
}

// ═══════════════════════════════════════════════════════════════
// GERADOR DE LEGENDAS (CAPTIONS) PARA REELS
// Piso garantido: toda geração tem legenda real mesmo sem IA.
// Quando a IA está ativa (BulkGenerator), ela sobrescreve este piso
// com uma legenda única conexa à fala.
// ═══════════════════════════════════════════════════════════════

/**
 * PF-1 — doutrina de CTA (medida em +62.000 comentários analisados do material
 * do Weuker, ver docs/plans/archive/PF1-doutrina-cta.handoff.md §3):
 *   • UMA ação por CTA → COMENTAR. Nunca guardar/compartilhar/etiquetar/seguir
 *     no mesmo pedido (pedir várias coisas reduz a ação).
 *   • BAIXO ESFORÇO: a resposta cabe em 1-3 palavras ou 1 emoji.
 *   • Termo de carinho + 👇 + 1-2 emojis quentes, variando dentro do grupo.
 *   • Sem '?' no CTA — 75,7% das falas da prod (2219/2930) já são pergunta;
 *     um CTA interrogativo daria duas perguntas seguidas (motivo do plano 010).
 * As frases são ORIGINAIS: a doutrina é copiada, o texto não.
 * Exportado porque generateCaption.test.js valida o catálogo inteiro.
 */
export const captionTemplates = {
  'conexão emocional': [
    { hook: 'El amor real no se busca… se siente. 🖤', cta: 'Mi amor 😘 escríbeme algo bonito aquí 👇' },
    { hook: 'Hay conexiones que no se explican… solo se viven. ✨', cta: 'Una palabra tuya en los comentarios, mi vida 👇❤️' },
    { hook: 'No todos entienden este sentimiento… pero tú sí. 💫', cta: 'Comenta un ❤️ si me entiendes, mi reina 👇' },
    { hook: 'Cuando el corazón habla, las palabras sobran. 🤍', cta: 'Preciosa ✨ déjame tu comentario aquí 👇' },
    { hook: 'Esto es para ti… sí, para ti que estás leyendo. 🖤', cta: 'Quiero leer tu comentario, mi cielo 👇🥰' },
    { hook: 'Las mejores cosas de la vida no se compran… se sienten. 💭', cta: 'Hermosa 💋 escríbeme una palabra aquí 👇' },
  ],
  'curiosidade': [
    { hook: 'Hay algo que necesito decirte… 👀', cta: 'Comenta SÍ y te cuento, mi amor 👇😏' },
    { hook: 'No todos están listos para escuchar esto… 🔥', cta: 'Mi vida 😘 escríbeme "quiero" aquí 👇' },
    { hook: 'Esto que voy a decirte cambia todo… 💬', cta: 'Mi reina ✨ deja tu comentario aquí 👇' },
    { hook: 'Tengo una pregunta para ti… y quiero la verdad. 👇', cta: 'Preciosa 😏 comenta una palabra y sigo 👇' },
    { hook: 'Prepárate para escuchar algo diferente. 🎯', cta: 'Mi cielo 💋 quiero verte en los comentarios 👇' },
    { hook: 'Solo los que entienden esto van a reaccionar… 🤫', cta: 'Comenta un ❤️ si quieres saber, mi bella 👇' },
  ],
  'romance': [
    { hook: 'El romance no murió… solo cambió de dirección. 🌹', cta: 'Mi amor ❤️ dime una palabra en los comentarios 👇' },
    { hook: 'Esto es lo que una mujer de verdad merece escuchar. 💐', cta: 'Comenta un 💋 si estás de acuerdo, mi vida 👇' },
    { hook: 'Si el amor fuera un lugar… sería aquí, contigo. 🤍', cta: 'Mi reina 🥰 escríbeme aquí abajo 👇' },
    { hook: 'No es un cuento de hadas… es lo que siento de verdad. 🖤', cta: 'Preciosa ✨ dos palabras en los comentarios 👇' },
    { hook: 'Hay palabras que cambian todo cuando vienen del corazón. 💫', cta: 'Hermosa 😘 déjame un comentario aquí 👇' },
    { hook: 'Un hombre que ama de verdad… no se cansa de demostrarlo. 🌙', cta: 'Comenta "sí" si lo sientes, mi bella 👇❤️' },
  ],
  'sedução leve': [
    { hook: 'Hay miradas que dicen más que mil palabras… 🔥', cta: 'Mi amor 😏 comenta un 🔥 si te llegó 👇' },
    { hook: 'Lo prohibido siempre atrae más… 😏', cta: 'Una palabra en los comentarios, mi vida 😏👇' },
    { hook: 'No necesito tocarte para que sientas algo… 🖤', cta: 'Preciosa 💋 escríbeme algo corto aquí 👇' },
    { hook: 'Esto no es para cualquiera… es para ti. 🤫', cta: 'Mi cielo 😘 quiero leer tu comentario 👇' },
    { hook: 'La atracción real no se finge… se siente. 💫', cta: 'Hermosa ✨ deja un comentario aquí 👇' },
  ],
  'vulnerabilidade': [
    { hook: 'Ser fuerte no significa no sentir… 🤍', cta: 'Mi amor 🥰 una palabra tuya en los comentarios 👇' },
    { hook: 'La vulnerabilidad de un hombre real es su mayor fortaleza. 💭', cta: 'Mi reina ❤️ escríbeme algo aquí 👇' },
    { hook: 'No siempre tenemos que estar bien… y eso está bien. 🖤', cta: 'Preciosa 😘 comenta un ❤️ si te pasa 👇' },
    { hook: 'Detrás de cada hombre fuerte hay batallas que nadie vio. ✊', cta: 'Mi cielo ✨ déjame tu comentario aquí 👇' },
    { hook: 'La honestidad emocional es la nueva masculinidad. 💬', cta: 'Comenta "yo también" aquí, mi bella 👇💋' },
  ],
  'nostalgia': [
    { hook: 'Hay recuerdos que duelen bonito… 🌅', cta: 'Mi amor ✨ comenta un emoji aquí 👇' },
    { hook: 'El pasado enseña, el presente duele, el futuro promete. 💭', cta: 'Mi vida 🥰 déjame un comentario cortito 👇' },
    { hook: 'A veces extrañamos lo que nunca tuvimos… 🤍', cta: 'Preciosa ❤️ comenta "yo" si te pasa 👇' },
    { hook: 'Los mejores capítulos aún no están escritos. 📖', cta: 'Hermosa 😘 quiero verte en los comentarios 👇' },
  ],
  'pergunta direta': [
    { hook: 'Necesito tu opinión honesta… 🎯', cta: 'Respóndeme en los comentarios, mi amor 👇❤️' },
    { hook: 'Esto que voy a preguntarte dice mucho de ti… 👀', cta: 'Mi vida 😏 dos palabras en los comentarios 👇' },
    { hook: 'Tu respuesta me va a sorprender… estoy seguro. 💬', cta: 'Mi reina 😘 comenta lo primero que pienses 👇' },
    { hook: 'Una pregunta simple… pero la respuesta lo cambia todo. 🔥', cta: 'Mi cielo ✨ escríbeme tu respuesta aquí 👇' },
    { hook: 'Quiero conocerte mejor… y esto es el primer paso. ✨', cta: 'Hermosa 💋 deja tu comentario aquí 👇' },
  ],
  // 'fé' é a MAIOR categoria da prod (520 falas) e até a PF-1 caía no fallback
  // 'conexão emocional'. A fala de fé já traz CTA de palavra-chave; o CTA daqui
  // reforça a MESMA ação (comentar), nunca uma segunda.
  'fé': [
    { hook: 'Hay días en que solo la fe sostiene. 🙏', cta: 'Comenta AMÉN si crees, mi amor 👇❤️' },
    { hook: 'Dios no llega tarde… llega a tiempo. ✨', cta: 'Mi vida 🥰 escríbeme "yo creo" aquí 👇' },
    { hook: 'Lo que se pide con fe, se recibe con calma. 🤍', cta: 'Mi reina ✨ deja tu AMÉN en los comentarios 👇' },
    { hook: 'Cuando todo falla, la fe queda de pie. 🌅', cta: 'Preciosa ❤️ comenta "gracias, Dios" aquí 👇' },
    { hook: 'Agradecer también es una forma de creer. 🙌', cta: 'Hermosa 😘 una palabra de fe en los comentarios 👇' },
  ],
  // 'pega' é gerada pelo Modo Pega da tela de Falas (emotion_category fixo).
  'pega': [
    { hook: 'Dime la verdad… la madurez enamora más. 😏', cta: 'Mi amor 😏 respóndeme en los comentarios 👇' },
    { hook: 'La experiencia tiene un encanto que la edad no explica. ✨', cta: 'Mi vida 😘 dime una palabra en los comentarios 👇' },
    { hook: 'Un hombre inolvidable no se hace en un día. 🖤', cta: 'Preciosa 💋 comenta lo que sientes, corto 👇' },
    { hook: 'Sé sincera… la mirada dice más que la edad. 🔥', cta: 'Mi cielo ✨ déjame una palabra en los comentarios 👇' },
    { hook: 'Lo que enamora no es la juventud… es la certeza. 💫', cta: 'Comenta un 😏 si te atreves, mi bella 👇' },
  ],
}

const hashtagSets = [
  '#silverfox #hombremaduro #amorverdadero #romantico #mujerfuerte',
  '#silverfox #parati #amorreal #hombredeverdad #fyp',
  '#silverfox #romanticismo #maduro #conexion #viral',
  '#silverfox #lovequotes #hombremaduro #mujeresreales #foryou',
  '#silverfox #caballero #amormaduro #sentimientos #reels',
  '#silverfox #frasesbonitas #hombrereal #amorpropio #tendencia',
  '#silverfox #seduccion #madurez #elegancia #fypシ',
  '#silverfox #reflexiones #amorincondicional #hombredevalor #explorepage',
]

/**
 * Plano 010 — o gancho da legenda passa a ser o TEXTO DA FALA.
 *
 * Os arquivos-fonte do Weuker declaram o padrão vencedor ("+62.000 comentários
 * analisados"): 1ª pessoa + Fé/Deus + amor maduro + CTA de palavra-chave, e a fala
 * já carrega isso. O hook de template é genérico e se repete — 500 posts de imagem
 * dividiam 24 legendas antes disto.
 *
 * ⚠️ É uma HIPÓTESE, não um fato medido (o A/B dos 20 posts `quote` e o
 * engajamento deste lote é que vão dizer). Por isso o caminho de template
 * continua inteiro: `fromSpeechText: false` — ou virar esta constante para
 * `false` — restaura o comportamento anterior sem tocar em mais nada.
 */
export const CAPTION_FROM_SPEECH_TEXT = true

// Seed estável a partir da identidade do speech. Antes daqui a escolha usava
// Math.random, então regerar um lote trocava TODAS as legendas e nada era
// reproduzível (nem testável). Mesmo speech → mesma legenda, sempre.
function captionSeed(speech) {
  const key = String(speech?.speech_code || speech?.id || speech?.speech_text || '')
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return h
}

export function generateCaption(speech, { fromSpeechText = CAPTION_FROM_SPEECH_TEXT } = {}) {
  const category = speech?.emotion_category || 'conexão emocional'
  const templates = captionTemplates[category] || captionTemplates['conexão emocional']
  const seed = captionSeed(speech)
  const template = templates[seed % templates.length]
  const hashtags = hashtagSets[seed % hashtagSets.length]

  // A fala entra como gancho; o CTA em pergunta continua vindo do template —
  // é a mesma forma que `caption_from_fala` (scripts/colleague_import/captions.py)
  // usou nos 1500 vídeos e nas 500 imagens já corrigidas à mão.
  const falaText = (speech?.speech_text || '').trim()
  const useFala = fromSpeechText && !!falaText
  const hook = useFala ? falaText : template.hook

  // PF-1: a supressão do CTA agora depende do CTA, não só da fala.
  // O plano 010 tirava o CTA de toda fala com '?' para não ter duas perguntas
  // seguidas — mas 75,7% das falas da prod (2219/2930) têm '?', então três em cada
  // quatro legendas saíam SEM nenhum pedido de comentário, contra a doutrina
  // ("el CTA es lo más importante de la legenda"). Os CTAs da doutrina são pedido
  // direto, sem '?', então entram sempre. A guarda do 010 fica de pé para o caso
  // de alguém reintroduzir um CTA interrogativo.
  const ctaIsQuestion = /\?/.test(template.cta)
  const parts = useFala && ctaIsQuestion && /\?/.test(falaText) ? [hook] : [hook, template.cta]

  return `${parts.join('\n\n')}\n\n.\n.\n.\n${hashtags}`
}

/**
 * Legenda que veio da IA (`/api/generate-captions`) → texto final do post.
 *
 * Fonte única da montagem (BulkGenerator e PromptGenerator montavam cada um a sua).
 * O servidor já devolve null para legenda que pede ação (decisão de 08/10/2026);
 * aqui a mesma checagem roda de novo porque o cliente não confia no prompt do
 * banco nem em servidor antigo. Devolve null → quem chama mantém a legenda de
 * template. `cta` vazio não gera bloco em branco.
 */
export function formatAiCaption(c) {
  if (!c || typeof c.hook !== 'string' || !c.hook.trim()) return null
  if (pedeAcao(c.hook) || pedeAcao(c.cta)) return null
  const corpo = [c.hook.trim(), typeof c.cta === 'string' ? c.cta.trim() : '']
    .filter(Boolean).join('\n\n')
  return `${corpo}\n\n.\n.\n.\n${typeof c.hashtags === 'string' ? c.hashtags.trim() : ''}`
}

/**
 * PF-3 — resolveSpeaker: quem fala nesta cena, com default seguro.
 *
 * `scenarios.speaker` é opcional e está vazio em 456/489 registros da prod. Sem
 * default, a cena companion (spec `Daughter Selfie`) emitia um bloco `**fala:**`
 * SEM DONO — e o texto, escrito em 1ª pessoa masculina, saía na boca da filha.
 *
 * O tipo da cena decide quando o campo está vazio:
 *   situational_character → a cena tem acompanhante → o acompanhante (a filha) fala.
 *   solo / vehicle / movement → não há acompanhante → o protagonista (main) fala.
 *
 * Valor explícito no registro SEMPRE vence (inclusive `main`, que sob spec
 * companion vira conflito de dados e é tratado fail-closed em generateSlotPrompt).
 * Função pura e null-safe.
 */
export function resolveSpeaker(scenario) {
  const raw = (scenario?.speaker || '').trim()
  if (raw) return raw
  return scenario?.scenario_type === 'situational_character' ? 'companion' : 'main'
}

/**
 * PF-3C — qual é o PAPEL do acompanhante desta cena?
 *
 * `scenarios.companion_role` é opcional. Vazio → `'daughter'`, que é o único papel
 * que existia até a PF-3C: o default preserva o comportamento de todo registro
 * anterior sem precisar tocar em nenhum deles. Função pura e null-safe.
 */
export function resolveCompanionRole(scenario) {
  const raw = (scenario?.companion_role || '').trim()
  return raw || 'daughter'   // default retrocompatível
}

/**
 * PF-3C — para qual acompanhante esta SPEC foi escrita?
 *
 * Mesma regra do cenário (vazio → `'daughter'`), porque a `Daughter Selfie` já existia
 * sem o campo. Exportada para que `pickCompatibleTechSpec` (escolha automática) e
 * `validatePromptSelection` (caminho manual) leiam a MESMA regra — foi uma cópia
 * divergente dessa mesma ideia que gerou metade dos achados do Codex na PF-3.
 */
export function companionRoleOfSpec(technicalSpec) {
  const raw = (technicalSpec?.companion_role || '').trim()
  return raw || 'daughter'
}

/**
 * PF-3 / PF-3C — a fala é de um ACOMPANHANTE (filha, mãe, …) em vez do protagonista?
 *
 * Predicado único, exportado, porque a regra é consumida por TODO pool que lê
 * `speeches`: o pool geral e o companionPool aqui, a fila de imagem em
 * `imageEngine.js` e as listas manuais das telas. Qualquer pool que filtre só por
 * language/status/archetype e esqueça disto passa a oferecer "Mi papá…" para uma
 * cena sem filha nenhuma — o defeito da PF-3 espelhado, criado pelo próprio import
 * das 20 falas. Foi o que a revisão do Codex de 16/08 achou duas vezes seguidas.
 *
 * ⚠️ PF-3C: o teste é `!!speech_role`, NUNCA `=== 'daughter'`. Com as 15 falas de
 * mãe importadas, um predicado preso na filha deixa a mãe VAZAR para o pool geral e
 * o protagonista passa a dizer "Mi hijo es mi orgullo" numa cena solo. É a mesma
 * causa raiz de 5 dos 7 achados do Codex na PF-3 — só que com um papel a mais.
 * Papel novo (`son`, `wife`, …) já nasce isolado por esta forma.
 */
export function isCompanionSpeech(speech) {
  return !!speech?.speech_role
}

/**
 * Alias histórico da PF-3 — mantido só para não quebrar import externo.
 * @deprecated use `isCompanionSpeech`. Ele NÃO é mais "só a filha": desde a PF-3C
 * responde por qualquer papel de acompanhante (é exatamente o que mantém a mãe fora
 * do pool geral). Ler `isDaughterSpeech` e "consertar" o alias para `=== 'daughter'`
 * reintroduz o vazamento — por isso todos os chamadores internos já foram migrados.
 */
export const isDaughterSpeech = isCompanionSpeech

/** Papel declarado numa fala de acompanhante ('' quando é fala do protagonista). */
export function speechRole(speech) {
  return (speech?.speech_role || '').trim()
}

/** Prefixo dos rótulos de pool de acompanhante devolvidos por classifyScenarioPool. */
export const COMPANION_POOL_PREFIX = 'companion:'

/** Papel embutido num rótulo de pool ('companion:mother' → 'mother'); null se não for companion. */
export function companionRoleOfPool(pool) {
  return typeof pool === 'string' && pool.startsWith(COMPANION_POOL_PREFIX)
    ? pool.slice(COMPANION_POOL_PREFIX.length)
    : null
}

/**
 * PF-3 — de qual pool de fala este cenário precisa?
 *
 *   'general'            → pool normal (voz do protagonista)
 *   'companion:<papel>'  → pool do acompanhante daquele papel (`companion:daughter`,
 *                          `companion:mother`, …). PF-3C: o rótulo carrega o PAPEL
 *                          porque quem consome precisa contar/provar no pool CERTO —
 *                          um 'daughter' genérico faria a cena da mãe parecer viável
 *                          só porque existe fala de filha.
 *   'conflict' → cenário declara `speaker='main'` sob spec companion. É erro de DADO:
 *                o motor fail-close nele e nunca gera. Quem faz preflight de capacidade
 *                tem que tratá-lo como inutilizável, senão promete slot que não sai.
 *   'none'     → não há spec técnica utilizável.
 *
 * Classificador ÚNICO, exportado, porque motor e UI precisam concordar: o Bulk conta
 * capacidade por aqui e o gerador escolhe candidato por aqui. Duas cópias divergiriam,
 * e a divergência aparece como slot dropado sem explicação.
 */
export function classifyScenarioPool(scenario, technicalSpecs) {
  const spec = pickCompatibleTechSpec(scenario?.scenario_type, technicalSpecs, resolveCompanionRole(scenario))
    || pickDefaultTechSpec(technicalSpecs)
  if (!spec) return 'none'
  if (!isCompanionSpec(spec)) return 'general'
  return resolveSpeaker(scenario) === 'companion'
    ? `${COMPANION_POOL_PREFIX}${resolveCompanionRole(scenario)}`
    : 'conflict'
}

/**
 * PF-3C — quais pools estão EM JOGO para um conjunto de cenários?
 *
 * Extraído do `checkPool` do BulkGenerator para que o preflight e o motor leiam a
 * MESMA regra (a doutrina da PF-3: cinco cópias divergentes do mesmo filtro foram,
 * literalmente, cinco achados do Codex). 'conflict' e 'none' não entram: o motor
 * fail-close neles, então contar capacidade por eles é prometer slot que não sai.
 *
 * @returns {{ general: boolean, companionRoles: string[] }}
 */
export function poolsInPlay(scenarios, technicalSpecs) {
  const classes = (scenarios || []).map(s => classifyScenarioPool(s, technicalSpecs))
  const roles = []
  for (const c of classes) {
    const role = companionRoleOfPool(c)
    if (role && !roles.includes(role)) roles.push(role)
  }
  return { general: classes.includes('general'), companionRoles: roles }
}

/**
 * PF-3C — capacidade de falas de uma página, modelada como o motor a enxerga.
 *
 * Só entra o pool que ALGUM cenário viável da página exige: contar tudo junto inflava
 * a capacidade (o aviso de pool baixo não aparecia e a geração dropava slots em
 * silêncio); contar só o pool geral subconta (uma página com cena de mãe e falas de
 * mãe frescas apareceria como "0 de N" e abriria o modal de repetição à toa).
 *
 * @param {object} o
 * @param {Array} o.speeches — já filtradas por status/idioma pelo chamador
 * @param {Array} o.scenarios — cenários candidatos da página
 * @param {Array} o.technicalSpecs
 * @param {string} o.archetype — arquétipo da persona (específicas primeiro, genéricas depois)
 */
export function capacityPool({ speeches, scenarios, technicalSpecs, archetype }) {
  const { general, companionRoles } = poolsInPlay(scenarios, technicalSpecs)
  const todas = speeches || []
  const porArchetype = (arr) => [
    ...arr.filter(s => s.archetype === archetype),
    ...arr.filter(s => !s.archetype),
  ]
  const pool = []
  if (general) pool.push(...porArchetype(todas.filter(s => !isCompanionSpeech(s))))
  for (const role of companionRoles) {
    pool.push(...porArchetype(todas.filter(s => speechRole(s) === role)))
  }
  return pool
}

/**
 * PF-3 — a spec técnica é companion (a cena tem acompanhante em quadro)?
 *
 * Regra ÚNICA, extraída porque estava escrita em dois lugares que divergiam:
 * `buildPrompt` normalizava `camera_type` com toLowerCase e `generateSlotPrompt`
 * comparava a string crua — uma spec com `camera_type='Companion'` seria companion
 * num caminho e não no outro. Agora os dois (e `validatePromptSelection`) leem daqui.
 *
 * Passo 1: enum canônico pós-Phase 20. Passo 2: fallback substring transitório por
 * nome, válido só enquanto houver spec com `camera_type` vazio.
 *
 * PF-3C: o passo 2 passa a reconhecer "Mother" além de "Daughter". Sem isso, uma
 * `Mother Selfie` com `camera_type` vazio seria escolhida por
 * `pickCompatibleTechSpec` e, ao mesmo tempo, classificada como NÃO-companion aqui —
 * a cena da mãe cairia no pool geral e o protagonista falaria sob uma spec que diz
 * que a voz da mãe é a única. É o vazamento da PF-3 por outra porta.
 */
export function isCompanionSpec(technicalSpec) {
  const cameraType = (technicalSpec?.camera_type || '').toLowerCase()
  if (cameraType) return cameraType === 'companion'
  return /daughter|mother/i.test(technicalSpec?.name || '')
}

export function buildPrompt({ persona, scenario, speech, outfit, technicalSpec, leanMode = false }) {
  // Modo @character: se a persona tem um Character cadastrado no Flow, referencia
  // por @nome (o Flow injeta o rosto consistente) em vez de redescrever a aparência.
  // Sem handle → modo "prompt completo" com a descrição textual de sempre.
  const personaDescription = personaAppearance(persona)

  const handle = (persona.flow_character_handle || '').trim()
  const personaBlock = handle ? `@${handle}` : personaDescription

  const caption = generateCaption(speech)

  // PF-2 / FIX 3 — guarda ambiental (environment_type + time_of_day): os dois campos
  // existem no banco e nunca entravam no prompt. Null-safe: cenário sem os campos
  // → guard null → linha não emitida.
  const environmentGuard = buildEnvironmentGuard(scenario)

  // Derive tipo, cameraStyle e isCompanion a partir do camera_type da spec técnica.
  // Passo 1: lookup por camera_type enum (forma canônica pós-Phase 20).
  // Passo 2: fallback substring transitório (specs com camera_type ainda vazio).
  const cameraType = (technicalSpec?.camera_type || '').toLowerCase()
  let tipo = 'solo'
  let cameraStyle = 'selfie'
  let isCompanion = false

  if (isCompanionSpec(technicalSpec)) {
    tipo = 'cena com acompanhante (acompanhante filma selfie com protagonista)'
    cameraStyle = 'companion selfie — both in frame'
    isCompanion = true
  } else if (cameraType === 'family') {
    // PF-3B — Family Moment: o PROTAGONISTA segura o telefone e fala; UM familiar
    // está em quadro, mudo e sem endereçar a câmera. `isCompanion` fica FALSE de
    // propósito: quem fala é o protagonista, então o bloco `**fala:**` sai sem
    // marcação de acompanhante — que é o correto (o oposto da Daughter Selfie).
    tipo = 'cena de família (um familiar em quadro, mudo; o protagonista fala em selfie)'
    cameraStyle = 'family selfie — protagonist and one family member in frame'
  } else if (cameraType === 'dialogue') {
    tipo = 'mini-cena diálogo (voz off-camera + protagonista responde)'
    cameraStyle = 'cinematic close-up dialogue scene'
  } else if (cameraType === 'walk') {
    tipo = 'cinematic walk (câmera acompanha protagonista em movimento)'
    cameraStyle = 'cinematic tracking shot'
  } else if (cameraType === 'vehicle') {
    tipo = 'cena em veículo (POV de dentro do veículo)'
    cameraStyle = 'in-vehicle intimate POV shot'
  } else if (cameraType === '' || !cameraType) {
    // Fallback substring transitório: specs com camera_type ainda vazio (remover quando todas as specs estiverem preenchidas)
    // O caso 'daughter' saiu daqui: virou o passo 2 de isCompanionSpec, testado no topo do if.
    const techName = (technicalSpec?.name || '').toLowerCase()
    if (techName.includes('mini scene') || techName.includes('dialogue')) {
      tipo = 'mini-cena diálogo (voz off-camera + protagonista responde)'
      cameraStyle = 'cinematic close-up dialogue scene'
    } else if (techName.includes('cinematic walk') || techName.includes('action')) {
      tipo = 'cinematic walk (câmera acompanha protagonista em movimento)'
      cameraStyle = 'cinematic tracking shot'
    }
    // selfie padrão: tipo='solo', cameraStyle='selfie' (já inicializados acima)
  }
  // selfie padrão: tipo='solo', cameraStyle='selfie' (já inicializados acima, nenhum else necessário)
  const isSelfie = tipo === 'solo'

  // Suporte a speaker=companion (VAR-04): fala atribuída ao personagem secundário.
  // WR-01: gateado por isCompanion — só dispara quando a spec técnica é de fato companion;
  // speaker='companion' com spec solo degradaria para fala de acompanhante inexistente na cena
  // (conflito direto com negative_rules tipo "no other people visible").
  // PF-3: `speaker` vazio deixa de significar "protagonista por omissão" — quem fala
  // vem de resolveSpeaker (default por scenario_type). Sob spec companion, cena
  // situational_character com o campo vazio passa a marcar a fala como do acompanhante
  // em vez de emitir `**fala:**` sem dono.
  const speakerIsCompanion = isCompanion && resolveSpeaker(scenario) === 'companion'
  const speechBlock = speakerIsCompanion
    ? `**fala (companion):**\n"${speech.speech_text}"\n*(o acompanhante fala; protagonista reage ou confirma com gesto/olhar)*`
    : `**fala:**\n"${speech.speech_text}"`
  const companionBlock = speakerIsCompanion
    ? `**companion:** [personagem secundário genérico — sem identidade fixa, sem nome, sem rosto descrito; interação natural com o protagonista]`
    : null

  // leanMode: omite technical_specifications + negative_rules (que viram
  // "Agent Instructions" fixas do projeto Flow — ver buildAgentInstructions).
  const sections = [
    `# Prompt Veo3 — ${persona.persona_name} | ${scenario.scenario_name}`,
    `**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**`,
    `**persona_id:** ${persona.persona_code}\n**tipo:** ${tipo}`,
    // PF-2 — cameraStyle era computado (acima) e nunca emitido (dead code desde a Phase 20).
    `**camera_style:** ${cameraStyle}`,
    `**persona:** ${personaBlock}`,
    `**cenario:** ${scenario.scenario_description}`,
    `**wardrobe:** ${outfit.outfit_description}`,
    `**idioma:** ${speech.language}`,
    speechBlock,
  ]

  if (!leanMode) {
    sections.push(
      `---\n\n**technical_specifications:**\n${technicalSpec.technical_text ?? '(sem especificação técnica)'}`,
    )
  }

  // PF-2 / FIX 3 — guarda ambiental SEMPRE emitida (é dado da cena, não da spec):
  // em leanMode a spec sai do prompt, mas clima/luz não podem sair junto.
  if (environmentGuard) {
    sections.push(`---\n\n**environment_guard:** ${environmentGuard}`)
  }

  if (!leanMode) {
    sections.push(`---\n\n**negative_rules:** ${persona.negative_rules ?? ''}`)
  }

  if (companionBlock) sections.push(companionBlock)

  return { prompt: sections.join('\n\n'), caption }
}

// Texto das "Agent Instructions" do projeto Flow — cole UMA vez no projeto e
// ative o modo enxuto pra tirar technical_specifications + negative_rules de
// cada prompt do dia (eles passam a valer pra todas as gerações do projeto).
export function buildAgentInstructions(technicalSpec, negativeRules) {
  const parts = []
  if (technicalSpec?.technical_text) parts.push(technicalSpec.technical_text)
  if (negativeRules) parts.push(`Negative rules (always apply to every generation): ${negativeRules}`)
  return parts.join('\n\n')
}

// ═══════════════════════════════════════════════════════════════
// PROMPT DE CRIAÇÃO DE PERSONAGEM (Google Flow → Character)
// Texto LIMPO da pessoa (rosto/corpo/pele), em inglês, fundo neutro,
// SEM cena/roupa/fala — pra colar no "Describe your character" do Flow.
// Evita contaminar a imagem de referência com um cenário/look específico.
// (A roupa e a cena variam depois, no prompt do dia.)
// ═══════════════════════════════════════════════════════════════
export function buildCharacterPrompt(persona) {
  const description = [
    persona.appearance,
    persona.hair,
    persona.beard,
    persona.eyes,
    persona.body,
    persona.skin_texture,
  ].filter(Boolean).join(' ')

  const framing = 'Photorealistic character reference portrait, waist-up, front-facing, looking straight at the camera, plain neutral studio background, simple plain everyday clothing, soft natural daylight, shot on a modern smartphone — a clean, reusable character reference with no scene, no props and no specific outfit.'

  return `${description}\n\n${framing}`
}

export const SLOT_DEFAULTS = [
  { slot: '08:00', label: '08:00 — leve/conexão', intensities: [1, 2], categories: ['conexão emocional', 'vulnerabilidade'] },
  { slot: '11:30', label: '11:30 — curiosidade/comentário', intensities: [2], categories: ['curiosidade', 'pergunta direta'] },
  { slot: '14:00', label: '14:00 — emocional', intensities: [2, 3], categories: ['conexão emocional', 'romance', 'nostalgia'] },
  { slot: '16:30', label: '16:30 — romântico', intensities: [2, 3], categories: ['romance', 'sedução leve'] },
  { slot: '20:00', label: '20:00 — mais forte/sedutor', intensities: [3, 4], categories: ['sedução leve', 'romance'] },
]

export function validatePromptSelection({ persona, scenario, speech, outfit, technicalSpec }) {
  const errors = []
  if (!persona) errors.push('Persona é obrigatória')
  if (!scenario) errors.push('Cenário é obrigatório')
  if (!speech) errors.push('Fala é obrigatória')
  if (!outfit) errors.push('Roupa é obrigatória')
  if (!technicalSpec) errors.push('Technical specifications é obrigatória')

  // PF-3 / achado P2 do Codex (16/08) — o gerador MANUAL (PromptGenerator) lista as
  // falas só por language, então o import das 20 falas da filha passa a oferecer
  // "Mi papá es mi ejemplo" para qualquer spec. Casada com uma spec NÃO-companion,
  // buildPrompt a emite como `**fala:**` do protagonista: o defeito da PF-3 espelhado,
  // e criado pelo próprio import. O caminho automático já fail-close nisso; aqui o
  // equivalente é recusar a seleção antes de gerar.
  //
  // Só esta direção é bloqueada. A inversa (fala comum + spec companion) é a que o
  // plano §2.4 decidiu tratar POR DADO (PATCH dos cenários), não por trava: bloqueá-la
  // deixaria o caminho companion manual inutilizável enquanto não houver fala da filha
  // importada no ambiente. Ver PF3-execucao-handoff.md §4.
  //
  // A condição espelha exatamente o `speakerIsCompanion` de buildPrompt: NÃO basta a
  // spec ser companion, o cenário também precisa ter a filha falando. Spec companion
  // + cenário solo (ou `speaker='main'`) faz buildPrompt cair no `**fala:**` simples —
  // e a fala da filha sai como do protagonista do mesmo jeito. (2ª rodada do Codex.)
  //
  // PF-3C: a checagem passa a incluir o PAPEL. Não basta ser cena de acompanhante —
  // uma fala de MÃE numa cena de FILHA (ou vice-versa) é "trocar a fala", que é
  // exatamente o que a decisão do Alex de 17/08 proíbe: o familiar pode falar, mas
  // não pode receber a fala de outro. A tela lista falas só por language, então
  // depois do import das 15 falas de mãe essa troca fica a um clique.
  if (isCompanionSpeech(speech) && technicalSpec && scenario) {
    const papelDaFala = speechRole(speech)
    const papelDaCena = resolveCompanionRole(scenario)
    const cenaTemAcompanhante = isCompanionSpec(technicalSpec) && resolveSpeaker(scenario) === 'companion'
    if (!cenaTemAcompanhante) {
      errors.push(
        `Fala de acompanhante (speech_role=${papelDaFala}) exige spec companion ` +
        '(ex.: Daughter Selfie / Mother Selfie) E um cenário em que quem fala é o ' +
        'acompanhante. Nesta combinação o texto sairia na boca do protagonista.')
    } else if (papelDaFala !== papelDaCena) {
      errors.push(
        `Fala de acompanhante (speech_role=${papelDaFala}) não pode ir para um cenário ` +
        `de acompanhante "${papelDaCena}" — seria trocar a fala (a mãe dizendo o texto ` +
        'da filha, ou o contrário).')
    } else if (companionRoleOfSpec(technicalSpec) !== papelDaCena) {
      // Terceira ponta: fala e cenário podem concordar e a SPEC discordar. Mãe falando
      // numa cena de mãe, mas sob a `Daughter Selfie`, faz o texto técnico desenhar
      // "a beautiful young woman (25-32)" no lugar da mãe idosa e mandar a filha ser a
      // única voz. As três pontas — fala, cenário e spec — têm que concordar.
      // (P2 da revisão do Codex da PF-3C.)
      errors.push(
        `A spec "${technicalSpec.name}" é do acompanhante ` +
        `"${companionRoleOfSpec(technicalSpec)}", mas o cenário é de "${papelDaCena}". ` +
        'O texto técnico descreveria o acompanhante errado.')
    }
  }

  return errors
}

export async function checkAlerts({ pageId, speechId, scenarioId, slotIntensity, speechIntensity }) {
  const alerts = []
  const prompts = await getCollection('generated_prompts')
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const today = now.toISOString().split('T')[0]

  const recentPagePrompts = prompts.filter(p =>
    p.page_id === pageId &&
    new Date(p.production_date) >= sevenDaysAgo
  )

  const speechUsedRecently = recentPagePrompts.some(p => p.speech_id === speechId)
  if (speechUsedRecently) {
    alerts.push({ type: 'warning', message: '⚠️ Esta fala já foi usada nesta página nos últimos 7 dias' })
  }

  const scenarioUsedToday = prompts.filter(p =>
    p.page_id === pageId &&
    p.scenario_id === scenarioId &&
    p.production_date === today
  ).length
  if (scenarioUsedToday >= 2) {
    alerts.push({ type: 'warning', message: '⚠️ Este cenário já foi usado 2+ vezes hoje nesta página' })
  }

  if (slotIntensity && speechIntensity && !slotIntensity.includes(speechIntensity)) {
    alerts.push({ type: 'warning', message: `⚠️ Intensidade ${speechIntensity} não é ideal para este slot (recomendado: ${slotIntensity.join(', ')})` })
  }

  return alerts
}

// ═══════════════════════════════════════════════════════════════
// COERÊNCIA DE HORÁRIO (Phase 14 / TIME-01, TIME-02)
// Mapa dos 11 valores de time_of_day → 4 buckets PT-BR.
// Função pura, case-insensitive/trim via sceneBucket().
// Este mapa é a ENUMERAÇÃO ÚNICA de time_of_day (fonte de verdade):
// filtro de slot, environment_guard e testes leem daqui — nunca de uma cópia.
// ═══════════════════════════════════════════════════════════════

export const TIME_OF_DAY_TO_BUCKET = {
  'sunrise': 'manhã',
  'morning': 'manhã',
  'midday': 'tarde',
  'afternoon': 'tarde',
  'sunset': 'fim-de-tarde',
  'dusk': 'fim-de-tarde',
  'golden hour': 'fim-de-tarde',
  'twilight': 'noite',
  'early evening': 'noite',
  'evening': 'noite',
  'night': 'noite',
}

// PF-2 / FIX 3 — mapa de LUZ por bucket (usado pelo environment_guard).
// Os 4 buckets de TIME_OF_DAY_TO_BUCKET → luz em inglês (o prompt é em inglês).
export const LIGHT_BY_BUCKET = {
  'manhã': 'early morning light — soft golden daylight',
  'tarde': 'bright midday/afternoon light — clear natural sunlight',
  'fim-de-tarde': 'golden hour light — warm orange-pink horizon glow',
  'noite': 'evening/night light — cool ambient with warm artificial sources',
}

export const BUCKET_ORDER = ['manhã', 'tarde', 'fim-de-tarde', 'noite']

export function getAdjacentBuckets(bucket) {
  const idx = BUCKET_ORDER.indexOf(bucket)
  if (idx === -1) return []
  const result = []
  if (idx > 0) result.push(BUCKET_ORDER[idx - 1])
  if (idx < BUCKET_ORDER.length - 1) result.push(BUCKET_ORDER[idx + 1])
  return result
}

// PF-2 / FIX 3 — guarda anti-alucinação ambiental (template do Weuker, 03:850).
// Injeta environment_type + time_of_day (luz por bucket) no prompt: os dois campos
// existem em `scenarios` desde sempre e nunca chegavam ao Veo3, que então inventava
// clima/luz (chuva em cena indoor, sol a pino em cena de sunset).
// Função pura, sem dependências externas — testada via bundle esbuild
// (padrão de generateCaption.test.js). Degrada para null, nunca lança.
export function buildEnvironmentGuard(scenario) {
  const envType = String(scenario?.environment_type || '').trim().toLowerCase()
  const tod = String(scenario?.time_of_day || '').trim().toLowerCase()
  const bucket = TIME_OF_DAY_TO_BUCKET[tod]
  const clauses = []
  if (envType === 'indoor') {
    clauses.push('Indoor environment — dry and enclosed. NEVER add rain, snow, wind, outdoor weather effects or sunlight beams.')
  } else if (envType === 'outdoor') {
    clauses.push('Outdoor environment — natural open-air setting, open sky, no ceiling or walls.')
  }
  if (bucket && LIGHT_BY_BUCKET[bucket]) {
    clauses.push(`Time of day: ${tod} — ${LIGHT_BY_BUCKET[bucket]}.`)
  }
  return clauses.length > 0 ? clauses.join(' ') : null
}

// COERÊNCIA DE FORMALIDADE (Phase 16 / COH-04): FORMALITY_ORDER + getAdjacentFormality
// vivem em ./formality.js desde o Plan 003 (importados/re-exportados no topo).

// ═══════════════════════════════════════════════════════════════
// VARIAÇÃO DE CENA — SCENARIO_TYPE → CAMERA_TYPE (Phase 20 / VAR-05)
// Mapeamento canônico: scenario_type enum → camera_type enum.
// Mora em ./vehicleSpecGuard.js desde a PF-2 (mesmo padrão do Plan 003 com
// formality.js): a guarda de coerência spec×cenário precisa ler o MESMO mapa
// em node puro, sem a cadeia Vite. Importado/re-exportado no topo — a API
// pública daqui não muda.
// ═══════════════════════════════════════════════════════════════

// PF-3B: `family_moment` entra aqui porque isNonSolo é o que dá COTA ao formato —
// o BulkGenerator força entre TARGET_NON_SOLO_MIN e TARGET_NON_SOLO_MAX cenários
// não-solo por run. Fora desta lista, os 33 FAM-* seguiriam no ~1% histórico do
// volume e não haveria dado novo para julgar o formato. Não é cosmético.
export const NON_SOLO_SCENARIO_TYPES = ['situational_character', 'family_moment', 'vehicle', 'movement']

export function isNonSolo(scenario) {
  return NON_SOLO_SCENARIO_TYPES.includes(scenario?.scenario_type)
}

/**
 * pickCompatibleTechSpec — seleciona a spec técnica compatível com o scenario_type.
 *
 * Passo 0 (PF-3C): sendo o alvo `companion`, o PAPEL do acompanhante decide entre as
 *   specs companion — mother→"Mother Selfie", daughter→"Daughter Selfie". Sem isto,
 *   "a primeira spec companion ativa" vira loteria assim que existe mais de uma, e
 *   metade das cenas de mãe sai com o texto que descreve uma filha de 25-32 anos.
 * Passo 1: match direto por camera_type (pós-canonização).
 * Passo 2: fallback substring por nome (transitório — specs com camera_type='').
 * Passo 3: fallback para spec standard ou primeira ativa.
 *
 * @param {string} scenarioType — valor do enum scenario_type
 * @param {Array} technicalSpecs — array de tech specs (todas as ativas + inativas)
 * @param {string|null} [companionRole] — papel do acompanhante da CENA ('' → 'daughter').
 *   Parâmetro OPCIONAL de propósito: a assinatura de 2 args continua válida (há outros
 *   chamadores e testes que a usam) e se comporta como antes da PF-3C.
 * @returns {object|null}
 */
export function pickCompatibleTechSpec(scenarioType, technicalSpecs, companionRole = null) {
  const active = (technicalSpecs || []).filter(t => t.status === 'active')
  const targetCamera = SCENARIO_TYPE_TO_CAMERA_TYPE[scenarioType] || 'standard'

  // Passo 0: desempate por papel entre as specs companion.
  if (targetCamera === 'companion') {
    const role = (companionRole || '').trim() || 'daughter'
    // Spec sem `companion_role` é da filha por default — regra única em companionRoleOfSpec.
    const specRole = companionRoleOfSpec
    const companions = active.filter(t => t.camera_type === 'companion')
    const doPapel = companions.find(t => specRole(t) === role)
    if (doPapel) return doPapel
    // Ainda transitório: spec com `camera_type` vazio, reconhecida pelo NOME. Vem
    // antes do default de papel porque uma "Mother Selfie" sem camera_type descreve
    // o papel certo, e a Daughter Selfie descreve o errado.
    const porNome = active.find(t => !(t.camera_type || '') && new RegExp(role, 'i').test(t.name || ''))
    if (porNome) return porNome
    // Sem spec do papel: cai na de papel vazio/daughter (§3.3 do plano) e só então
    // nos fallbacks de sempre. Degrada, não quebra — mas o texto passa a descrever
    // outro acompanhante, então a Mother Selfie da migration 1700000019 precisa
    // existir e estar ATIVA no ambiente. (Registrado no handoff como risco residual.)
    const doDefault = companions.find(t => specRole(t) === 'daughter')
    if (doDefault) return doDefault
  }

  // Passo 1: match por camera_type (forma canônica)
  const byCamera = active.find(t => t.camera_type === targetCamera)
  if (byCamera) return byCamera

  // Passo 2: fallback substring transitório (specs com camera_type ainda vazio)
  if (targetCamera === 'companion') {
    const role = (companionRole || '').trim() || 'daughter'
    if (role === 'mother') {
      const m = active.find(t => /mother/i.test(t.name || ''))
      if (m) return m
    }
    const r = active.find(t => /daughter/i.test(t.name || ''))
    if (r) return r
  }
  if (targetCamera === 'walk') {
    const r = active.find(t => /walk|action/i.test(t.name || ''))
    if (r) return r
  }
  if (targetCamera === 'dialogue') {
    const r = active.find(t => /dialogue|mini scene/i.test(t.name || ''))
    if (r) return r
  }

  // Passo 3: fallback para spec standard ou primeira ativa
  return active.find(t => t.camera_type === 'standard')
    || active.find(t => /standard/i.test(t.name || ''))
    || active[0]
    || null
}


export function deriveSlotBucket(horario, timeBucketOverride) {
  // (a) Override válido (trim+lowercase, membro do BUCKET_ORDER)
  if (timeBucketOverride != null) {
    const normalized = String(timeBucketOverride).trim().toLowerCase()
    if (normalized && BUCKET_ORDER.includes(normalized)) return normalized
  }
  // (b) Sem horário → null (graceful degradation D-14-04)
  if (horario == null || horario === '') return null
  // (c) Derivar da faixa horária
  const hour = parseInt(String(horario).split(':')[0], 10)
  if (isNaN(hour)) return null
  if (hour >= 5 && hour <= 11) return 'manhã'
  if (hour >= 12 && hour <= 15) return 'tarde'
  if (hour >= 16 && hour <= 18) return 'fim-de-tarde'
  return 'noite'
}

export function sceneBucket(scenario) {
  const tod = scenario?.time_of_day?.trim()?.toLowerCase()
  return TIME_OF_DAY_TO_BUCKET[tod] ?? null
}

/**
 * generateSlotPrompt — caminho único de seleção (pool→filter→draw→buildPrompt).
 *
 * Recebe collections já carregadas e parâmetros de dedup por parâmetro (não faz
 * fetch interno). Garante status==='active' em todos os filtros de falas.
 *
 * @param {object} opts
 * @param {object} opts.persona
 * @param {object|null} opts.page  — null no path persona-only (sem language filter)
 * @param {Array} opts.scenarios
 * @param {Array} opts.speeches
 * @param {Array} opts.outfits
 * @param {Array} opts.technicalSpecs
 * @param {number[]} opts.intensities
 * @param {Set} opts.usedSpeechIds
 * @param {object} opts.usedScenarioCount  — { [scenarioId]: count }
 * @param {boolean} [opts.leanMode]
 * @returns {{ speech, scenario, outfit, techSpec, prompt } | null}
 */
// Teto de repetição de roupa por dia (COH-05 / D-16-09).
const OUTFIT_DAILY_CAP = 2

export function generateSlotPrompt({
  persona,
  page,
  scenarios,
  speeches,
  outfits,
  technicalSpecs,
  intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode = false,
  slotBucket = null,
  // COH-03: array de emotion_categories do slot; [] = sem restrição de emoção (degradação graciosa).
  emotionCategories = [],
  // COH-04: nível de formalidade-alvo do slot (single value); null/'' = sem restrição.
  formality = null,
  // COH-05: mapa { [outfitId]: count } de roupas usadas hoje pelo caller (BulkGenerator).
  usedOutfitCount = {},
  // COH-05: par (dressCode, bucket) do prompt anterior para evitar repetição consecutiva por categoria.
  prevPair = null,
  // Phase 19 / D-08, D-09: IDs de falas salvas na sessão IA atual — têm prioridade (camada 0).
  aiSessionSpeechIds = new Set(),
  // Phase 19 / D-06: quando true, camada de repetidas entra se todas as demais retornarem vazio.
  allowRepeat = false,
}) {
  // 1. Filtro archetype+fallback (Phase 10 / D-02) — preservado em todos os pools.
  const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
  const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
  const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios

  // PF-3 / PF-3C: as falas de ACOMPANHANTE (filha, mãe, …) vivem no MESMO recordset
  // `speeches`, marcadas com `speech_role`. O isolamento vale nos DOIS sentidos:
  //   • TODAS elas saem do pool geral — senão "Mi papá es mi ejemplo" (ou
  //     "Mi hijo es mi orgullo") sairia na boca do protagonista numa cena solo;
  //   • elas formam o companionPool do PAPEL da cena, o único pool permitido sob
  //     spec companion (§2 do plano da PF-3C).
  // Enquanto nenhum registro estiver marcado (estado anterior ao import),
  // isCompanionSpeech é sempre false e os pools abaixo são idênticos ao anterior.

  // Falas: SEMPRE com status==='active' (corrige bug do path página do Bulk).
  // Filtro de language só quando há página (path persona-only não tem language).
  let matchSpeeches, fallbackSpeeches
  if (page) {
    matchSpeeches = speeches.filter(s => s.language === page.language && s.archetype === persona.archetype && s.status === 'active' && !isCompanionSpeech(s))
    fallbackSpeeches = speeches.filter(s => s.language === page.language && !s.archetype && s.status === 'active' && !isCompanionSpeech(s))
  } else {
    matchSpeeches = speeches.filter(s => s.archetype === persona.archetype && s.status === 'active' && !isCompanionSpeech(s))
    fallbackSpeeches = speeches.filter(s => !s.archetype && s.status === 'active' && !isCompanionSpeech(s))
  }

  // Pool de acompanhante (PF-3 §2.3, generalizado na PF-3C): mesma regra de
  // language/status do pool normal. `companionPool(papel)` recorta por papel — quem
  // decide o papel é o CENÁRIO sorteado (etapa 3c), então o recorte é tardio.
  const companionSpeeches = speeches.filter(s =>
    isCompanionSpeech(s) && s.status === 'active' && (!page || s.language === page.language)
  )
  const companionPool = (role) => companionSpeeches.filter(s => speechRole(s) === role)
  // poolSpeeches é a UNIÃO (específicas + genéricas; pools disjuntos, concat = união sem dups).
  // Usada SÓ pelo null-check, pela camada 0 IA e pela camada de repetidas. A ladder de seleção
  // roda via pickLadder(matchSpeeches) primeiro e só cai em pickLadder(fallbackSpeeches) quando
  // as específicas esgotam por dedup (específica-primeiro, genérica-top-up).
  const poolSpeeches = [...matchSpeeches, ...fallbackSpeeches]

  const matchOutfits = outfits.filter(o => o.archetype === persona.archetype && o.status === 'active')
  const fallbackOutfits = outfits.filter(o => !o.archetype && o.status === 'active')
  const poolOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits

  // CR-01 / VAR-05: a spec técnica é escolhida APÓS o sorteio do cenário (etapa 5),
  // via pickCompatibleTechSpec — aqui só validamos que existe ao menos uma spec ativa.
  const hasActiveTechSpec = (technicalSpecs || []).some(t => t.status === 'active')

  // 2. Null-check: pool insuficiente → retornar null.
  // PF-3: basta UM dos pools de fala (geral ou de acompanhante) ter conteúdo — qual
  // deles se aplica só é decidido depois do sorteio do cenário/spec (etapa 3c).
  if (!poolScenarios.length || (!poolSpeeches.length && !companionSpeeches.length) || !poolOutfits.length || !hasActiveTechSpec) return null

  // 3. Pool de cenários disponíveis: limitar repetição a 2 por dia.
  let availableScenarios = poolScenarios.filter(s => (usedScenarioCount[s.id] || 0) < 2)
  if (availableScenarios.length === 0) availableScenarios = poolScenarios

  // slotEmotions vive aqui (e não na etapa 4) porque pickLadder — usada logo abaixo
  // para provar candidatos — a lê por closure.
  const slotEmotions = Array.isArray(emotionCategories) ? emotionCategories : []

  // viavel(cenário): este cenário CONSEGUE gerar um prompt?
  //
  // A prova é EXATA: usa `selecionarFalas`, a mesma função que faz a seleção de verdade,
  // então leva em conta dedup, ladder de emoção/intensidade, camada 0 IA e repetidas.
  // Uma checagem por `pool.length` erraria o caso mais comum em produção — o pool tem
  // falas, mas todas já usadas. Sem isso o sorteio vira loteria de um tiro só: sai o
  // cenário companion, o pool da filha não tem fala utilizável, e a função devolve null
  // mesmo havendo cenário solo perfeitamente gerável — o Bulk perde o slot à toa.
  //
  // 'conflict' (speaker='main' sob spec companion) e 'none' nunca geram: ficam de fora.
  // Memoizado por referência porque o ladder de bucket abaixo consulta o mesmo cenário
  // em mais de uma camada.
  const memoViab = new Map()
  const viavel = (s) => {
    if (!memoViab.has(s)) {
      const pool = classifyScenarioPool(s, technicalSpecs)
      // PF-3C: a prova roda no pool do PAPEL da cena — provar no pool errado
      // devolveria "viável" para uma cena de mãe só porque há fala de filha.
      memoViab.set(s, (pool === 'conflict' || pool === 'none')
        ? false
        : selecionarFalas(companionRoleOfPool(pool)).availableSpeeches.length > 0)
    }
    return memoViab.get(s)
  }

  // 3b. Sub-filtro de bucket (Phase 14 / TIME-02) × viabilidade (PF-3).
  //
  // A coerência de horário continua sendo a preferência: bucket exato, depois
  // adjacentes, depois qualquer cena. O que mudou é que a viabilidade é aplicada DENTRO
  // de cada camada, e não depois do estreitamento. Antes, um bucket exato composto só de
  // cenas companion sem fala de filha disponível prendia a seleção nele e devolvia null
  // — mesmo havendo cena adjacente perfeitamente gerável. (P2 da 5ª rodada do Codex.)
  //
  // Ordem: exato-viável → adjacente-viável → qualquer-viável → (nada viável) exato →
  // adjacente → pool completo, que é exatamente o comportamento anterior como piso.
  // Só se abre mão do horário quando a alternativa é não gerar nada.
  if (slotBucket) {
    const adj = getAdjacentBuckets(slotBucket)
    const exato = availableScenarios.filter(s => sceneBucket(s) === slotBucket)
    const adjacente = availableScenarios.filter(s => adj.includes(sceneBucket(s)))
    const camadas = [
      exato.filter(viavel), adjacente.filter(viavel), availableScenarios.filter(viavel),
      exato, adjacente,
    ]
    const escolhida = camadas.find(c => c.length > 0)
    if (escolhida) availableScenarios = escolhida
    // else: pool completo inalterado (inclui cenas sem bucket)
  } else {
    // Sem bucket de slot: preferir viáveis, sem nunca esvaziar o conjunto.
    const viaveis = availableScenarios.filter(viavel)
    if (viaveis.length > 0) availableScenarios = viaveis
  }

  // 3c. PF-3 — o sorteio do CENÁRIO e a escolha da SPEC vêm ANTES da fala.
  // Até aqui a fala era sorteada primeiro; mas quem pode falar (pai ou filha) é
  // função do cenário e da spec, então a ordem tinha que ser cenário → spec → fala.
  // A viabilidade já foi aplicada na etapa 3b; aqui é só o sorteio.
  // `availableScenarios` nunca está vazio neste ponto (fallback da etapa 3).
  const scenario = availableScenarios[Math.floor(Math.random() * availableScenarios.length)]

  // CR-01 / VAR-05: spec compatível com o scenario_type do cenário sorteado.
  // scenario_type vazio/desconhecido → pickCompatibleTechSpec cai para standard;
  // pickDefaultTechSpec é o último fallback (paridade com o comportamento anterior).
  // PF-3C: o papel do acompanhante entra aqui — com duas specs companion ativas,
  // "a primeira ativa" mandaria metade das cenas de mãe para a Daughter Selfie.
  const techSpec = pickCompatibleTechSpec(scenario?.scenario_type, technicalSpecs, resolveCompanionRole(scenario))
    || pickDefaultTechSpec(technicalSpecs)
  if (!techSpec) return null

  // Mesma regra que buildPrompt usa para decidir isCompanion — helper único.
  const specIsCompanion = isCompanionSpec(techSpec)
  const speakerOfScene = resolveSpeaker(scenario)

  // Guard fail-closed (§2.4) — invariante: sob spec companion, TODA fala emitida
  // pertence ao pool do PAPEL do acompanhante. Cenário que declara o protagonista
  // falando (ou um tipo de cena sem acompanhante) sob spec companion é conflito de
  // dados: não se gera nada, e nunca se cai na ladder masculina. Correção é por PATCH.
  if (specIsCompanion && speakerOfScene !== 'companion') {
    console.warn(`[promptEngine] PF-3: cenário ${scenario?.id ?? '?'} (${scenario?.scenario_code ?? scenario?.scenario_name ?? '?'}) ` +
      `tem speaker="${speakerOfScene}" sob spec companion "${techSpec.name}" — prompt não gerado (fail-closed).`)
    return null
  }
  // PF-3C: null = pool geral (voz do protagonista); string = pool daquele papel.
  const companionRole = specIsCompanion && speakerOfScene === 'companion'
    ? resolveCompanionRole(scenario)
    : null

  // 4. Pool de falas disponíveis com fallbacks em camadas (COH-03 + ladder de intensidade existente).
  //
  // Camada 0 (Phase 19 / D-08, D-09, D-10): Falas IA da sessão que passam nos filtros de slot.
  //   Se alguma fala IA elegível existe, é usada diretamente e a ladder abaixo é ignorada.
  //
  // Quando emotionCategories tem itens, a ladder relaxa INTENSIDADE antes de EMOÇÃO (D-16-06):
  //   1. emoção ∩ intensidade ∩ !usedSpeechIds
  //   2. emoção ∩ intensidade±1 ∩ !usedSpeechIds (afrouxa intensidade, mantém emoção+dedup)
  //   3. emoção ∩ !usedSpeechIds (afrouxa intensidade completamente, mantém emoção+dedup)
  //   4. !usedSpeechIds (pool todo com dedup — D-04/D-09: dedup SEMPRE exceto na camada de repetidas)
  //
  // Quando emotionCategories está vazio/ausente, a ladder de intensidade pura é preservada:
  //   1. intensidade ∩ !usedSpeechIds
  //   2. !usedSpeechIds (pool todo com dedup)
  //
  // Camada de repetidas (Phase 19 / D-06): só quando allowRepeat=true e todas as camadas acima
  //   retornaram vazio. Ordena por use_count crescente, empate por last_used_at crescente (vazio=0).
  // Nota: se allowRepeat=false e o pool deduplicado esgotar, availableSpeeches ficará vazio
  //   e generateSlotPrompt retorna null (D-07: gera só o que dá e para).
  // (slotEmotions foi declarada antes da etapa 3c — a ladder é usada lá para provar candidatos.)

  // pickLadder(pool): roda a ladder de camadas SOBRE o pool recebido (em vez de poolSpeeches)
  // e retorna o array candidato. Closures slotEmotions/intensities/usedSpeechIds vêm do escopo.
  // Lógica preservada EXATAMENTE; só o pool de entrada é parametrizado (específica-primeiro).
  // PF-3: içada para o escopo da função — a MESMA ladder roda no daughterPool.
  // Declaração de função (não arrow const) porque é HASTEADA: a etapa 3c a chama
  // antes deste ponto do arquivo para provar a viabilidade de cada cenário candidato.
  function pickLadder(pool) {
    let avail
    if (slotEmotions.length > 0) {
      // COH-03: ladder com eixo emoção — dedup (D-04/D-09) mantido em TODAS as camadas
      // WR-01: clamp ao range válido [1,4] — evita incluir intensity_level 0/negativo/5 na camada 2
      const intensitiesExpanded = [...new Set(intensities.flatMap(i => [i - 1, i, i + 1]).filter(v => v >= 1 && v <= 4))]

      // Camada 1: emoção ∩ intensidade ∩ !used
      avail = pool.filter(s =>
        slotEmotions.includes(s.emotion_category) && intensities.includes(s.intensity_level) && !usedSpeechIds.has(s.id)
      )
      // Camada 2: emoção ∩ intensidade±1 ∩ !used (afrouxa intensidade)
      if (avail.length === 0) {
        avail = pool.filter(s =>
          slotEmotions.includes(s.emotion_category) && intensitiesExpanded.includes(s.intensity_level) && !usedSpeechIds.has(s.id)
        )
      }
      // Camada 3: emoção ∩ !used (afrouxa intensidade completamente)
      if (avail.length === 0) {
        avail = pool.filter(s =>
          slotEmotions.includes(s.emotion_category) && !usedSpeechIds.has(s.id)
        )
      }
      // Camada 4: pool todo ∩ !used (D-04/D-09: dedup mantido)
      if (avail.length === 0) {
        avail = pool.filter(s => !usedSpeechIds.has(s.id))
      }
    } else {
      // Ladder de intensidade pura (comportamento original, preservado quando emotionCategories=[])
      // Dedup (D-04/D-09) mantido em TODAS as camadas
      // Camada 1: intensidade ∩ !used
      avail = pool.filter(s => !usedSpeechIds.has(s.id) && intensities.includes(s.intensity_level))
      // Camada 2: pool todo ∩ !used (afrouxa intensidade)
      if (avail.length === 0) avail = pool.filter(s => !usedSpeechIds.has(s.id))
    }
    return avail
  }

  // [Camada de repetidas — D-06] Ordenação parametrizada pelo pool (PF-3): menos usada
  // primeiro, empate por last_used_at mais antigo. Antes lia poolSpeeches direto; agora
  // recebe o pool para que o caminho companion repita falas DA FILHA, nunca as do pai.
  // Também hasteada, pelo mesmo motivo de pickLadder.
  function repeatOrder(pool) {
    const dateOrMin = s => s.last_used_at ? new Date(s.last_used_at).getTime() : 0
    // Falas sorteadas apenas nesta sessão ainda têm use_count local 0 (só atualiza no save).
    // Contam como 1 uso "agora": empatam com as menos usadas do banco mas ordenam por último
    // (D-06: menos usada primeiro, empate por last_used_at mais antigo).
    const effCount = s => s.use_count > 0 ? s.use_count : 1
    const effDate = s => s.use_count > 0 ? dateOrMin(s) : Number.MAX_SAFE_INTEGER
    return pool
      .filter(s => usedSpeechIds.has(s.id))
      .sort((a, b) => (effCount(a) - effCount(b)) || (effDate(a) - effDate(b)))
  }

  // selecionarFalas — TODA a seleção de fala num só lugar, hasteada.
  //
  // Existe como função (e não inline) porque é chamada DUAS vezes com propósitos
  // diferentes: na etapa 3c para PROVAR que um cenário candidato consegue gerar, e
  // aqui para selecionar de verdade. Como é a mesma função nos dois usos, a prova é
  // exata — inclui dedup, ladder de emoção/intensidade, camada 0 IA e repetidas.
  // Uma aproximação por `pool.length` erraria justamente o caso do pool esgotado por
  // dedup. É pura e sem efeito colateral, então chamá-la para provar não custa nada
  // além de CPU (pools são de centenas de itens, candidatos são dezenas).
  function selecionarFalas(role) {
    let availableSpeeches = []
    let repeatLayerActive = false

    if (role) {
      // ── Caminho companion (PF-3 §2.3, por PAPEL desde a PF-3C) ──────────────
      // MESMA ladder, outro pool. A camada 0 (falas IA da sessão) é ignorada aqui:
      // as falas geradas por IA na sessão pertencem ao pool geral (voz do pai) e não
      // carregam `speech_role`. Decisão v1 — declarada na UI/operação e medida na
      // validação de staging (§2.2 do plano da PF-3).
      const doPapel = companionPool(role)
      const papelMatch = doPapel.filter(s => s.archetype === persona.archetype)
      const papelFallback = doPapel.filter(s => !s.archetype)
      availableSpeeches = pickLadder(papelMatch)
      if (availableSpeeches.length === 0) availableSpeeches = pickLadder(papelFallback)
      if (availableSpeeches.length === 0 && allowRepeat) {
        // Repetidas ficam DENTRO do archetype, igual ao pool geral (que repete sobre
        // poolSpeeches = match ∪ fallback, já filtrado). Passar o pool cru deixava
        // entrar fala marcada com archetype de OUTRA persona — justamente a que as
        // duas ladders acima acabaram de excluir.
        availableSpeeches = repeatOrder([...papelMatch, ...papelFallback])
        repeatLayerActive = true
      }
      // Fail-closed (§2.4): pool do papel vazio ou esgotado → nada. NUNCA cai no
      // pool de OUTRO papel nem na ladder masculina, mesmo com centenas de falas
      // do pai (ou da filha) disponíveis.
      return { availableSpeeches, repeatLayerActive }
    }

    // ── Caminho normal (inalterado) ─────────────────────────────────────────
    // [Camada 0 — D-08, D-09, D-10] Falas IA da sessão (prioridade máxima)
    let speechLayerResolved = false
    if (aiSessionSpeechIds.size > 0) {
      const aiPool = poolSpeeches.filter(s => aiSessionSpeechIds.has(s.id) && !usedSpeechIds.has(s.id))
      // D-10: respeita filtros de slot normais (emoção + intensidade)
      const aiFiltered = slotEmotions.length > 0
        ? aiPool.filter(s => slotEmotions.includes(s.emotion_category) && intensities.includes(s.intensity_level))
        : aiPool.filter(s => intensities.includes(s.intensity_level))
      if (aiFiltered.length > 0) {
        availableSpeeches = aiFiltered
        speechLayerResolved = true
      }
    }

    if (!speechLayerResolved) {
      // Específica-primeiro: roda a ladder no pool ESPECÍFICO (archetype). Se esgotou por dedup
      // (ou matchSpeeches vazio desde o início), roda a MESMA ladder no pool GENÉRICO (top-up).
      availableSpeeches = pickLadder(matchSpeeches)
      if (availableSpeeches.length === 0) availableSpeeches = pickLadder(fallbackSpeeches)

      // [Camada de repetidas — D-06] Só ativa com allowRepeat=true quando ladder normal esgota.
      // Com allowRepeat=false e pool esgotado, availableSpeeches=[]: generateSlotPrompt retorna null (D-07).
      if (availableSpeeches.length === 0 && allowRepeat) {
        availableSpeeches = repeatOrder(poolSpeeches)
        repeatLayerActive = true
      }
    }

    return { availableSpeeches, repeatLayerActive }
  }

  const { availableSpeeches, repeatLayerActive } = selecionarFalas(companionRole)

  // 5. Sortear aleatoriamente dos pools disponíveis.
  // D-06: na camada de repetidas a seleção é determinística (menos usada primeiro) — sem random.
  const speech = repeatLayerActive
    ? availableSpeeches[0]
    : availableSpeeches[Math.floor(Math.random() * availableSpeeches.length)]

  // D-07: pool de falas esgotado sem allowRepeat → retornar null (gera só o que dá e para).
  // (PF-3: cenário e techSpec já foram sorteados na etapa 3c, antes da fala.)
  if (!speech) return null

  // 5b. Pipeline de seleção de outfit com fallback auto-desativável (COH-04 + COH-05 / D-16-11).
  //
  // Caller (BulkGenerator — plan 16-04) deve:
  //   - Passar usedOutfitCount = { [outfit.id]: count } e incrementar após cada prompt.
  //   - Passar prevPair = { dressCode: prev.outfit.dress_code, bucket: sceneBucket(prev.scenario) }.
  //   - Passar formality = slot.formality (nível-alvo do slot, string ou null).
  //
  // Quando formality falsy ou dress_code ausentes → pula restrição de formalidade (D-16-08).
  // Quando usedOutfitCount {} e prevPair null → equivalente ao sorteio aleatório do poolOutfits.

  // (a) Base: pool de roupas com archetype/fallback já resolvido
  let availableOutfits = poolOutfits

  // (b) Teto de repetição diária (D-16-09): OUTFIT_DAILY_CAP usos por dia por roupa.
  const belowCap = availableOutfits.filter(o => (usedOutfitCount[o.id] || 0) < OUTFIT_DAILY_CAP)
  if (belowCap.length > 0) availableOutfits = belowCap
  // else: auto-desativação — mantém availableOutfits inalterado (todas abaixo + acima do teto)

  // (c) Formalidade do slot (D-16-07/08 + banda do Plan 003): exato → vizinho → inalterado.
  // `formality` pode ser nível único ("formal") ou banda ("formal,black-tie") — ver formality.js.
  availableOutfits = filterByFormality(availableOutfits, formality)

  // (d) Anti-repetição de par consecutivo (dress_code, bucket) por categoria (D-16-10).
  if (prevPair) {
    const sceneBkt = sceneBucket(scenario)
    const filtered = availableOutfits.filter(o =>
      !(o.dress_code === prevPair.dressCode && sceneBkt === prevPair.bucket)
    )
    if (filtered.length > 0) availableOutfits = filtered
    // else: auto-desativação — mantém availableOutfits (fallback, D-16-11)
  }

  // (e) Sorteio do outfit do pool resultante (nunca undefined quando poolOutfits.length>0).
  const outfit = availableOutfits[Math.floor(Math.random() * availableOutfits.length)]

  // 6. Construir prompt.
  const { prompt, caption } = buildPrompt({ persona, scenario, speech, outfit, technicalSpec: techSpec, leanMode })

  return { speech, scenario, outfit, techSpec, prompt, caption }
}

export async function generateRandomPrompt(pageId, effectiveSlots) {
  const pages = await getCollection('pages')
  const page = pages.find(p => p.id === pageId)
  if (!page) return null

  const personas = await getCollection('personas')
  const scenarios = await getCollection('scenarios')
  const speeches = await getCollection('speeches')
  const outfits = await getCollection('outfits')
  const technicalSpecs = await getCollection('technical_specs')

  const persona = personas.find(p => p.id === page.persona_id)
  if (!persona) return null

  // Calcular o slot mais próximo da hora atual usando effectiveSlots (ENG-04/ENG-05).
  // Fallback para SLOT_DEFAULTS quando effectiveSlots estiver vazio ou undefined.
  const slots = Array.isArray(effectiveSlots) && effectiveSlots.length > 0
    ? effectiveSlots
    : SLOT_DEFAULTS

  const now = new Date()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const closestSlot = slots.reduce((best, s) => {
    const [h, m] = String(s.slot || '').split(':').map(Number)
    if (!Number.isFinite(h)) return best
    const slotMinutes = h * 60 + (m || 0)
    const diff = Math.abs(slotMinutes - nowMinutes)
    const bestDiff = Math.abs((() => {
      const [bh, bm] = String(best.slot || '').split(':').map(Number)
      return Number.isFinite(bh) ? (bh * 60 + (bm || 0)) - nowMinutes : Infinity
    })())
    return diff < bestDiff ? s : best
  }, slots[0])

  const intensities = closestSlot.intensities && closestSlot.intensities.length > 0
    ? closestSlot.intensities
    : [1, 2]
  const emotionCategories = closestSlot.categories || []
  const slotBucket = deriveSlotBucket(closestSlot.slot)

  const result = generateSlotPrompt({
    persona,
    page,
    scenarios,
    speeches,
    outfits,
    technicalSpecs,
    intensities,
    usedSpeechIds: new Set(),
    usedScenarioCount: {},
    slotBucket,
    emotionCategories,
    allowRepeat: true,
  })

  if (!result) return null

  return { page, persona, ...result }
}
