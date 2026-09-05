// PocketBase `date` fields read back as "2026-05-27 00:00:00.000Z" (space-separated
// datetime), but the app compares and groups against plain "YYYY-MM-DD" strings.
// Normalize any PB date value to its date-only part so equality/grouping works.
// Fixed-width slice is safe for both PB datetime and already-plain date strings.
export function pbDateOnly(v) {
  if (!v) return ''
  return String(v).slice(0, 10)
}

// ── Datas de UI: nunca deixar `toISOString()` estourar em tempo de render ──
//
// `new Date('').toISOString()` lança `RangeError: Invalid time value`. Um
// `<input type="date">` devolve string VAZIA enquanto está sendo editado e
// quando o usuário limpa o campo — então qualquer render que formate a data
// direto do estado quebra a tela inteira (ErrorBoundary), não só o campo.
//
// Aconteceu em 05/09/2026 no /bulk: limpar a data de início derrubava a tela
// com "Algo deu errado nesta tela". O bug era de render, não de dado.
//
// Regra destes helpers: entrada inválida devolve `null`/`''`, nunca lança.

export function isValidDate(d) {
  return d instanceof Date && !Number.isNaN(d.getTime())
}

/** Qualquer coisa → Date válido, ou null. Aceita Date, "YYYY-MM-DD", ISO. */
export function toDate(v) {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return isValidDate(d) ? d : null
}

/** Date/string → "YYYY-MM-DD". Inválido → '' (nunca lança). */
export function formatDateOnly(v) {
  const d = toDate(v)
  return d ? d.toISOString().split('T')[0] : ''
}

/** Soma dias. Inválido → null (nunca lança). */
export function addDays(v, n) {
  const d = toDate(v)
  if (!d) return null
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** Lista de "YYYY-MM-DD" de start a end, inclusive. Qualquer ponta inválida → []. */
export function datesInRange(start, end) {
  let current = toDate(start)
  const last = toDate(end)
  if (!current || !last) return []
  const out = []
  while (current <= last) {
    out.push(formatDateOnly(current))
    current = addDays(current, 1)
  }
  return out
}

/**
 * Bordas de um filtro de intervalo de datas (fila de produção).
 *
 * - Nenhuma ponta preenchida → null (sem cláusula de data).
 * - Uma ponta só → aquele dia sozinho, o que preserva o `?date=` do link
 *   Calendário → Fila (que sempre significou "um dia").
 * - Pontas invertidas (fim antes do início) são trocadas em vez de devolver
 *   um intervalo vazio.
 *
 * Devolve `{ lo, hi }` em "YYYY-MM-DD".
 */
export function dateRangeBounds(start, end) {
  const a = pbDateOnly(start)
  const b = pbDateOnly(end)
  if (!a && !b) return null
  const lo = a || b
  const hi = b || a
  return lo <= hi ? { lo, hi } : { lo: hi, hi: lo }
}
