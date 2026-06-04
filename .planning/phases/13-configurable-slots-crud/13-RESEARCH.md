# Phase 13: Configurable Slots (CRUD) - Research

**Researched:** 2026-06-04
**Domain:** PocketBase migration-as-code (schema + seed) + React CRUD page + async data layer refactor (two-repo)
**Confidence:** HIGH (quase tudo verificado contra código real dos dois repos; um único item LOW = não há precedente de seed-via-Record neste repo)

## Summary

Esta fase é majoritariamente **trabalho de cópia de padrões já estabelecidos**, não invenção. Os 4 requisitos mapeiam para artefatos com precedente direto verificado no código:

- **SLOT-01 (schema):** o padrão de criação de collection já está cravado em `1700000000_initial_schema.js` — objetos planos `{name, type, ...}` no `fields:[]` de uma `new Collection()`. O gotcha conhecido (`new TextField()` aninhado some) está **documentado no próprio header do migration** (L36-41) e confirmado: collections novas usam objetos planos; só extensões de collection existente usam `new XField()` via `.fields.add()`.
- **SLOT-02 (seed):** ⚠️ **Atenção** — apesar do CONTEXT.md citar `1700000001_competitor_refs.js` como "precedente de seed via migration", esse migration **só cria o schema**; o seed do competitor_refs foi feito por um script de import externo, NÃO dentro do migration. **Não existe precedente de `new Record()` + `app.save(record)` dentro de um migration neste repo.** O padrão de seed idempotente é então **novo aqui** — mas a API JSVM (`new Record(col)` + `record.set()` + `app.save()` + `app.findRecordsByFilter()` para dedup) é a oficial do PocketBase e já é parcialmente exercitada (os down-paths de `1700000003`/`1700000005` usam `app.findRecordsByFilter`).
- **SLOT-03 (getSlotConfig async):** ripple **pequeno e contido**. `getSlotConfig()` é consumido em exatamente 2 lugares (`PromptGenerator.jsx:42`, `BulkGenerator.jsx:65`), ambos já dentro de componentes que usam `useCollection`. `generateRandomPrompt` **NÃO usa `getSlotConfig`** (usa intensidade por hora, L343-347) — então a função async não toca o caminho de geração core.
- **SLOT-04 (página Slots):** `Scenarios.jsx` é um template quase 1:1 (useCollection + modal + storage CRUD + Loading/Error/Empty + status select). A página Slots é uma cópia adaptada com validações extras no form.

**Primary recommendation:** Criar `1700000006_posting_slots.js` (schema + API rules) e `1700000007_seed_posting_slots.js` (seed idempotente por `horario`) neste repo; no repo irmão, adicionar `useCollection('posting_slots')` + reescrever `getSlotConfig` para mapear DB→shape atual com fallback hardcoded, e criar `src/pages/Slots.jsx` clonando `Scenarios.jsx`. Não separar schema e seed em arquivos diferentes é aceitável (1 arquivo) — mas separar facilita re-rodar o seed sem re-tocar schema.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Schema `posting_slots` (SLOT-01) | Database / Storage (PB migration) | — | Schema-as-código vive em `deploy/pocketbase/pb_migrations/` (SCHEMA-08) |
| Seed idempotente (SLOT-02) | Database / Storage (PB migration) | — | Insert-only por `horario`; corre no boot do container PB |
| API rules `posting_slots` | API / Backend (PB rules) | — | Enforcement real é nas rules, não no React (ROLES-08 / D-04) |
| `getSlotConfig` async + fallback (SLOT-03) | Frontend (React lib) | API (PB read) | Lê via SDK; fallback embutido no código garante geração nunca quebra |
| Página Slots CRUD (SLOT-04) | Frontend (React page) | API (PB write, admin-gated) | UI consome storage.js → PB; gating duplo (nav adminOnly + API rule) |

## Standard Stack

Nenhum pacote novo. Toda a fase usa o stack já instalado em ambos os repos.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| PocketBase (server) | 0.38.2 (pinned) | JSVM `migrate()` API; collection + record CRUD no boot | Já é o backend do projeto; `ghcr.io/coollabsio/pocketbase:0.38.2` [VERIFIED: deploy/pocketbase/README.md:47] |
| pocketbase (JS SDK) | ^0.27.0 | `pb.collection('posting_slots').getFullList/create/update/delete` | Já dep do repo irmão [VERIFIED: prompt-factory/package.json:14 + `npm view pocketbase version` → 0.27.0] |
| React + react-router-dom | (instalado) | Página Slots + rota | Já em uso nas 15 páginas |

### Supporting
Nada novo. Reuso interno (não pacotes):
| Asset | Path | Purpose |
|-------|------|---------|
| `useCollection` hook | `prompt-factory/src/lib/useCollection.js` | Carga async com loading/error/refetch [VERIFIED] |
| `storage.js` CRUD | `prompt-factory/src/lib/storage.js` | `addItem/updateItem/deleteItem` (requestKey:null) [VERIFIED] |
| `LoadingState/ErrorState/EmptyState` | `prompt-factory/src/components/` | Estados padrão das páginas [VERIFIED — todos existem] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Seed via `new Record()` no migration (JSVM) | Seed via script Node externo (como foi feito p/ competitor_refs) | Script externo precisa de auth admin + roda fora do boot; migration roda automático no deploy. Para 5 registros fixos, migration é mais simples e auto-aplica. **Recomendo migration.** [ASSUMED — tradeoff de design, não verificado em runtime] |
| 2 migrations (schema + seed separados) | 1 migration (schema + seed juntos) | 2 arquivos = re-rodar seed sem mexer schema, down-path mais limpo. Discrição do planner. |

**Installation:** Nenhuma. `npm install` não muda.

**Version verification:**
- `npm view pocketbase version` → `0.27.0` [VERIFIED: npm registry, 2026-06-04]
- PB server `0.38.2` pinned [CITED: deploy/pocketbase/README.md:47]

## Package Legitimacy Audit

> Nenhum pacote novo é instalado nesta fase. SLOT-01..04 reusam dependências já presentes (`pocketbase@^0.27.0` no repo irmão; imagem PB pinada neste repo). Audit não-aplicável — sem superfície de slopsquat.

## Architecture Patterns

### System Architecture Diagram

```
                  REPO: prompt-factory-db (este)                    REPO: prompt-factory (irmão)
                  ─────────────────────────────                     ────────────────────────────
  deploy commit                                                       push origin/main → Coolify
       │                                                                      │
       ▼                                                                      ▼
  PB container boot                                                   React SPA (Vite)
       │  roda pb_migrations/ em ordem                                       │
       ├─ 1700000006_posting_slots.js ── cria collection + rules ──┐         │
       └─ 1700000007_seed_posting_slots.js ── insere 5 slots ──┐   │         │
                                                               ▼   ▼         │
                                          ┌──────────────────────────────┐   │
                                          │  collection `posting_slots`   │◄──┤ useCollection('posting_slots')
                                          │  (SQLite + API rules)         │   │   (Slots.jsx CRUD admin)
                                          └──────────────┬───────────────┘   │
                                                         │ getFullList       │
                                                         ▼                   │
                                          getSlotConfig() async  ───────────►│ PromptGenerator.jsx:42 (dropdown+alerts)
                                          │  map DB→{slot,label,             │ BulkGenerator.jsx:65 (loop de slots)
                                          │  intensities,categories}         │
                                          │  fallback → 5 slots hardcoded ───┘
                                          ▼  (se vazio/erro: warn + defaults)
                                          geração NUNCA quebra (D-02)
```

### Recommended Project Structure
```
prompt-factory-db/deploy/pocketbase/pb_migrations/
├── 1700000006_posting_slots.js        # SLOT-01 schema + API rules (clone de 1700000001 + 1700000004)
└── 1700000007_seed_posting_slots.js   # SLOT-02 seed idempotente por horario (NOVO padrão)

prompt-factory/src/
├── lib/promptEngine.js                # getSlotConfig → async + map + fallback (L158)
└── pages/Slots.jsx                    # SLOT-04 CRUD (clone de Scenarios.jsx)
   App.jsx (+rota /slots) + Layout.jsx (+navItem adminOnly)
```

### Pattern 1: Criação de collection nova (objetos planos)
**What:** `new Collection({ type, name, ...rules, fields: [{name,type,...}], indexes: [...] })` + `app.save(col)`.
**When to use:** SLOT-01 — collection nova.
**Example:**
```javascript
// Source: deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js:27-53 (VERIFIED)
const postingSlots = new Collection({
  type: "base",
  name: "posting_slots",
  listRule:   '@request.auth.active = true',                       // ver Pattern 3
  viewRule:   '@request.auth.active = true',
  createRule: '@request.auth.active = true && @request.auth.role = "admin"',
  updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
  deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
  fields: [
    { name: "horario",            type: "text",   required: true, max: 5 },   // "HH:MM" chave lógica
    { name: "label",              type: "text",   required: true, max: 255 },
    { name: "intensities",        type: "json",   required: false },          // [3,4]
    { name: "emotion_categories", type: "json",   required: false },          // ['sedução leve','romance']
    { name: "time_bucket",        type: "text",   max: 64 },                  // forward-looking Phase 14 (D-01b: text)
    { name: "environment",        type: "text",   max: 64 },                  // forward-looking Phase 16
    { name: "formality",          type: "text",   max: 64 },                  // forward-looking Phase 16
    { name: "status",             type: "select", required: false, values: ["active","inactive"], maxSelect: 1 }, // D-01c soft-delete
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_posting_slots_horario` ON `posting_slots` (`horario`) WHERE `horario` != ''",
  ],
});
app.save(postingSlots);
```
**⚠️ Gotcha verificado (header de `1700000000_initial_schema.js:36-41`):** em `fields:[]` de uma `new Collection()`, use **objetos planos** com `type:` string. `new TextField()`/`new SelectField()` aninhados são **silenciosamente descartados** (Goja→Go interop perde a type ref). A forma `new XField()` SÓ funciona via `.fields.add()` numa collection **já existente** (confirmado em `1700000000:55-69` e `1700000002:44-49`). [VERIFIED: codebase + project memory `pocketbase_jsvm_field_objects`]

**Decisão de tipos (D-01 / D-01b):**
- `horario`, `label` → **text** (label é `required:true` — sempre presente nos slots de hoje).
- `intensities`, `emotion_categories` → **json** (arrays). Note: `intensity_level` no schema é number min:1/max:5 (`1700000000:263`), mas aqui guardamos o *array de níveis aceitos* → json é correto; validação de range fica no form React.
- `time_bucket`/`environment`/`formality` → **text** flexível agora (D-01b: NÃO select; valores canônicos só nas Phases 14/16). `required:false`.
- `status` → **select** `['active','inactive']` (D-01c, igual ao precedente — note que nas outras collections `status` é text max:32, mas competitor_refs e generated_prompts usam select; select é mais seguro p/ soft-delete).

### Pattern 2: Seed idempotente insert-only por chave (NOVO neste repo)
**What:** Para cada slot inicial, checar se existe registro com aquele `horario`; inserir só se ausente. NUNCA sobrescreve (preserva config editada pelo Alex — D-03).
**When to use:** SLOT-02.
**Example:**
```javascript
// Source: API JSVM oficial PB (https://pocketbase.io/docs/js-records/) + padrão findRecordsByFilter
//         já usado em down-paths deste repo (1700000003:60, 1700000005:53). [CITED + VERIFIED]
const MID = "1700000007_seed_posting_slots";

const SLOTS = [
  { horario: "08:00", label: "08:00 — leve/conexão",          intensities: [1,2], emotion_categories: ["conexão emocional","vulnerabilidade"] },
  { horario: "11:30", label: "11:30 — curiosidade/comentário", intensities: [2],   emotion_categories: ["curiosidade","pergunta direta"] },
  { horario: "14:00", label: "14:00 — emocional",              intensities: [2,3], emotion_categories: ["conexão emocional","romance","nostalgia"] },
  { horario: "16:30", label: "16:30 — romântico",              intensities: [2,3], emotion_categories: ["romance","sedução leve"] },
  { horario: "20:00", label: "20:00 — mais forte/sedutor",     intensities: [3,4], emotion_categories: ["sedução leve","romance"] }, // [3,4] D-02 Phase 12 — NÃO eliminar nível 4
];

migrate((app) => {
  const col = app.findCollectionByNameOrId("posting_slots");
  for (const s of SLOTS) {
    // dedup por horario (insert-only) — escapar aspas no filtro
    const existing = app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0);
    if (existing.length > 0) {
      console.log(`[migration ${MID}] slot ${s.horario} já existe — skip (preserva config vigente)`);
      continue;
    }
    const rec = new Record(col);
    rec.set("horario", s.horario);
    rec.set("label", s.label);
    rec.set("intensities", s.intensities);            // json field aceita array direto
    rec.set("emotion_categories", s.emotion_categories);
    rec.set("status", "active");
    app.save(rec);
    console.log(`[migration ${MID}] inserido slot ${s.horario}`);
  }
}, (app) => {
  // down: remover só os 5 horários seedados (não toca slots criados pelo Alex)
  for (const s of SLOTS) {
    const recs = app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0);
    if (recs.length > 0) app.delete(recs[0]);
  }
});
```
**Os 5 slots iniciais EXATOS** (lidos de `getSlotConfig` atual, `promptEngine.js:159-165`) [VERIFIED]:
| horario | label | intensities | categories |
|---------|-------|-------------|------------|
| 08:00 | 08:00 — leve/conexão | [1,2] | conexão emocional, vulnerabilidade |
| 11:30 | 11:30 — curiosidade/comentário | [2] | curiosidade, pergunta direta |
| 14:00 | 14:00 — emocional | [2,3] | conexão emocional, romance, nostalgia |
| 16:30 | 16:30 — romântico | [2,3] | romance, sedução leve |
| 20:00 | 20:00 — mais forte/sedutor | **[3,4]** | sedução leve, romance |

**Próximo número de arquivo:** maior atual = `1700000005_active_optional.js` [VERIFIED: `ls`]. Próximos = `1700000006_*` (schema) e `1700000007_*` (seed). Se juntar tudo num arquivo, use só `1700000006_posting_slots.js`.

### Pattern 3: API rules da collection (D-04 + ROLES-02)
**What:** list/view para autenticado ativo; create/update/delete admin-only.
**When to use:** SLOT-01 escopo. `posting_slots` é **catálogo compartilhado** (sem owner) — mesmo modelo de `scenarios`/`competitor_refs`.
**Example:**
```javascript
// Source: deploy/pocketbase/pb_migrations/1700000004_api_rules.js:79-85 (competitor_refs) — VERIFIED
posting_slots: {
  listRule:   '@request.auth.active = true',
  viewRule:   '@request.auth.active = true',
  createRule: '@request.auth.active = true && @request.auth.role = "admin"',
  updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
  deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
}
```
**⚠️ Sync obrigatório:** as rules têm um espelho em `deploy/roles/rules.js` (`1700000004:24-25` diz "keep in sync, per D-11 do NOT edit one without the other"). Se o planner aplicar as rules **inline no migration de schema** (como Pattern 1 faz), considerar também adicionar a entrada em `deploy/roles/rules.js`. [VERIFIED: 1700000004:24]
**Funcionário:** list/view = sim (geração precisa ler slots). create/update/delete = não (só admin gerencia — D-04).

### Pattern 4: getSlotConfig async + map DB→shape + fallback (SLOT-03)
**What:** Reescrever `getSlotConfig()` para `async`, ler `posting_slots` via `getCollection`, mapear ao shape atual, cair em defaults hardcoded se vazio/erro.
**Shape EXATO que os consumidores esperam** (NÃO mudar as chaves — D-02b) [VERIFIED: PromptGenerator.jsx:59,65 e BulkGenerator.jsx:183,195,212,290]:
```javascript
{ slot: '08:00', label: '...', intensities: [1,2], categories: ['...'] }
//  └ chave usada em .find(s => s.slot === selectedSlot) e base.slot no Bulk
//          └ item.slotLabel = slot.label                    └ slot.intensities → generateSlotPrompt
//                                          └ categories: NÃO é consumido hoje por nenhuma página (só existe no objeto)
```
**Mapeamento DB→shape:** `slot` ← `horario`; `label` ← `label`; `intensities` ← `intensities` (json); `categories` ← `emotion_categories` (renomear chave!).
```javascript
// Source: padrão derivado de storage.getCollection + getSlotConfig atual (promptEngine.js:158) — pattern
const SLOT_DEFAULTS = [ /* os 5 slots literais de hoje, intacto como rede de segurança (D-02) */ ];

export async function getSlotConfig() {
  try {
    const rows = await getCollection('posting_slots');           // requestKey default ok; autoCancellation já off (pb.js:18)
    const active = rows.filter(r => r.status === 'active');
    if (active.length === 0) {
      console.warn('[getSlotConfig] posting_slots vazia — usando defaults hardcoded');
      return SLOT_DEFAULTS;
    }
    return active.map(r => ({
      slot: r.horario,
      label: r.label,
      intensities: r.intensities ?? [],
      categories: r.emotion_categories ?? [],
    }));
  } catch (err) {
    console.warn('[getSlotConfig] fetch falhou — usando defaults hardcoded', err);
    return SLOT_DEFAULTS;
  }
}
```
**Ripple nas 2 páginas (sync→async):** ambas já são componentes com `useCollection`. Hoje fazem `const slots = getSlotConfig()` no corpo do componente (síncrono). Com async, há **2 estratégias** (D-02b deixa caching a critério do planner):
- **(A) `useCollection('posting_slots')` + map inline na página** (recomendado — consistente com as outras 6 collections já carregadas em cada página; reativo a edições; `getSlotConfig` async vira opcional/legado). Menor surpresa, segue o padrão dominante.
- **(B) `useState` + `useEffect` chamando `getSlotConfig()` async** (mais fiel ao "getSlotConfig lê do banco"). Adiciona um estado a gerenciar.
Em ambas: enquanto `slots` está vazio, o dropdown (PromptGenerator) e o loop (Bulk) só precisam tolerar lista vazia momentânea — o fallback garante que nunca fica vazio de fato após resolver.
**Não toca o core:** `generateRandomPrompt` (L293) usa intensidade por **hora** (L343-347), NÃO `getSlotConfig` — confirmado, o caminho de geração de 1 prompt não depende de slots. [VERIFIED: promptEngine.js:293-352]

### Pattern 5: Página CRUD (SLOT-04 — clone de Scenarios.jsx)
**What:** página com `useCollection` + grid de cards + modal create/edit + `addItem/updateItem/deleteItem` + Loading/Error/Empty + status select.
**Template:** `Scenarios.jsx` é cópia quase direta [VERIFIED: arquivo inteiro lido]. Estrutura reutilizável:
```javascript
// Source: Scenarios.jsx:20-97 (VERIFIED) — adaptar para posting_slots
const { data: slots, loading, error, refetch } = useCollection('posting_slots')
const emptyForm = { horario: '', label: '', intensities: '', emotion_categories: '', status: 'active' }
// save(): valida → addItem/updateItem('posting_slots', ...) → refetch()
// handleDelete(): SOFT-DELETE via updateItem(id,{status:'inactive'}) OU deleteItem — D-04 pede soft-delete
```
**⚠️ Soft-delete (D-04):** Scenarios usa `deleteItem` (hard). Para Slots o CONTEXT pede **soft-delete via `status:'inactive'`** (getSlotConfig filtra `active`). Então o botão "remover" deve fazer `updateItem('posting_slots', id, { status: 'inactive' })`, não `deleteItem`. (Hard delete pode ficar como ação separada se desejado.)
**Validações no form (D-04):**
- `horario` em `HH:MM` → regex `/^([01]\d|2[0-3]):[0-5]\d$/` antes de salvar.
- `intensities` cada item ∈ 1..5 → parse de string "3,4" → `[3,4]`, validar range.
- **horário duplicado** → ao criar, checar `slots.some(s => s.horario === form.horario)` no cliente (UX) **+** o unique index `idx_posting_slots_horario` no DB garante no servidor (erro 400 se furar).
**JSON no form:** `intensities`/`emotion_categories` são arrays no DB. No form, usar inputs de texto ("3,4" / "romance, sedução leve") e fazer `.split(',').map(s=>s.trim())` / `.map(Number)` no `save()`. Storage.js manda direto (PB SDK serializa json).
**Navegação (discrição do planner):** adicionar `{ path: '/slots', icon: Clock, label: 'Slots', adminOnly: true }` em `Layout.jsx:11-24` (sugestão: perto de Technical Specs / depois de Outfits — todos os de catálogo admin estão agrupados). Adicionar `<Route path="/slots" element={<Slots />} />` em `App.jsx:31` e o import. [VERIFIED: Layout.jsx:17-20, App.jsx:29-32]

### Anti-Patterns to Avoid
- **`new TextField()` aninhado em `new Collection({fields:[...]})`** → some silenciosamente. Use objetos planos. [VERIFIED]
- **Seed que sobrescreve registros existentes** → viola D-03 ("preserva config vigente"). Sempre check-then-insert por `horario`.
- **Mudar as chaves do shape de getSlotConfig** (`slot`/`label`/`intensities`/`categories`) → quebra 2 páginas. Mapear DB→shape mantendo nomes. [VERIFIED: consumidores]
- **`getSlotConfig` que lança erro** → viola D-02 ("geração nunca quebra"). Sempre try/catch → fallback.
- **Tornar `generateRandomPrompt` async-dependente de slots** → ele não usa slots; não tocar (intensidade por hora é Phase 14). [VERIFIED]
- **`status` text livre quando o resto usa select** → use select `['active','inactive']` p/ consistência de soft-delete (D-01c).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Carga async com loading/error/cancel | `useEffect`+fetch manual | `useCollection('posting_slots')` | Já resolve StrictMode/HMR/auto-cancel (useCollection.js) |
| CRUD wrapper + owner | chamadas `pb.collection()` diretas | `addItem/updateItem/deleteItem` (storage.js) | requestKey:null já tratado; posting_slots NÃO está em OWNED (catálogo, ok) |
| Dedup de seed | flag externa "já rodei" | `app.findRecordsByFilter` por `horario` + unique index | idempotência real, sobrevive re-run |
| Estados vazios/erro na página | markup ad-hoc | `LoadingState/ErrorState/EmptyState` | componentes prontos [VERIFIED] |

**Key insight:** o storage.js NÃO injeta owner em `posting_slots` (não está no `OWNED` set — `storage.js:47-52`), o que é correto: é catálogo compartilhado como scenarios. Nada a mudar lá. [VERIFIED]

## Runtime State Inventory

> Fase tem componente de migração de dados (seed). Inventário dos sistemas runtime:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `getSlotConfig` hoje é hardcoded no JS — **não há dado em banco ainda**. Após o seed, a fonte de verdade vira a collection `posting_slots`. | Seed cria 5 registros (SLOT-02). |
| Live service config | **Nenhum** — slots não estão em config de serviço externo; só no código JS do SPA. Verificado: `getSlotConfig` é a única fonte (`promptEngine.js:158`). | Nenhuma. |
| OS-registered state | **Nenhum** — sem cron/task scheduler referenciando slots. | Nenhuma. |
| Secrets/env vars | **Nenhum** — slots não usam env vars nem secrets. | Nenhuma. |
| Build artifacts | **Nenhum relevante** — mudança de código JS no repo irmão é rebuildada pelo Coolify no push (Dockerfile multi-stage; ver memória `prompt_factory_app_deploy`). O migration roda no boot do container PB. | Deploy nos dois repos (ver Pitfall 1). |

**Carry-forward crítico:** o seed DEVE incluir `20:00 = [3,4]` (D-02 da Phase 12 — nível 4 válido por schema, gap de conteúdo, não eliminar). [VERIFIED: 12-CONTEXT.md D-02 + getSlotConfig:164]

## Common Pitfalls

### Pitfall 1: Two-repo deploy desincronizado
**What goes wrong:** página Slots (repo irmão) deployada antes da collection existir no PB → CRUD 404; ou `getSlotConfig` async lê collection vazia.
**Why it happens:** schema/seed vivem em `prompt-factory-db` (aplicado no PB druska), página/engine em `prompt-factory` (push→Coolify) — dois pipelines independentes.
**How to avoid:** **aplicar migration no PB ANTES** de deployar o frontend. Como `getSlotConfig` tem fallback (D-02), o frontend tolera collection vazia/ausente — mas o CRUD da página Slots só funciona após a collection existir. Ordem: (1) migration aplicada + seed → (2) push frontend.
**Warning signs:** CRUD na página Slots retorna 404; `console.warn [getSlotConfig] usando defaults`.

### Pitfall 2: Filtro de seed com aspas no horario
**What goes wrong:** `findRecordsByFilter("posting_slots", "horario = " + s.horario, ...)` sem aspas → "08:00" vira expressão inválida.
**How to avoid:** aspas duplas no valor: `` `horario = "${s.horario}"` `` (como nos down-paths existentes `1700000003:60`). [VERIFIED]

### Pitfall 3: Range de intensidade no form
**What goes wrong:** Alex digita "6" ou "0" no form → fora de 1-5; geração filtra `intensities.includes(level)` e nunca casa.
**How to avoid:** validar no form (D-04) cada item ∈ 1..5 antes de salvar. O schema NÃO valida o array json (só `intensity_level` number no speeches tem min/max). [VERIFIED: 1700000000:263]

### Pitfall 4: Esquecer o espelho de rules
**What goes wrong:** rules aplicadas só no migration, `deploy/roles/rules.js` desatualizado → drift (D-11).
**How to avoid:** se aplicar rules inline, adicionar `posting_slots` também em `deploy/roles/rules.js`. [VERIFIED: 1700000004:24]

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Slots hardcoded em `getSlotConfig()` | Collection `posting_slots` + getSlotConfig async com fallback | Esta fase | Alex edita slots via UI; fallback mantém resiliência |

**Deprecated/outdated:** nada removido — `getSlotConfig` muda de assinatura (sync→async) mas mantém o shape de retorno.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Migration via `new Record()`+`app.save()` é preferível a script externo p/ seed | Alternatives / Pattern 2 | BAIXO — se PB JSVM tiver gotcha com Record em migrate(), cair no script externo (precedente competitor_refs). API é oficial mas não exercitada neste repo. |
| A2 | `status` como select é melhor que text para soft-delete de slots | Pattern 1 (D-01c) | BAIXO — text max:32 também funciona (precedente nas owned collections); select é só mais estrito. |
| A3 | Estratégia A (useCollection na página) recomendada sobre B (useState+effect) | Pattern 4 (D-02b) | BAIXO — D-02b deixa explícito como discrição do planner; ambas atendem SLOT-03. |
| A4 | Posição da nav perto de Outfits/Technical | Pattern 5 | NENHUM — D-04 deixa posição como discrição. |

## Open Questions (RESOLVED)

1. **RESOLVED: Seed via migration vs script externo (A1)**
   - What we know: API JSVM `new Record`/`app.save` é oficial; `findRecordsByFilter` já usado em down-paths deste repo.
   - What's unclear: nenhum migration deste repo cria Records (só schema). Sem prova de runtime aqui.
   - Recommendation: usar migration (5 registros fixos, auto-aplica no boot). Verificar no apply real (PB druska) que os 5 registros aparecem; se falhar, fallback p/ script Node admin-auth.

2. **RESOLVED: 1 arquivo vs 2 (schema+seed)**
   - Recommendation: 2 arquivos (`_006_posting_slots` schema+rules, `_007_seed_posting_slots`) — re-run de seed isolado e down-path mais limpo. Aceitável juntar.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PB server (druska) | aplicar migration + seed | ✓ (prod rodando) | 0.38.2 | — |
| pocketbase JS SDK | getSlotConfig/CRUD | ✓ | 0.27.0 [VERIFIED npm] | — |
| Acesso SSH/Coolify druska | apply migration + deploy | ✓ (memória `druska_coolify_access`) | — | — |

**Missing dependencies with no fallback:** nenhuma.

## Validation Architecture

> `.planning/config.json` não foi localizado com `nyquist_validation` explícito; tratando como habilitado. Esta seção cobre como verificar SLOT-01..04. Não há framework de teste JS detectado nos repos (sem jest/vitest config; verificação histórica do projeto é via smoke ao vivo — memória `testing_on_druska`).

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Nenhum unit framework detectado (sem vitest/jest config nos repos) |
| Config file | none — projeto usa smoke ao vivo (memória `testing_on_druska`, `feedback_drive_verification_yourself`) |
| Quick run command | `node deploy/pocketbase/...` apply migration + inspeção via PB API |
| Full suite command | Smoke browser (chrome-devtools/playwright) contra app druska + PB prod |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SLOT-01 | collection `posting_slots` existe com 8 campos + unique index | smoke (PB API) | `curl -s $PB/api/collections/posting_slots` (auth admin) | ❌ Wave 0 (verificação manual/curl) |
| SLOT-02 | 5 slots seedados; re-run não duplica; 20:00=[3,4] | smoke (PB API) | `curl -s "$PB/api/collections/posting_slots/records"` → 5 records; rodar migration 2× | ❌ Wave 0 |
| SLOT-03 | getSlotConfig lê DB; fallback se vazio/erro | smoke browser | gerar prompt no app druska, conferir dropdown de slots + gerar com collection vazia (verificar warn+defaults) | ❌ Wave 0 |
| SLOT-04 | CRUD admin funciona; funcionário não edita; HH:MM/range/dup validados | smoke browser (2 users) | login admin → criar/editar/soft-delete slot; login funcionário → sem nav Slots / 403 no write | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** lint/build do repo afetado (`npm run build` no repo irmão; migration aplica sem erro no PB).
- **Per wave merge:** smoke do CRUD + geração.
- **Phase gate:** smoke completo nos 2 users (admin/funcionário) contra druska antes de `/gsd:verify-work` (usuários: `smoke@example.com`/admin, `test-func@institutosintonia.com.br`/funcionário — memórias `reference_smoke_test_user`, `reference_test_func_user`).

### Wave 0 Gaps
- [ ] Sem framework de unit test — verificação é smoke ao vivo (consistente com fases anteriores; não introduzir framework agora a menos que o planner decida).
- [ ] Confirmar `.planning/config.json` `nyquist_validation` real antes de exigir testes automatizados.

## Security Domain

> `security_enforcement` não confirmado em config; assumindo habilitado. Esta fase mexe em rules de acesso (API rules) e input de form.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | reusa auth existente (Phase 2) |
| V4 Access Control | **yes** | API rules da `posting_slots`: list/view authed-active; CUD admin-only (Pattern 3) — enforcement no servidor, não no React |
| V5 Input Validation | **yes** | form valida HH:MM (regex), intensidade 1-5, horário único (client UX + unique index DB) |
| V6 Cryptography | no | — |

### Known Threat Patterns for PocketBase rules + React form
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Funcionário tenta criar/editar slot via API direta | Elevation of Privilege | createRule/updateRule/deleteRule = `role="admin"` (não confiar na UI esconder o botão — ROLES-08) |
| Horário duplicado corrompe lógica de slot | Tampering | unique index `idx_posting_slots_horario` no DB (defesa servidor) + check no form (UX) |
| Slot inativo aparecendo na geração | Information consistency | getSlotConfig filtra `status==='active'` (D-04) |

## Sources

### Primary (HIGH confidence)
- Codebase `prompt-factory-db/deploy/pocketbase/pb_migrations/` — `1700000000_initial_schema.js` (padrão Collection + objetos planos + gotcha header L36-41 + intensity_level min/max L263), `1700000001_competitor_refs.js` (Collection compartilhada + rules), `1700000002_add_archetype.js` (`.fields.add(new SelectField)` em existente + idempotência), `1700000003_owner_optional.js` + `1700000005_active_optional.js` (idempotência + `findRecordsByFilter` no down), `1700000004_api_rules.js` (matriz de rules + espelho roles/rules.js)
- Codebase `prompt-factory/src/` — `lib/promptEngine.js:158-166` (getSlotConfig + shape), `:293-352` (generateRandomPrompt usa hora não slot), `:230-289` (generateSlotPrompt consome intensities), `lib/storage.js` (CRUD + OWNED set), `lib/useCollection.js` (hook), `lib/pb.js` (singleton + autoCancellation off), `pages/Scenarios.jsx` (template CRUD), `pages/PromptGenerator.jsx:42,59,65` + `pages/BulkGenerator.jsx:65,183,195,212,290` (consumidores), `components/Layout.jsx:11-31` (nav adminOnly), `App.jsx:29-32` (rotas), `components/EmptyState.jsx`
- `.planning/phases/13-...13-CONTEXT.md` (D-01..D-04), `.planning/phases/12-.../12-CONTEXT.md` (D-02 slot 20:00=[3,4]), `.planning/REQUIREMENTS.md` (SLOT-01..04, ROLES-02/08)
- `npm view pocketbase version` → 0.27.0 (2026-06-04)

### Secondary (MEDIUM confidence)
- https://pocketbase.io/docs/js-records/ — `new Record(col)`, `record.set()`, `app.findFirstRecordByFilter`/`findRecordsByFilter` (single-record throws if not found)
- https://pocketbase.io/docs/js-migrations/ — `new Record()` + `record.set()` + `app.save()` em migrate()
- Project memories: `pocketbase_jsvm_field_objects` (gotcha confirmado), `prompt_factory_app_deploy`, `testing_on_druska`, `druska_coolify_access`, `reference_smoke_test_user`, `reference_test_func_user`

### Tertiary (LOW confidence)
- A1: preferência migration-vs-script para seed (design assumido, não exercitado neste repo)

## Metadata

**Confidence breakdown:**
- Schema (SLOT-01): HIGH — padrão + gotcha verificados em código e memória.
- Seed (SLOT-02): MEDIUM-HIGH — slots/dedup/idempotência verificados; API de Record é oficial mas sem precedente no repo (A1).
- API rules (SLOT-01): HIGH — clone direto de competitor_refs.
- getSlotConfig async (SLOT-03): HIGH — shape e consumidores verificados linha-a-linha; generateRandomPrompt confirmado não-dependente.
- Página CRUD (SLOT-04): HIGH — Scenarios.jsx lido inteiro como template.

**Research date:** 2026-06-04
**Valid until:** 2026-07-04 (stack estável; PB pinned)
