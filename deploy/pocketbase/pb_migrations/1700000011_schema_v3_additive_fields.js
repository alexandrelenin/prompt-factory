/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js
/*
 * 1700000011_schema_v3_additive_fields.js — 7 campos aditivos em 4 collections (schema v3)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-11
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Technique B: .fields.add(new XField(...)) em collections existentes.
 * Não usar Technique A (objetos planos em fields:[]) — as collections já existem em prod.
 *
 * required: false é CRÍTICO — registros existentes não têm valor;
 * required: true causaria erro de validação em todos os records existentes.
 * (T-17-02: mitigação de DoS — verificado pelo automated check deste plano)
 *
 * Decisions referenciadas:
 *   PROD-02: copied_for_flow_at em generated_prompts
 *   VAR-06:  caption em generated_prompts
 *   SPK-01:  last_used_at + use_count em speeches
 *   SPK-05:  cta_type em speeches (DECISIONS.md §3)
 *   VAR-01:  scenario_type em scenarios (DECISIONS.md §4)
 *   VAR-05:  camera_type em technical_specs (DECISIONS.md §12 — underscores, não barras)
 */

const MID = "1700000011_schema_v3_additive_fields";

migrate((app) => {
  console.log(`[migration ${MID}] adding 7 additive fields to 4 collections`);

  // ─── generated_prompts: 2 campos ───────────────────────────────────────────

  const gp = app.findCollectionByNameOrId("generated_prompts");

  // PROD-02: copied_for_flow_at (DateField, nullable)
  if (gp.fields.getByName("copied_for_flow_at")) {
    console.log(`[migration ${MID}] copied_for_flow_at already present on generated_prompts — skipping`);
  } else {
    try {
      gp.fields.add(new DateField({
        name: "copied_for_flow_at",
        required: false, // CRITICAL: nullable datetime — existing records have no value
      }));
      app.save(gp);
      console.log(`[migration ${MID}] copied_for_flow_at added to generated_prompts`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding copied_for_flow_at to generated_prompts: ${e}`);
    }
  }

  // VAR-06: caption (TextField, max 4000)
  // Reload after potential save above
  const gp2 = app.findCollectionByNameOrId("generated_prompts");
  if (gp2.fields.getByName("caption")) {
    console.log(`[migration ${MID}] caption already present on generated_prompts — skipping`);
  } else {
    try {
      gp2.fields.add(new TextField({
        name: "caption",
        required: false, // CRITICAL: false — existing records have no value
        max: 4000,
      }));
      app.save(gp2);
      console.log(`[migration ${MID}] caption added to generated_prompts`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding caption to generated_prompts: ${e}`);
    }
  }

  // ─── speeches: 3 campos ────────────────────────────────────────────────────

  const sp = app.findCollectionByNameOrId("speeches");

  // SPK-01: last_used_at (DateField, nullable)
  if (sp.fields.getByName("last_used_at")) {
    console.log(`[migration ${MID}] last_used_at already present on speeches — skipping`);
  } else {
    try {
      sp.fields.add(new DateField({
        name: "last_used_at",
        required: false, // CRITICAL: false — existing records have no value
      }));
      app.save(sp);
      console.log(`[migration ${MID}] last_used_at added to speeches`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding last_used_at to speeches: ${e}`);
    }
  }

  // SPK-01: use_count (NumberField, min 0)
  const sp2 = app.findCollectionByNameOrId("speeches");
  if (sp2.fields.getByName("use_count")) {
    console.log(`[migration ${MID}] use_count already present on speeches — skipping`);
  } else {
    try {
      sp2.fields.add(new NumberField({
        name: "use_count",
        required: false, // CRITICAL: false — existing records have no value
        min: 0,
      }));
      app.save(sp2);
      console.log(`[migration ${MID}] use_count added to speeches`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding use_count to speeches: ${e}`);
    }
  }

  // SPK-05: cta_type (SelectField, maxSelect 1)
  // Values per DECISIONS.md §3: pergunta_ab, opiniao_direta, experiencia, desafio
  const sp3 = app.findCollectionByNameOrId("speeches");
  if (sp3.fields.getByName("cta_type")) {
    console.log(`[migration ${MID}] cta_type already present on speeches — skipping`);
  } else {
    try {
      sp3.fields.add(new SelectField({
        name: "cta_type",
        required: false, // CRITICAL: false — existing records have no value
        values: ["pergunta_ab", "opiniao_direta", "experiencia", "desafio"],
        maxSelect: 1,
      }));
      app.save(sp3);
      console.log(`[migration ${MID}] cta_type added to speeches`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding cta_type to speeches: ${e}`);
    }
  }

  // ─── scenarios: 1 campo ────────────────────────────────────────────────────

  // VAR-01: scenario_type (SelectField, maxSelect 1)
  // Values per DECISIONS.md §4: solo, situational_character, vehicle, movement
  const sc = app.findCollectionByNameOrId("scenarios");
  if (sc.fields.getByName("scenario_type")) {
    console.log(`[migration ${MID}] scenario_type already present on scenarios — skipping`);
  } else {
    try {
      sc.fields.add(new SelectField({
        name: "scenario_type",
        required: false, // CRITICAL: false — existing records have no value
        values: ["solo", "situational_character", "vehicle", "movement"],
        maxSelect: 1,
      }));
      app.save(sc);
      console.log(`[migration ${MID}] scenario_type added to scenarios`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding scenario_type to scenarios: ${e}`);
    }
  }

  // ─── technical_specs: 1 campo ──────────────────────────────────────────────

  // VAR-05: camera_type (SelectField, maxSelect 1)
  // Values per DECISIONS.md §12 — underscores em vez de barras (companion_daughter, walk_movement)
  const ts = app.findCollectionByNameOrId("technical_specs");
  if (ts.fields.getByName("camera_type")) {
    console.log(`[migration ${MID}] camera_type already present on technical_specs — skipping`);
  } else {
    try {
      ts.fields.add(new SelectField({
        name: "camera_type",
        required: false, // CRITICAL: false — existing records have no value
        values: ["standard", "companion_daughter", "dialogue", "walk_movement", "vehicle"],
        maxSelect: 1,
      }));
      app.save(ts);
      console.log(`[migration ${MID}] camera_type added to technical_specs`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed adding camera_type to technical_specs: ${e}`);
    }
  }

  console.log(`[migration ${MID}] applied: 7 fields added across 4 collections`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);

  // generated_prompts
  try {
    const gp = app.findCollectionByNameOrId("generated_prompts");
    gp.fields.removeByName("copied_for_flow_at");
    app.save(gp);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove copied_for_flow_at from generated_prompts: ${e}`);
  }

  try {
    const gp = app.findCollectionByNameOrId("generated_prompts");
    gp.fields.removeByName("caption");
    app.save(gp);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove caption from generated_prompts: ${e}`);
  }

  // speeches
  try {
    const sp = app.findCollectionByNameOrId("speeches");
    sp.fields.removeByName("last_used_at");
    app.save(sp);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove last_used_at from speeches: ${e}`);
  }

  try {
    const sp = app.findCollectionByNameOrId("speeches");
    sp.fields.removeByName("use_count");
    app.save(sp);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove use_count from speeches: ${e}`);
  }

  try {
    const sp = app.findCollectionByNameOrId("speeches");
    sp.fields.removeByName("cta_type");
    app.save(sp);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove cta_type from speeches: ${e}`);
  }

  // scenarios
  try {
    const sc = app.findCollectionByNameOrId("scenarios");
    sc.fields.removeByName("scenario_type");
    app.save(sc);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove scenario_type from scenarios: ${e}`);
  }

  // technical_specs
  try {
    const ts = app.findCollectionByNameOrId("technical_specs");
    ts.fields.removeByName("camera_type");
    app.save(ts);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove camera_type from technical_specs: ${e}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
