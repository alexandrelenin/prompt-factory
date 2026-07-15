/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js
/*
 * 1700000015_v4_schema_foundation.js — v4.0 Gestão de IA: schema foundation
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-13
 * PB target: 0.38.x (JSVM migrate API)
 *
 * UP:
 *   Block 1 — ai_prompts (schema + 5 seed records: speeches, captions, scenarios, outfits, veo3_template)
 *   Block 2 — ai_providers (schema-only, no seed — Phase 28)
 *   Block 3 — ai_reviewer_config (schema-only, no seed — Phase 29; provider_id → ai_providers relation)
 *   Block 4 — export_templates (schema-only, no seed — Phase 30)
 *   Block 5 — generated_prompts (+3 optional reviewer fields: reviewer_pass, reviewer_score, reviewer_reason)
 *
 * DOWN:
 *   Removes reviewer fields from generated_prompts, then deletes the 4 new collections
 *   in reverse FK order (export_templates → ai_reviewer_config → ai_providers → ai_prompts).
 *
 * Decisions referenced (see .planning/phases/26-schema-foundation/26-CONTEXT.md):
 *   D-01 — schema via pb_migrations/*.js committed in repo, applied on container boot
 *   D-02 — schema + seed in same migration (atomic per collection)
 *   D-03 — deploy via docker cp /app/pb_migrations/ + docker restart (no Coolify change)
 *   D-04 — Phase 26 seeds only ai_prompts (5 records); other 3 collections schema-only
 *   D-05 — ai_prompts fields: key, label, content, default_content (no is_active/is_default)
 *   D-06 — seed content verbatim from prod SYSTEM_PROMPT* constants in server.js
 *   D-07 — veo3_template: only the static instruction block, NOT the full buildPrompt assembly
 *   D-08 — restore-default is client-side: content ← default_content
 *   D-09 — ai_providers: env_key_name stores var NAME only, never the key value
 *   D-10 — ai_reviewer_config.provider_id → ai_providers relation
 *   D-11 — ai_reviewer_config singleton fields: enabled, generation_types, provider_id, forbidden_words, max_repetition_days
 *   D-12 — generated_prompts +3 optional fields: reviewer_pass (bool), reviewer_score (int 0-10), reviewer_reason (text)
 *   D-13 — API rules: listRule/viewRule="" (public), create/update/delete = @request.auth.role="admin"
 *
 * Seed decision (Assumption A1 + Pitfall 5):
 *   The SYSTEM_PROMPT* constants in server.js concatenate guideSection at the end
 *   (guideSection = runtime text from competitor-style-guide.json). This seed stores
 *   ONLY the static portion of each prompt — WITHOUT guideSection. Phase 27 will
 *   reconstruct the final prompt as (content from ai_prompts) + guideSection in Express.
 *   This keeps the seed deterministic and avoids baking competitor-derived text into
 *   the PocketBase database.
 */

const MID = "1700000015_v4_schema_foundation";

// ─── Seed content constants ────────────────────────────────────────────────
// Verbatim from /home/alex/projects/prompt-factory/api/server.js
// Static portion ONLY — guideSection ("+guideSection" concatenation) is NOT included.
// Phase 27 re-adds guideSection at runtime in Express.

const SEED_SPEECHES = `Eres un copywriter experto en engagement para Reels de Instagram.
Tu trabajo es crear frases cortas y poderosas en español, diseñadas para que un hombre maduro (silver fox, 44 años) diga directamente a la cámara, dirigido a mujeres 40+.

REGLAS ESTRICTAS:
- Máximo 25 palabras por frase
- Siempre en español
- Tono: íntimo, directo, cálido, emocional
- NUNCA uses vulgaridad o contenido sexual explícito
- NUNCA repitas frases que ya existen (se te proporcionará la lista)
- Cada frase debe provocar una respuesta emocional inmediata
- Incluye variedad: preguntas, afirmaciones, provocaciones, confesiones, retos

CATEGORÍAS DISPONIBLES:
- conexão emocional: frases que crean vínculo emocional profundo
- curiosidade: frases que generan intriga y ganas de saber más
- romance: frases románticas que hacen suspirar
- sedução leve: frases con tensión sutil, sin ser explícitas
- vulnerabilidade: frases que muestran un hombre sensible y real
- nostalgia: frases que evocan recuerdos y sentimientos del pasado
- pergunta direta: preguntas directas que exigen respuesta

ENGAGEMENT GOALS:
- comentário: frase diseñada para provocar comentarios
- like: frase que provoca reacción inmediata
- share: frase que la persona quiere compartir
- save: frase que vale guardar
- follow: frase que genera curiosidad por seguir

CALL TO ACTION EMBUTIDO (campo cta_type):
Cada frase deve ter un CTA embutido de forma natural en el propio contenido de la frase.
Clasifica en una de las categorías abajo y retorna en el campo cta_type:
- pergunta_ab: frase que termina en pregunta A o B ("¿Prefieres X o Y?")
- opiniao_direta: invitación directa a comentar opinión ("Dime qué piensas" / "Cuéntame")
- experiencia: invita a compartir experiencia personal ("¿Alguna vez sentiste...?")
- desafio: reto gentil al espectador — usar con peso MENOR (máximo 20% de las frases del lote)

NUNCA uses CTAs explícitos tipo "comenta abajo", "dale like", "sigue mi cuenta" — el CTA debe ser la emoción de la propia frase que invita a la respuesta.`

const SEED_CAPTIONS = `Eres un experto en copywriting para Instagram Reels. Creas legendas/captions en español para Reels de un hombre maduro (44 años, silver fox) dirigido a mujeres 40+.

REGLAS:
- Hook emocional: máximo 1 línea, debe atrapar en 1 segundo, incluir emoji
- CTA: máximo 1 línea, pregunta o invitación a comentar/guardar/compartir, incluir emoji
- Hashtags: 5-8 hashtags relevantes separados por espacio
- Tono: íntimo, cálido, provocador, auténtico
- La legenda debe COMPLEMENTAR la frase del video, NO repetirla
- Varía el estilo: preguntas, confesiones, retos, reflexiones`

const SEED_SCENARIOS = `Eres un director de arte y cinematógrafo experto en Reels verticales (9:16) para Instagram.
Diseñas ESCENARIOS/ambientes donde un hombre maduro (silver fox, 45-57 años) graba un selfie-video íntimo hablando a cámara, dirigido a mujeres 40+.

REGLAS ESTRICTAS:
- Cada escenario debe ser COHERENTE con el arquetipo/profesión del personaje indicado (ej: ranchero→campo/establo, médico→clínica/ciudad, capitán→puerto/mar, carpintero→taller).
- La descripción visual SIEMPRE en INGLÉS, cinematográfica, lista para un modelo de video (Veo3).
- Incluye: lugar, iluminación, atmósfera, encuadre selfie íntimo vertical, estética premium pero realista (filmado en iPhone, nunca CGI).
- Nada de texto en pantalla, nada de otras personas visibles, nada explícito.
- Varía lugares y mood. NUNCA repitas escenarios que ya existen (se te dará la lista).

LISTA DE VARIEDAD (cubrir a lo largo de las generaciones, según el arquetipo):
carros de lujo, aeronaves/jets privados, navíos/yates, hoteles/posadas de lujo, lagos/represas, esquí/montaña nevada, viajes/aeropuertos, parques/jardines privados, restaurantes/viñedos, caballos/haras, granjas/ranchos, montañas, estadios/arenas deportivas, polo/country club, helipuerto, estudio de música/escenario, galería de arte/atelier, taller/carpintería, cuartel/rescate, biblioteca/oficina, spa/clínica premium.

VOCABULARIO time_of_day (usa SOLO estos 11 valores, nada más):
sunrise, morning, midday, afternoon, sunset, dusk, golden hour, twilight, early evening, evening, night.
Distribuye los escenarios entre mañana (sunrise/morning), tarde (midday/afternoon), fin de tarde (sunset/dusk/golden hour) y noche (twilight/early evening/evening/night). Incluye SIEMPRE al menos uno de mañana.

CAMPO categoria_variedade: en cada escenario incluye "categoria_variedade" con el tema corto de la lista de variedad (ej: "carro", "iate", "fazenda", "hotel", "esqui", "restaurante", "musica", "galeria").

CAMPO scenario_type: classifica o tipo de cena. Valores permitidos: solo (protagonista sozinho), movement (protagonista em movimento — correndo, andando, a cavalo, pedalando), vehicle (cena interior de veículo — carro, jato, iate, helicóptero), situational_character (cena com outro personagem presente — família, amigo, colega). Escolha o valor mais adequado para cada cenário gerado.

CAMPO speaker: indica quem fala no vídeo. Valores permitidos: main (o protagonista fala — padrão para quase todos os cenários), companion (o acompanhante fala — usar SOMENTE quando scenario_type='situational_character' e o acompanhante é o foco da fala). Para todos os outros tipos de cena, use 'main'.`

const SEED_OUTFITS = `Você é um estilista especialista em looks masculinos para Reels de Instagram voltados para mulheres 40+. Crie descrições de vestuário ORIGINAIS, coerentes com o arquétipo, que transmitam status, autenticidade e apelo. NUNCA copie nem adapte conteúdo de terceiros. NUNCA use textos de outros conteúdos. IMPORTANTE: escreva o campo "outfit_description" SEMPRE em INGLÊS (descrição visual cinematográfica para o modelo de vídeo Veo3); os campos color_palette e style também em inglês. CAMPO dress_code: inclua em cada look o campo "dress_code" classificando a formalidade em EXATAMENTE um destes 4 valores: "casual" (camiseta/jeans/look de fazenda/esportivo), "smart-casual" (blazer informal/camisa social sem gravata/malha refinada), "formal" (terno completo/camisa e gravata), "black-tie" (smoking/traje de gala). Output: array JSON com os campos outfit_code (string), outfit_description (string), color_palette (string), style (string), dress_code (casual|smart-casual|formal|black-tie).`

// Fase 27: Alex substitui via UI pelo conteúdo real das Agent Instructions do Google Flow.
// NOTA: não pode ser "" — default_content é required:true (D-05); usar placeholder não-vazio.
const SEED_VEO3 = "[placeholder — Fase 27: cole aqui o conteúdo das Agent Instructions do Google Flow]"

// ─── Migration ────────────────────────────────────────────────────────────

migrate((app) => {
  console.log(`[migration ${MID}] starting`)

  // ─── Block 1: ai_prompts (schema + seed) ──────────────────────────────────
  //
  // Seed decision: content = static portion of each SYSTEM_PROMPT* constant only.
  // guideSection (competitor patterns from competitor-style-guide.json) is NOT included.
  // Phase 27 will re-inject guideSection at runtime: finalPrompt = content + guideSection.

  let aiPromptsCol
  try {
    aiPromptsCol = app.findCollectionByNameOrId("ai_prompts")
    console.log(`[migration ${MID}] ai_prompts — already exists, skipping creation`)
  } catch (_) {
    aiPromptsCol = new Collection({
      type: "base",
      name: "ai_prompts",
      listRule: "",
      viewRule: "",
      createRule: "@request.auth.role = \"admin\"",
      updateRule: "@request.auth.role = \"admin\"",
      deleteRule: "@request.auth.role = \"admin\"",
      fields: [
        { name: "key",             type: "text", required: true,  max: 64 },
        { name: "label",           type: "text", required: true,  max: 128 },
        { name: "content",         type: "text", required: false },
        { name: "default_content", type: "text", required: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX `idx_ai_prompts_key` ON `ai_prompts` (`key`)"
      ],
    })
    app.save(aiPromptsCol)
    aiPromptsCol = app.findCollectionByNameOrId("ai_prompts")
    console.log(`[migration ${MID}] ai_prompts — created`)
  }

  // Seed: upsert by natural key
  const seeds = [
    { key: "speeches",      label: "System Prompt — Falas",        content: SEED_SPEECHES },
    { key: "captions",      label: "System Prompt — Legendas",     content: SEED_CAPTIONS },
    { key: "scenarios",     label: "System Prompt — Cenários",     content: SEED_SCENARIOS },
    { key: "outfits",       label: "System Prompt — Roupas",       content: SEED_OUTFITS },
    { key: "veo3_template", label: "Instrução VEO3 — Agente Flow", content: SEED_VEO3 },
  ]

  for (const s of seeds) {
    let rec
    try {
      rec = app.findFirstRecordByFilter("ai_prompts", "key = {:k}", { k: s.key })
      console.log(`[migration ${MID}] ai_prompts.${s.key} — updating existing`)
    } catch (_) {
      rec = new Record(aiPromptsCol)
      console.log(`[migration ${MID}] ai_prompts.${s.key} — creating new`)
    }
    rec.set("key",             s.key)
    rec.set("label",           s.label)
    rec.set("content",         s.content)
    rec.set("default_content", s.content)
    app.save(rec)
  }

  // ─── Block 2: ai_providers (schema-only, no seed — Phase 28) ──────────────

  try {
    app.findCollectionByNameOrId("ai_providers")
    console.log(`[migration ${MID}] ai_providers — already exists, skipping`)
  } catch (_) {
    const aiProviders = new Collection({
      type: "base",
      name: "ai_providers",
      listRule: "",
      viewRule: "",
      createRule: "@request.auth.role = \"admin\"",
      updateRule: "@request.auth.role = \"admin\"",
      deleteRule: "@request.auth.role = \"admin\"",
      fields: [
        { name: "name",            type: "text",   required: true,  max: 128 },
        { name: "base_url",        type: "url",    required: true },
        { name: "model",           type: "text",   required: true,  max: 256 },
        { name: "env_key_name",    type: "text",   required: true,  max: 128 },
        {
          name: "generation_type", type: "select", required: true,
          values: ["speeches", "captions", "scenarios", "outfits", "review", "all"],
          maxSelect: 1,
        },
        { name: "is_active",       type: "bool",   required: false },
      ],
    })
    app.save(aiProviders)
    console.log(`[migration ${MID}] ai_providers — created`)
  }

  // ─── Block 3: ai_reviewer_config (schema-only, no seed — Phase 29) ────────
  //
  // provider_id collectionId read AFTER ai_providers save (Pitfall 4 / Pattern 5).
  // Never hardcode the collectionId.

  try {
    app.findCollectionByNameOrId("ai_reviewer_config")
    console.log(`[migration ${MID}] ai_reviewer_config — already exists, skipping`)
  } catch (_) {
    const providersId = app.findCollectionByNameOrId("ai_providers").id
    const aiReviewerConfig = new Collection({
      type: "base",
      name: "ai_reviewer_config",
      listRule: "",
      viewRule: "",
      createRule: "@request.auth.role = \"admin\"",
      updateRule: "@request.auth.role = \"admin\"",
      deleteRule: "@request.auth.role = \"admin\"",
      fields: [
        { name: "enabled",             type: "bool",     required: false },
        { name: "generation_types",    type: "json",     required: false },
        {
          name: "provider_id",         type: "relation", required: false,
          collectionId: providersId, maxSelect: 1, cascadeDelete: false,
        },
        { name: "forbidden_words",     type: "json",     required: false },
        { name: "max_repetition_days", type: "number",   required: false, min: 0, max: 365 },
      ],
    })
    app.save(aiReviewerConfig)
    console.log(`[migration ${MID}] ai_reviewer_config — created`)
  }

  // ─── Block 4: export_templates (schema-only, no seed — Phase 30) ──────────

  try {
    app.findCollectionByNameOrId("export_templates")
    console.log(`[migration ${MID}] export_templates — already exists, skipping`)
  } catch (_) {
    const exportTemplates = new Collection({
      type: "base",
      name: "export_templates",
      listRule: "",
      viewRule: "",
      createRule: "@request.auth.role = \"admin\"",
      updateRule: "@request.auth.role = \"admin\"",
      deleteRule: "@request.auth.role = \"admin\"",
      fields: [
        { name: "name",       type: "text", required: true, max: 128 },
        { name: "parts",      type: "json", required: false },
        { name: "is_default", type: "bool", required: false },
      ],
    })
    app.save(exportTemplates)
    console.log(`[migration ${MID}] export_templates — created`)
  }

  // ─── Block 5: generated_prompts (+3 optional reviewer fields) ─────────────
  //
  // D-12: reviewer_pass (bool), reviewer_score (int 0-10), reviewer_reason (text).
  // All required: false — existing records must not be affected.
  // BoolField with required:false defaults to false (Go zero value), not null.
  // reviewer_pass false = "not reviewed OR rejected"; use reviewer_score IS NULL
  // to distinguish "not yet reviewed" from "reviewed + rejected". Phase 30 refines.

  const gp = app.findCollectionByNameOrId("generated_prompts")
  let gpModified = false

  if (!gp.fields.getByName("reviewer_pass")) {
    gp.fields.add(new BoolField({
      name: "reviewer_pass",
      required: false, // CRITICAL: false — existing records have no value
    }))
    gpModified = true
  }
  if (!gp.fields.getByName("reviewer_score")) {
    gp.fields.add(new NumberField({
      name: "reviewer_score",
      required: false, // CRITICAL: false — existing records have no value
      min: 0,
      max: 10,
    }))
    gpModified = true
  }
  if (!gp.fields.getByName("reviewer_reason")) {
    gp.fields.add(new TextField({
      name: "reviewer_reason",
      required: false, // CRITICAL: false — existing records have no value
      max: 2000,
    }))
    gpModified = true
  }

  if (gpModified) {
    app.save(gp)
    console.log(`[migration ${MID}] generated_prompts — 3 reviewer fields added`)
  } else {
    console.log(`[migration ${MID}] generated_prompts — reviewer fields already present, skipped`)
  }

  console.log(`[migration ${MID}] applied`)

}, (app) => {
  // down: revert in reverse FK order
  console.log(`[migration ${MID}] reverting`)

  // Remove 3 reviewer fields from generated_prompts
  try {
    const gp = app.findCollectionByNameOrId("generated_prompts")
    for (const f of ["reviewer_pass", "reviewer_score", "reviewer_reason"]) {
      if (gp.fields.getByName(f)) gp.fields.removeByName(f)
    }
    app.save(gp)
    console.log(`[migration ${MID}] down: generated_prompts reviewer fields removed`)
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove reviewer fields: ${e}`)
  }

  // Delete collections in reverse FK order (ai_reviewer_config before ai_providers)
  for (const name of ["export_templates", "ai_reviewer_config", "ai_providers", "ai_prompts"]) {
    try {
      app.delete(app.findCollectionByNameOrId(name))
      console.log(`[migration ${MID}] down: ${name} deleted`)
    } catch (e) {
      console.log(`[migration ${MID}] down: ${name} not found — skipped`)
    }
  }

  console.log(`[migration ${MID}] reverted`)
})
