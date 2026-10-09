// PocketBase `date` fields read back as "2026-05-27 00:00:00.000Z"; the app compares
// plain "YYYY-MM-DD". Fixed-width slice is safe for both. (Movida de src/lib/dates.js — plano 011.)
export function pbDateOnly(v) {
  if (!v) return ''
  return String(v).slice(0, 10)
}
