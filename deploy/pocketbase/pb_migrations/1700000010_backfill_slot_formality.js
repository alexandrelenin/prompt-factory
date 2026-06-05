/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000010_backfill_slot_formality.js
/*
 * 1700000010_backfill_slot_formality.js — backfill idempotente de formality (quick-260605-iuu)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-05
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Escreve o campo `formality` nos 5 slots de posting_slots, conforme mapeamento
 * locked D-COH-04. Guarda idempotente: só escreve se o campo estiver vazio —
 * nunca sobrescreve edição manual do Alex.
 *
 * Down-path: limpa formality apenas se o valor atual for o que esta migration
 * escreveu. Se o Alex tiver editado para outro valor, não toca.
 *
 * Mapeamento D-COH-04:
 *   08:00 → casual
 *   11:30 → casual
 *   14:00 → smart-casual
 *   16:30 → smart-casual
 *   20:00 → formal
 */

const MID = "1700000010_backfill_slot_formality";

const FORMALITY_MAP = [
  { horario: "08:00", formality: "casual" },
  { horario: "11:30", formality: "casual" },
  { horario: "14:00", formality: "smart-casual" },
  { horario: "16:30", formality: "smart-casual" },
  { horario: "20:00", formality: "formal" },
];

migrate((app) => {
  console.log(`[migration ${MID}] backfilling formality on posting_slots (idempotent)`);

  for (const entry of FORMALITY_MAP) {
    // Aspas duplas obrigatórias no valor do filtro (Pitfall 2 — JSVM filter syntax)
    const recs = app.findRecordsByFilter("posting_slots", `horario = "${entry.horario}"`, "", 1, 0);

    if (recs.length === 0) {
      console.log(`[migration ${MID}] slot ${entry.horario} não encontrado — skip`);
      continue;
    }

    const rec = recs[0];
    const current = rec.get("formality");

    if (current) {
      console.log(`[migration ${MID}] slot ${entry.horario} já tem formality="${current}" — skip (idempotência)`);
      continue;
    }

    rec.set("formality", entry.formality);
    app.save(rec);
    console.log(`[migration ${MID}] slot ${entry.horario} → formality="${entry.formality}" ✓`);
  }

  console.log(`[migration ${MID}] backfill concluído`);
}, (app) => {
  // Down: reverte apenas se o valor atual for o que esta migration escreveu.
  // Edições manuais do Alex são preservadas.
  console.log(`[migration ${MID}] down — revertendo formality dos slots seedados`);

  for (const entry of FORMALITY_MAP) {
    const recs = app.findRecordsByFilter("posting_slots", `horario = "${entry.horario}"`, "", 1, 0);

    if (recs.length === 0) {
      console.log(`[migration ${MID}] down: slot ${entry.horario} não encontrado — skip`);
      continue;
    }

    const rec = recs[0];
    const current = rec.get("formality");

    if (current !== entry.formality) {
      console.log(`[migration ${MID}] down: slot ${entry.horario} tem formality="${current}" (editado) — preservando`);
      continue;
    }

    rec.set("formality", "");
    app.save(rec);
    console.log(`[migration ${MID}] down: slot ${entry.horario} formality revertido para ""`);
  }
});
