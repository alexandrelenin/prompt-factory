/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000019_companion_role.js
/*
 * 1700000019_companion_role.js — papel do acompanhante (PF-3C)
 *
 * Project:   prompt-factory-db
 * Date:      2026-08-17
 * PB target: 0.38.x (JSVM migrate API)
 * Plano:     docs/plans/PF3C-voz-do-acompanhante.plan.md §4
 *
 * POR QUÊ:
 *   A PF-3 criou UM pool de acompanhante (`speech_role='daughter'`) e UMA spec
 *   companion (`Daughter Selfie`, "filmed by the DAUGHTER … a beautiful young woman
 *   25-32"). Mas há cenários em que o acompanhante é a MÃE IDOSA do protagonista
 *   (FAM-VIN-03, FAM-CAR-03, FAM-CHE-03). Hoje só há duas saídas, ambas erradas:
 *   deixar a mãe falar (ela recebe fala de FILHA = trocar a fala) ou calá-la
 *   (contraria a decisão do Alex de 17/08: "a mãe dar um conselho ao filho pode").
 *   A saída certa é dar PAPEL ao acompanhante: o papel escolhe o pool de fala e a spec.
 *
 * UP (cinco blocos, todos idempotentes):
 *   1. speeches.speech_role          — APPEND de "mother" aos values
 *   2. scenarios.companion_role      — SelectField NOVO (["daughter","mother"])
 *   3. technical_specs.companion_role— SelectField NOVO (["daughter","mother"])
 *   4. `Daughter Selfie` → companion_role='daughter' (por `name`, só se estiver vazio)
 *   5. seed da spec "Mother Selfie" (camera_type='companion', companion_role='mother',
 *      status='active'), criada só se ainda não existir
 *
 * 🚨 ARMADILHA DO SELECTFIELD (a mesma das migrations 11, 14 e 18): editar um
 *   SelectField REESCREVE o array `values`. Aqui se LÊ o array atual e se dá APPEND —
 *   nunca se substitui por lista literal. Substituir faria "daughter" sumir de
 *   speech_role e as 20 falas da PF-3 ficariam inválidas.
 *   `required: false` sempre: campo vazio é o default (= 'daughter' no código).
 *
 * ORDEM DE ROLLOUT: a "Mother Selfie" tem que existir e estar ATIVA antes do PATCH
 *   dos cenários (`scripts/patch-family-moment.py`). Invertido, as cenas de mãe caem
 *   na Daughter Selfie (passo de fallback de pickCompatibleTechSpec): degrada, não
 *   quebra, mas o texto passa a descrever a filha numa cena de mãe.
 *
 * NINGUÉM CANTA: o texto da spec traz `NEVER have anyone sing` explícito, como a
 *   Daughter Selfie e a Family Moment Selfie.
 *
 * DOWN (inverso, não destrutivo):
 *   remove "mother" dos values de speech_role, remove os dois campos companion_role e
 *   INATIVA (status='inactive') a "Mother Selfie". NÃO apaga a spec: `generated_prompts`
 *   a referenciam e apagar quebraria o histórico.
 *
 *   ⚠️ Rode a down SÓ DEPOIS de reverter os dados (falas com speech_role='mother' e
 *   cenários com companion_role='mother'), senão esses registros ficam inválidos na
 *   próxima validação.
 */

const MID = "1700000019_companion_role";

const SPEC_NAME = "Mother Selfie";
const SPEC_LEGACY_ID = "pf3c-mother-selfie";

// Texto da spec — literal do §4 do plano. Espelha a Daughter Selfie trocando quem é o
// acompanhante e mantendo a regra dura de voz única (a mãe é a ÚNICA voz; o filho não
// fala) e a proibição de canto.
const SPEC_TEXT = "Aspect ratio: 9:16. Duration: 8 seconds. Camera style: Couple selfie filmed by the SON — the protagonist, a distinguished silver-haired man, holds the phone in classic selfie angle showing BOTH himself and his ELDERLY MOTHER together in frame. The mother is seated or standing close beside him, warm and dignified, her face clearly visible. SHE speaks to camera with a proud, affectionate, unhurried tone — talking about her son. The son does NOT speak — he simply smiles warmly, may rest a hand on her shoulder or hold her hand. Both look happy and natural together. Realistic iPhone selfie quality, natural ambient light, authentic environment sounds. Mother and son body language: tender, respectful, generational — NEVER romantic, NEVER couple energy, purely mother-son affection. The mother's voice is the ONLY voice — warm, mature, calm, speaking in Spanish. NEVER show any phone or device in the shot. NEVER add text, subtitles, captions or overlay. NEVER add rings, bands, watches or accessories on the son's fingers or wrists. NEVER add background music or soundtrack. NEVER have anyone sing.";

const DAUGHTER_SPEC_NAME = "Daughter Selfie";
const ROLE_VALUES = ["daughter", "mother"];

/**
 * Append idempotente de um valor a um SelectField.
 * LÊ os values atuais e adiciona — nunca substitui por lista literal.
 */
function appendSelectValue(app, collectionName, fieldName, value) {
  const col = app.findCollectionByNameOrId(collectionName);
  const field = col.fields.getByName(fieldName);
  if (!field) {
    throw new Error(`[migration ${MID}] ${collectionName}.${fieldName} não existe — migration anterior não rodou`);
  }
  if (field.values.includes(value)) {
    console.log(`[migration ${MID}] ${collectionName}.${fieldName} já contém "${value}" — skipping`);
    return false;
  }
  field.values.push(value); // APPEND — preserva os valores existentes
  field.required = false;   // CRITICAL: registros existentes não têm valor
  app.save(col);
  console.log(`[migration ${MID}] ${collectionName}.${fieldName} += "${value}" (agora: ${field.values.join(", ")})`);
  return true;
}

/** Remoção idempotente de um value (usada só na down). */
function removeSelectValue(app, collectionName, fieldName, value) {
  const col = app.findCollectionByNameOrId(collectionName);
  const field = col.fields.getByName(fieldName);
  if (!field) return;
  const idx = field.values.indexOf(value);
  if (idx < 0) {
    console.log(`[migration ${MID}] down: ${collectionName}.${fieldName} não tem "${value}" — skipping`);
    return;
  }
  field.values.splice(idx, 1);
  app.save(col);
  console.log(`[migration ${MID}] down: ${collectionName}.${fieldName} -= "${value}"`);
}

/** Cria o SelectField `companion_role` numa coleção, se ainda não existir. */
function addCompanionRole(app, collectionName) {
  const col = app.findCollectionByNameOrId(collectionName);
  if (col.fields.getByName("companion_role")) {
    console.log(`[migration ${MID}] ${collectionName}.companion_role já existe — skipping`);
    return;
  }
  col.fields.add(new SelectField({
    name: "companion_role",
    required: false, // CRITICAL: vazio é o default (= 'daughter' no código)
    values: ROLE_VALUES.slice(),
    maxSelect: 1,
  }));
  app.save(col);
  console.log(`[migration ${MID}] ${collectionName}.companion_role criado (${ROLE_VALUES.join(", ")})`);
}

migrate((app) => {
  console.log(`[migration ${MID}] starting`);

  // ─── Bloco 1: speeches.speech_role += "mother" ────────────────────────────
  appendSelectValue(app, "speeches", "speech_role", "mother");

  // ─── Blocos 2 e 3: companion_role em scenarios e technical_specs ──────────
  addCompanionRole(app, "scenarios");
  addCompanionRole(app, "technical_specs");

  // ─── Bloco 4: a Daughter Selfie declara o seu papel ───────────────────────
  // Sem isto ela fica com companion_role vazio; o código trata vazio como
  // 'daughter' (default retrocompatível), então isto é explicitação, não conserto.
  try {
    const dau = app.findFirstRecordByFilter("technical_specs", "name = {:name}", { name: DAUGHTER_SPEC_NAME });
    if (dau.getString("companion_role")) {
      console.log(`[migration ${MID}] "${DAUGHTER_SPEC_NAME}" já tem companion_role='${dau.getString("companion_role")}' — não sobrescreve`);
    } else {
      dau.set("companion_role", "daughter");
      app.save(dau);
      console.log(`[migration ${MID}] "${DAUGHTER_SPEC_NAME}" (${dau.id}) → companion_role='daughter'`);
    }
  } catch (e) {
    console.log(`[migration ${MID}] "${DAUGHTER_SPEC_NAME}" não encontrada — skipping (${e})`);
  }

  // ─── Bloco 5: seed da spec "Mother Selfie" ────────────────────────────────
  // Padrão de 1700000016_reviewer_seed.js / 1700000018: cria se não existir, nunca duplica.
  let spec = null;
  try {
    spec = app.findFirstRecordByFilter("technical_specs", "name = {:name}", { name: SPEC_NAME });
  } catch (_) {
    spec = null;
  }

  if (spec) {
    console.log(`[migration ${MID}] spec "${SPEC_NAME}" já existe (${spec.id}) — não sobrescreve`);
    // A up NÃO reativa (inativar pode ter sido decisão de operação). Mas o ciclo
    // down→up deixa a spec inativa e, sem ela ATIVA, as cenas de mãe caem na
    // Daughter Selfie em silêncio — daí o aviso ALTO.
    if (spec.getString("status") !== "active") {
      console.log(`[migration ${MID}] WARN: a spec "${SPEC_NAME}" existe mas está ` +
        `status='${spec.getString("status")}'. Enquanto ela não estiver ATIVA, as cenas com ` +
        `companion_role='mother' caem na Daughter Selfie (texto de filha em cena de mãe). ` +
        `Ative-a pela UI antes de rodar scripts/patch-family-moment.py.`);
    }
    if (!spec.getString("companion_role")) {
      spec.set("companion_role", "mother");
      app.save(spec);
      console.log(`[migration ${MID}] "${SPEC_NAME}" (${spec.id}) → companion_role='mother'`);
    }
  } else {
    // technical_specs.owner é required:true (1700000003 relaxou só outfits e speeches).
    // Herdamos o owner de uma spec existente; sem nenhuma, do primeiro usuário. Sem os
    // dois, o seed é PULADO com aviso em vez de derrubar a migration.
    let owner = "";
    const outros = app.findRecordsByFilter("technical_specs", "id != ''", "", 1, 0);
    if (outros.length > 0) owner = outros[0].getString("owner");
    if (!owner) {
      const users = app.findRecordsByFilter("users", "id != ''", "", 1, 0);
      if (users.length > 0) owner = users[0].id;
    }

    if (!owner) {
      console.log(`[migration ${MID}] WARN: nenhum owner disponível (technical_specs e users vazios) — ` +
        `seed da spec "${SPEC_NAME}" PULADO. Crie-a pela UI; até lá as cenas de mãe caem na Daughter Selfie.`);
    } else {
      const rec = new Record(app.findCollectionByNameOrId("technical_specs"));
      rec.set("name", SPEC_NAME);
      rec.set("technical_text", SPEC_TEXT);
      rec.set("camera_type", "companion");
      rec.set("companion_role", "mother");
      rec.set("status", "active");
      rec.set("legacy_id", SPEC_LEGACY_ID);
      rec.set("owner", owner);
      app.save(rec);
      console.log(`[migration ${MID}] spec "${SPEC_NAME}" criada (${rec.id}, owner=${owner})`);
    }
  }

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);

  // Inativa (NUNCA apaga) a spec seeded — generated_prompts a referenciam.
  //
  // Busca por `legacy_id`, NÃO por `name`: a up pula quando já existe uma spec com
  // este nome, então uma "Mother Selfie" criada à mão pelo operador NÃO foi criada
  // por esta migration — inativá-la no rollback desligaria trabalho de outra pessoa.
  // Só o registro que carrega o nosso legacy_id é nosso. (P2 da revisão do Codex.)
  try {
    const spec = app.findFirstRecordByFilter("technical_specs", "legacy_id = {:legacy}", { legacy: SPEC_LEGACY_ID });
    spec.set("status", "inactive");
    app.save(spec);
    console.log(`[migration ${MID}] down: spec "${SPEC_NAME}" inativada (${spec.id}, legacy_id=${SPEC_LEGACY_ID}) — NÃO apagada`);
  } catch (e) {
    console.log(`[migration ${MID}] down: nenhuma spec com legacy_id=${SPEC_LEGACY_ID} — skipping. ` +
      `Se existe uma "${SPEC_NAME}" sem esse legacy_id, ela é do operador e fica INTOCADA, de propósito. (${e})`);
  }

  // Remove os campos/values na ordem inversa da up.
  for (const col of ["technical_specs", "scenarios"]) {
    try {
      const c = app.findCollectionByNameOrId(col);
      c.fields.removeByName("companion_role");
      app.save(c);
      console.log(`[migration ${MID}] down: ${col}.companion_role removido`);
    } catch (e) {
      console.log(`[migration ${MID}] down: could not remove ${col}.companion_role: ${e}`);
    }
  }
  try {
    removeSelectValue(app, "speeches", "speech_role", "mother");
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove speech_role value: ${e}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
