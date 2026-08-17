/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000018_family_moment.js
/*
 * 1700000018_family_moment.js — formato "Family Moment" (PF-3B)
 *
 * Project:   prompt-factory-db
 * Date:      2026-08-17
 * PB target: 0.38.x (JSVM migrate API)
 * Plano:     docs/plans/PF3B-family-moment.plan.md §4
 *
 * POR QUÊ:
 *   O mapa fixo scenario_type→camera_type mandava os 35 `situational_character`
 *   para a única spec companion ativa, a `Daughter Selfie`, cujo texto diz que a
 *   FILHA é a única voz e o pai NÃO fala. Mas 33 desses cenários (os `FAM-*`)
 *   descrevem o contrário: o PAI fala, com um familiar em quadro — e metade deles
 *   exige as DUAS mãos ("guides his young son's fingers onto the frets"), o que a
 *   `Standard Veo3 Selfie` proíbe ("NEVER gesticulating, NEVER waving").
 *   Esta migration abre o terceiro formato de selfie, que é o que eles realmente são.
 *
 * UP (três blocos, todos idempotentes):
 *   1. scenarios.scenario_type      — APPEND de "family_moment" aos values
 *   2. technical_specs.camera_type  — APPEND de "family" aos values
 *   3. seed da spec "Family Moment Selfie" (camera_type='family', status='active'),
 *      criada só se ainda não existir (busca por `name`)
 *
 * 🚨 ARMADILHA DO SELECTFIELD (a mesma que as migrations 11 e 14 registram):
 *   editar um SelectField REESCREVE o array `values`. Aqui se LÊ o array atual e se
 *   dá APPEND — nunca se substitui por uma lista literal. Substituir faria os
 *   valores existentes sumirem e TODOS os registros ficariam inválidos.
 *   `required: false` sempre (os campos são opcionais e há registros sem valor).
 *
 * ORDEM DE ROLLOUT (importante — §4 do plano):
 *   a spec tem que existir e estar ATIVA **antes** do PATCH dos 33 cenários
 *   (`scripts/patch-family-moment.py`). Invertido, os 33 caem no fallback
 *   `standard` de pickCompatibleTechSpec: degrada, não quebra, mas é exatamente o
 *   comportamento que esta entrega existe para evitar.
 *
 * DOWN (inverso, não destrutivo):
 *   remove "family_moment"/"family" dos values e INATIVA (status='inactive') a spec
 *   seeded. NÃO apaga a spec: `generated_prompts` referenciam technical_specs, e
 *   apagar quebraria o histórico.
 *
 *   ⚠️ Rode a down SÓ DEPOIS de reverter os dados (o log de rollback de
 *   patch-family-moment.py). Tirar "family_moment" dos values com registros ainda
 *   marcados assim deixa esses registros inválidos na próxima validação.
 */

const MID = "1700000018_family_moment";

const SPEC_NAME = "Family Moment Selfie";
const SPEC_LEGACY_ID = "pf3b-family-moment-selfie";

// Texto da spec — aprovado no despacho da PF-3B. As três regras que o justificam:
//   (1) exceção LIMITADA da mão livre: ela age dentro do gesto que a cena descreve,
//       e só isso — nunca gesticula/acena/aponta para a câmera;
//   (2) o familiar é MUDO e não endereça a câmera (o protagonista é a única voz);
//   (3) linguagem corporal geracional, NUNCA romântica/de casal.
const SPEC_TEXT = "Aspect ratio: 9:16. Duration: 8 seconds. Camera style: Natural lo-fi authentic handheld selfie — realistic iPhone 17 Pro Max or Samsung Galaxy S26 Ultra, 4K UHD. The PROTAGONIST holds the device with ONE arm extended in front at a slightly elevated angle, classic selfie pose, framing himself together with ONE family member from the scene. His free hand is engaged in the family gesture the scene describes (guiding, supporting, holding, embracing, adjusting) — this is the ONLY permitted use of the free hand: it acts inside the described action and NEVER gesticulates at the camera, NEVER waves, NEVER points. The family member is present, warm and natural, reacting to the moment — the family member does NOT speak, does NOT sing and does NOT address the camera. The protagonist is the ONLY voice: he speaks directly to camera at close range with warm direct eye contact. Family body language: protective, affectionate, generational — father/grandfather with child or grandchild, or adult son with his elderly mother — NEVER romantic, NEVER couple energy. Realistic human skin with natural pores and imperfections. Natural subtle micro-movements: slight head tilts, genuine blinks, breathing rhythm. NEVER show any phone or device in frame. NEVER add text, subtitles, captions or overlay. NEVER add rings, bands, watches or accessories on fingers or wrists. NEVER add background music, soundtrack or audio overlay. Speech must sound like real human conversation — natural pacing, warm tone, authentic emotion — NEVER robotic, NEVER synthesized, NEVER monotone.";

/**
 * Append idempotente de um valor a um SelectField.
 * LÊ os values atuais e adiciona — nunca substitui por lista literal.
 * Devolve true se escreveu, false se já estava lá.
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
  field.required = false;   // CRITICAL: registros existentes podem não ter valor
  app.save(col);
  console.log(`[migration ${MID}] ${collectionName}.${fieldName} += "${value}" (agora: ${field.values.join(", ")})`);
  return true;
}

/** Remoção idempotente (usada só na down). */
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

migrate((app) => {
  console.log(`[migration ${MID}] starting`);

  // ─── Bloco 1: scenarios.scenario_type += "family_moment" ──────────────────
  appendSelectValue(app, "scenarios", "scenario_type", "family_moment");

  // ─── Bloco 2: technical_specs.camera_type += "family" ─────────────────────
  appendSelectValue(app, "technical_specs", "camera_type", "family");

  // ─── Bloco 3: seed da spec "Family Moment Selfie" ─────────────────────────
  // Padrão de 1700000016_reviewer_seed.js: cria se não existir, nunca duplica.
  let spec = null;
  try {
    spec = app.findFirstRecordByFilter("technical_specs", "name = {:name}", { name: SPEC_NAME });
  } catch (_) {
    spec = null;
  }

  if (spec) {
    console.log(`[migration ${MID}] spec "${SPEC_NAME}" já existe (${spec.id}) — não sobrescreve`);
    // A up NÃO reativa: se alguém inativou a spec de propósito (ver §9 do plano,
    // mitigação do risco da mão livre), reativar por trás seria pior. Mas o ciclo
    // down→up deixa a spec inativa — a down inativa, a up encontra e não toca — e
    // aí os cenários family_moment caem no fallback `standard` em silêncio.
    // Por isso o aviso ALTO: sem ele, o operador só descobre pelo prompt errado.
    if (spec.getString("status") !== "active") {
      console.log(`[migration ${MID}] WARN: a spec "${SPEC_NAME}" existe mas está ` +
        `status='${spec.getString("status")}'. Enquanto ela não estiver ATIVA, os cenários ` +
        `family_moment caem no fallback 'standard'. Ative-a pela UI antes de rodar ` +
        `scripts/patch-family-moment.py.`);
    }
  } else {
    // technical_specs.owner é required:true (1700000003 relaxou só outfits e
    // speeches). Herdamos o owner de uma spec existente; sem nenhuma, do primeiro
    // usuário. Sem os dois, o seed é PULADO com aviso em vez de derrubar a
    // migration: sem a spec, pickCompatibleTechSpec cai em `standard` — degrada,
    // não quebra (rede de segurança do §2 do plano).
    let owner = "";
    const outros = app.findRecordsByFilter("technical_specs", "id != ''", "", 1, 0);
    if (outros.length > 0) owner = outros[0].getString("owner");
    if (!owner) {
      const users = app.findRecordsByFilter("users", "id != ''", "", 1, 0);
      if (users.length > 0) owner = users[0].id;
    }

    if (!owner) {
      console.log(`[migration ${MID}] WARN: nenhum owner disponível (technical_specs e users vazios) — ` +
        `seed da spec "${SPEC_NAME}" PULADO. Crie-a pela UI; até lá family_moment cai no fallback standard.`);
    } else {
      const rec = new Record(app.findCollectionByNameOrId("technical_specs"));
      rec.set("name", SPEC_NAME);
      rec.set("technical_text", SPEC_TEXT);
      rec.set("camera_type", "family");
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
  try {
    const spec = app.findFirstRecordByFilter("technical_specs", "name = {:name}", { name: SPEC_NAME });
    spec.set("status", "inactive");
    app.save(spec);
    console.log(`[migration ${MID}] down: spec "${SPEC_NAME}" inativada (${spec.id}) — NÃO apagada`);
  } catch (e) {
    console.log(`[migration ${MID}] down: spec "${SPEC_NAME}" não encontrada — skipping (${e})`);
  }

  // Remove os values na ordem inversa da up.
  try {
    removeSelectValue(app, "technical_specs", "camera_type", "family");
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove camera_type value: ${e}`);
  }
  try {
    removeSelectValue(app, "scenarios", "scenario_type", "family_moment");
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove scenario_type value: ${e}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
