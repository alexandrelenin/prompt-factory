/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000009_catalog_expansion_fields.js
/*
 * 1700000009_catalog_expansion_fields.js — novos campos dress_code + categoria_variedade
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-05
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Technique B: .fields.add(new SelectField / new TextField) em collections existentes.
 * Não usar Technique A (objetos planos em fields:[]) — as collections já existem em prod.
 *
 * required: false é CRÍTICO — registros existentes não têm valor;
 * required: true causaria erro de validação em todos os records existentes.
 *
 * Alinhamento Phase 16 (D-15-05): dress_code values devem casar com posting_slots.formality
 * ("casual", "smart-casual", "formal", "black-tie") definido em 1700000006_posting_slots.js L53.
 */

const MID = "1700000009_catalog_expansion_fields";

migrate((app) => {
  console.log(`[migration ${MID}] adding dress_code to outfits + categoria_variedade to scenarios`);

  // 1. outfits — campo dress_code (select)
  const outfits = app.findCollectionByNameOrId("outfits");
  if (outfits.fields.getByName("dress_code")) {
    console.log(`[migration ${MID}] dress_code already present on outfits — skipping`);
  } else {
    outfits.fields.add(new SelectField({
      name: "dress_code",
      required: false, // CRITICAL: false — existing records have no value
      values: ["casual", "smart-casual", "formal", "black-tie"],
      maxSelect: 1,
    }));
    app.save(outfits);
    console.log(`[migration ${MID}] dress_code added to outfits`);
  }

  // 2. scenarios — campo categoria_variedade (text)
  const scenarios = app.findCollectionByNameOrId("scenarios");
  if (scenarios.fields.getByName("categoria_variedade")) {
    console.log(`[migration ${MID}] categoria_variedade already present on scenarios — skipping`);
  } else {
    scenarios.fields.add(new TextField({
      name: "categoria_variedade",
      required: false, // CRITICAL: false — existing records have no value
      max: 128,
    }));
    app.save(scenarios);
    console.log(`[migration ${MID}] categoria_variedade added to scenarios`);
  }

  console.log(`[migration ${MID}] applied: dress_code added to outfits; categoria_variedade added to scenarios`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);

  try {
    const outfits = app.findCollectionByNameOrId("outfits");
    outfits.fields.removeByName("dress_code");
    app.save(outfits);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove dress_code from outfits: ${e}`);
  }

  try {
    const scenarios = app.findCollectionByNameOrId("scenarios");
    scenarios.fields.removeByName("categoria_variedade");
    app.save(scenarios);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove categoria_variedade from scenarios: ${e}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
