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
 */

const MID = "1700000000_initial_schema";

migrate((app) => {
  console.log(`[migration ${MID}] applying initial 8-collection schema`);

  // -----------------------------------------------------------------------
  // 1. EXTEND users (built-in auth collection) — SCHEMA-01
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
      new TextField({ name: "persona_name", required: true, max: 255 }),
      new TextField({ name: "persona_code", max: 64 }),
      new NumberField({ name: "age", min: 0 }),
      new TextField({ name: "nationality", max: 128 }),
      new TextField({ name: "appearance", max: 2000 }),
      new TextField({ name: "hair", max: 2000 }),
      new TextField({ name: "beard", max: 2000 }),
      new TextField({ name: "eyes", max: 2000 }),
      new TextField({ name: "body", max: 2000 }),
      new TextField({ name: "skin_texture", max: 4000 }),
      new TextField({ name: "emotional_energy", max: 2000 }),
      new TextField({ name: "voice_style", max: 2000 }),
      new TextField({ name: "personality_rules", max: 4000 }),
      new TextField({ name: "negative_rules", max: 4000 }),
      new TextField({ name: "status", max: 32 }),
      new RelationField({
        name: "owner",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised: NO DB-level restrict; operational discipline
        collectionId: usersId,
      }),
      new TextField({ name: "legacy_id", max: 255 }),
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
      new TextField({ name: "page_name", required: true, max: 255 }),
      new TextField({ name: "niche", max: 255 }),
      new TextField({ name: "target_audience", max: 255 }),
      new TextField({ name: "language", max: 64 }),
      new RelationField({
        name: "persona_id",
        maxSelect: 1,
        cascadeDelete: false,
        required: false,
        collectionId: personasId,
      }),
      new NumberField({ name: "daily_video_goal", min: 0 }),
      new TextField({ name: "status", max: 32 }),
      new RelationField({
        name: "owner",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      }),
      new TextField({ name: "legacy_id", max: 255 }),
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
      new TextField({ name: "scenario_code", required: true, max: 64 }),
      new TextField({ name: "scenario_name", required: true, max: 255 }),
      new TextField({ name: "scenario_description", required: true, max: 4000 }),
      new RelationField({
        name: "persona_id",
        maxSelect: 1,
        cascadeDelete: false, // D-03 revised: NO DB-level setNull; stale persona_id tolerated
        required: false,
        collectionId: personasId,
      }),
      new TextField({ name: "environment_type", max: 64 }),
      new TextField({ name: "time_of_day", max: 64 }),
      new TextField({ name: "visual_mood", max: 255 }),
      new TextField({ name: "status", max: 32 }),
      new TextField({ name: "legacy_id", max: 255 }),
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
      new TextField({ name: "outfit_code", required: true, max: 64 }),
      new TextField({ name: "outfit_description", required: true, max: 4000 }),
      new RelationField({
        name: "persona_id",
        maxSelect: 1,
        cascadeDelete: false,
        required: false,
        collectionId: personasId,
      }),
      new TextField({ name: "color_palette", max: 255 }),
      new TextField({ name: "style", max: 255 }),
      new TextField({ name: "status", max: 32 }),
      new RelationField({
        name: "owner",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      }),
      new TextField({ name: "legacy_id", max: 255 }),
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
      new TextField({ name: "name", required: true, max: 255 }),
      new TextField({ name: "technical_text", required: true, max: 10000 }),
      new TextField({ name: "status", max: 32 }),
      new RelationField({
        name: "owner",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      }),
      new TextField({ name: "legacy_id", max: 255 }),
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
      new TextField({ name: "speech_code", required: true, max: 64 }),
      new TextField({ name: "speech_text", required: true, max: 2000 }),
      new TextField({ name: "language", max: 64 }),
      new TextField({ name: "emotion_category", max: 128 }),
      new NumberField({ name: "intensity_level", min: 1, max: 5 }),
      new TextField({ name: "engagement_goal", max: 128 }),
      new TextField({ name: "target_audience", max: 255 }),
      new TextField({ name: "status", max: 32 }),
      new RelationField({
        name: "owner",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      }),
      new TextField({ name: "legacy_id", max: 255 }),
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
      new RelationField({ name: "page_id",      maxSelect: 1, cascadeDelete: false, required: false, collectionId: pagesId }),
      new RelationField({ name: "persona_id",   maxSelect: 1, cascadeDelete: false, required: false, collectionId: personasId }),
      new RelationField({ name: "scenario_id",  maxSelect: 1, cascadeDelete: false, required: false, collectionId: scenariosId }),
      new RelationField({ name: "speech_id",    maxSelect: 1, cascadeDelete: false, required: false, collectionId: speechesId }),
      new RelationField({ name: "outfit_id",    maxSelect: 1, cascadeDelete: false, required: false, collectionId: outfitsId }),
      new RelationField({ name: "technical_id", maxSelect: 1, cascadeDelete: false, required: false, collectionId: technicalSpecsId }),
      new TextField({ name: "final_prompt", required: true, max: 20000 }),
      new DateField({ name: "production_date" }),
      new TextField({ name: "post_slot", max: 64 }),
      new SelectField({
        name: "status",
        required: true,
        values: ["generated", "video_ready", "posted"], // D-04
        maxSelect: 1,
      }),
      new DateField({ name: "used_at" }),
      new TextField({ name: "notes", max: 4000 }),
      new RelationField({
        name: "owner",
        required: true,
        maxSelect: 1,
        cascadeDelete: false, // D-06 revised
        collectionId: usersId,
      }),
      new TextField({ name: "legacy_id", max: 255 }),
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
