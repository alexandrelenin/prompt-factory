// PocketBase `date` fields read back as "2026-05-27 00:00:00.000Z" (space-separated
// datetime), but the app compares and groups against plain "YYYY-MM-DD" strings.
// Normalize any PB date value to its date-only part so equality/grouping works.
// Fixed-width slice is safe for both PB datetime and already-plain date strings.
export function pbDateOnly(v) {
  if (!v) return ''
  return String(v).slice(0, 10)
}
