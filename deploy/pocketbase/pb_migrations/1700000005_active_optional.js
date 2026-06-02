/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000005_active_optional.js
/*
 * 1700000005_active_optional.js — torna users.active opcional (required=false)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-01
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Phase 5 (ROLES-06) exige que um usuário inativo perca acesso via active=false.
 * O campo active foi criado em 1700000000_initial_schema.js com required=true.
 * No PocketBase um BoolField required NÃO aceita o valor false ("Cannot be blank"),
 * tornando IMPOSSÍVEL desativar um usuário pela API — o smoke-test do Roles gate
 * pegou isso (admin update {active:false} → 400 validation_required).
 *
 * Esta migration relaxa required para false. Criação continua passando active=true
 * explicitamente (RUNBOOK + app), e todas as 9 regras exigem @request.auth.active = true,
 * então o default fail-closed (active ausente => sem acesso) é seguro.
 *
 * Não-destrutivo: o campo permanece; registros existentes mantêm seu valor.
 */

const MID = "1700000005_active_optional";

migrate((app) => {
  console.log(`[migration ${MID}] making users.active optional`);

  const col = app.findCollectionByNameOrId("users");
  const field = col.fields.getByName("active");
  if (!field) {
    throw new Error(`[migration ${MID}] users has no active field`);
  }
  // Idempotent up-path: skip if a prior run already relaxed it.
  if (field.required === false) {
    console.log(`[migration ${MID}] users.active already optional — skipping`);
    return;
  }
  field.required = false;
  app.save(col);
  console.log(`[migration ${MID}] users.active.required=false applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting — users.active.required=true`);

  const col = app.findCollectionByNameOrId("users");
  const field = col.fields.getByName("active");
  if (!field) {
    throw new Error(`[migration ${MID}] down: users has no active field`);
  }

  // Reverting to required=true is impossible if any inactive user exists
  // (active=false is the whole point of ROLES-06). Fail loudly instead of
  // swallowing the save error.
  const inactive = app.findRecordsByFilter("users", "active = false", "", 1, 0);
  if (inactive.length > 0) {
    throw new Error(
      `[migration ${MID}] down: cannot set active.required=true — ` +
      `inactive users exist. Reactivate or delete them before reverting.`
    );
  }

  field.required = true;
  app.save(col);
  console.log(`[migration ${MID}] users.active.required=true revert complete`);
});
