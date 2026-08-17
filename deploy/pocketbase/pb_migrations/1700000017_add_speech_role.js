/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000017_add_speech_role.js
/*
 * 1700000017_add_speech_role.js — campo speech_role em speeches (PF-3, Daughter Selfie)
 *
 * Project:   prompt-factory-db
 * Date:      2026-08-16
 * PB target: 0.38.x (JSVM migrate API)
 * Plano:     docs/plans/PF3-daughter-selfie.plan.md §3.4
 *
 * POR QUÊ:
 *   Sob a spec técnica `Daughter Selfie` (camera_type='companion') quem fala é a
 *   FILHA, mas o motor sorteava a fala do pool geral — texto em 1ª pessoa masculina
 *   saindo na boca dela. O motor passa a exigir um pool próprio (`daughterPool`), e
 *   este campo é o que isola esse pool sem poluir eixos existentes: `emotion_category`
 *   é eixo de slot e `archetype` é eixo de persona — nenhum dos dois serve.
 *
 * UP:
 *   speeches.speech_role — SelectField opcional, maxSelect 1, values: ["daughter"].
 *   Aditivo e idempotente (skip se o campo já existir). Não toca em nenhum outro
 *   campo ou coleção, e não altera nenhum registro: os ~2.9k speeches existentes
 *   ficam com o campo vazio (= fala do protagonista), que é o default seguro.
 *
 * DOWN:
 *   Remove speeches.speech_role (mesmo padrão da down de 1700000014_speaker_field.js).
 *
 * required: false é CRÍTICO — todos os registros existentes nascem sem valor;
 * required: true reprovaria a validação de cada um deles.
 *
 * Nota sobre os valores: o campo é um select OPCIONAL, então o "vazio" não é uma
 * opção da lista — é a ausência de valor (o plano descreve o domínio como
 * `'' | 'daughter'`; em PocketBase isso se escreve `required: false` +
 * `values: ["daughter"]`, exatamente como `speaker` em 1700000014 admite vazio sem
 * listar "" entre main/companion).
 */

const MID = "1700000017_add_speech_role";

migrate((app) => {
  console.log(`[migration ${MID}] starting`);

  const sp = app.findCollectionByNameOrId("speeches"); // lança se a coleção não existir

  if (sp.fields.getByName("speech_role")) {
    console.log(`[migration ${MID}] speech_role already present on speeches — skipping`);
  } else {
    sp.fields.add(new SelectField({
      name: "speech_role",
      required: false, // CRITICAL: false — registros existentes não têm valor
      values: ["daughter"],
      maxSelect: 1,
    }));
    app.save(sp);
    console.log(`[migration ${MID}] speech_role added to speeches`);
  }

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);

  try {
    const sp = app.findCollectionByNameOrId("speeches");
    sp.fields.removeByName("speech_role");
    app.save(sp);
    console.log(`[migration ${MID}] down: speech_role removed from speeches`);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove speech_role from speeches: ${e}`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
