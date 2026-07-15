/// <reference path="../pb_data/types.d.ts" />
/*
 * 1700000000_initial_schema.js — prompt-factory-db v1 initial schema (8 collections)
 *
 * Project:   prompt-factory-db (migração de localStorage para PocketBase)
 * Date:      2026-05-24
 * PB target: 0.38.x (JSVM migrate API)
 *
 * This is the initial schema-as-code seed (D-02 revised). Future schema changes
 * must use the admin-UI → export flow (`pocketbase migrate collections`), NOT
 * hand-edits to this file. See PITFALLS.md Pitfall 6 (schema renames break SPA).
 *
 * Decisions referenced (see .planning/.../01-CONTEXT.md and ROADMAP.md):
 *   D-02 revised — hand-authored initial migration; subsequent edits via admin-UI export
 *   D-03 revised — scenarios.persona_id cascadeDelete=false (NO DB-level setNull;
 *                  stale persona_id tolerated; operational discipline via README)
 *   D-04         — generated_prompts.status enum exactly ['generated','video_ready','posted']
 *   D-05         — every collection has unique legacy_id for idempotent Phase 4 migration
 *   D-06 revised — owner relation cascadeDelete=false, required=true (NO DB-level restrict;
 *                  operational discipline via README)
 *   D-07         — indexes: legacy_id unique on all; owner on owned collections;
 *                  status on generated_prompts
 *   D-08         — scenarios is a SHARED catalog; NO owner field
 *
 * Operational-discipline trade-off (D-06 / D-03):
 *   PocketBase v0.38 has no schema-level `restrict` or `setNull` primitive.
 *   `cascadeDelete: false` (used on every `owner` and on `scenarios.persona_id`)
 *   merely suppresses cascade — it does NOT block the parent delete or auto-null
 *   the child. The intent of restrict (D-06) and set-null (D-03) is enforced by
 *   operational discipline documented in README.md §"Schema Trade-offs (v1)",
 *   not by this schema.
 *
 * API rules: intentionally left at PocketBase defaults (admin-only) on every
 * collection. Phase 5 will open them with the funcionario/admin matrix.
 *
 * Field-spec format: plain JS objects with explicit `type:` strings (the format
 * `pocketbase migrate collections` emits from the admin UI). This is the path
 * that survives JSVM round-tripping; the alternative `new TextField()` / etc.
 * constructors are silently dropped when nested in a Collection's `fields:`
 * array (Goja → Go interop loses the type ref).
 */

const MID = "1700000000_initial_schema";

migrate((app) => {
  console.log(`[migration ${MID}] applying initial 8-collection schema`);

  // -----------------------------------------------------------------------
  // 1. EXTEND users (built-in auth collection) — SCHEMA-01
  //    The `users.fields.add(new <Field>())` path DOES survive JSVM correctly
  //    (in contrast to inlined `fields: [...]` array on a fresh Collection),
  //    so the existing-collection extension keeps the constructor form.
  // -----------------------------------------------------------------------
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new SelectField({
    name: "role",
    required: true,
    values: ["admin", "funcionario"],
    maxSelect: 1,
  }));
  users.fields.add(new BoolField({
    name: "active",
    required: true,
  }));
  users.fields.add(new TextField({
    name: "legacy_id",
    max: 255,
    required: false,
  }));
  users.indexes = (users.indexes || []).concat([
    "CREATE UNIQUE INDEX `idx_users_legacy_id` ON `users` (`legacy_id`) WHERE `legacy_id` != ''",
  ]);
  app.save(users);

  const usersId = app.findCollectionByNameOrId("users").id;

  // -----------------------------------------------------------------------
  // 2. CREATE personas (parents of pages/scenarios/outfits/generated_prompts)
  // -----------------------------------------------------------------------
  const personas = new Collection({
    type: "base",
    name: "personas",
    fields: [
      { name: "persona_name",      type: "text",     required: true, max: 255 },
      { name: "persona_code",      type: "text",     max: 64 },
      { name: "age",               type: "number",   min: 0 },
      { name: "nationality",       type: "text",     max: 128 },
      { name: "appearance",        type: "text",     max: 2000 },
      { name: "hair",              type: "text",     max: 2000 },
      { name: "beard",             type: "text",     max: 2000 },
      { name: "eyes",              type: "text",     max: 2000 },
      { name: "body",              type: "text",     max: 2000 },
      { name: "skin_texture",      type: "text",     max: 4000 },
      { name: "emotional_energy",  type: "text",     max: 2000 },
      { name: "voice_style",       type: "text",     max: 2000 },
      { name: "personality_rules", type: "text",     max: 4000 },
      { name: "negative_rules",    type: "text",     max: 4000 },
      { name: "status",            type: "text",     max: 32 },
      {
        name: "owner",
        type: "relation",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised: NO DB-level restrict
        collectionId: usersId,
      },
      { name: "legacy_id",         type: "text",     max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_personas_legacy_id` ON `personas` (`legacy_id`) WHERE `legacy_id` != ''",
      "CREATE INDEX `idx_personas_owner` ON `personas` (`owner`)",
    ],
  });
  app.save(personas);
  const personasId = personas.id;

  // -----------------------------------------------------------------------
  // 3. CREATE pages
  // -----------------------------------------------------------------------
  const pages = new Collection({
    type: "base",
    name: "pages",
    fields: [
      { name: "page_name",        type: "text",   required: true, max: 255 },
      { name: "niche",            type: "text",   max: 255 },
      { name: "target_audience",  type: "text",   max: 255 },
      { name: "language",         type: "text",   max: 64 },
      {
        name: "persona_id",
        type: "relation",
        maxSelect: 1,
        cascadeDelete: false,
        required: false,
        collectionId: personasId,
      },
      { name: "daily_video_goal", type: "number", min: 0 },
      { name: "status",           type: "text",   max: 32 },
      {
        name: "owner",
        type: "relation",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      },
      { name: "legacy_id",        type: "text",   max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_pages_legacy_id` ON `pages` (`legacy_id`) WHERE `legacy_id` != ''",
      "CREATE INDEX `idx_pages_owner` ON `pages` (`owner`)",
    ],
  });
  app.save(pages);

  // -----------------------------------------------------------------------
  // 4. CREATE scenarios — NO owner per D-08 (shared catalog)
  // -----------------------------------------------------------------------
  const scenarios = new Collection({
    type: "base",
    name: "scenarios",
    fields: [
      { name: "scenario_code",        type: "text", required: true, max: 64 },
      { name: "scenario_name",        type: "text", required: true, max: 255 },
      { name: "scenario_description", type: "text", required: true, max: 4000 },
      {
        name: "persona_id",
        type: "relation",
        maxSelect: 1,
        cascadeDelete: false, // D-03 revised: NO DB-level setNull; stale persona_id tolerated
        required: false,
        collectionId: personasId,
      },
      { name: "environment_type", type: "text", max: 64 },
      { name: "time_of_day",      type: "text", max: 64 },
      { name: "visual_mood",      type: "text", max: 255 },
      { name: "status",           type: "text", max: 32 },
      { name: "legacy_id",        type: "text", max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_scenarios_legacy_id` ON `scenarios` (`legacy_id`) WHERE `legacy_id` != ''",
    ],
  });
  app.save(scenarios);
  const scenariosId = scenarios.id;

  // -----------------------------------------------------------------------
  // 5. CREATE outfits
  // -----------------------------------------------------------------------
  const outfits = new Collection({
    type: "base",
    name: "outfits",
    fields: [
      { name: "outfit_code",        type: "text", required: true, max: 64 },
      { name: "outfit_description", type: "text", required: true, max: 4000 },
      {
        name: "persona_id",
        type: "relation",
        maxSelect: 1,
        cascadeDelete: false,
        required: false,
        collectionId: personasId,
      },
      { name: "color_palette", type: "text", max: 255 },
      { name: "style",         type: "text", max: 255 },
      { name: "status",        type: "text", max: 32 },
      {
        name: "owner",
        type: "relation",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      },
      { name: "legacy_id",     type: "text", max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_outfits_legacy_id` ON `outfits` (`legacy_id`) WHERE `legacy_id` != ''",
      "CREATE INDEX `idx_outfits_owner` ON `outfits` (`owner`)",
    ],
  });
  app.save(outfits);
  const outfitsId = outfits.id;

  // -----------------------------------------------------------------------
  // 6. CREATE technical_specs
  // -----------------------------------------------------------------------
  const technicalSpecs = new Collection({
    type: "base",
    name: "technical_specs",
    fields: [
      { name: "name",           type: "text", required: true, max: 255 },
      { name: "technical_text", type: "text", required: true, max: 10000 },
      { name: "status",         type: "text", max: 32 },
      {
        name: "owner",
        type: "relation",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      },
      { name: "legacy_id",      type: "text", max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_technical_specs_legacy_id` ON `technical_specs` (`legacy_id`) WHERE `legacy_id` != ''",
      "CREATE INDEX `idx_technical_specs_owner` ON `technical_specs` (`owner`)",
    ],
  });
  app.save(technicalSpecs);
  const technicalSpecsId = technicalSpecs.id;

  // -----------------------------------------------------------------------
  // 7. CREATE speeches
  // -----------------------------------------------------------------------
  const speeches = new Collection({
    type: "base",
    name: "speeches",
    fields: [
      { name: "speech_code",      type: "text",   required: true, max: 64 },
      { name: "speech_text",      type: "text",   required: true, max: 2000 },
      { name: "language",         type: "text",   max: 64 },
      { name: "emotion_category", type: "text",   max: 128 },
      { name: "intensity_level",  type: "number", min: 1, max: 5 },
      { name: "engagement_goal",  type: "text",   max: 128 },
      { name: "target_audience",  type: "text",   max: 255 },
      { name: "status",           type: "text",   max: 32 },
      {
        name: "owner",
        type: "relation",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      },
      { name: "legacy_id",        type: "text",   max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_speeches_legacy_id` ON `speeches` (`legacy_id`) WHERE `legacy_id` != ''",
      "CREATE INDEX `idx_speeches_owner` ON `speeches` (`owner`)",
    ],
  });
  app.save(speeches);
  const speechesId = speeches.id;

  // -----------------------------------------------------------------------
  // 8. CREATE generated_prompts (LAST — depends on all the above)
  //    Status enum locked to D-04: ['generated','video_ready','posted'].
  //    Legacy free-text 'used' from PromptGenerator.jsx will be remapped by
  //    the Phase 4 migration script (out of scope here).
  // -----------------------------------------------------------------------
  const pagesId = app.findCollectionByNameOrId("pages").id;
  const generatedPrompts = new Collection({
    type: "base",
    name: "generated_prompts",
    fields: [
      { name: "page_id",      type: "relation", maxSelect: 1, cascadeDelete: false, required: false, collectionId: pagesId },
      { name: "persona_id",   type: "relation", maxSelect: 1, cascadeDelete: false, required: false, collectionId: personasId },
      { name: "scenario_id",  type: "relation", maxSelect: 1, cascadeDelete: false, required: false, collectionId: scenariosId },
      { name: "speech_id",    type: "relation", maxSelect: 1, cascadeDelete: false, required: false, collectionId: speechesId },
      { name: "outfit_id",    type: "relation", maxSelect: 1, cascadeDelete: false, required: false, collectionId: outfitsId },
      { name: "technical_id", type: "relation", maxSelect: 1, cascadeDelete: false, required: false, collectionId: technicalSpecsId },
      { name: "final_prompt", type: "text",     required: true, max: 20000 },
      { name: "production_date", type: "date" },
      { name: "post_slot",    type: "text", max: 64 },
      {
        name: "status",
        type: "select",
        required: true,
        values: ["generated", "video_ready", "posted"], // D-04
        maxSelect: 1,
      },
      { name: "used_at",      type: "date" },
      { name: "notes",        type: "text", max: 4000 },
      {
        name: "owner",
        type: "relation",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      },
      { name: "legacy_id",    type: "text", max: 255 },
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_generated_prompts_legacy_id` ON `generated_prompts` (`legacy_id`) WHERE `legacy_id` != ''",
      "CREATE INDEX `idx_generated_prompts_owner` ON `generated_prompts` (`owner`)",
      "CREATE INDEX `idx_generated_prompts_status` ON `generated_prompts` (`status`)",
    ],
  });
  app.save(generatedPrompts);

  console.log(`[migration ${MID}] applied: 8 collections (users extended + 7 created)`);
}, (app) => {
  // Down — reverse dependency order.
  console.log(`[migration ${MID}] reverting`);

  for (const name of [
    "generated_prompts",
    "speeches",
    "technical_specs",
    "outfits",
    "scenarios",
    "pages",
    "personas",
  ]) {
    try {
      const c = app.findCollectionByNameOrId(name);
      app.delete(c);
    } catch (e) {
      console.log(`[migration ${MID}] down: ${name} not found, skipping`);
    }
  }

  // Strip extension fields from users (do NOT delete users collection)
  try {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("role");
    users.fields.removeByName("active");
    users.fields.removeByName("legacy_id");
    users.indexes = (users.indexes || []).filter(
      (idx) => !idx.includes("idx_users_legacy_id")
    );
    app.save(users);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not strip users extension fields: ${e}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
