/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000020_vehicle_selfie.js
/*
 * 1700000020_vehicle_selfie.js — spec própria para cena dentro de veículo
 *
 * Project:   prompt-factory-db
 * Date:      2026-08-18
 * PB target: 0.38.x (JSVM migrate API)
 *
 * POR QUÊ:
 *   Havia 29 cenários ativos `scenario_type='vehicle'` e NENHUMA spec ativa com
 *   `camera_type='vehicle'`. `pickCompatibleTechSpec` caía no fallback e entregava a
 *   `Standard Veo3 Selfie` — genérica, sem uma palavra sobre estar dentro de um carro,
 *   cockpit ou iate. Medido em prod (18/08): 148 de 3.000 sorteios.
 *
 *   A PF-2 tinha mantido esses cenários com linguagem de selfie na descrição
 *   APOIADA em não existir spec vehicle (ver o topo de src/lib/vehicleSpecGuard.js).
 *   A decisão do Alex (18/08) foi criar a spec mantendo o formato SELFIE — e não um
 *   POV externo, que exigiria reescrever 26 descrições e mataria a intimidade que é o
 *   valor do formato.
 *
 * MÃO ANCORADA:
 *   O problema real do Veo dentro de um veículo é justificar por que a mão dele não
 *   está segurando o telefone. A doutrina que o Weuker adotou em 15/08 (~49 vídeos:
 *   collar, beard, chin) resolve isso ancorando a mão livre num objeto. Dentro do
 *   carro o âncora é óbvio: volante, manche, câmbio, apoio de braço. É isso que o
 *   texto desta spec exige — e proíbe a mão solta gesticulando, que é o artefato nº 1.
 *
 * DEPENDÊNCIA DE CÓDIGO:
 *   `vehicle` precisa estar em SELFIE_CAMERA_TYPES (src/lib/vehicleSpecGuard.js),
 *   senão `scripts/pf2-guard-vehicle-spec.mjs` acusa os 26 cenários no instante em que
 *   esta spec ficar ATIVA. As duas mudanças são do mesmo commit — não deploye uma sem
 *   a outra.
 *
 * IDEMPOTENTE: cria só se não existir; nunca sobrescreve nem duplica.
 */
const MID = "1700000020_vehicle_selfie";

const SPEC_NAME = "Vehicle Selfie";
const SPEC_LEGACY_ID = "pf-vehicle-selfie";

// Texto literal da spec. Inline como constante, no padrão de 1700000016/18/19 —
// evita dependência de arquivo em tempo de boot do PocketBase.
const SPEC_TEXT = "Aspect ratio: 9:16. Duration: 8 seconds. Camera style: Intimate selfie filmed INSIDE a vehicle — the protagonist, a distinguished silver-haired man, holds the phone at classic selfie angle from the driver or passenger seat, his face filling most of the vertical frame with the interior and the world beyond the glass visible behind him. ANCHORED HAND: his free hand always rests on a real anchor — the steering wheel, the yoke, the gear lever or the armrest — resting still and naturally, NEVER floating in mid-air and NEVER gesticulating. He speaks to camera in Spanish, calm and unhurried; his is the ONLY voice. Seatbelt fastened and correctly routed across the chest whenever the vehicle is moving. Realistic iPhone selfie quality: dashboard and instrument glow, natural light through the glass, honest reflections, authentic engine and ambient sound. NEVER show any phone or device in the shot. NEVER let the anchored hand leave its anchor to gesture. NEVER show another person in frame. NEVER add text, subtitles, captions or overlay. NEVER add rings, bands, watches or accessories on his fingers or wrists. NEVER add background music or soundtrack. NEVER have anyone sing.";

migrate((app) => {
  console.log(`[migration ${MID}] starting`);

  let spec = null;
  try {
    spec = app.findFirstRecordByFilter("technical_specs", "name = {:name}", { name: SPEC_NAME });
  } catch (_) {
    spec = null;
  }

  if (spec) {
    console.log(`[migration ${MID}] spec "${SPEC_NAME}" já existe (${spec.id}) — não sobrescreve`);
    if (spec.getString("status") !== "active") {
      console.log(`[migration ${MID}] WARN: a spec "${SPEC_NAME}" existe mas está ` +
        `status='${spec.getString("status")}'. Enquanto não estiver ATIVA, os 29 cenários ` +
        `vehicle continuam caindo na Standard Veo3 Selfie (degrada, não quebra).`);
    }
  } else {
    // technical_specs.owner é required:true — mesmo padrão de herança da 1700000019.
    let owner = "";
    const outros = app.findRecordsByFilter("technical_specs", "id != ''", "", 1, 0);
    if (outros.length > 0) owner = outros[0].getString("owner");
    if (!owner) {
      const users = app.findRecordsByFilter("users", "id != ''", "", 1, 0);
      if (users.length > 0) owner = users[0].id;
    }

    if (!owner) {
      console.log(`[migration ${MID}] WARN: nenhum owner disponível (technical_specs e users vazios) — ` +
        `seed da spec "${SPEC_NAME}" PULADO. Os cenários vehicle seguem na Standard Veo3 Selfie.`);
    } else {
      const rec = new Record(app.findCollectionByNameOrId("technical_specs"));
      rec.set("name", SPEC_NAME);
      rec.set("technical_text", SPEC_TEXT);
      rec.set("camera_type", "vehicle");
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

  // Inativa (NUNCA apaga) e busca por legacy_id, não por name — uma spec de mesmo
  // nome criada à mão pelo operador não é nossa e fica intocada. (Mesmo raciocínio
  // do achado P2 do Codex na 1700000019.)
  try {
    const spec = app.findFirstRecordByFilter("technical_specs", "legacy_id = {:legacy}", { legacy: SPEC_LEGACY_ID });
    spec.set("status", "inactive");
    app.save(spec);
    console.log(`[migration ${MID}] down: spec "${SPEC_NAME}" inativada (${spec.id}) — NÃO apagada. ` +
      `Os cenários vehicle voltam a cair na Standard Veo3 Selfie.`);
  } catch (e) {
    console.log(`[migration ${MID}] down: nenhuma spec com legacy_id=${SPEC_LEGACY_ID} — skipping (${e})`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
