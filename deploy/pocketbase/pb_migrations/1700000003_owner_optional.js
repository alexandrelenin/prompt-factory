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
    // WR-05: idempotent up-path. If a prior run failed partway (e.g. after
    // outfits but before speeches), the already-relaxed collection is skipped so
    // re-application is safe.
    if (field.required === false) {
      console.log(`[migration ${MID}] owner already optional on ${name} — skipping`);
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
    const col = app.findCollectionByNameOrId(name);
    const field = col.fields.getByName("owner");
    if (!field) {
      console.log(`[migration ${MID}] down: ${name} has no owner field — skipping`);
      continue;
    }

    // WR-05: making owner required again is impossible if any ownerless records
    // were created while it was optional (the shared catalog explicitly omits
    // owner). Detect them BEFORE flipping required=true and FAIL LOUDLY instead
    // of swallowing the save error — a swallowed revert hides a real
    // schema-vs-data mismatch and leaves the operator thinking it succeeded.
    const ownerless = app.findRecordsByFilter(name, 'owner = "" || owner = null', "", 1, 0);
    if (ownerless.length > 0) {
      throw new Error(
        `[migration ${MID}] down: cannot set owner.required=true on ${name} — ` +
        `ownerless records exist. Assign or delete them before reverting.`
      );
    }

    // Let any save error propagate (no try/catch swallow) so a failed revert is visible.
    field.required = true;
    app.save(col);
    console.log(`[migration ${MID}] owner.required=true on ${name}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
