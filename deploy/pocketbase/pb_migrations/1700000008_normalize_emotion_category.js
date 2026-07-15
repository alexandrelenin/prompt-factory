/// <reference path="../pb_data/types.d.ts" />
/*
 * 1700000008_normalize_emotion_category.js — DATA migration (Phase 16, COH-01)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-05
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Collapses 22 distinct emotion_category variants found in speeches (active + inactive)
 * into the 7 canonical values that are the source of truth for the prompt engine,
 * SYSTEM_PROMPT, and slot categories.
 *
 * The 7 canonicals (pass through unchanged):
 *   conexão emocional, curiosidade, romance, sedução leve,
 *   vulnerabilidade, nostalgia, pergunta direta
 *
 * Idempotency: records whose emotion_category is already canonical are skipped
 * (guard `!==` before set/save). Re-running produces 0 changes.
 *
 * down: no-op — the mapping is lossy (multiple sources collapse to one canonical).
 * Reversal requires a backup, not this migration.
 *
 * Decisions: D-16-02 (exact mapping, Alex-approved 2026-06-05), D-16-03 (idempotent).
 */

const MID = "1700000008_normalize_emotion_category";

/*
 * MAPPING — exact source value → canonical value
 *
 * Mechanical (accent / language / typo — 11 variants):
 *   pregunta directa, pregunta direta (pt-no-accent), pregunta direta (with-accent) → pergunta direta
 *   conexao emocional, conexión emocional, conecção emocional, conexo emocional → conexão emocional
 *   vulnerabilidad → vulnerabilidade
 *   seducción leve → sedução leve
 *   curiosidad → curiosidade
 *   remace → romance
 *
 * Ambiguous (Alex-approved — 5 variants):
 *   provocación → sedução leve
 *   desafío → pergunta direta
 *   retos → pergunta direta
 *   afirmación → conexão emocional
 *   lecciones aprendidas → nostalgia
 */
const MAPPING = {
  // pergunta direta variants
  "pregunta directa":      "pergunta direta",
  "pregunta direta":       "pergunta direta",
  // conexão emocional variants
  "conexao emocional":     "conexão emocional",
  "conexión emocional":    "conexão emocional",
  "conecção emocional":    "conexão emocional",
  "conexo emocional":      "conexão emocional",
  // other mechanical
  "vulnerabilidad":        "vulnerabilidade",
  "seducción leve":        "sedução leve",
  "curiosidad":            "curiosidade",
  "remace":                "romance",
  // ambiguous (Alex-approved)
  "provocación":           "sedução leve",
  "desafío":               "pergunta direta",
  "retos":                 "pergunta direta",
  "afirmación":            "conexão emocional",
  "lecciones aprendidas":  "nostalgia",
};

migrate((app) => {
  console.log(`[migration ${MID}] starting emotion_category normalization`);

  const records = app.findAllRecords("speeches");

  let totalChanged = 0;
  const countBySource = {};

  for (const record of records) {
    const current = record.getString("emotion_category");
    const canonical = MAPPING[current];

    if (canonical === undefined) {
      // Already canonical or unknown — leave untouched
      continue;
    }

    if (current === canonical) {
      // Should not happen given MAPPING never maps a canonical to itself, but guard anyway
      continue;
    }

    record.set("emotion_category", canonical);
    app.save(record);

    countBySource[current] = (countBySource[current] || 0) + 1;
    totalChanged++;
  }

  for (const [src, count] of Object.entries(countBySource)) {
    console.log(`[migration ${MID}] "${src}" → "${MAPPING[src]}": ${count} record(s) updated`);
  }

  console.log(`[migration ${MID}] done — ${totalChanged} record(s) changed, ${records.length - totalChanged} already canonical/skipped`);
}, (app) => {
  // down: no-op — lossy data normalization cannot be reversed cleanly
  console.log(`[migration ${MID}] down: no-op (lossy data normalization)`);
});
