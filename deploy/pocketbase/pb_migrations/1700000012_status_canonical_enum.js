/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000012_status_canonical_enum.js
/*
 * 1700000012_status_canonical_enum.js — adiciona "rejected" ao enum de status de generated_prompts
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-11
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Requirement: PROD-04 — Status canônico em generated_prompts
 *
 * Esta migration APENAS adiciona "rejected" ao enum existente [generated, video_ready, posted].
 *
 * NÃO remove os valores obsoletos "draft", "approved", "used".
 * Motivo: o frontend (GeneratedPrompts.jsx) ainda usa esses valores como opções de UI.
 * A remoção desses valores e a atualização do frontend para o enum canônico
 * (generated → video_ready → posted + rejected) são responsabilidade da Phase 18 (PROD-04
 * frontend side). A ordem conservadora garante zero quebra no app em prod durante o deploy.
 *
 * Estado em prod (verificado 2026-06-11): 780 prompts, todos com status "generated".
 * Nenhum registro tem "rejected" — a migration só altera o schema do campo, não dados.
 */

const MID = "1700000012_status_canonical_enum";

migrate((app) => {
  console.log(`[migration ${MID}] expanding status enum on generated_prompts`);

  const col = app.findCollectionByNameOrId("generated_prompts");
  const statusField = col.fields.getByName("status");
  if (!statusField) {
    throw new Error(`[migration ${MID}] 'status' field not found on generated_prompts — aborting`);
  }

  if (!statusField.values.includes("rejected")) {
    statusField.values.push("rejected");
    app.save(col);
    console.log(`[migration ${MID}] 'rejected' added to status enum`);
  } else {
    console.log(`[migration ${MID}] 'rejected' already in enum — skipping`);
  }

  console.log(`[migration ${MID}] applied: status enum now includes 'rejected'`);
}, (app) => {
  console.log(`[migration ${MID}] reverting: removing 'rejected' from status enum`);

  const col = app.findCollectionByNameOrId("generated_prompts");
  const statusField = col.fields.getByName("status");
  if (!statusField) {
    throw new Error(`[migration ${MID}] 'status' field not found on generated_prompts — aborting`);
  }

  const rejectedCount = app.findAllRecords("generated_prompts", app.newFilter("status = 'rejected'")).length;
  if (rejectedCount > 0) {
    throw new Error(`[migration ${MID}] cannot revert: ${rejectedCount} records have status='rejected'. Backfill these records first.`);
  }

  const idx = statusField.values.indexOf("rejected");
  if (idx !== -1) {
    statusField.values.splice(idx, 1);
    app.save(col);
    console.log(`[migration ${MID}] 'rejected' removed from status enum`);
  } else {
    console.log(`[migration ${MID}] down: 'rejected' not in enum — nothing to revert`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
