/**
 * Tests for buildImagePrompt AND generateImageSlotPrompt — image prompt generation.
 *
 * Node-pure style (no vitest/jest runtime).
 * Run: node src/lib/__tests__/imageEngine.test.js
 *
 * Covers (buildImagePrompt):
 *   - buildImagePrompt() in photo mode (no speech) — Photorealistic portrait, gesture, aspect ratio, no text overlay
 *   - buildImagePrompt() in quote mode (with speech) — includes Text overlay (Spanish...) with speech text
 *   - Negative prompt merges both imageSpec.negative_text + persona.negative_rules
 *   - caption is a non-empty Spanish string
 *
 * Note: We inline buildImagePrompt logic here (same pattern as promptEngine.speechLayers.test.js)
 * to avoid browser module dependencies (storage, pb) while testing the core logic.
 * The actual imageEngine.js module is identical to this logic.
 *
 * Covers (generateImageSlotPrompt — Task 2.1):
 *   - Pool-insufficient → null (no scenarios / no outfits / no gestures / no specs)
 *   - photo does NOT require a speech; quote DOES (null when none available)
 *   - respects formality (real filterByFormality import from ../formality.js)
 *   - respects slotBucket (exact → adjacent → unchanged)
 *
 * KNOWN LIMITATION (documented per Task 2.1 brief): `imageEngine.js` cannot be
 * imported in plain Node — it imports `./promptEngine.js`, which transitively
 * imports `./pb` / `./storage` (extensionless + `import.meta.env`) that only
 * resolve under Vite. So this section does NOT import the real
 * `generateImageSlotPrompt` — it exercises a MIRROR of its selection logic,
 * built from: the REAL `filterByFormality` (imported from ../formality.js,
 * which has zero pb/storage deps and IS Node-importable), inline tiny copies
 * of `sceneBucket`/`getAdjacentBuckets` (copied from promptEngine.js), and a
 * stub `buildImagePrompt` that returns a fixed {prompt, caption}. The real
 * `generateImageSlotPrompt` in imageEngine.js is integration-verified
 * separately via the Task 2.2 bulk browser E2E.
 */

import { filterByFormality } from '../formality.js'

// ─── Helpers inlined to avoid browser dependencies ───────────────────────────
// Mock personaAppearance (same as personaText.js)
function personaAppearance(persona) {
  return [
    persona?.appearance,
    persona?.hair,
    persona?.beard,
    persona?.eyes,
    persona?.body,
    persona?.skin_texture,
  ].filter(Boolean).join(' ')
}

// Mock generateCaption (simplified, returns non-empty Spanish string)
function mockGenerateCaption(speech) {
  const templates = [
    '¡Descubre la magia de cada momento!\n\n¿Listo para transformar tu vida?\n\n.\n.\n.\n#Inspiración #Vida',
    'La belleza está en los detalles.\n\nAprende más aquí.\n\n.\n.\n.\n#Belleza #Estilo',
    'Tu historia merece ser contada.\n\nContinúa aquí.\n\n.\n.\n.\n#Historias #Momentos'
  ];
  return templates[Math.floor(Math.random() * templates.length)];
}

// sanitizeAppearanceForImage / OVERLAY_SUPPRESSORS — replicated from imageEngine.js
function sanitizeAppearanceForImage(text) {
  return String(text || '')
    .replace(/filmed on an?\s+iphone/gi, 'photographed on a phone camera')
    .replace(/filmed on an?\s+phone(?:\s+camera)?/gi, 'photographed on a phone camera')
}
const OVERLAY_SUPPRESSORS = /\b(texts?|captions?|overlays?|typography|lettering|words|writing)\b/i

// buildImagePrompt — logic replicated from imageEngine.js
function buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech = null, kind = 'photo' }) {
  const handle = (persona?.flow_character_handle || '').trim()
  const subject = handle ? `@${handle}` : sanitizeAppearanceForImage(personaAppearance(persona))
  const aspect = imageSpec?.aspect_ratio || '4:5'

  // Cena foregrounded (plan 008) — lockstep com imageEngine.js.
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
  const caption = mockGenerateCaption(speech || {})

  const prompt = [
    `# Prompt de Imagem — ${persona?.persona_name ?? ''} | ${scenario?.scenario_name ?? ''} (${kind})`,
    positive,
    `Negative: ${negative}`,
  ].join('\n\n')

  return { prompt, caption }
}

// ─── generateImageSlotPrompt mirror (Task 2.1) ──────────────────────────────
// sceneBucket / getAdjacentBuckets — inline copies of promptEngine.js (read-only source,
// not modified). Kept byte-for-byte equivalent to the exported originals.
const TIME_OF_DAY_TO_BUCKET = {
  'sunrise': 'manhã', 'morning': 'manhã',
  'midday': 'tarde', 'afternoon': 'tarde',
  'sunset': 'fim-de-tarde', 'dusk': 'fim-de-tarde', 'golden hour': 'fim-de-tarde',
  'twilight': 'noite', 'early evening': 'noite', 'evening': 'noite', 'night': 'noite',
}
const BUCKET_ORDER = ['manhã', 'tarde', 'fim-de-tarde', 'noite']

function sceneBucket(scenario) {
  const tod = scenario?.time_of_day?.trim()?.toLowerCase()
  return TIME_OF_DAY_TO_BUCKET[tod] ?? null
}

function getAdjacentBuckets(bucket) {
  const idx = BUCKET_ORDER.indexOf(bucket)
  if (idx === -1) return []
  const result = []
  if (idx > 0) result.push(BUCKET_ORDER[idx - 1])
  if (idx < BUCKET_ORDER.length - 1) result.push(BUCKET_ORDER[idx + 1])
  return result
}

// Stub buildImagePrompt — fixed output, so the mirror below tests SELECTION
// decisions only (which scenario/outfit/gesture/speech/spec got chosen),
// not prompt-string assembly (already covered above).
function stubBuildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech, kind }) {
  return { prompt: 'STUB_PROMPT', caption: 'STUB_CAPTION' }
}

// Mirror of generateImageSlotPrompt (src/lib/imageEngine.js) — selection logic only.
// Kept in lockstep with the real function; see the module doc-comment above for why
// this file can't import the real one directly.
function generateImageSlotPrompt({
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
  // 1. Scenario pool (archetype + fallback).
  const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
  const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
  const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
  if (!poolScenarios.length) return null

  // 2. Outfit pool (archetype + fallback).
  const matchOutfits = outfits.filter(o => o.archetype === persona.archetype && o.status === 'active')
  const fallbackOutfits = outfits.filter(o => !o.archetype && o.status === 'active')
  const poolOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
  if (!poolOutfits.length) return null

  // 3. Gestures.
  const activeGestures = gestures.filter(g => g.status === 'active')
  if (!activeGestures.length) return null

  // 4. Specs.
  const activeSpecs = imageSpecs.filter(s => s.status === 'active')
  if (!activeSpecs.length) return null
  const imageSpec = activeSpecs[Math.floor(Math.random() * activeSpecs.length)]

  // 5. Available scenarios: prefer usedScenarioCount < 2; fallback to full pool.
  let availableScenarios = poolScenarios.filter(s => (usedScenarioCount[s.id] || 0) < 2)
  if (availableScenarios.length === 0) availableScenarios = poolScenarios

  // Bucket sub-filter: exact bucket → adjacent buckets → pool unchanged.
  if (slotBucket) {
    const exactBucket = availableScenarios.filter(s => sceneBucket(s) === slotBucket)
    if (exactBucket.length > 0) {
      availableScenarios = exactBucket
    } else {
      const adj = getAdjacentBuckets(slotBucket)
      const adjacentBucket = availableScenarios.filter(s => adj.includes(sceneBucket(s)))
      if (adjacentBucket.length > 0) availableScenarios = adjacentBucket
      // else: pool unchanged (camada 3 — inclui cenas sem bucket)
    }
  }

  // 6. Outfits: formalidade-alvo (exato → vizinho → inalterado); sem cap/prevPair.
  const availableOutfits = filterByFormality(poolOutfits, formality)

  // 7. Speech — só para kind === 'quote'; ladder simples (emoção/intensidade).
  let speech = null
  if (kind === 'quote') {
    let matchSpeeches, fallbackSpeeches
    if (page) {
      matchSpeeches = speeches.filter(s => s.language === page.language && s.archetype === persona.archetype && s.status === 'active')
      fallbackSpeeches = speeches.filter(s => s.language === page.language && !s.archetype && s.status === 'active')
    } else {
      matchSpeeches = speeches.filter(s => s.archetype === persona.archetype && s.status === 'active')
      fallbackSpeeches = speeches.filter(s => !s.archetype && s.status === 'active')
    }
    const poolSpeeches = [...matchSpeeches, ...fallbackSpeeches]
    const slotEmotions = Array.isArray(emotionCategories) ? emotionCategories : []

    // Layer 1: emoção ∩ intensidade (ou só intensidade quando sem emoção).
    let availableSpeeches = slotEmotions.length
      ? poolSpeeches.filter(s => slotEmotions.includes(s.emotion_category) && intensities.includes(s.intensity_level))
      : poolSpeeches.filter(s => intensities.includes(s.intensity_level))

    // Layer 2: relaxa — emoção (qualquer intensidade) ou pool todo.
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

  // 9. Construir prompt via buildImagePrompt (stub nos testes; real no módulo).
  const finalSpeech = kind === 'quote' ? speech : null
  const { prompt, caption } = stubBuildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech: finalSpeech, kind })

  return { scenario, outfit, gesture, speech: finalSpeech, imageSpec, prompt, caption }
}

// ─── Tests ────────────────────────────────────────────────────────────────────
async function main() {
  let passed = 0
  let failed = 0

  function assert(condition, label) {
    if (condition) { console.log(`PASS: ${label}`); passed++ }
    else { console.error(`FAIL: ${label}`); failed++ }
  }

  function eq(actual, expected, label) {
    const ok = actual === expected
    if (!ok) {
      console.error(`FAIL: ${label}`)
      console.error(`  expected: ${JSON.stringify(expected)}`)
      console.error(`  got:      ${JSON.stringify(actual)}`)
      failed++
    } else { console.log(`PASS: ${label}`); passed++ }
  }

  // ── Photo Mode (no speech) ────────────────────────────────────────────────
  const persona1 = {
    persona_name: 'Elena',
    flow_character_handle: 'Elena_Flow',
    negative_rules: 'No low quality, blurry face',
    appearance: 'Woman, elegant',
    hair: 'long dark hair',
    beard: '',
    eyes: 'blue eyes',
    body: 'slim',
    skin_texture: 'smooth skin',
  }

  const scenario1 = {
    scenario_name: 'Garden',
    scenario_description: 'Sunny garden with roses in background',
  }

  const outfit1 = {
    outfit_description: 'White linen dress',
  }

  const gesture1 = {
    gesture_text: 'Gentle smile, looking at camera',
  }

  const imageSpec1 = {
    style_text: 'Professional photography, soft lighting, portrait mode',
    negative_text: 'Watermark, text, artifacts',
    aspect_ratio: '4:5',
  }

  const result1 = buildImagePrompt({
    persona: persona1,
    scenario: scenario1,
    outfit: outfit1,
    gesture: gesture1,
    imageSpec: imageSpec1,
    kind: 'photo',
  })

  assert(
    result1.prompt.includes('Photorealistic portrait photograph'),
    'photo: prompt includes "Photorealistic portrait photograph"'
  )

  assert(
    result1.prompt.includes('Gentle smile, looking at camera'),
    'photo: prompt includes gesture text'
  )

  assert(
    result1.prompt.includes('--ar 4:5'),
    'photo: prompt includes aspect ratio flag'
  )

  assert(
    !result1.prompt.includes('Text overlay'),
    'photo: prompt does NOT include "Text overlay"'
  )

  assert(
    result1.prompt.includes('No low quality, blurry face'),
    'photo: negative includes persona.negative_rules'
  )

  assert(
    result1.prompt.includes('Watermark, text, artifacts'),
    'photo: negative includes imageSpec.negative_text'
  )

  assert(
    typeof result1.caption === 'string' && result1.caption.length > 0,
    'photo: caption is a non-empty string'
  )

  // ── Scene foregrounding (plan 008) ────────────────────────────────────────
  // The scene now leads the opening (right after "photograph"), before the
  // subject — so the image model weights the setting instead of burying it
  // under ~80 words of appearance.
  assert(
    result1.prompt.includes('Photorealistic portrait photograph Sunny garden with roses in background, of '),
    'foreground: scene description leads the opening, before the subject'
  )
  assert(
    result1.prompt.indexOf('Sunny garden with roses') < result1.prompt.indexOf('Gentle smile, looking at camera'),
    'foreground: scene appears before the gesture in the positive prompt'
  )

  // ── Null scenario (single mode may pass no scene): opening falls back cleanly ──
  const resultNoScene = buildImagePrompt({
    persona: persona1, scenario: null, outfit: outfit1, gesture: gesture1, imageSpec: imageSpec1, kind: 'photo',
  })
  assert(
    resultNoScene.prompt.includes('Photorealistic portrait photograph of @Elena_Flow'),
    'no-scene: opening is "photograph of <subject>" with no dangling setting'
  )
  assert(
    !resultNoScene.prompt.includes('undefined') && !resultNoScene.prompt.includes('photograph , of'),
    'no-scene: no "undefined"/empty-setting artifacts when scenario is null'
  )

  // ── Quote Mode (with speech) ──────────────────────────────────────────────
  const speech1 = {
    speech_text: 'La belleza está en los detalles',
  }

  const result2 = buildImagePrompt({
    persona: persona1,
    scenario: scenario1,
    outfit: outfit1,
    gesture: gesture1,
    imageSpec: imageSpec1,
    speech: speech1,
    kind: 'quote',
  })

  assert(
    result2.prompt.includes('Text overlay (Spanish'),
    'quote: prompt includes "Text overlay (Spanish..."'
  )

  assert(
    result2.prompt.includes('La belleza está en los detalles'),
    'quote: prompt includes speech text'
  )

  assert(
    result2.prompt.includes('Photorealistic portrait photograph'),
    'quote: still includes "Photorealistic portrait photograph"'
  )

  assert(
    result2.prompt.includes('Gentle smile, looking at camera'),
    'quote: still includes gesture text'
  )

  assert(
    typeof result2.caption === 'string' && result2.caption.length > 0,
    'quote: caption is a non-empty string'
  )

  // ── Quote: overlay-suppressing negatives are dropped (fix: overlay contradiction) ──
  const personaQuoteFix = {
    persona_name: 'Lorenzo', flow_character_handle: '',
    negative_rules: 'never make CGI, never show phone, never add text overlay',
    appearance: 'Man', hair: '', beard: '', eyes: '', body: '', skin_texture: '',
  }
  const specQuoteFix = { style_text: 'Cinematic', negative_text: 'watermark, text, caption', aspect_ratio: '4:5' }
  const rQuoteFix = buildImagePrompt({ persona: personaQuoteFix, scenario: scenario1, outfit: outfit1, gesture: gesture1, imageSpec: specQuoteFix, speech: speech1, kind: 'quote' })
  const negQuoteLine = rQuoteFix.prompt.split('Negative:')[1] || ''
  assert(rQuoteFix.prompt.includes('Text overlay (Spanish'), 'quote-fix: positive still carries the intended overlay')
  assert(!/text overlay/i.test(negQuoteLine), 'quote-fix: negative drops "never add text overlay"')
  assert(!/\btext\b/i.test(negQuoteLine) && !/\bcaption\b/i.test(negQuoteLine), 'quote-fix: negative drops "text"/"caption" that would suppress the overlay')
  assert(/never make CGI/i.test(negQuoteLine) && /never show phone/i.test(negQuoteLine) && /watermark/i.test(negQuoteLine), 'quote-fix: keeps non-overlay negatives (CGI/phone/watermark)')
  const rPhotoNeg = buildImagePrompt({ persona: personaQuoteFix, scenario: scenario1, outfit: outfit1, gesture: gesture1, imageSpec: specQuoteFix, kind: 'photo' })
  const negPhotoLine = rPhotoNeg.prompt.split('Negative:')[1] || ''
  assert(/\btext\b/i.test(negPhotoLine) && /\bcaption\b/i.test(negPhotoLine), 'photo: negative keeps text/caption intact (no overlay on photo)')

  // ── Default aspect ratio (if not provided) ────────────────────────────────
  const imageSpec2 = {
    style_text: 'Cinematic',
    negative_text: 'Bad quality',
  }
  // No aspect_ratio provided — should default to 4:5

  const result3 = buildImagePrompt({
    persona: persona1,
    scenario: scenario1,
    outfit: outfit1,
    gesture: gesture1,
    imageSpec: imageSpec2,
  })

  assert(
    result3.prompt.includes('--ar 4:5'),
    'default: uses 4:5 aspect ratio when not specified'
  )

  // ── Handle-based photo (no persona description) ────────────────────────────
  const personaWithHandle = {
    persona_name: 'Carlos',
    flow_character_handle: 'CarlosHandle',
    negative_rules: 'Avoid blur',
    appearance: 'Tall man',
    hair: 'dark hair',
    beard: 'short beard',
    eyes: 'brown eyes',
    body: 'athletic',
    skin_texture: 'tanned',
  }

  const result4 = buildImagePrompt({
    persona: personaWithHandle,
    scenario: scenario1,
    outfit: outfit1,
    gesture: gesture1,
    imageSpec: imageSpec1,
    kind: 'photo',
  })

  assert(
    result4.prompt.includes('@CarlosHandle'),
    'handle: prompt uses @flow_character_handle when present'
  )

  assert(
    !result4.prompt.includes('Tall man dark hair'),
    'handle: prompt does NOT include persona appearance when handle exists'
  )

  // ── Fallback to appearance when handle is missing ─────────────────────────
  const personaNoHandle = {
    persona_name: 'Sofia',
    flow_character_handle: '',
    negative_rules: 'Low quality',
    appearance: 'Young woman',
    hair: 'blonde hair',
    beard: '',
    eyes: 'green eyes',
    body: 'petite',
    skin_texture: 'fair skin',
  }

  const result5 = buildImagePrompt({
    persona: personaNoHandle,
    scenario: scenario1,
    outfit: outfit1,
    gesture: gesture1,
    imageSpec: imageSpec1,
    kind: 'photo',
  })

  assert(
    result5.prompt.includes('Young woman') &&
    result5.prompt.includes('blonde hair') &&
    result5.prompt.includes('green eyes'),
    'no-handle: prompt uses personaAppearance when handle is missing'
  )

  // ── Image sanitizes video-only "filmed on an iPhone" from appearance (fix: reels leak) ──
  const personaIphone = {
    persona_name: 'Mateo', flow_character_handle: '',
    negative_rules: 'Low quality',
    appearance: 'Man, must look like a real person filmed on an iPhone, never CGI',
    hair: '', beard: '', eyes: '', body: '', skin_texture: '',
  }
  const rIphone = buildImagePrompt({ persona: personaIphone, scenario: scenario1, outfit: outfit1, gesture: gesture1, imageSpec: imageSpec1, kind: 'photo' })
  assert(!/filmed on an? iphone/i.test(rIphone.prompt), 'iphone-fix: image prompt does NOT contain "filmed on an iPhone"')
  assert(/photographed on a phone camera/i.test(rIphone.prompt), 'iphone-fix: rewrites to "photographed on a phone camera"')
  assert(/never CGI/i.test(rIphone.prompt), 'iphone-fix: keeps the "never CGI" authenticity intent')

  // ═══════════════════════════════════════════════════════════════════════
  // generateImageSlotPrompt (mirror) — Task 2.1
  // ═══════════════════════════════════════════════════════════════════════

  const personaA = {
    archetype: 'A',
    persona_name: 'Ana',
    flow_character_handle: 'Ana',
    negative_rules: 'blurry',
  }

  const scenariosFixture = [
    { id: 's1', archetype: 'A', status: 'active', time_of_day: 'morning', scenario_name: 'Manhã A' },   // bucket: manhã
    { id: 's2', archetype: 'A', status: 'active', time_of_day: 'evening', scenario_name: 'Noite A' },   // bucket: noite
    { id: 's3', archetype: null, status: 'active', time_of_day: 'afternoon', scenario_name: 'Tarde Fallback' }, // fallback pool only
    { id: 's4', archetype: 'B', status: 'active', time_of_day: 'morning', scenario_name: 'Manhã B' },   // other archetype
  ]

  const outfitsFixture = [
    { id: 'o1', archetype: 'A', status: 'active', dress_code: 'casual', outfit_description: 'Casual look' },
    { id: 'o2', archetype: 'A', status: 'active', dress_code: 'formal', outfit_description: 'Formal look' },
    { id: 'o3', archetype: 'A', status: 'active', dress_code: 'black-tie', outfit_description: 'Black tie look' },
    { id: 'o4', archetype: null, status: 'active', dress_code: 'smart-casual', outfit_description: 'Fallback look' },
  ]

  const gesturesFixture = [
    { id: 'g1', status: 'active', gesture_text: 'Wave' },
    { id: 'g2', status: 'active', gesture_text: 'Point' },
    { id: 'g3', status: 'inactive', gesture_text: 'Old' },
  ]

  const imageSpecsFixture = [
    { id: 'spec1', status: 'active', aspect_ratio: '4:5' },
    { id: 'spec2', status: 'inactive', aspect_ratio: '1:1' },
  ]

  const speechesFixture = [
    { id: 'sp1', archetype: 'A', language: 'es', status: 'active', emotion_category: 'joy', intensity_level: 2, speech_text: 'Hola 1' },
    { id: 'sp2', archetype: 'A', language: 'es', status: 'active', emotion_category: 'sad', intensity_level: 3, speech_text: 'Hola 2' },
    { id: 'sp3', archetype: null, language: 'es', status: 'active', emotion_category: 'joy', intensity_level: 1, speech_text: 'Hola generic' },
  ]

  const pageEs = { language: 'es' }

  const baseArgs = {
    persona: personaA,
    page: pageEs,
    scenarios: scenariosFixture,
    outfits: outfitsFixture,
    gestures: gesturesFixture,
    imageSpecs: imageSpecsFixture,
    speeches: speechesFixture,
  }

  // ── Pool-insufficient → null ──────────────────────────────────────────────
  assert(
    generateImageSlotPrompt({ ...baseArgs, scenarios: [], kind: 'photo' }) === null,
    'slot: null when no scenarios available'
  )

  assert(
    generateImageSlotPrompt({ ...baseArgs, outfits: [], kind: 'photo' }) === null,
    'slot: null when no outfits available'
  )

  assert(
    generateImageSlotPrompt({ ...baseArgs, gestures: [], kind: 'photo' }) === null,
    'slot: null when no gestures available'
  )

  assert(
    generateImageSlotPrompt({ ...baseArgs, imageSpecs: [], kind: 'photo' }) === null,
    'slot: null when no active imageSpecs available'
  )

  assert(
    generateImageSlotPrompt({
      ...baseArgs,
      imageSpecs: [{ id: 'spec2', status: 'inactive', aspect_ratio: '1:1' }],
      kind: 'photo',
    }) === null,
    'slot: null when imageSpecs pool has only inactive specs'
  )

  // ── photo does NOT require a speech ───────────────────────────────────────
  const photoResult = generateImageSlotPrompt({ ...baseArgs, kind: 'photo' })
  assert(photoResult !== null, 'slot: photo returns a result even without picking a speech')
  assert(photoResult.speech === null, 'slot: photo result has speech === null')

  const photoResultNoSpeeches = generateImageSlotPrompt({ ...baseArgs, speeches: [], kind: 'photo' })
  assert(
    photoResultNoSpeeches !== null,
    'slot: photo returns non-null even with an EMPTY speeches pool (speech not required)'
  )

  // ── quote REQUIRES a speech ───────────────────────────────────────────────
  const quoteResult = generateImageSlotPrompt({ ...baseArgs, kind: 'quote' })
  assert(quoteResult !== null, 'slot: quote returns a result when a matching speech exists')
  assert(
    quoteResult && quoteResult.speech && typeof quoteResult.speech.speech_text === 'string',
    'slot: quote result has a non-null speech with speech_text'
  )

  const quoteNoSpeeches = generateImageSlotPrompt({ ...baseArgs, speeches: [], kind: 'quote' })
  assert(
    quoteNoSpeeches === null,
    'slot: quote returns null when NO speeches are available at all'
  )

  const quoteWrongLanguage = generateImageSlotPrompt({
    ...baseArgs,
    speeches: speechesFixture.map(s => ({ ...s, language: 'en' })),
    kind: 'quote',
  })
  assert(
    quoteWrongLanguage === null,
    'slot: quote returns null when speeches exist but none match page.language'
  )

  // ── respects formality (real filterByFormality) ───────────────────────────
  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({ ...baseArgs, kind: 'photo', formality: 'formal' })
    assert(
      r !== null && r.outfit.dress_code === 'formal',
      `slot: formality='formal' picks an exact-match outfit (iteration ${i})`
    )
  }

  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({ ...baseArgs, kind: 'photo', formality: 'black-tie' })
    // black-tie has an exact match (o3) → filterByFormality should return ONLY it (dist-0 layer wins).
    assert(
      r !== null && r.outfit.id === 'o3',
      `slot: formality='black-tie' with an exact match present always picks it (iteration ${i})`
    )
  }

  const noFormalityRestriction = generateImageSlotPrompt({ ...baseArgs, kind: 'photo', formality: null })
  assert(
    noFormalityRestriction !== null,
    'slot: formality=null does not restrict the outfit pool'
  )

  // ── respects slotBucket (exact → adjacent) ────────────────────────────────
  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({ ...baseArgs, kind: 'photo', slotBucket: 'manhã' })
    assert(
      r !== null && sceneBucket(r.scenario) === 'manhã',
      `slot: slotBucket='manhã' (exact match present) always picks a manhã scenario (iteration ${i})`
    )
  }

  // 'fim-de-tarde' has no exact-bucket scenario in the fixture; adjacent buckets
  // of 'fim-de-tarde' are 'tarde' and 'noite' (BUCKET_ORDER) — s3 (tarde, fallback-only
  // pool since persona.archetype='A' has matches) is NOT in the match pool, so with
  // archetype 'A' the available pool is only s1 (manhã) + s2 (noite); adjacent-bucket
  // filter should keep s2 (noite) and drop s1 (manhã).
  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({ ...baseArgs, kind: 'photo', slotBucket: 'fim-de-tarde' })
    assert(
      r !== null && r.scenario.id === 's2',
      `slot: slotBucket='fim-de-tarde' with no exact match falls back to the adjacent bucket 'noite' → s2 (iteration ${i})`
    )
  }

  // ── LAYER 1 (emotion ∩ intensity) — speech-ladder exact match ──────────────
  // Task 2.1: Layer 1 filters speeches by BOTH emotion_category AND intensity_level.
  // With emotionCategories=['joy'] and intensities=[2], only sp1 should match.
  // sp1: emotion='joy', intensity=2 ✓
  // sp2: emotion='sad', intensity=3 ✗ (different emotion + intensity)
  // sp3: emotion='joy', intensity=1 ✗ (wrong intensity)
  // Verify Layer 1 is active by confirming ONLY sp1 is picked across 20 iterations.
  const layer1PickCount = {}
  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({
      ...baseArgs,
      kind: 'quote',
      emotionCategories: ['joy'],
      intensities: [2],
    })
    assert(
      r !== null && r.speech && r.speech.id === 'sp1',
      `slot: Layer 1 (emotion∩intensity='joy'∩2) always picks sp1 (iteration ${i})`
    )
    if (r && r.speech) {
      layer1PickCount[r.speech.id] = (layer1PickCount[r.speech.id] || 0) + 1
    }
  }
  // Final verification: ONLY sp1 was picked (sp2 and sp3 never appeared).
  assert(
    layer1PickCount['sp1'] === 20 && !layer1PickCount['sp2'] && !layer1PickCount['sp3'],
    'slot: Layer 1 restricts to exact emotion-intensity match; no Layer 2 fallback'
  )

  // ── page=null speech selection (archetype-only, no language filter) ────────
  // When page=null, speeches are pooled by archetype only (no language restriction).
  // Verify a quote still returns a speech (archetype-based pool, not null).
  const pageNullResult = generateImageSlotPrompt({
    ...baseArgs,
    page: null,
    kind: 'quote',
  })
  assert(
    pageNullResult !== null && pageNullResult.speech !== null,
    'slot: quote with page=null still returns a speech (archetype-only pool)'
  )
  assert(
    pageNullResult && pageNullResult.speech && ['sp1', 'sp2', 'sp3'].includes(pageNullResult.speech.id),
    'slot: page=null includes archetype-matched speeches in pool'
  )

  // ── usedScenarioCount cap (< 2) — exclude high-use scenarios ──────────────
  // Scenarios with usedScenarioCount[id] >= 2 should be filtered out.
  // With s1 capped (count=2) and s2 available (count=0), only s2 should appear.
  const cappedCountPickCount = {}
  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({
      ...baseArgs,
      kind: 'photo',
      usedScenarioCount: { s1: 2, s2: 0 },
    })
    assert(
      r !== null && r.scenario.id !== 's1',
      `slot: scenario with usedScenarioCount>=2 is excluded from pool (iteration ${i})`
    )
    if (r && r.scenario) {
      cappedCountPickCount[r.scenario.id] = (cappedCountPickCount[r.scenario.id] || 0) + 1
    }
  }
  assert(
    !cappedCountPickCount['s1'] && cappedCountPickCount['s2'] === 20,
    'slot: capped scenario never selected when uncapped alternative exists'
  )

  // ── usedScenarioCount fallback (all capped) — revert to full pool ─────────
  // When ALL scenarios in the pool are capped (>= 2), fall back to poolScenarios.
  // With s1 and s2 both capped, either s1 or s2 should be picked (fallback active).
  const allCappedPickCount = {}
  for (let i = 0; i < 20; i++) {
    const r = generateImageSlotPrompt({
      ...baseArgs,
      kind: 'photo',
      usedScenarioCount: { s1: 2, s2: 2, s3: 2, s4: 2 },
    })
    assert(
      r !== null,
      `slot: all-capped scenarios fall back to full pool (iteration ${i})`
    )
    if (r && r.scenario) {
      allCappedPickCount[r.scenario.id] = (allCappedPickCount[r.scenario.id] || 0) + 1
    }
  }
  // Verify fallback worked: at least one from the archetype-matched pool (s1 or s2).
  assert(
    allCappedPickCount['s1'] > 0 || allCappedPickCount['s2'] > 0,
    'slot: fallback to full pool when all scenarios are capped'
  )

  // ═══════════════════════════════════════════════════════════════════════
  // Seed data-contract guards (Plan 006 — image_scenes / image_outfits / image_slots)
  // ═══════════════════════════════════════════════════════════════════════
  // These pin the EXACT shapes seeded on staging (docs/plans/006-image-*.draft.json)
  // that the /imagens bulk wiring depends on. They characterize existing engine
  // behavior (so they pass on first run — the engine is unchanged in Phase 3); they
  // exist to fail LOUDLY if a future refactor of the pool/formality logic breaks the
  // seed's assumptions and silently makes bulk generate nothing.

  // The real image_scenes seed stores archetype as an EMPTY STRING (""), not null.
  // The universal-fallback predicate is `!s.archetype`, and !"" === true, so every
  // seeded scene/outfit must land in the fallback pool and be eligible for ANY
  // persona archetype. Guard: a persona WITH an archetype ('A') still draws from the
  // archetype="" pool (there is no archetype-'A' scene/outfit → fallback must apply).
  const seedScenes = [
    { id: 'ims1', scenario_code: 'IMS-001', archetype: '', status: 'active', time_of_day: 'morning', scenario_name: 'Rustic Kitchen Morning', scenario_description: 'in a cozy rustic kitchen, warm morning light' },
    { id: 'ims2', scenario_code: 'IMS-017', archetype: '', status: 'active', time_of_day: 'golden hour', scenario_name: 'Rose Garden Golden Hour', scenario_description: 'in a blooming rose garden at golden hour' },
    { id: 'ims3', scenario_code: 'IMS-027', archetype: '', status: 'active', time_of_day: 'evening', scenario_name: 'Candlelit Living Room', scenario_description: 'in a candlelit living room, warm intimate glow' },
  ]
  const seedOutfits = [
    { id: 'imo1', outfit_code: 'IMO-001', archetype: '', status: 'active', dress_code: 'smart-casual', outfit_description: 'wearing a soft light-blue chambray shirt' },
    { id: 'imo2', outfit_code: 'IMO-003', archetype: '', status: 'active', dress_code: 'casual', outfit_description: 'wearing a soft gray knit sweater' },
  ]
  const seedArgs = {
    persona: personaA, // archetype: 'A'
    page: pageEs,
    scenarios: seedScenes,
    outfits: seedOutfits,
    gestures: gesturesFixture,
    imageSpecs: imageSpecsFixture,
    speeches: speechesFixture,
  }

  const seededPickIds = new Set()
  const seededOutfitDressCodes = new Set()
  for (let i = 0; i < 30; i++) {
    const r = generateImageSlotPrompt({ ...seedArgs, kind: 'photo' })
    assert(
      r !== null && r.scenario.archetype === '' && r.outfit.archetype === '',
      `seed: archetype="" scenes/outfits are the universal fallback pool for a persona WITH archetype (iteration ${i})`
    )
    if (r) { seededPickIds.add(r.scenario.id); seededOutfitDressCodes.add(r.outfit.dress_code) }
  }

  // Guard: the seeded comma-band slot formality "casual,smart-casual" (image_slots seed)
  // selects an image outfit whose dress_code is IN the band — never null, never off-band.
  for (let i = 0; i < 30; i++) {
    const r = generateImageSlotPrompt({ ...seedArgs, kind: 'photo', formality: 'casual,smart-casual' })
    assert(
      r !== null && ['casual', 'smart-casual'].includes(r.outfit.dress_code),
      `seed: comma-band formality "casual,smart-casual" always draws an in-band image outfit (iteration ${i})`
    )
  }

  console.log(`\nResult: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

main().catch(err => {
  console.error('Unexpected error:', err)
  process.exit(1)
})
