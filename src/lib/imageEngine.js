import { personaAppearance } from './personaText.js'
import { generateCaption } from './promptEngine.js' // reuso read-only (legenda ES)

export function buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech = null, kind = 'photo' }) {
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
  const caption = generateCaption(speech || {})

  const prompt = [
    `# Prompt de Imagem — ${persona?.persona_name ?? ''} | ${scenario?.scenario_name ?? ''} (${kind})`,
    positive,
    `Negative: ${negative}`,
  ].join('\n\n')

  return { prompt, caption }
}
