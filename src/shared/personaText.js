/**
 * Canonical persona-appearance string: the 6 physical-description fields joined
 * in a stable order, dropping empty ones.
 *
 * Kept in its own dependency-free module so it can be shared by buildPrompt()
 * (promptEngine.js) and the JSON-vídeos export (exportUtils.js) without either
 * pulling the other's runtime deps — guaranteeing the description is identical
 * in the generated prompt and in the export.
 */
export function personaAppearance(persona) {
  return [
    persona.appearance,
    persona.hair,
    persona.beard,
    persona.eyes,
    persona.body,
    persona.skin_texture,
  ].filter(Boolean).join(' ')
}
