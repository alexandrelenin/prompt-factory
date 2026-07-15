/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000013_backfill_speech_usage.js
/*
 * 1700000013_backfill_speech_usage.js — backfill idempotente de use_count + last_used_at
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-11
 * PB target: 0.38.x (JSVM migrate API)
 * Req:       SPK-02
 *
 * Preenche use_count e last_used_at em speeches com base no histórico real de
 * generated_prompts.speech_id. Sem este backfill, speeches que já foram usadas
 * apareceriam com use_count=0, fazendo o engine das Phases 19-20 tratá-las como
 * nunca usadas e potencialmente repeti-las nas primeiras rodadas pós-deploy.
 *
 * Contexto de dados verificado em prod (2026-06-11):
 *   - 780 generated_prompts, todos com speech_id preenchido
 *   - 2.177 speeches no total
 *   - Carregar 780 registros em memória é safe dentro do budget do JSVM
 *
 * Algoritmo:
 *   1. Carrega todos os generated_prompts (findAllRecords — 780 registros)
 *   2. Agrupa por speech_id em usageMap → { count, lastUsedAt }
 *      Comparação de timestamps ISO por ordenação lexicográfica (formato consistente no PB)
 *   3. Para cada speech_id no usageMap:
 *      a. findRecordById com try/catch — speeches deletadas são silenciosamente puladas
 *      b. Guard use_count > 0 — se já preenchido, skip (idempotência preserva edição manual)
 *      c. set use_count + last_used_at e save
 *
 * Down-path: no-op — backfill é lossy; reverter requer backup.
 *   O cálculo de use_count deriva de dados existentes em generated_prompts,
 *   mas não há como distinguir o valor backfillado de um valor editado manualmente.
 *   Mesmo padrão de 1700000008_normalize_emotion_category.js.
 */

const MID = "1700000013_backfill_speech_usage";

migrate((app) => {
  console.log(`[migration ${MID}] iniciando backfill de use_count + last_used_at em speeches`);

  // Prerequisite check: migration 1700000011 must have run first
  const speechCollection = app.findCollectionByNameOrId("speeches");
  if (!speechCollection.fields.getByName("use_count")) {
    throw new Error(`[migration ${MID}] 'use_count' field not found on speeches — run migration 1700000011 first`);
  }
  if (!speechCollection.fields.getByName("last_used_at")) {
    throw new Error(`[migration ${MID}] 'last_used_at' field not found on speeches — run migration 1700000011 first`);
  }

  // 1. Carregar todos os generated_prompts em memória
  //    780 registros — safe para in-memory
  const prompts = app.findAllRecords("generated_prompts");
  console.log(`[migration ${MID}] carregados ${prompts.length} generated_prompts`);

  // 2. Agrupar por speech_id
  const usageMap = {}; // { speechId: { count: N, lastUsedAt: null } }
  for (const p of prompts) {
    const sid = p.get("speech_id");
    if (!sid) continue;

    if (!usageMap[sid]) {
      usageMap[sid] = { count: 0, lastUsedAt: null };
    }

    usageMap[sid].count++;

    // Usar campo "created" (quando o prompt foi gerado) em vez de production_date
    // (data de posting intencional, pode ser futura). "created" é o melhor proxy
    // para "momento de uso" da fala.
    const created = p.get("created"); // "YYYY-MM-DD HH:MM:SS.mmmZ" — comparável lexicograficamente
    if (created && (!usageMap[sid].lastUsedAt || created > usageMap[sid].lastUsedAt)) {
      usageMap[sid].lastUsedAt = created;
    }
  }

  const distinctSpeeches = Object.keys(usageMap).length;
  console.log(`[migration ${MID}] ${distinctSpeeches} speeches distintas referenciadas`);

  // 3. Atualizar cada speech referenciada
  let updated = 0;
  for (const [speechId, data] of Object.entries(usageMap)) {
    let speech;
    try {
      speech = app.findRecordById("speeches", speechId);
    } catch (e) {
      // Speech pode ter sido deletada após a geração do prompt — skip silencioso
      continue;
    }

    const existingCount = speech.get("use_count") || 0;
    if (existingCount > 0) {
      // Já backfillado (ou editado manualmente) — preservar (idempotência)
      continue;
    }

    speech.set("use_count", data.count);
    if (data.lastUsedAt) {
      speech.set("last_used_at", data.lastUsedAt);
    }
    app.save(speech);
    updated++;
  }

  console.log(`[migration ${MID}] backfill: ${updated} speeches atualizados`);
}, (app) => {
  // down: no-op — backfill é lossy; reverter requer backup
  console.log(`[migration ${MID}] down: no-op (lossy backfill)`);
});
