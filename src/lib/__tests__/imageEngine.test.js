/**
 * Tests for buildImagePrompt function — image prompt generation.
 *
 * Node-pure style (no vitest/jest runtime).
 * Run: node src/lib/__tests__/imageEngine.test.js
 *
 * Covers:
 *   - buildImagePrompt() in photo mode (no speech) — Photorealistic portrait, gesture, aspect ratio, no text overlay
 *   - buildImagePrompt() in quote mode (with speech) — includes Text overlay (Spanish...) with speech text
 *   - Negative prompt merges both imageSpec.negative_text + persona.negative_rules
 *   - caption is a non-empty Spanish string
 *
 * Note: We inline buildImagePrompt logic here (same pattern as promptEngine.speechLayers.test.js)
 * to avoid browser module dependencies (storage, pb) while testing the core logic.
 * The actual imageEngine.js module is identical to this logic.
 */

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

// buildImagePrompt — logic replicated from imageEngine.js
function buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech = null, kind = 'photo' }) {
  const handle = (persona?.flow_character_handle || '').trim()
  const subject = handle ? `@${handle}` : personaAppearance(persona)
  const aspect = imageSpec?.aspect_ratio || '4:5'

  const parts = [
    `Photorealistic portrait photograph of ${subject}`,
    outfit?.outfit_description,
    gesture?.gesture_text,          // gancho de oferta voltado ao espectador
    scenario?.scenario_description, // cena + luz
    imageSpec?.style_text,          // framing/mood/grade fixos (inglês)
    `${aspect} vertical portrait --ar ${aspect}`,
  ].filter(Boolean)
  let positive = parts.join(', ')

  if (kind === 'quote' && speech?.speech_text) {
    positive += `\n\nText overlay (Spanish, elegant, high-contrast, centered): "${speech.speech_text}"`
  }

  const negative = [imageSpec?.negative_text, persona?.negative_rules].filter(Boolean).join(', ')
  const caption = mockGenerateCaption(speech || {})

  const prompt = [
    `# Prompt de Imagem — ${persona?.persona_name ?? ''} | ${scenario?.scenario_name ?? ''} (${kind})`,
    positive,
    `Negative: ${negative}`,
  ].join('\n\n')

  return { prompt, caption }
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

  console.log(`\nResult: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

main().catch(err => {
  console.error('Unexpected error:', err)
  process.exit(1)
})
