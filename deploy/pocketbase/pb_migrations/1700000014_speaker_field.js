/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000014_speaker_field.js
/*
 * 1700000014_speaker_field.js — campo speaker em scenarios + canonizar camera_type em technical_specs
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-12
 * PB target: 0.38.x (JSVM migrate API)
 *
 * UP:
 *   Bloco 1 — scenarios.speaker (SelectField, required: false, values: main|companion)
 *   Bloco 2 — technical_specs.camera_type canonização: troca companion_daughter e walk_movement
 *             pelos valores curtos companion e walk (sem underscores), no SCHEMA e nos DADOS
 *             (records com valores antigos são renomeados de forma idempotente — PocketBase
 *             não migra dados automaticamente quando as opções de um SelectField mudam).
 *
 * Nota prod (2026-06-12): esta migration já foi aplicada em produção e os 4 records de
 * technical_specs foram atualizados manualmente (PATCH) para os valores canônicos — não há
 * records órfãos em prod. O bloco de canonização de dados abaixo existe para reprodutibilidade
 * (replay da migration em ambiente novo) e é no-op quando os dados já estão canônicos.
 *
 * DOWN:
 *   Remove scenarios.speaker
 *   Não reverte camera_type (canonização é permanente — valores curtos são a forma canônica)
 *
 * required: false é CRÍTICO em speaker — os 456 registros existentes não têm valor;
 * required: true causaria erro de validação em todos os records existentes.
 * (T-20-01-01: mitigação de Tampering)
 */

const MID = "1700000014_speaker_field";

migrate((app) => {
  console.log(`[migration ${MID}] starting`);

  // ─── Bloco 1: scenarios.speaker ───────────────────────────────────────────

  const sc = app.findCollectionByNameOrId("scenarios");

  if (sc.fields.getByName("speaker")) {
    console.log(`[migration ${MID}] speaker already present on scenarios — skipping`);
  } else {
    sc.fields.add(new SelectField({
      name: "speaker",
      required: false, // CRITICAL: false — existing records have no value
      values: ["main", "companion"],
      maxSelect: 1,
    }));
    app.save(sc);
    console.log(`[migration ${MID}] speaker added to scenarios`);
  }

  // ─── Bloco 2: technical_specs.camera_type canonização ─────────────────────

  const ts = app.findCollectionByNameOrId("technical_specs");
  const camField = ts.fields.getByName("camera_type");

  if (!camField) {
    console.log(`[migration ${MID}] camera_type not found on technical_specs — skipping canonization`);
  } else {
    // 2a. Schema: substituir valores com underscore pelos valores curtos canônicos
    if (!camField.values.includes("companion_daughter")) {
      // Já canonizado (não contém o valor antigo)
      console.log(`[migration ${MID}] camera_type schema already canonical (no companion_daughter found) — skipping schema change`);
    } else {
      camField.values = ["standard", "companion", "dialogue", "walk", "vehicle"];
      app.save(ts);
      console.log(`[migration ${MID}] camera_type schema canonized: companion_daughter→companion, walk_movement→walk`);
    }

    // 2b. Dados (idempotente, roda APÓS o schema estar canônico para que os novos
    //     valores passem na validação do SelectField): renomeia records que ainda
    //     carregam os valores antigos. No-op quando não há records com valor antigo.
    const RENAME = { companion_daughter: "companion", walk_movement: "walk" };
    const recs = app.findRecordsByFilter("technical_specs", "camera_type != ''", "", 0, 0);
    let renamed = 0;
    for (const r of recs) {
      const v = r.getString("camera_type");
      if (RENAME[v]) {
        r.set("camera_type", RENAME[v]);
        app.save(r);
        renamed++;
      }
    }
    console.log(`[migration ${MID}] camera_type data canonization: ${renamed} record(s) renamed`);
  }

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);

  // Remove speaker de scenarios
  try {
    const sc = app.findCollectionByNameOrId("scenarios");
    sc.fields.removeByName("speaker");
    app.save(sc);
    console.log(`[migration ${MID}] down: speaker removed from scenarios`);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove speaker from scenarios: ${e}`);
  }

  // Nota: camera_type canonização não é revertida — os valores curtos são a forma canônica.
  // A down function não restaura companion_daughter/walk_movement.
  console.log(`[migration ${MID}] revert complete (camera_type canonization NOT reverted — intentional)`);
});
