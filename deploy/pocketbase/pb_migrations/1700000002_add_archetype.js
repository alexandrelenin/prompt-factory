/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000002_add_archetype.js
/*
 * 1700000002_add_archetype.js — campo archetype nas 4 collections do catálogo compartilhado
 *
 * Project:   prompt-factory-db
 * Date:      2026-05-31
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Technique B: .fields.add(new SelectField(...)) em collections existentes.
 * Não usar Technique A (objetos planos em fields:[]) — as collections já existem em prod.
 *
 * required: false é CRÍTICO — ~1000 registros existentes não têm o campo;
 * required: true causaria "archetype: cannot be blank" na validação do migrate.
 */

const MID = "1700000002_add_archetype";

const ARCHETYPES = [
  "rancheiro",    // P01 Mateo
  "magnata",      // P02 Lorenzo
  "capitao",      // P03 Bruno  (sem cedilha — slug select field)
  "medico",       // P04 Daniel
  "vinhateiro",   // P05 Thiago
  "escritor",     // P06 Otávio
  "bombeiro",     // P07 Rafael
  "chef",         // P08 Emilio
  "musico",       // P09 Andrés
  "carpinteiro",  // P10 Joaquín
  "arquiteto",    // P11 Víctor
];

migrate((app) => {
  console.log(`[migration ${MID}] adding archetype field to 4 collections`);

  for (const name of ["personas", "scenarios", "outfits", "speeches"]) {
    const col = app.findCollectionByNameOrId(name);
    // WR-04: idempotent up-path. If a prior run failed partway, some collections
    // already have the field; skip them so re-application doesn't add a duplicate.
    if (col.fields.getByName("archetype")) {
      console.log(`[migration ${MID}] archetype already present on ${name} — skipping`);
      continue;
    }
    col.fields.add(new SelectField({
      name: "archetype",
      required: false, // CRITICAL: false — existing records have no value
      values: ARCHETYPES,
      maxSelect: 1,
    }));
    app.save(col);
    console.log(`[migration ${MID}] archetype added to ${name}`);
  }

  console.log(`[migration ${MID}] applied: archetype field added to personas, scenarios, outfits, speeches`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);

  for (const name of ["personas", "scenarios", "outfits", "speeches"]) {
    try {
      const col = app.findCollectionByNameOrId(name);
      col.fields.removeByName("archetype");
      app.save(col);
    } catch (e) {
      console.log(`[migration ${MID}] down: could not remove archetype from ${name}: ${e}`);
    }
  }

  console.log(`[migration ${MID}] revert complete`);
});
