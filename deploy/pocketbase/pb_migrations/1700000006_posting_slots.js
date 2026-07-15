/// <reference path="../pb_data/types.d.ts" />
/*
 * 1700000006_posting_slots.js — posting_slots collection (Phase 13, SLOT-01)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-04
 * PB target: 0.38.x (JSVM migrate API)
 *
 * posting_slots is a SHARED catalog (no owner field) — same model as competitor_refs.
 * It stores the time-slot configuration (horario, label, intensities, emotion_categories,
 * and forward-looking fields for Phases 14+16) that drives the prompt generation engine.
 * Moves slot config from hardcoded JS (getSlotConfig) to the database (SLOT-01).
 *
 * Forward-looking schema (D-01):
 *   time_bucket   — text (flexible) now; becomes select in Phase 14 (D-01b: NOT select yet)
 *   environment   — text (flexible) now; becomes select in Phase 16
 *   formality     — text (flexible) now; becomes select in Phase 16
 *   status        — select active/inactive (soft-delete, D-01c)
 *
 * API rules (Pattern 3 / D-04 — clone of competitor_refs block in 1700000004:79-85):
 *   List/View  — any authenticated active user (engine reads slots for prompt generation)
 *   Create/Update/Delete — admin only (closes T-13-01)
 *
 * Unique index on horario (T-13-02 — server-side defense against duplicate slots).
 *
 * Source of truth for rules: deploy/roles/rules.js (D-11 — keep in sync).
 */

const MID = "1700000006_posting_slots";

migrate((app) => {
  console.log(`[migration ${MID}] creating posting_slots collection`);

  const postingSlots = new Collection({
    type: "base",
    name: "posting_slots",
    // rules: clone idêntico do bloco competitor_refs (1700000004:79-85) — catálogo compartilhado admin-only
    listRule:   '@request.auth.active = true',
    viewRule:   '@request.auth.active = true',
    createRule: '@request.auth.active = true && @request.auth.role = "admin"',
    updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
    deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    // GOTCHA: em collection NOVA, usar objetos planos com type: string.
    // Construtores aninhados (TextField/SelectField) são silenciosamente descartados (Goja→Go).
    // Confirmado em 1700000000_initial_schema.js header L36-41 e memória pocketbase_jsvm_field_objects.
    fields: [
      { name: "horario",            type: "text",   required: true,  max: 5 },   // HH:MM — chave lógica
      { name: "label",              type: "text",   required: true,  max: 255 },
      { name: "intensities",        type: "json",   required: false },            // array de int 1-5; validação de range no form (Plan 03)
      { name: "emotion_categories", type: "json",   required: false },            // array de string
      { name: "time_bucket",        type: "text",   max: 64 },                   // forward Phase 14 (D-01b: text flexível, NÃO select agora)
      { name: "environment",        type: "text",   max: 64 },                   // forward Phase 16
      { name: "formality",          type: "text",   max: 64 },                   // forward Phase 16
      { name: "status",             type: "select", required: false, values: ["active", "inactive"], maxSelect: 1 }, // soft-delete (D-01c)
    ],
    indexes: [
      // Unique index — defesa servidor contra horário duplicado (T-13-02, Pitfall 2/3)
      // WHERE horario != '' segue padrão de idx_competitor_refs_text_hash (1700000001:49)
      "CREATE UNIQUE INDEX `idx_posting_slots_horario` ON `posting_slots` (`horario`) WHERE `horario` != ''",
    ],
  });
  app.save(postingSlots);

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);
  try {
    const c = app.findCollectionByNameOrId("posting_slots");
    app.delete(c);
  } catch (e) {
    console.log(`[migration ${MID}] down: posting_slots not found, skipping`);
  }
});
