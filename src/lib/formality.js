/**
 * formality.js — lógica pura de formalidade de outfit (sem deps de storage/pb).
 *
 * Extraído de promptEngine.js (Plan 003) pra ser testável em node puro e
 * centralizar a regra. promptEngine importa e re-exporta daqui.
 *
 * Novidade do Plan 003: a formalidade-alvo do slot pode ser uma BANDA
 * ("formal,black-tie" ou ["formal","black-tie"]) — o pool aceita QUALQUER
 * nível da banda, e o sorteio do outfit alterna entre eles. Assim black-tie
 * vira UMA das opções da noite, não um fixo diário. String única mantém o
 * comportamento clássico (D-16-07/08). Espelha o padrão de `intensities`
 * (que já é uma banda por slot).
 */

// Escala ordinal de formalidade (proximidade de roupa — Phase 16 / COH-04).
export const FORMALITY_ORDER = ['casual', 'smart-casual', 'formal', 'black-tie']

/** Vizinhos ordinais (±1) de um nível de formalidade. */
export function getAdjacentFormality(level) {
  const normalized = typeof level === 'string' ? level.trim().toLowerCase() : ''
  const idx = FORMALITY_ORDER.indexOf(normalized)
  if (idx === -1) return []
  const result = []
  if (idx > 0) result.push(FORMALITY_ORDER[idx - 1])
  if (idx < FORMALITY_ORDER.length - 1) result.push(FORMALITY_ORDER[idx + 1])
  return result
}

/**
 * Normaliza a formalidade-alvo do slot para uma lista de níveis (a "banda").
 * Aceita string única ("formal"), CSV ("formal,black-tie") ou array.
 * Retorna [] para null/''/undefined (= sem restrição).
 */
export function parseFormalityBand(formality) {
  const raw = Array.isArray(formality) ? formality : String(formality ?? '').split(',')
  return raw.map(f => String(f).trim().toLowerCase()).filter(Boolean)
}

const dc = o => (o.dress_code || '').trim().toLowerCase()

/**
 * Restringe o pool de outfits à formalidade-alvo do slot (D-16-07/08 + banda).
 * Camadas: exato (qualquer alvo da banda) → vizinhos ordinais (união dos alvos,
 * excluindo os próprios alvos) → pool inalterado (graceful). Se nenhum outfit
 * tem dress_code, pula a restrição (D-16-08). formality falsy → pool inalterado.
 *
 * @param {Array} availableOutfits
 * @param {string|string[]|null} formality  nível único ou banda
 * @returns {Array} subconjunto (ou o próprio array quando não restringe)
 */
export function filterByFormality(availableOutfits, formality) {
  const targets = parseFormalityBand(formality)
  if (targets.length === 0) return availableOutfits
  const hasAnyDressCode = availableOutfits.some(o => o.dress_code && o.dress_code.trim())
  if (!hasAnyDressCode) return availableOutfits // D-16-08 graceful

  // dist 0: exato (qualquer nível da banda)
  const exact = availableOutfits.filter(o => targets.includes(dc(o)))
  if (exact.length > 0) return exact

  // dist ±1: união dos vizinhos ordinais de cada alvo, menos os próprios alvos
  const adj = new Set()
  for (const t of targets) for (const a of getAdjacentFormality(t)) if (!targets.includes(a)) adj.add(a)
  const adjacent = availableOutfits.filter(o => adj.has(dc(o)))
  if (adjacent.length > 0) return adjacent

  // camada 3: nada casou → pool inalterado
  return availableOutfits
}
