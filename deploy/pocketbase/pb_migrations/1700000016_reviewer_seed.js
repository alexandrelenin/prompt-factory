/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000016_reviewer_seed.js
/*
 * 1700000016_reviewer_seed.js — Phase 30: IA Revisora additive migration
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-13
 * PB target: 0.38.x (JSVM migrate API)
 *
 * UP:
 *   Step 1 — Add score_threshold field to ai_reviewer_config (additive, idempotent)
 *   Step 2 — Seed ai_reviewer_config singleton with default values (upsert pattern)
 *             enabled=false, generation_types=["speeches","captions"],
 *             forbidden_words=[], max_repetition_days=7, score_threshold=7
 *             provider_id is left null — Alex configures via AIReviewer.jsx
 *
 * DOWN:
 *   Removes score_threshold field from ai_reviewer_config (silently — try/catch)
 *   Does NOT delete the singleton record (user data — manual delete if needed)
 *
 * Decisions referenced (see .planning/phases/30-ia-revisora/30-CONTEXT.md):
 *   D-04 — reviewer_pass = (reviewer_score >= score_threshold)
 *   D-05 — score_threshold configurable, default 7; additive field in ai_reviewer_config
 *   D-09 — single forbidden_words list for speeches and captions
 *   D-11 — max_repetition_days=7 (Phase 26 default)
 *
 * WARNING: This migration is PURELY ADDITIVE.
 *   - ai_reviewer_config collection already exists (created in 1700000015)
 *   - This file only adds a field + seeds one record
 *   - Do NOT recreate the collection or any other collection here
 *   - Existing records in generated_prompts are NOT affected
 */

const MID = "1700000016_reviewer_seed";

migrate((app) => {
  // ─── Step 1: Add score_threshold to ai_reviewer_config (idempotent) ─────────

  const col = app.findCollectionByNameOrId("ai_reviewer_config")

  if (!col.fields.getByName("score_threshold")) {
    col.fields.add(new NumberField({
      name: "score_threshold",
      required: false,
      min: 0,
      max: 10,
    }))
    app.save(col)
    console.log(`[migration ${MID}] score_threshold added`)
  } else {
    console.log(`[migration ${MID}] score_threshold already exists, skipped`)
  }

  // ─── Step 2: Seed singleton (upsert — create if absent, update if present) ──

  let rec
  try {
    rec = app.findFirstRecordByFilter("ai_reviewer_config", "id != ''", {})
    console.log(`[migration ${MID}] singleton found — updating`)
  } catch (_) {
    rec = new Record(app.findCollectionByNameOrId("ai_reviewer_config"))
    console.log(`[migration ${MID}] singleton not found — creating`)
  }

  rec.set("enabled", false)                                  // off by default until Alex calibrates
  rec.set("generation_types", ["speeches", "captions"])      // D-09: single list for both types
  rec.set("forbidden_words", [])                             // empty — Alex fills via AIReviewer.jsx
  rec.set("max_repetition_days", 7)                          // D-11: Phase 26 default
  rec.set("score_threshold", 7)                              // D-05: threshold default 7
  // provider_id intentionally omitted (null) — Alex configures via AIReviewer.jsx after deploy

  app.save(rec)
  console.log(`[migration ${MID}] singleton seeded/updated`)

  console.log(`[migration ${MID}] applied`)

}, (app) => {
  // down: remove score_threshold from ai_reviewer_config
  // Singleton record is intentionally NOT deleted (user data — manual delete if needed)
  console.log(`[migration ${MID}] reverting`)

  try {
    const col = app.findCollectionByNameOrId("ai_reviewer_config")
    if (col.fields.getByName("score_threshold")) {
      col.fields.removeByName("score_threshold")
      app.save(col)
      console.log(`[migration ${MID}] down: score_threshold removed`)
    } else {
      console.log(`[migration ${MID}] down: score_threshold not found — skipped`)
    }
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove score_threshold: ${e}`)
  }

  console.log(`[migration ${MID}] reverted`)
})
