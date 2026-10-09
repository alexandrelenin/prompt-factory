// JSON-legenda (manifesto de autopost) e item de GET /api/v1/prompts — FONTE ÚNICA (plano 011).
// O botão "JSON-legenda" da Fila e a API usam estas funções; oráculo em __tests__/manifest.test.js.
import { pbDateOnly } from './dates.js'
import { parsePromptBlocks, buildPersonaField } from './blocks.js'

// Código único da cena (join manifest ↔ MP4 ↔ registro): id estável do PocketBase com prefixo c_.
export function sceneCode(p) {
  return `c_${p.id}`
}

// Horário do slot em minutos do dia, a partir de post_slot ("HH:MM#seq").
export function slotMinutes(p) {
  const [h, m] = (p.post_slot || '').split('#')[0].split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER
}

export function extractCaption(prompt) {
  if (!prompt) return null
  const mainMarker = '**📱 LEGENDA PARA O REELS:**'
  const legacyMarker = '**legenda_instagram:**'
  let idx = prompt.indexOf(mainMarker)
  if (idx !== -1) {
    let caption = prompt.substring(idx + mainMarker.length).trim()
    const sepIdx = caption.indexOf('\n---\n')
    if (sepIdx !== -1) caption = caption.substring(0, sepIdx).trim()
    return caption
  }
  idx = prompt.indexOf(legacyMarker)
  if (idx !== -1) return prompt.substring(idx + legacyMarker.length).trim()
  return null
}

// VAR-06/F1: legenda persistida primeiro, parse legado como fallback.
export function getCaption(p) {
  return p.caption || extractCaption(p.final_prompt) || ''
}

// "YYYY-MM-DDTHH:MM" sem fuso — o yesbot aplica o timezone da página.
export function formatDatetimeIso(p) {
  const date = pbDateOnly(p.production_date)
  const time = (p.post_slot || '').split('#')[0]
  return time ? `${date}T${time}` : date
}

// Fallback do título: 4 primeiras palavras da legenda.
export function captionTitle(p) {
  return (getCaption(p) || '').split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
}

// Título do Reel: prefere "¿…?", depois qualquer frase com "?", senão as 4 primeiras palavras.
export function titleHook(p) {
  const caption = getCaption(p) || ''
  const inverted = caption.match(/¿[^?]*\?/)
  if (inverted) return inverted[0].trim()
  const question = caption.match(/[^.?!¿¡\n]*\?/)
  if (question && question[0].trim()) return question[0].trim()
  return captionTitle(p)
}

export function buildManifestItem(p, pageName) {
  return {
    code: sceneCode(p), page: pageName, title: titleHook(p), caption: getCaption(p),
    datetime: formatDatetimeIso(p), type: 'reel', ai: 1,
  }
}

// persona segue o exportVideosJson: @handle + descrição quando há registro, senão o bloco do prompt.
export function buildPromptItem(p, { pageName, persona }) {
  const b = parsePromptBlocks(p.final_prompt)
  return {
    ...buildManifestItem(p, pageName),
    status: p.status || '',
    production_date: pbDateOnly(p.production_date),
    post_slot: p.post_slot || '',
    persona: persona ? buildPersonaField(persona) : b.persona,
    cenario: b.cenario, wardrobe: b.wardrobe, speech: b.speech, technical: b.technical, negative: b.negative,
    refs: {
      page_id: p.page_id || '', persona_id: p.persona_id || '', scenario_id: p.scenario_id || '',
      outfit_id: p.outfit_id || '', speech_id: p.speech_id || '', technical_id: p.technical_id || '',
    },
  }
}
