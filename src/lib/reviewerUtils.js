/**
 * reviewerUtils.js — client-side reviewer utilities
 *
 * checkForbiddenWords: deterministic word-boundary + accent-insensitive check.
 * Mirrors the NFD+\p{Diacritic} pattern from server.js normalizeEmotion (lines 201-211).
 * No LLM — runs inline in the save path (D-06, D-08).
 */

/**
 * Strip diacritics from a string (NFD decomposition + remove combining marks).
 * WR-02: uses \p{Diacritic} Unicode property — robust to editor encoding changes.
 *
 * @param {string} str
 * @returns {string}
 */
function stripDiacritics(str) {
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

/**
 * Check whether `text` contains any word from `forbiddenWords`.
 * Matching is word-boundary + case-insensitive + accent-insensitive (D-08).
 * Both the text AND the forbidden word are diacritic-stripped before comparison,
 * so "Púta" matches "puta" and vice versa — but "disputa" does NOT match "puta".
 *
 * @param {string} text - The text to check (e.g. speech_text + ' ' + caption)
 * @param {string[]} forbiddenWords - List of forbidden words from ai_reviewer_config
 * @returns {string|null} The matched forbidden word (original, trimmed), or null if no match
 */
export function checkForbiddenWords(text, forbiddenWords) {
  if (!text || !Array.isArray(forbiddenWords) || !forbiddenWords.length) return null

  const normalizedText = stripDiacritics(text.toLowerCase())

  for (const word of forbiddenWords) {
    if (!word || !word.trim()) continue
    const trimmed = word.trim()
    const normalizedWord = stripDiacritics(trimmed.toLowerCase())
    // Regex-escape before embedding in \b boundary (T-30-12)
    const escaped = normalizedWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`\\b${escaped}\\b`, 'i')
    if (regex.test(normalizedText)) {
      return trimmed
    }
  }

  return null
}
