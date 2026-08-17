import { personaAppearance } from './personaText.js'
import { generateCaption, sceneBucket, getAdjacentBuckets, isCompanionSpeech } from './promptEngine.js' // reuso read-only (legenda ES + bucket helpers + predicado PF-3/PF-3C)
import { filterByFormality } from './formality.js' // reuso read-only (formalidade de outfit)

// Linguagem só-de-vídeo que vaza pro prompt de imagem via o texto de aparência
// compartilhado (personas se descrevem para VÍDEO: "filmed on an iPhone"). Numa
// FOTO isso soa errado — reescreve para pista de autenticidade de foto (mantém o
// intento "pessoa real, nunca CGI"). Só afeta o fallback sem handle.
function sanitizeAppearanceForImage(text) {
  return String(text || '')
    .replace(/filmed on an?\s+iphone/gi, 'photographed on a phone camera')
    .replace(/filmed on an?\s+phone(?:\s+camera)?/gi, 'photographed on a phone camera')
}

// Cláusulas de negative que suprimiriam um overlay de texto INTENCIONAL. No kind
// 'quote' gravamos um overlay em espanhol de propósito, então elas precisam sair
// do negative (senão "never add text overlay" / "text" / "caption" brigam com o
// positive). No 'photo' o negative fica intacto. \b protege "texture" etc.
const OVERLAY_SUPPRESSORS = /\b(texts?|captions?|overlays?|typography|lettering|words|writing)\b/i

export function buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech = null, kind = 'photo' }) {
  const handle = (persona?.flow_character_handle || '').trim()
  const subject = handle ? `@${handle}` : sanitizeAppearanceForImage(personaAppearance(persona))
  const aspect = imageSpec?.aspect_ratio || '4:5'

  // Cena foregrounded (plan 008): entra logo após a abertura, antes da
  // descrição física, pra o modelo pesar o contexto — senão a cena fica
  // soterrada em ~80 palavras de aparência e a imagem sai genérica/sem
  // relação com a página. Sem cena (single mode com scenario null), abre normal.
  const setting = scenario?.scenario_description // cena + luz
  const opening = setting
    ? `Photorealistic portrait photograph ${setting}, of ${subject}`
    : `Photorealistic portrait photograph of ${subject}`
  const parts = [
    opening,
    outfit?.outfit_description,
    gesture?.gesture_text,          // gancho de oferta voltado ao espectador
    imageSpec?.style_text,          // framing/mood/grade fixos (inglês)
    `${aspect} vertical portrait --ar ${aspect}`,
  ].filter(Boolean)
  let positive = parts.join(', ')

  if (kind === 'quote' && speech?.speech_text) {
    positive += `\n\nText overlay (Spanish, elegant, high-contrast, centered): "${speech.speech_text}"`
  }

  let negative = [imageSpec?.negative_text, persona?.negative_rules].filter(Boolean).join(', ')
  if (kind === 'quote') {
    negative = negative.split(',').map(s => s.trim()).filter(s => s && !OVERLAY_SUPPRESSORS.test(s)).join(', ')
  }
  const caption = generateCaption(speech || {})

  const prompt = [
    `# Prompt de Imagem — ${persona?.persona_name ?? ''} | ${scenario?.scenario_name ?? ''} (${kind})`,
    positive,
    `Negative: ${negative}`,
  ].join('\n\n')

  return { prompt, caption }
}

/**
 * generateImageSlotPrompt — seleção pura p/ prompt de imagem em bulk (Task 2.1).
 *
 * Mirror SIMPLIFICADO de generateSlotPrompt (promptEngine.js): pool→filter→draw→
 * buildImagePrompt. Recebe collections já carregadas (nenhum fetch interno).
 * Sem techSpec, sem camadas AI-session/repeat, sem cap de outfit usado, sem prevPair
 * — este é o engine de IMAGEM, não o de vídeo (ver task-2.1-brief.md).
 *
 * @param {object} opts
 * @param {object} opts.persona
 * @param {object|null} [opts.page] — null no path persona-only (sem filtro de language)
 * @param {Array} opts.scenarios
 * @param {Array} opts.outfits
 * @param {Array} opts.gestures
 * @param {Array} opts.imageSpecs
 * @param {Array} [opts.speeches]
 * @param {'photo'|'quote'} [opts.kind]
 * @param {string|string[]|null} [opts.formality]
 * @param {string[]} [opts.emotionCategories]
 * @param {number[]} [opts.intensities]
 * @param {object} [opts.usedScenarioCount] — { [scenarioId]: count }
 * @param {string|null} [opts.slotBucket]
 * @returns {{ scenario, outfit, gesture, speech, imageSpec, prompt, caption } | null}
 */
export function generateImageSlotPrompt({
  persona,
  page = null,
  scenarios,
  outfits,
  gestures,
  imageSpecs,
  speeches = [],
  kind = 'photo',
  formality = null,
  emotionCategories = [],
  intensities = [],
  usedScenarioCount = {},
  slotBucket = null,
}) {
  // 1. Pool de cenários (archetype + fallback).
  const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
  const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
  const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
  if (!poolScenarios.length) return null

  // 2. Pool de roupas (archetype + fallback).
  const matchOutfits = outfits.filter(o => o.archetype === persona.archetype && o.status === 'active')
  const fallbackOutfits = outfits.filter(o => !o.archetype && o.status === 'active')
  const poolOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
  if (!poolOutfits.length) return null

  // 3. Gestos ativos.
  const activeGestures = gestures.filter(g => g.status === 'active')
  if (!activeGestures.length) return null

  // 4. Specs de imagem ativas.
  const activeSpecs = imageSpecs.filter(s => s.status === 'active')
  if (!activeSpecs.length) return null
  const imageSpec = activeSpecs[Math.floor(Math.random() * activeSpecs.length)]

  // 5. Cenários disponíveis: prioriza usedScenarioCount < 2; sem excedentes, usa o pool todo.
  let availableScenarios = poolScenarios.filter(s => (usedScenarioCount[s.id] || 0) < 2)
  if (availableScenarios.length === 0) availableScenarios = poolScenarios

  // Sub-filtro de bucket: bucket exato → buckets adjacentes → pool inalterado.
  if (slotBucket) {
    const exactBucket = availableScenarios.filter(s => sceneBucket(s) === slotBucket)
    if (exactBucket.length > 0) {
      availableScenarios = exactBucket
    } else {
      const adj = getAdjacentBuckets(slotBucket)
      const adjacentBucket = availableScenarios.filter(s => adj.includes(sceneBucket(s)))
      if (adjacentBucket.length > 0) availableScenarios = adjacentBucket
      // else: pool inalterado (camada 3 — inclui cenas sem bucket)
    }
  }

  // 6. Roupas: formalidade-alvo do slot (exato → vizinho → inalterado); sem cap/prevPair.
  const availableOutfits = filterByFormality(poolOutfits, formality)

  // 7. Fala — só para kind === 'quote'; ladder simples (emoção/intensidade).
  let speech = null
  if (kind === 'quote') {
    // PF-3: a imagem de citação é sempre do protagonista sozinho — não existe
    // acompanhante em quadro aqui (imageEngine não tem camera_type). Fala com
    // `speech_role` NUNCA pode entrar: viraria um overlay "Mi papá…" sobre a foto do
    // próprio pai. (Achado da 2ª rodada do Codex, 16/08.)
    // PF-3C: o filtro é por speech_role PREENCHIDO, não por 'daughter' — senão as 15
    // falas de mãe passam a virar overlay "Mi hijo es mi orgullo" na foto dele.
    let matchSpeeches, fallbackSpeeches
    if (page) {
      matchSpeeches = speeches.filter(s => s.language === page.language && s.archetype === persona.archetype && s.status === 'active' && !isCompanionSpeech(s))
      fallbackSpeeches = speeches.filter(s => s.language === page.language && !s.archetype && s.status === 'active' && !isCompanionSpeech(s))
    } else {
      matchSpeeches = speeches.filter(s => s.archetype === persona.archetype && s.status === 'active' && !isCompanionSpeech(s))
      fallbackSpeeches = speeches.filter(s => !s.archetype && s.status === 'active' && !isCompanionSpeech(s))
    }
    const poolSpeeches = [...matchSpeeches, ...fallbackSpeeches]
    const slotEmotions = Array.isArray(emotionCategories) ? emotionCategories : []

    // Camada 1: emoção ∩ intensidade (ou só intensidade quando sem emoção).
    let availableSpeeches = slotEmotions.length
      ? poolSpeeches.filter(s => slotEmotions.includes(s.emotion_category) && intensities.includes(s.intensity_level))
      : poolSpeeches.filter(s => intensities.includes(s.intensity_level))

    // Camada 2: relaxa — emoção (qualquer intensidade) ou pool todo.
    if (availableSpeeches.length === 0) {
      availableSpeeches = slotEmotions.length
        ? poolSpeeches.filter(s => slotEmotions.includes(s.emotion_category))
        : poolSpeeches
    }

    if (availableSpeeches.length === 0) return null // quote exige fala
    speech = availableSpeeches[Math.floor(Math.random() * availableSpeeches.length)]
  }

  // 8. Sorteio aleatório dos pools disponíveis.
  const scenario = availableScenarios[Math.floor(Math.random() * availableScenarios.length)]
  const outfit = availableOutfits[Math.floor(Math.random() * availableOutfits.length)]
  const gesture = activeGestures[Math.floor(Math.random() * activeGestures.length)]

  // 9. Construir prompt.
  const finalSpeech = kind === 'quote' ? speech : null
  const { prompt, caption } = buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech: finalSpeech, kind })

  return { scenario, outfit, gesture, speech: finalSpeech, imageSpec, prompt, caption }
}
