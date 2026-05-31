/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000003_owner_optional.js
/*
 * 1700000003_owner_optional.js — torna owner opcional em outfits e speeches
 *
 * Project:   prompt-factory-db
 * Date:      2026-05-31
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Phase 10 (D-02) move outfits e speeches para o modelo de catálogo compartilhado,
 * como scenarios (sem owner). O storage.js (plan 10-04) parou de setar owner nessas
 * collections, mas o schema mantinha owner como required → create falha com
 * "owner: Cannot be blank". Esta migration relaxa required para false.
 *
 * Não-destrutivo: o campo owner permanece; registros existentes mantêm seu valor.
 * Apenas novos registros (catálogo compartilhado gerado por arquétipo) podem omiti-lo.
 */

const MID = "1700000003_owner_optional";

migrate((app) => {
  console.log(`[migration ${MID}] making owner optional on outfits, speeches`);

  for (const name of ["outfits", "speeches"]) {
    const col = app.findCollectionByNameOrId(name);
    const field = col.fields.getByName("owner");
    if (!field) {
      console.log(`[migration ${MID}] WARN: ${name} has no owner field — skipping`);
      continue;
    }
    field.required = false;
    app.save(col);
    console.log(`[migration ${MID}] owner.required=false on ${name}`);
  }

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting — owner.required=true on outfits, speeches`);

  for (const name of ["outfits", "speeches"]) {
    try {
      const col = app.findCollectionByNameOrId(name);
      const field = col.fields.getByName("owner");
      if (field) {
        field.required = true;
        app.save(col);
      }
    } catch (e) {
      console.log(`[migration ${MID}] down: could not revert ${name}: ${e}`);
    }
  }

  console.log(`[migration ${MID}] revert complete`);
});
