/// <reference path="../pb_data/types.d.ts" />
/*
 * 1700000001_competitor_refs.js — competitor_refs collection (Phase 9)
 *
 * Project:   prompt-factory-db
 * Date:      2026-05-29
 * PB target: 0.38.x (JSVM migrate API)
 *
 * competitor_refs is a SHARED catalog (no owner field) — same model as scenarios (D-08).
 * It stores market intelligence (descriptions + transcriptions from competitor reels)
 * used as style context for AI speech generation. It is internal reference data,
 * never published directly.
 *
 * Idempotency: import script uses text_hash (SHA-256 slice 0-16) as stable key.
 * This avoids filtering by long text strings (up to 600 chars in transcriptions).
 *
 * API rules:
 *   List/View — any authenticated user (frontend reads refs for AI context)
 *   Create/Update/Delete — admin only (import script authenticates as admin)
 */

const MID = "1700000001_competitor_refs";

migrate((app) => {
  console.log(`[migration ${MID}] creating competitor_refs collection`);

  const competitorRefs = new Collection({
    type: "base",
    name: "competitor_refs",
    listRule: "@request.auth.id != \"\"",
    viewRule: "@request.auth.id != \"\"",
    createRule: "@request.auth.record.role = \"admin\"",
    updateRule: "@request.auth.record.role = \"admin\"",
    deleteRule: "@request.auth.record.role = \"admin\"",
    fields: [
      { name: "text",        type: "text",   required: true, max: 4000 },
      {
        name: "type",
        type: "select",
        required: true,
        values: ["description", "transcription"],
        maxSelect: 1,
      },
      { name: "source",      type: "text",   max: 255 },
      { name: "imported_at", type: "date" },
      { name: "text_hash",   type: "text",   max: 32 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_competitor_refs_text_hash` ON `competitor_refs` (`text_hash`) WHERE `text_hash` != ''",
      "CREATE INDEX `idx_competitor_refs_type` ON `competitor_refs` (`type`)",
    ],
  });
  app.save(competitorRefs);

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);
  try {
    const c = app.findCollectionByNameOrId("competitor_refs");
    app.delete(c);
  } catch (e) {
    console.log(`[migration ${MID}] down: competitor_refs not found, skipping`);
  }
});
