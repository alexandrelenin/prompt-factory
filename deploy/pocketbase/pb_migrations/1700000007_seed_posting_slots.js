/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js
/*
 * 1700000007_seed_posting_slots.js — seed idempotente insert-only (Phase 13, SLOT-02)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-04
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Popula `posting_slots` com os 5 slots iniciais copiados verbatim de
 * promptEngine.js:158-165 (getSlotConfig). Up-path é insert-only por horario:
 * se o slot já existir (checado via findRecordsByFilter), é ignorado — nunca
 * sobrescreve config editada pelo Alex (D-03 / T-13-04).
 *
 * Down-path remove apenas os 5 horários seedados, preservando slots criados
 * manualmente pelo Alex.
 *
 * Carry-forward D-02 Phase 12: 20:00 mantém intensities [3,4] (nível 4 válido).
 * NÃO eliminar o nível 4 deste slot.
 *
 * PADRÃO NOVO neste repo: nenhum migration anterior cria Records via
 * new Record(col) + app.save(). API JSVM é oficial mas não tinha precedente
 * aqui — verificar no apply real (PB druska) que os 5 registros aparecem.
 * Fallback documentado no Plan 02 SUMMARY: script Node admin-auth externo.
 */

const MID = "1700000007_seed_posting_slots";

// Dados verbatim de /home/alex/projects/prompt-factory/src/lib/promptEngine.js:159-165
// Mapeamento: categories → emotion_categories (nome do campo na collection)
// 20:00 = [3,4] — carry-forward D-02 Phase 12 (NÃO eliminar nível 4)
const SLOTS = [
  { horario: "08:00", label: "08:00 — leve/conexão",           intensities: [1, 2], emotion_categories: ["conexão emocional", "vulnerabilidade"] },
  { horario: "11:30", label: "11:30 — curiosidade/comentário", intensities: [2],    emotion_categories: ["curiosidade", "pergunta direta"] },
  { horario: "14:00", label: "14:00 — emocional",              intensities: [2, 3], emotion_categories: ["conexão emocional", "romance", "nostalgia"] },
  { horario: "16:30", label: "16:30 — romântico",              intensities: [2, 3], emotion_categories: ["romance", "sedução leve"] },
  { horario: "20:00", label: "20:00 — mais forte/sedutor",     intensities: [3, 4], emotion_categories: ["sedução leve", "romance"] },
];

migrate((app) => {
  console.log(`[migration ${MID}] seeding posting_slots (insert-only by horario)`);

  const col = app.findCollectionByNameOrId("posting_slots");

  for (const s of SLOTS) {
    // Dedup por horario — aspas duplas obrigatórias no valor (Pitfall 2:
    // sem aspas, "08:00" vira expressão inválida no filtro JSVM).
    const existing = app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0);
    if (existing.length > 0) {
      console.log(`[migration ${MID}] slot ${s.horario} já existe — skip (preserva config vigente)`);
      continue;
    }

    const rec = new Record(col);
    rec.set("horario", s.horario);
    rec.set("label", s.label);
    rec.set("intensities", s.intensities);             // json field aceita array direto
    rec.set("emotion_categories", s.emotion_categories);
    rec.set("status", "active");
    app.save(rec);
    console.log(`[migration ${MID}] inserido slot ${s.horario}`);
  }

  console.log(`[migration ${MID}] seed concluído`);
}, (app) => {
  // Down: remove apenas os 5 horários seedados por este migration.
  // NÃO toca slots criados manualmente pelo Alex depois.
  console.log(`[migration ${MID}] down — removendo slots seedados`);

  for (const s of SLOTS) {
    const recs = app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0);
    if (recs.length > 0) {
      app.delete(recs[0]);
      console.log(`[migration ${MID}] down: removido slot ${s.horario}`);
    }
  }
});
