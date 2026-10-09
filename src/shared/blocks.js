// Blocos do final_prompt e campo persona do JSON-vídeos — compartilhados entre o export
// do app e a API v1 (plano 011).
import { personaAppearance } from './personaText.js'

function stripWrappingQuotes(s) {
  const t = (s || '').trim()
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1)
  return t
}

/**
 * parsePromptBlocks(finalPrompt) — pure.
 *
 * Slices a buildPrompt() `final_prompt` string into its labeled blocks. Faithful
 * to the MD export: the values are the frozen text as generated (no drift from
 * the current relation records). Missing blocks (e.g. lean-mode drops
 * technical_specifications + negative_rules) come back as ''.
 *
 * @param {string} finalPrompt
 * @returns {{persona:string, cenario:string, wardrobe:string, speech:string, technical:string, negative:string}}
 */
export function parsePromptBlocks(finalPrompt) {
  let text = finalPrompt || ''
  // Drop any inline legacy caption block first (same markers as renderTemplate).
  for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
    const idx = text.indexOf(marker)
    if (idx !== -1) text = text.slice(0, idx)
  }

  // A block starts at a **label:** line; its value is any inline remainder plus
  // the following non-blank, non-'---' lines until the next **label:** marker.
  const markerRe = /^\*\*([^*:]+):\*\*\s?(.*)$/
  const raw = {}
  let current = null
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '' || t === '---') continue
    const m = t.match(markerRe)
    if (m) {
      current = m[1].trim()
      raw[current] = []
      if (m[2] && m[2].trim() !== '') raw[current].push(m[2].trim())
      continue
    }
    if (current !== null) raw[current].push(t)
  }

  const get = (label) => (raw[label] ? raw[label].join('\n').trim() : '')

  // speech: **fala:** or **fala (companion):**; drop the italic *(...)* stage note,
  // then strip the wrapping quotes around the line.
  const falaLines = raw['fala'] || raw['fala (companion)'] || []
  const speech = stripWrappingQuotes(
    falaLines.filter(l => !/^\*\(.*\)\*$/.test(l)).join('\n').trim()
  )

  return {
    persona: get('persona'),
    cenario: get('cenario'),
    wardrobe: get('wardrobe'),
    speech,
    technical: get('technical_specifications'),
    negative: get('negative_rules'),
  }
}

/**
 * buildPersonaField(persona) — pure.
 * The persona representation for JSON-vídeos: `@handle` + newline + appearance
 * description. With no handle, just the description. With a handle but no
 * description fields, just `@handle`.
 */
export function buildPersonaField(persona) {
  const handle = (persona.flow_character_handle || '').trim()
  const desc = personaAppearance(persona)
  if (handle) return desc ? `@${handle}\n${desc}` : `@${handle}`
  return desc
}
