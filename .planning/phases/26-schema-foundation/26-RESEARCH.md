# Phase 26: Schema Foundation - Research

**Researched:** 2026-06-13
**Domain:** PocketBase 0.38.2 JSVM migrations — criação de collections + seed idempotente
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Migration & idempotência**
- D-01: Schema via `pb_migrations/*.js` commitados no repo `prompt-factory-db`, aplicados no boot do container PocketBase. PB rastreia em `_migrations`.
- D-02: Schema + seed na mesma migration (atômico por collection). Seed usa upsert por chave natural (`key` em `ai_prompts`).
- D-03: [RESOLVIDO — ver §Architecture Patterns] `pb_migrations` não existia; researcher resolve o posicionamento.

**Escopo de seed**
- D-04: Fase 26 semeia apenas `ai_prompts` (5 registros). As outras 3 collections nascem schema-only.

**ai_prompts**
- D-05: Campos: `key` (text, único — `speeches|captions|scenarios|outfits|veo3_template`), `label` (text), `content` (text), `default_content` (text imutável). **Sem `is_active`/`is_default`**.
- D-06: Conteúdo semeado = verbatim do código de prod atual. Fonte: 4 constantes `SYSTEM_PROMPT*` em `server.js` + bloco estático veo3 em `promptEngine.js`.
- D-07: `veo3_template` recebe **apenas o bloco de instrução estática** — NÃO a montagem completa do `buildPrompt`. A estrutura de montagem condicional permanece no código.
- D-08: Restore-default = client-side puro: `content ← default_content`.

**ai_providers / ai_reviewer_config (schema-only nesta fase)**
- D-09: `ai_providers`: `name`, `base_url`, `model`, `env_key_name`, `generation_type` (select único: `speeches|captions|scenarios|outfits|review|all`), `is_active` (bool). API keys NUNCA no PB.
- D-10: `ai_reviewer_config.provider_id` → relation para `ai_providers`. Enum `review` no `generation_type`.
- D-11: `ai_reviewer_config` (singleton): `enabled`, `generation_types` (json array), `provider_id` (relation), `forbidden_words` (json array), `max_repetition_days` (int).

**generated_prompts (aditivo)**
- D-12: +3 campos opcionais (nullable): `reviewer_pass` (bool), `reviewer_score` (int 0-10), `reviewer_reason` (text). required: false — registros existentes não afetados.

**API rules**
- D-13: 4 collections de config: List/View = `""` (público), Create/Update/Delete = `@request.auth.role = "admin"`.

### Claude's Discretion
- Tipos PB precisos (text vs editor), ordem dos campos, nomes finais dentro do decidido.
- Estratégia exata de upsert na migration JS.
- Posicionamento/mount de `pb_migrations` no container (D-03 — resolvido nesta pesquisa).
- Estrutura interna do json `parts` de export_templates (fase 30).
- Índices (unique em `ai_prompts.key`).

### Deferred Ideas (OUT OF SCOPE)
- Seed de `ai_providers` / `ai_reviewer_config` / `export_templates` → fases 28/29/30.
- Template "Flow Agent" padrão (EXPORT-07) → fase 30.
- Refactor `buildPrompt` template-driven completo → fora de escopo permanente (pitfall).
- "Testar conexão", preview de template, override de rejeição → v4.1.
- Cache TTL 60s no Express (PROMPT-03) → fases 27/28.
</user_constraints>

---

## Summary

A fase 26 é exclusivamente de schema: criar 4 collections de configuração no PocketBase e adicionar 3 campos opcionais em `generated_prompts`, via arquivo JS commitado em `deploy/pocketbase/pb_migrations/` e deployado via `docker cp` + `docker restart`.

**D-03 — RESOLVIDO.** A investigação no container de produção revelou que o processo de deploy de migrations já está totalmente estabelecido neste projeto desde a v1.0. O mecanismo correto é: criar o arquivo em `deploy/pocketbase/pb_migrations/1700000015_<name>.js`, executar `docker cp` para `/app/pb_migrations/` dentro do container, e reiniciar. Nenhuma mudança de Coolify, nenhum segundo volume, nenhuma aprovação de infra necessária. O diretório `/app/pb_migrations/` é criado pelo `docker cp` automaticamente (ou pelo PB na primeira migration).

**Ponto crítico descoberto na investigação:** Os arquivos em `/app/pb_data/migrations/` são as auto-migrations geradas pelo PocketBase quando mudanças são feitas via dashboard. As migrations manuais do projeto vão em `/app/pb_migrations/` (sibling ao binário, não subdir do pb_data). Quando D-03 foi marcado como "possivelmente exige um segundo mount no Coolify", estava incorreto — o `docker cp` é suficiente e já é o processo estabelecido.

**Primary recommendation:** Um único arquivo `1700000015_v4_schema_foundation.js` em `deploy/pocketbase/pb_migrations/`, seguindo o padrão dos 14 arquivos existentes. Deployado via `docker cp /app/pb_migrations/` + `docker restart`.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Schema de collections PB | Database / Storage | — | Schema vive no PB SQLite via migrations JSVM |
| Seed de ai_prompts (5 registros) | Database / Storage | — | Dados de config persistidos no PB; lidos pelas fases 27–30 |
| Arquivo de migration | Repo (build artifact) | Container (runtime) | .js commitado no repo, copiado ao container na deploy |
| Deploy da migration | SSH + docker cp | Manual (Alex aprova) | Sem pipeline CI/CD para o container PB; docker cp estabelecido |
| Validação pós-migration | Admin UI PB / curl | — | Verificar fields + registros via REST API ou admin UI |

---

## D-03 Resolution: pb_migrations Placement and Mount

### Situação atual verificada

```
Container: ghcr.io/coollabsio/pocketbase:0.38.2
ENTRYPOINT: ["/app/pocketbase"]
CMD: ["serve", "--http=0.0.0.0:8080"]
Volume atual: s85n1n1l759rw79ochoq813f-pb-promptfactory-data → /app/pb_data

Estrutura de diretórios no container:
/app/
├── pocketbase         (binário)
├── pb_data/           (volume Coolify montado aqui)
│   ├── data.db
│   ├── auxiliary.db
│   ├── migrations/    ← auto-migrations do dashboard (NÃO as migrations manuais)
│   │   ├── 1700000009_catalog_expansion_fields.js  (copiado via docker cp em deploys anteriores)
│   │   ├── 1700000010_backfill_slot_formality.js
│   │   └── 1700000014_speaker_field.js
│   └── ...
└── [pb_migrations/ não existe — criado on-demand via docker cp]
```

**IMPORTANTE:** Existe uma discrepância entre onde os arquivos foram copiados em alguns deploys anteriores e o que é correto:

- `/app/pb_data/migrations/` = pasta de **auto-migrations do PocketBase** (geradas pelo dashboard). O PB também aplica arquivos JS aqui, porque é o `<dataDir>/migrations/` default.
- `/app/pb_migrations/` = default para **user-defined JS migrations** (`<dataDir>/../pb_migrations`). É o que o SUMMARY `260605-iuu` confirma como correto para o coollabsio image.

**Na prática, ambos funcionam para este container**, porque:
- Default de JS migrations: `<dataDir>/../pb_migrations` = `/app/pb_data/../pb_migrations` = `/app/pb_migrations/`
- O PB também lê `<dataDir>/migrations/` (onde estão as auto-migrations)

O SUMMARY `260605-iuu` documenta que os arquivos copiados inicialmente para `/app/pb_data/migrations/` NÃO triggerearam a migration — só funcionou ao copiar para `/app/pb_migrations/`.

### Processo correto estabelecido

[VERIFIED: projeto história — `260605-iuu-SUMMARY.md`] [CITED: pocketbase.io/docs/js-migrations/]

```bash
# 1. Criar o arquivo de migration no repo
# deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js

# 2. Copiar para o container (workstation → druska → container)
CTR=$(ssh druska "docker ps --filter ancestor=ghcr.io/coollabsio/pocketbase:0.38.2 --format '{{.ID}}' | head -n1")
scp deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js \
    druska:/tmp/1700000015_v4_schema_foundation.js
ssh druska "docker cp /tmp/1700000015_v4_schema_foundation.js ${CTR}:/app/pb_migrations/1700000015_v4_schema_foundation.js"

# 3. Reiniciar o container (migrations são aplicadas no boot)
ssh druska "docker restart $CTR && sleep 10"

# 4. Verificar nos logs
ssh druska "docker logs $CTR --since 30s 2>&1 | grep 1700000015"
```

**Resultado esperado nos logs:**
```
[migration 1700000015_v4_schema_foundation] applying...
[migration 1700000015_v4_schema_foundation] applied
```

### Não é necessário

- Nenhum segundo volume no Coolify [VERIFIED: estrutura atual do container]
- Nenhuma mudança de entrypoint ou `--migrationsDir`
- Nenhuma aprovação de infra do Alex além da autorização de execução do `docker cp` + `restart`

---

## Standard Stack

### Core (sem adições — schema-only phase)

| Library | Version | Purpose | Status |
|---------|---------|---------|--------|
| PocketBase JSVM | 0.38.2 | Runtime das migrations JS | Já deployado em prod |
| coollabsio/pocketbase | 0.38.2 | Imagem Docker | Sem mudança de versão |

**Sem novos pacotes npm.** Esta fase é exclusivamente de schema e dados no PB. [VERIFIED: CONTEXT.md — "Fora de escopo: qualquer mudança em server.js, promptEngine.js, storage.js ou nas páginas"]

---

## Architecture Patterns

### System Architecture (Phase 26 — schema only)

```
[Workstation dev]
  deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js
          |
          | scp → druska /tmp/
          |
[druska]
  docker cp /tmp/file → ${CTR}:/app/pb_migrations/
  docker restart ${CTR}
          |
          | boot
          |
[Container: coollabsio/pocketbase:0.38.2]
  /app/pocketbase serve --http=0.0.0.0:8080
          |
          | reads /app/pb_migrations/*.js on startup
          | checks _migrations table → runs unapplied
          |
  SQLite /app/pb_data/data.db
    ↳ ai_prompts (5 records seeded)
    ↳ ai_providers (schema only)
    ↳ ai_reviewer_config (schema only)
    ↳ export_templates (schema only)
    ↳ generated_prompts (+ 3 nullable fields)
```

### Recommended Project Structure

```
deploy/pocketbase/
├── pb_migrations/
│   ├── 1700000000_initial_schema.js    (existente)
│   ├── ...
│   ├── 1700000014_speaker_field.js     (existente — último aplicado)
│   └── 1700000015_v4_schema_foundation.js  (NOVO — esta fase)
└── README.md
```

O arquivo deve ter o número `1700000015` (incremento de 1 do último — `1700000014_speaker_field.js`).

---

### Pattern 1: Criar Collection nova com campos (plain objects)

[VERIFIED: `1700000000_initial_schema.js` do projeto + pocketbase.io/docs/js-collections/]

Para **criar uma collection nova** no JSVM migration, usar **plain objects** no array `fields:`. Os construtores `new TextField()` etc. dentro de `fields: [...]` de um `new Collection({...})` são silenciosamente descartados (bug de interop Goja→Go).

```javascript
/// <reference path="../pb_data/types.d.ts" />

const MID = "1700000015_v4_schema_foundation";

migrate((app) => {
  // ─── ai_prompts ─────────────────────────────────────────────────
  // Verificar idempotência: se já existe, pular criação
  let aiPrompts
  try {
    aiPrompts = app.findCollectionByNameOrId("ai_prompts")
    console.log(`[migration ${MID}] ai_prompts already exists — skipping creation`)
  } catch (_) {
    aiPrompts = new Collection({
      type: "base",
      name: "ai_prompts",
      listRule: "",           // público (D-13)
      viewRule: "",           // público (D-13)
      createRule: "@request.auth.role = \"admin\"",
      updateRule: "@request.auth.role = \"admin\"",
      deleteRule: "@request.auth.role = \"admin\"",
      fields: [
        { name: "key",             type: "text", required: true, max: 64 },
        { name: "label",           type: "text", required: true, max: 128 },
        { name: "content",         type: "text", required: false },
        { name: "default_content", type: "text", required: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX `idx_ai_prompts_key` ON `ai_prompts` (`key`)"
      ],
    })
    app.save(aiPrompts)
    console.log(`[migration ${MID}] ai_prompts created`)
    aiPrompts = app.findCollectionByNameOrId("ai_prompts")
  }

  // ... seed aqui (Pattern 3)

}, (app) => {
  // down: remover se existir
  try {
    app.delete(app.findCollectionByNameOrId("ai_prompts"))
    console.log(`[migration ${MID}] down: ai_prompts deleted`)
  } catch (e) {
    console.log(`[migration ${MID}] down: ai_prompts not found — skipped`)
  }
})
```

**Regra crítica:** `new Collection({ fields: [...plain objects...] })` funciona. `new Collection({ fields: [new TextField(...), ...] })` perde os campos silenciosamente. [VERIFIED: comment no `1700000000_initial_schema.js` deste projeto, linhas 34-41]

### Pattern 2: Adicionar campos em collection existente (construtores)

[VERIFIED: `1700000009_catalog_expansion_fields.js` + `1700000014_speaker_field.js` do projeto]

Para **adicionar campos em collection existente** (gerada_prompts), usar `fields.add(new XField(...))` — esta forma SIM funciona com construtores.

```javascript
// Adicionar 3 campos opcionais em generated_prompts (D-12)
const gp = app.findCollectionByNameOrId("generated_prompts")

if (!gp.fields.getByName("reviewer_pass")) {
  gp.fields.add(new BoolField({
    name: "reviewer_pass",
    required: false,    // CRÍTICO: false — registros existentes ficam null
  }))
}
if (!gp.fields.getByName("reviewer_score")) {
  gp.fields.add(new NumberField({
    name: "reviewer_score",
    required: false,
    min: 0,
    max: 10,
  }))
}
if (!gp.fields.getByName("reviewer_reason")) {
  gp.fields.add(new TextField({
    name: "reviewer_reason",
    required: false,
    max: 2000,
  }))
}
app.save(gp)
```

**Guard obrigatório: `if (!gp.fields.getByName("field_name"))`** antes de cada `fields.add()`. Garante idempotência: se a migration for executada duas vezes (ex: em restore), o campo não é duplicado. [VERIFIED: padrão dos migrations existentes `1700000009`, `1700000014`]

### Pattern 3: Upsert por chave natural para seed

[VERIFIED: pocketbase.io/docs/js-records/ + pattern documentado]

O PB não tem built-in upsert. Para o seed de `ai_prompts` (5 registros fixos por `key`):

```javascript
function upsertPrompt(app, collection, key, label, content, defaultContent) {
  let record
  try {
    record = app.findFirstRecordByFilter("ai_prompts", "key = {:key}", { key })
    console.log(`[migration ${MID}] ai_prompts.${key} — already exists, updating`)
  } catch (_) {
    record = new Record(collection)
    console.log(`[migration ${MID}] ai_prompts.${key} — creating new`)
  }
  record.set("key",             key)
  record.set("label",           label)
  record.set("content",         content)
  record.set("default_content", defaultContent)
  app.save(record)
}

// Após criar/encontrar a collection ai_prompts:
const col = app.findCollectionByNameOrId("ai_prompts")

upsertPrompt(app, col,
  "speeches",
  "System Prompt — Falas",
  SYSTEM_PROMPT_SPEECHES,
  SYSTEM_PROMPT_SPEECHES
)
// ... 4 mais
```

`findFirstRecordByFilter` retorna um record se encontrar, **lança exceção** se não encontrar (diferente de retornar null). Por isso o padrão é try/catch. [VERIFIED: pocketbase.io/docs/js-records/ — "findFirstRecordByFilter lança exceção"]

### Pattern 4: SelectField (single) — sintaxe correta

[VERIFIED: `1700000000_initial_schema.js` (users.role) + `1700000009` (dress_code)]

```javascript
// Em collection existente (.fields.add com construtor — funciona):
collection.fields.add(new SelectField({
  name: "generation_type",
  required: true,
  values: ["speeches", "captions", "scenarios", "outfits", "review", "all"],
  maxSelect: 1,   // maxSelect: 1 = single-select; > 1 = multi
}))

// Em collection nova (plain object dentro de fields: [...]):
{
  name: "generation_type",
  type: "select",
  required: true,
  values: ["speeches", "captions", "scenarios", "outfits", "review", "all"],
  maxSelect: 1
}
```

### Pattern 5: RelationField — sintaxe

[VERIFIED: `1700000000_initial_schema.js` (personas.owner)]

```javascript
// RelationField em nova collection (plain object):
{
  name: "provider_id",
  type: "relation",
  required: false,
  collectionId: "<id_de_ai_providers>",
  maxSelect: 1,
  cascadeDelete: false
}

// Em collection existente (.fields.add com construtor):
collection.fields.add(new RelationField({
  name: "provider_id",
  required: false,
  collectionId: app.findCollectionByNameOrId("ai_providers").id,
  maxSelect: 1,
  cascadeDelete: false,
}))
```

Para a collection `ai_reviewer_config` criada nesta migration, o `collectionId` de `ai_providers` deve ser lido **após** `app.save(aiProvidersCollection)`, porque o PB gera o ID no save.

### Pattern 6: JSONField

```javascript
// Plain object (em new Collection):
{ name: "forbidden_words", type: "json", required: false }
{ name: "generation_types", type: "json", required: false }

// O JSONField armazena qualquer JSON serializável, incluindo null.
// Para o seed de arrays vazios: record.set("forbidden_words", [])
```

### Pattern 7: API rules

[VERIFIED: pocketbase.io/docs/api-rules-and-filters/]

| Valor | Significado |
|-------|-------------|
| `null` | Acesso apenas para superusers (restrito) |
| `""` (string vazia) | **Público — qualquer request, sem autenticação** |
| `"@request.auth.id != \"\""` | Qualquer usuário autenticado |
| `"@request.auth.role = \"admin\""` | Apenas usuários com role=admin |

**D-13: Para as 4 novas collections de config:**
- `listRule: ""` e `viewRule: ""` → públicas (o Express lê sem Bearer token)
- `createRule: "@request.auth.role = \"admin\""` → só admin
- `updateRule: "@request.auth.role = \"admin\""` → só admin
- `deleteRule: "@request.auth.role = \"admin\""` → só admin

Esta configuração espelha `scenarios`/`outfits` no prod atual. [VERIFIED: ARCHITECTURE.md §Pitfalls — "public read, admin-write"]

---

### Anti-Patterns to Avoid

- **`new TextField()` dentro de `fields:[...]` em `new Collection()`:** É silenciosamente descartado — usar plain objects em `fields:[]` de collections novas, construtores apenas em `fields.add()` de collections existentes.
- **`required: true` em campo additive:** Registros existentes em `generated_prompts` não têm os 3 novos campos — `required: true` causaria erro de validação em todos os records existentes. Sempre `required: false` em campos aditivos.
- **Copiar migration para `/app/pb_data/migrations/`:** As migrations do dashboard ficam lá. Migrations manuais vão em `/app/pb_migrations/` (sibling ao binário, não subdir do pb_data).
- **`findFirstRecordByFilter` com filtro de igualdade em date fields:** Não afeta esta fase (campos text/bool/int), mas documentado para futuras migrations.
- **Criar o RelationField de `ai_reviewer_config.provider_id` usando ID hardcoded:** O ID de `ai_providers` deve ser lido do PB com `app.findCollectionByNameOrId("ai_providers").id` após o save, nunca hardcoded.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Upsert de record por chave | Logic imperativa | `try { findFirstRecordByFilter } catch { new Record }` | Padrão JSVM estabelecido; atômico na transaction |
| Unique constraint | Guard manual no código | `CREATE UNIQUE INDEX` no `indexes:[]` | SQLite garante; index criado no schema |
| Migrations tracking | Tabela custom `applied_migrations` | `_migrations` nativa do PB | PB rastreia e skips automaticamente |
| Schema versioning | Timestamp custom | Prefixo `1700000015_` no filename | PB ordena por filename; convenção já em uso |

---

## Open Questions (RESOLVED)

1. **Conteúdo verbatim do `veo3_template`**
   - O que sabemos: D-07 diz "bloco de instrução estática" do promptEngine.js; `buildAgentInstructions()` combina `technicalSpec.technical_text` + `negativeRules`. Esse texto é dinâmico por persona/spec.
   - O que está incerto: qual é exatamente o "bloco estático hardcoded" que o Alex considera como veo3_template. `promptEngine.js` não tem uma constante JSVM_TEMPLATE_STATIC separada — a instrução estática está implícita nas `technical_specs` do produto (que são registros PB). O "bloco estático" pode referir-se ao conteúdo de `buildAgentInstructions` quando as `technical_specs` ativas têm `leanMode: true` (Agent Instructions do Flow).
   - Recomendação para o planner: o seed de `veo3_template` no `default_content` deve ser um **placeholder descritivo** (`"[Cole aqui o conteúdo das Agent Instructions do Google Flow]"`) em vez de conteúdo inventado. Fase 27 permite ao Alex editar e preencher com o valor correto. Isso evita semear conteúdo errado que seria usado em prod por fase 27 sem revisão.
   - **Alternativa segura:** semear o conteúdo de `buildAgentInstructions(technicalSpec, negativeRules)` com a spec padrão ativa — mas isso exige lookup da spec no seed, o que adiciona complexidade. O placeholder é mais seguro para a fase de schema-only.

2. **O que é o "required" correto para `BoolField` em `generated_prompts.reviewer_pass`**
   - PocketBase `BoolField` sem valor padrão retorna `false` (zero value de bool em Go), não `null`. Para um campo que semanticamente significa "não revisado" (null) vs "aprovado" (true) vs "reprovado" (false), o tipo bool nativo do PB não suporta null verdadeiro.
   - Recomendação: usar `NumberField` ou `TextField` para `reviewer_pass` se null semântico for importante, OU documentar que `false` = "reprovado ou não revisado" e usar `reviewer_score IS NULL` para distinguir os estados. A fase 30 pode refinar isso.
   - Para esta fase: criar como `BoolField` com `required: false` conforme D-12. O comportamento de null vs false será tratado pela fase 30 quando a revisão for implementada.

---

## D-13: API Rules — Confirmação Exata

[VERIFIED: pocketbase.io/docs/api-rules-and-filters/]

| Rule | Valor para config collections | Efeito |
|------|-------------------------------|--------|
| `listRule` | `""` (string vazia) | Público — o Express lê sem token |
| `viewRule` | `""` (string vazia) | Público — any request |
| `createRule` | `"@request.auth.role = \"admin\""` | Só role=admin |
| `updateRule` | `"@request.auth.role = \"admin\""` | Só role=admin |
| `deleteRule` | `"@request.auth.role = \"admin\""` | Só role=admin |

**Verificação de consistência com prod:** `generated_prompts` é listável apenas com auth (`@request.auth.id != ""`). As 4 novas collections de config são mais abertas (listRule=`""`) porque são textos de instrução e metadados não-sensíveis, e o Express precisa ler sem passar token de usuário. [CITED: ARCHITECTURE.md §"Express lendo PB sem autenticação de service account"]

---

## Conteúdo de Seed — ai_prompts (5 registros)

Fonte: leitura direta de `server.js` [VERIFIED: código prod] + D-06 + D-07.

| key | label | Fonte do content / default_content |
|-----|-------|-------------------------------------|
| `speeches` | System Prompt — Falas | Constante `SYSTEM_PROMPT` em `server.js` linhas 103–139 (verbatim, incluindo guideSection embutido — ver nota) |
| `captions` | System Prompt — Legendas | Constante `CAPTION_SYSTEM_PROMPT` em `server.js` linhas 269–277 (verbatim) |
| `scenarios` | System Prompt — Cenários | Constante `SCENARIO_SYSTEM_PROMPT` em `server.js` linhas 346–367 (verbatim) |
| `outfits` | System Prompt — Roupas | Constante `OUTFIT_SYSTEM_PROMPT` em `server.js` linha 455 (verbatim) |
| `veo3_template` | Instrução VEO3 — Agente Flow | Placeholder descritivo (ver Open Question 1) |

**Nota sobre `guideSection`:** Os 4 `SYSTEM_PROMPT*` em `server.js` incluem `+ guideSection` no final. Esse trecho é gerado em runtime a partir de `competitor-style-guide.json` (lido em boot). O seed deve decidir: incluir o `guideSection` verbatim no texto semeado, ou semear apenas a parte estática sem ele. **Recomendação do planner:** incluir a parte estática sem `guideSection` no seed (a fase 27 passa a construir o prompt final como `content + guideSection` no Express, ou inclui guideSection no campo). Esta decisão tem impacto na fase 27 e deve ser explicitada no plano.

---

## Verificação em Produção (Critério 5 — zero regressão)

[VERIFIED: memórias do projeto `prod_pb_api_cloudflare_ua.md` + `prod_pb_admin_credentials.md`]

### Verificar schema aplicado (via REST, sem auth)

O PB está em produção. Verificação pós-migration:

```bash
# PB acessível via IP interno do druska (prod PB está atrás de Cloudflare Tunnel)
PB_IP="10.0.2.3"   # IP do container PocketBase em druska (verificado nesta pesquisa)
CTR="s85n1n1l759rw79ochoq813f-095000000000"  # Container ID atual

# 1. Health check
ssh druska "curl -s http://${PB_IP}:8080/api/health"
# Esperado: {"message":"API is healthy.","code":200,"data":{}}

# 2. Verificar que ai_prompts existe e tem 5 registros (listRule="" → sem auth)
ssh druska "curl -s -H 'User-Agent: Mozilla/5.0' 'http://${PB_IP}:8080/api/collections/ai_prompts/records?perPage=5'"
# Esperado: totalItems=5, items com key=speeches/captions/scenarios/outfits/veo3_template

# 3. Verificar collections schema-only (deve retornar totalItems=0)
for coll in ai_providers ai_reviewer_config export_templates; do
  ssh druska "curl -s 'http://${PB_IP}:8080/api/collections/${coll}/records?perPage=1'" | grep totalItems
done

# 4. Verificar campos de generated_prompts via record existente (requer auth)
# Neste momento não há registros (totalItems=0 confirmado nesta pesquisa)
# O planner deve incluir uma verificação via Admin UI: Collections → generated_prompts → Fields

# 5. Smoke test de geração (zero regressão)
# Verificar que POST /api/generate-speeches ainda retorna 200 com speeches válidos
# Esta é a única mudança em geração: nenhuma; server.js não muda nesta fase.
# O smoke test de zero regressão pode ser o acesso normal ao app em staging/prod.
```

**Cloudflare UA:** O acesso via `curl` interno (dentro do druska, via IP do container) não passa pelo Cloudflare — User-Agent padrão funciona. [VERIFIED: esta pesquisa — `ssh druska curl http://${PB_IP}:8080/...` retornou 200 em todas as verificações]

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PocketBase container (druska) | Deployment de migration | ✓ | 0.38.2 | — |
| SSH druska | docker cp + restart | ✓ | passwordless configurado | — |
| `docker cp` | Deployment do arquivo JS | ✓ | docker 24+ no druska | — |
| `/app/pb_migrations/` no container | PB ler a migration | ✗ (não existe ainda) | — | Criado automaticamente pelo `docker cp` |

**Diretório `/app/pb_migrations/` não existe:** Confirmado. O `docker cp` cria o diretório destino automaticamente se o path de destino for `<dir>/` (com barra final). Se o `docker cp` não criar, o planner deve incluir `docker exec $CTR mkdir -p /app/pb_migrations` antes do `docker cp`.

---

## Common Pitfalls

### Pitfall 1: Copiar migration para o diretório errado

**What goes wrong:** Arquivo copiado para `/app/pb_data/migrations/` (onde ficam as auto-migrations do dashboard) não é reprocessado pelo PB — a migration já foi "vista" ou não é o diretório correto para user JS migrations.

**Why it happens:** Confusão entre os dois diretórios de migrations que existem no container.

**How to avoid:** Sempre copiar para `/app/pb_migrations/`. Verificar nos logs pós-restart que a migration aparece como aplicada.

**Warning signs:** Restart sem nenhuma linha de log da migration; collections não criadas no admin UI.

[VERIFIED: `260605-iuu-SUMMARY.md` desvio item 2 — "copied to /app/pb_data/migrations/ didn't trigger on serve"]

---

### Pitfall 2: `required: true` em campo aditivo de collection existente

**What goes wrong:** `reviewer_pass` / `reviewer_score` / `reviewer_reason` com `required: true` faz a migration falhar porque os ~N registros existentes em `generated_prompts` não têm valor para os novos campos.

**How to avoid:** Sempre `required: false` em campos aditivos. [VERIFIED: comentário em `1700000009`, `1700000014` — "CRITICAL: false — existing records have no value"]

---

### Pitfall 3: Construtores (`new XField()`) em `fields:[]` de nova Collection

**What goes wrong:** Os campos são silenciosamente descartados — o `new Collection({...})` chama com `fields: [new TextField(...)]` retorna a collection com 0 campos customizados.

**How to avoid:** Para collections novas, usar sempre plain objects `{ name: "x", type: "text", ... }` no array `fields:`. Usar construtores apenas com `collection.fields.add(new XField(...))` em collections existentes.

[VERIFIED: `1700000000_initial_schema.js` linhas 34-41 — comentário explícito sobre este bug]

---

### Pitfall 4: RelationField com collectionId hardcoded

**What goes wrong:** O ID de `ai_providers` não é conhecido antes do save. Se `ai_reviewer_config` for criado no mesmo arquivo, o `collectionId` deve ser lido após o save de `ai_providers`.

**How to avoid:** Após `app.save(aiProvidersCollection)`, ler o ID com `app.findCollectionByNameOrId("ai_providers").id` e usar este ID na definição do RelationField de `ai_reviewer_config`.

---

### Pitfall 5: guideSection dinâmico no conteúdo semeado de speeches/captions/scenarios/outfits

**What goes wrong:** O conteúdo semeado inclui o texto do `guideSection` (que é gerado em runtime a partir do `competitor-style-guide.json`). Quando a fase 27 passa a ler do PB em vez do `SYSTEM_PROMPT` hardcoded, o Express deixa de injetar o `guideSection` dinamicamente — o comportamento muda.

**How to avoid:** Decidir explicitamente no plano da fase 26: semear SEM `guideSection` (e a fase 27 re-adiciona na hora de usar), ou semear COM o texto estático do `guideSection` atual. Documentar a decisão no plano da fase 27. Esta fase (26) é schema-only — a decisão impacta a fase 27.

---

### Pitfall 6: `findFirstRecordByFilter` lança exceção (não retorna null)

**What goes wrong:** Código que faz `const r = app.findFirstRecordByFilter(...)` sem try/catch quebra quando o record não existe (lança exceção em vez de retornar null/undefined).

**How to avoid:** Sempre envolver `findFirstRecordByFilter` em try/catch. Se lança exceção = não existe = criar novo record. [VERIFIED: pocketbase.io/docs/js-records/]

---

## Code Examples

### Exemplo completo de uma collection nova (ai_prompts) com idempotência e seed

```javascript
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js

const MID = "1700000015_v4_schema_foundation";

// Conteúdo de seed (verbatim de server.js, sem guideSection — fase 27 decide sobre guideSection)
const SEED_SPEECHES = `Eres un copywriter experto en engagement para Reels de Instagram. 
Tu trabajo es crear frases cortas y poderosas en español...`

// (copiar verbatim das constantes em server.js)

migrate((app) => {
  console.log(`[migration ${MID}] starting`);

  // ─── 1. ai_prompts (schema + seed) ─────────────────────────────
  let aiPromptsCol
  try {
    aiPromptsCol = app.findCollectionByNameOrId("ai_prompts")
    console.log(`[migration ${MID}] ai_prompts — already exists`)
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

  // Seed: upsert por key
  const seeds = [
    { key: "speeches",      label: "System Prompt — Falas",        content: SEED_SPEECHES },
    { key: "captions",      label: "System Prompt — Legendas",     content: SEED_CAPTIONS },
    { key: "scenarios",     label: "System Prompt — Cenários",     content: SEED_SCENARIOS },
    { key: "outfits",       label: "System Prompt — Roupas",       content: SEED_OUTFITS },
    { key: "veo3_template", label: "Instrução VEO3 — Agente Flow", content: "" },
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

  // ─── 2. ai_providers (schema-only) ─────────────────────────────
  try {
    app.findCollectionByNameOrId("ai_providers")
    console.log(`[migration ${MID}] ai_providers — already exists`)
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
        { name: "generation_type", type: "select", required: true,
          values: ["speeches","captions","scenarios","outfits","review","all"], maxSelect: 1 },
        { name: "is_active",       type: "bool",   required: false },
      ],
    })
    app.save(aiProviders)
    console.log(`[migration ${MID}] ai_providers — created`)
  }

  // ─── 3. ai_reviewer_config (schema-only, com relation) ─────────
  try {
    app.findCollectionByNameOrId("ai_reviewer_config")
    console.log(`[migration ${MID}] ai_reviewer_config — already exists`)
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
        { name: "provider_id",         type: "relation", required: false,
          collectionId: providersId, maxSelect: 1, cascadeDelete: false },
        { name: "forbidden_words",     type: "json",     required: false },
        { name: "max_repetition_days", type: "number",   required: false, min: 0, max: 365 },
      ],
    })
    app.save(aiReviewerConfig)
    console.log(`[migration ${MID}] ai_reviewer_config — created`)
  }

  // ─── 4. export_templates (schema-only) ─────────────────────────
  try {
    app.findCollectionByNameOrId("export_templates")
    console.log(`[migration ${MID}] export_templates — already exists`)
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

  // ─── 5. generated_prompts (+3 campos opcionais) ─────────────────
  const gp = app.findCollectionByNameOrId("generated_prompts")
  let gpModified = false

  if (!gp.fields.getByName("reviewer_pass")) {
    gp.fields.add(new BoolField({   name: "reviewer_pass",   required: false }))
    gpModified = true
  }
  if (!gp.fields.getByName("reviewer_score")) {
    gp.fields.add(new NumberField({ name: "reviewer_score",  required: false, min: 0, max: 10 }))
    gpModified = true
  }
  if (!gp.fields.getByName("reviewer_reason")) {
    gp.fields.add(new TextField({   name: "reviewer_reason", required: false, max: 2000 }))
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
  // down: remover em ordem reversa de dependência
  console.log(`[migration ${MID}] reverting`)

  // Remover 3 campos de generated_prompts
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

  // Remover collections (ordem reversa de FK: ai_reviewer_config antes de ai_providers)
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
```

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | O `guideSection` NÃO deve ser incluído no seed de speeches/captions/scenarios/outfits — semear apenas a parte estática | Conteúdo de Seed | A fase 27 pode quebrar se não reinjectar guideSection |
| A2 | `veo3_template` semeado como placeholder vazio ou descritivo (não conteúdo real das technical_specs) | Open Questions | Fase 27 edita manualmente — sem impacto em geração enquanto fase 27 não ler do PB |
| A3 | `reviewer_pass` como BoolField (false = reprovado OU não revisado) é aceitável para esta fase | Open Questions Q2 | Fase 30 pode querer null semântico — pode exigir mudança de tipo |
| A4 | `docker cp` cria `/app/pb_migrations/` automaticamente se não existir | D-03 Resolution | Pode precisar de `docker exec mkdir -p /app/pb_migrations` antes do cp |

---

## Validation Architecture

Nyquist validation está desabilitado (`workflow.nyquist_validation: false` em config.json). Verificação via REST API e Admin UI PB conforme §Verificação em Produção.

---

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | sim (API rules) | listRule/viewRule="" (public), create/update/delete = admin-only |
| V4 Access Control | sim | `@request.auth.role = "admin"` nos write rules |
| V2 Authentication | não (fase 26 só cria schema) | — |
| V6 Cryptography | não | — |

**Ameaça principal desta fase:** Nenhuma nova superfície de ataque. As 4 collections de config nascem com write-rules restritas a admin. Os 3 campos aditivos em `generated_prompts` são nullable e não alteram os writeRules existentes. [VERIFIED: D-12 + D-13 + ARCHITECTURE.md §API rules]

---

## Sources

### Primary (HIGH confidence)
- `deploy/pocketbase/pb_migrations/*.js` (14 arquivos do projeto) — padrões exatos de migration JSVM confirmados por execução em produção
- `260605-iuu-SUMMARY.md` — resolução definitiva de D-03: `/app/pb_migrations/` é o diretório correto; pb_data/migrations é para auto-migrations do dashboard
- `pocketbase.io/docs/js-migrations/` — comportamento automático no boot, `migrate()` signature, `--migrationsDir` flag
- `pocketbase.io/docs/js-collections/` — `new Collection()` plain objects, `fields.add()` com construtores, `$app.save()`, `indexes:[]` SQL string
- `pocketbase.io/docs/js-records/` — `findFirstRecordByFilter` (throws on not found), `new Record(collection)`, upsert pattern
- `pocketbase.io/docs/api-rules-and-filters/` — `null` = superuser-only, `""` = público, `@request.auth.role` filter
- Investigação direta do container prod (`docker exec`, `docker inspect`) — volume mounts, diretório `/app/pb_migrations/` ausente, `/app/pb_data/migrations/` existente

### Secondary (MEDIUM confidence)
- `pocketbase.io/docs/going-to-production/` — `# uncomment to copy the local pb_migrations` no Dockerfile oficial (confirma que migrations são baked ou copiadas ao container)
- `github.com/coollabsio/pocketbase/blob/main/Dockerfile` — ENTRYPOINT `/app/pocketbase serve --http=0.0.0.0:8080`, sem `--dir` override, sem `pb_migrations` dir pré-criado

### Tertiary (LOW confidence)
- DeepWiki pocketbase migration-commands — confirmou default `<dataDir>/../pb_migrations` para JS migrations (LOW porque DeepWiki não é fonte oficial)

---

## Metadata

**Confidence breakdown:**
- D-03 Resolution (pb_migrations placement): HIGH — verificado diretamente no container + SUMMARY com devios documentados
- JSVM Migration API: HIGH — padrões extraídos de código real em prod (14 migrations existentes)
- API rules semantics: HIGH — verificado na documentação oficial
- Conteúdo verbatim do seed: MEDIUM — lido diretamente de server.js prod; questão aberta sobre guideSection
- `veo3_template` seed content: LOW — D-07 é ambíguo sobre "bloco estático"; marcado como placeholder

**Research date:** 2026-06-13
**Valid until:** 2026-07-13 (PocketBase pré-1.0 — verificar se houve breaking changes antes de aplicar)
