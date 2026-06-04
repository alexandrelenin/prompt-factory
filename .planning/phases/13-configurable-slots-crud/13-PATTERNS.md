# Phase 13: Configurable Slots (CRUD) - Pattern Map

**Mapped:** 2026-06-04
**Files analyzed:** 7 (2 novos migrations, 1 espelho de rules, 1 lib refactor, 1 página nova, 2 consumidores modificados)
**Analogs found:** 7 / 7 (todos com análogo exato no codebase)

> **Two-repo.** Migrations + espelho de rules vivem em **`prompt-factory-db`** (este repo). Página React + engine + nav/rotas vivem no repo IRMÃO **`/home/alex/projects/prompt-factory/`**. Paths absolutos abaixo deixam claro qual repo.

## File Classification

| Arquivo a criar/modificar | Repo | Papel | Fluxo de dados | Análogo mais próximo | Match |
|---|---|---|---|---|---|
| `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` (NOVO) | db | migration (schema + API rules) | batch / DDL no boot | `1700000001_competitor_refs.js` (Collection compartilhada) + `1700000004_api_rules.js` (matriz de rules) | exact |
| `deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js` (NOVO) | db | migration (seed de records) | batch insert-only idempotente | `1700000005_active_optional.js` (idempotência + `findRecordsByFilter`) — **sem precedente de `new Record()`+`app.save()` no repo** | role-match (NOVO padrão de insert) |
| `deploy/roles/rules.js` (MODIFICAR) | db | config (espelho de rules) | n/a | bloco `competitor_refs` no próprio arquivo (L62-67) | exact |
| `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` (MODIFICAR — `getSlotConfig`) | app | utility / data-layer | request-response (read) + fallback | `getSlotConfig` atual (L158-166) + `storage.getCollection` + `checkAlerts` async (L178) | exact |
| `/home/alex/projects/prompt-factory/src/pages/Slots.jsx` (NOVO) | app | page (CRUD) | CRUD | `src/pages/Scenarios.jsx` (template 1:1) | exact |
| `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` (MODIFICAR — L42) | app | page (consumidor) | request-response | seu próprio padrão `useCollection` (L30-41) | exact (self) |
| `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` (MODIFICAR — L65) | app | page (consumidor) | request-response | seu próprio padrão `useCollection` (L59-64) | exact (self) |
| `/home/alex/projects/prompt-factory/src/components/Layout.jsx` + `App.jsx` (MODIFICAR) | app | config (nav + rotas) | n/a | navItems L11-24 / Route L29-35 | exact (self) |

## Pattern Assignments

### `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` (migration, schema + rules)

**Análogo:** `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` (catálogo compartilhado, sem owner — mesmo modelo). Para a matriz de rules inline, o formato literal vem de `1700000004_api_rules.js:79-85` (bloco `competitor_refs`).

**Header + `migrate()` skeleton** (copiar de `1700000001:1-26,56-64`):
```javascript
/// <reference path="../pb_data/types.d.ts" />
/*
 * 1700000006_posting_slots.js — posting_slots collection (Phase 13, SLOT-01)
 * ...
 */
const MID = "1700000006_posting_slots";

migrate((app) => {
  console.log(`[migration ${MID}] creating posting_slots collection`);
  const postingSlots = new Collection({ /* ...ver abaixo... */ });
  app.save(postingSlots);
  console.log(`[migration ${MID}] applied`);
}, (app) => {
  // down: drop collection
  try { app.delete(app.findCollectionByNameOrId("posting_slots")); }
  catch (e) { console.log(`[migration ${MID}] down: not found, skipping`); }
});
```

**Collection com campos planos + rules inline** (estrutura de `1700000001:27-53`; rules de `1700000004:79-85`):
```javascript
const postingSlots = new Collection({
  type: "base",
  name: "posting_slots",
  // rules iguais ao competitor_refs (catálogo compartilhado, admin-only para CUD)
  listRule:   '@request.auth.active = true',
  viewRule:   '@request.auth.active = true',
  createRule: '@request.auth.active = true && @request.auth.role = "admin"',
  updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
  deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
  fields: [
    { name: "horario",            type: "text",   required: true, max: 5 },
    { name: "label",              type: "text",   required: true, max: 255 },
    { name: "intensities",        type: "json",   required: false },
    { name: "emotion_categories", type: "json",   required: false },
    { name: "time_bucket",        type: "text",   max: 64 },   // forward Phase 14 (D-01b: text, não select)
    { name: "environment",        type: "text",   max: 64 },   // forward Phase 16
    { name: "formality",          type: "text",   max: 64 },   // forward Phase 16
    { name: "status",             type: "select", required: false, values: ["active","inactive"], maxSelect: 1 },
  ],
  indexes: [
    "CREATE UNIQUE INDEX `idx_posting_slots_horario` ON `posting_slots` (`horario`) WHERE `horario` != ''",
  ],
});
app.save(postingSlots);
```

**GOTCHA load-bearing** (header de `1700000000_initial_schema.js:36-41`, confirmado por memória `pocketbase_jsvm_field_objects`): em `fields:[]` de uma `new Collection()` **use objetos planos com `type:` string**. `new TextField()`/`new SelectField()` aninhados são **silenciosamente descartados** (Goja→Go perde a type ref). A forma `new XField()` só funciona via `.fields.add()` numa collection já existente (ex.: `1700000000:55-69`). Como `posting_slots` é collection NOVA → objetos planos obrigatórios.

**Nota índice único `horario`:** o `WHERE horario != ''` segue exatamente o padrão de `1700000001:49` (`idx_competitor_refs_text_hash`). Esse índice é a defesa servidor contra horário duplicado (Pitfall: create com horário repetido → 400).

---

### `deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js` (migration, seed insert-only)

**Análogo de idempotência:** `1700000005_active_optional.js` (up-path com check-then-skip, L33-37) e seu down-path com `findRecordsByFilter` (L53). **NÃO há precedente de `new Record()` + `app.save(record)` em migrate() neste repo** — o seed do competitor_refs foi via script externo, não migration. A API JSVM usada aqui (`new Record(col)` + `record.set()` + `app.save()`) é a oficial do PocketBase, mas é PADRÃO NOVO aqui — verificar no apply real (PB druska) que os 5 registros aparecem.

**Dados EXATOS do seed** — copiados verbatim do `getSlotConfig` atual (`/home/alex/projects/prompt-factory/src/lib/promptEngine.js:159-165`). 20:00 mantém `[3,4]` (carry-forward D-02 Phase 12 — NÃO eliminar nível 4):
```javascript
const SLOTS = [
  { horario: "08:00", label: "08:00 — leve/conexão",           intensities: [1,2], emotion_categories: ["conexão emocional","vulnerabilidade"] },
  { horario: "11:30", label: "11:30 — curiosidade/comentário", intensities: [2],   emotion_categories: ["curiosidade","pergunta direta"] },
  { horario: "14:00", label: "14:00 — emocional",              intensities: [2,3], emotion_categories: ["conexão emocional","romance","nostalgia"] },
  { horario: "16:30", label: "16:30 — romântico",              intensities: [2,3], emotion_categories: ["romance","sedução leve"] },
  { horario: "20:00", label: "20:00 — mais forte/sedutor",     intensities: [3,4], emotion_categories: ["sedução leve","romance"] },
];
```

**Up-path insert-only por `horario`** (dedup via `findRecordsByFilter` — mesma assinatura de `1700000005:53`):
```javascript
const MID = "1700000007_seed_posting_slots";
migrate((app) => {
  const col = app.findCollectionByNameOrId("posting_slots");
  for (const s of SLOTS) {
    const existing = app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0);
    if (existing.length > 0) { console.log(`[migration ${MID}] slot ${s.horario} já existe — skip`); continue; }
    const rec = new Record(col);
    rec.set("horario", s.horario);
    rec.set("label", s.label);
    rec.set("intensities", s.intensities);            // json aceita array direto
    rec.set("emotion_categories", s.emotion_categories);
    rec.set("status", "active");
    app.save(rec);
    console.log(`[migration ${MID}] inserido slot ${s.horario}`);
  }
}, (app) => {
  for (const s of SLOTS) {
    const recs = app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0);
    if (recs.length > 0) app.delete(recs[0]);   // down só remove os 5 seedados; preserva slots do Alex
  }
});
```

**GOTCHA load-bearing — aspas no filtro:** o valor `"08:00"` precisa de aspas duplas dentro do filtro: `` `horario = "${s.horario}"` ``. Sem aspas vira expressão inválida. Padrão confirmado nos down-paths (`1700000005:53` usa `"active = false"`).

**Idempotência (D-03):** check-then-insert por `horario`, NUNCA sobrescreve registro existente (preserva config editada pelo Alex). Re-rodar não duplica. Mesmo princípio do skip-if-already-applied de `1700000005:34-37`.

---

### `deploy/roles/rules.js` (config, espelho de rules) — MODIFICAR

**Análogo:** o bloco `competitor_refs` (L62-67) dentro do mesmo arquivo + a constante `CATALOG_COLLECTIONS` (L7).

**Sync obrigatório (D-11):** se o `1700000006` aplicar as rules inline (como o Pattern acima), `posting_slots` também precisa entrar aqui. O cabeçalho de `1700000004_api_rules.js:14-18` e o de `rules.js:1-3` ambos dizem "keep in sync — do NOT edit one without the other".

**Mudanças:**
```javascript
// rules.js L7 — adicionar posting_slots ao catálogo compartilhado
export const CATALOG_COLLECTIONS = ['scenarios', 'outfits', 'speeches', 'competitor_refs', 'posting_slots']

// rules.js — novo bloco no RULES (clone idêntico do competitor_refs L62-67)
posting_slots: {
  listRule:   '@request.auth.active = true',
  viewRule:   '@request.auth.active = true',
  createRule: '@request.auth.active = true && @request.auth.role = "admin"',
  updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
  deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
},
```
> Nota: as rules de `posting_slots` são aplicadas inline no `1700000006` (collection nova). `rules.js` é o espelho/source-of-truth importado por `apply-rules.js`. Mantê-lo atualizado evita drift, mesmo que o `1700000004` (que itera só sobre as 9 collections antigas) não toque `posting_slots`.

---

### `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — `getSlotConfig` async (SLOT-03) — MODIFICAR

**Análogo:** o próprio `getSlotConfig` atual (L158-166, fonte do shape e do fallback) + `checkAlerts` (L178, exemplo de função async que usa `getCollection`) + `storage.getCollection` (`src/lib/storage.js:62-66`).

**Shape EXATO de retorno — NÃO mudar as chaves** (consumido por `PromptGenerator.jsx:59,65` e `BulkGenerator.jsx`):
```javascript
{ slot: '08:00', label: '...', intensities: [1,2], categories: ['...'] }
//   slot ← horario | label ← label | intensities ← intensities | categories ← emotion_categories (RENOMEAR chave)
```
Consumo verificado: `slots.find(s => s.slot === selectedSlot)` (PromptGenerator L59) e `slot?.intensities` → `checkAlerts` (L65). `categories` não é lido por nenhuma página hoje, mas mantenha no objeto.

**Refactor — async + map DB→shape + fallback hardcoded (D-02):**
```javascript
// rede de segurança: os 5 slots literais de hoje (mover o array atual L159-165 para cá, intacto)
const SLOT_DEFAULTS = [
  { slot: '08:00', label: '08:00 — leve/conexão', intensities: [1, 2], categories: ['conexão emocional', 'vulnerabilidade'] },
  // ... os 5, com 20:00 = [3,4]
]

export async function getSlotConfig() {
  try {
    const rows = await getCollection('posting_slots')        // storage.js já trata requestKey; autoCancellation off no pb.js
    const active = rows.filter(r => r.status === 'active')
    if (active.length === 0) {
      console.warn('[getSlotConfig] posting_slots vazia — usando defaults hardcoded')
      return SLOT_DEFAULTS
    }
    return active.map(r => ({
      slot: r.horario,
      label: r.label,
      intensities: r.intensities ?? [],
      categories: r.emotion_categories ?? [],
    }))
  } catch (err) {
    console.warn('[getSlotConfig] fetch falhou — usando defaults hardcoded', err)
    return SLOT_DEFAULTS
  }
}
```
**`getCollection` já está importado** em promptEngine.js (usado por `checkAlerts` L180). Sem novo import.

**Anti-pattern (D-02):** `getSlotConfig` NUNCA pode lançar — sempre try/catch → fallback. E NÃO tocar `generateRandomPrompt` (L293): ele usa intensidade por hora (L343-347), não slots.

---

### `/home/alex/projects/prompt-factory/src/pages/Slots.jsx` (NOVO, página CRUD) — clone de Scenarios.jsx

**Análogo:** `src/pages/Scenarios.jsx` (lido inteiro, L1-377) — template quase 1:1. Reusa `useCollection`, `addItem/updateItem/deleteItem` (storage.js), `LoadingState/ErrorState/EmptyState`, modal, `inlineError`, `mapPbError`.

**Imports + carga + guards** (de `Scenarios.jsx:1-49`):
```javascript
import { useState } from 'react'
import { addItem, updateItem } from '../lib/storage'   // sem deleteItem — soft-delete (ver abaixo)
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, Clock } from 'lucide-react'

const emptyForm = { horario: '', label: '', intensities: '', emotion_categories: '', status: 'active' }

export default function Slots() {
  const { data: slots, loading, error, refetch } = useCollection('posting_slots')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')

  if (loading) return <LoadingState label="Carregando slots…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />
  if (slots.length === 0) return <EmptyState icon={Clock} heading="Nenhum slot ainda" body='Crie um slot pelo botão "Novo Slot".' />
  // ... grid de cards + modal (copiar markup de Scenarios.jsx:148-321)
```

**`save()` com validações (D-04)** — adaptar de `Scenarios.jsx:66-80`, convertendo strings de form em arrays JSON:
```javascript
async function save() {
  setInlineError('')
  // HH:MM
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.horario)) return setInlineError('Horário deve ser HH:MM')
  // intensidades 1..5 (form usa string "3,4")
  const ints = form.intensities.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n))
  if (ints.some(n => n < 1 || n > 5)) return setInlineError('Intensidades devem estar entre 1 e 5')
  // horário duplicado (UX; o unique index é a defesa servidor)
  const dup = slots.some(s => s.horario === form.horario && (!editing || s.id !== editing.id))
  if (dup) return setInlineError('Já existe um slot com este horário')

  const payload = {
    horario: form.horario,
    label: form.label,
    intensities: ints,
    emotion_categories: form.emotion_categories.split(',').map(s => s.trim()).filter(Boolean),
    status: form.status,
  }
  try {
    if (editing) await updateItem('posting_slots', editing.id, payload)
    else         await addItem('posting_slots', payload)
    refetch(); setShowModal(false); setEditing(null); setForm(emptyForm)
  } catch (err) { setInlineError(mapPbError(err).message) }
}
```

**Soft-delete (D-04) — DIVERGÊNCIA do análogo:** Scenarios usa `deleteItem` (hard). Slots deve fazer **soft-delete** porque `getSlotConfig` filtra `status === 'active'`:
```javascript
async function handleDelete(id) {
  if (!confirm('Desativar este slot?')) return
  try { await updateItem('posting_slots', id, { status: 'inactive' }); refetch() }
  catch (err) { setInlineError(mapPbError(err).message); refetch() }
}
```

**`posting_slots` NÃO está no set `OWNED`** (`storage.js:47-52`) — correto, é catálogo compartilhado. Nada a mudar em storage.js.

---

### `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx:42` e `BulkGenerator.jsx:65` (consumidores) — MODIFICAR

**Análogo:** o próprio padrão `useCollection` de cada arquivo (PromptGenerator L30-41, BulkGenerator L59-64) — as duas páginas já carregam 6 collections via `useCollection` + filtram `status === 'active'`.

**Estratégia recomendada (A, RESEARCH §Pattern 4):** trocar `const slots = getSlotConfig()` (chamada síncrona, hoje L42 / L65) por mais um `useCollection('posting_slots')` + map inline, consistente com as outras collections da página:
```javascript
// PromptGenerator.jsx:30-41 / BulkGenerator.jsx:59-64 — adicionar ao bloco de useCollection existente:
const { data: slotsRaw } = useCollection('posting_slots')
// ...depois dos outros filtros (substitui L42 / L65):
const slots = (slotsRaw ?? [])
  .filter(s => s.status === 'active')
  .map(s => ({ slot: s.horario, label: s.label, intensities: s.intensities ?? [], categories: s.emotion_categories ?? [] }))
```
> Mantém o shape `{slot,label,intensities,categories}` que `slots.find(s => s.slot === ...)` (PromptGenerator L59) e o loop do Bulk já esperam — zero diff no resto das páginas. Enquanto `slotsRaw` é null, `slots` é `[]` momentaneamente (tolerável: dropdown/loop só renderizam após carga).
>
> **Alternativa B** (D-02b deixa a critério do planner): manter `getSlotConfig()` async + `useState`/`useEffect`. Mais fiel ao texto "getSlotConfig lê do banco", mas adiciona estado. Pattern 4 do RESEARCH recomenda A.

Remover `getSlotConfig` do import dessas duas páginas se adotar A (ou mantê-lo se B). O import atual: `PromptGenerator.jsx:7` e `BulkGenerator.jsx:8`.

---

### `/home/alex/projects/prompt-factory/src/components/Layout.jsx` + `App.jsx` (nav + rota) — MODIFICAR

**Análogo:** as entradas existentes de catálogo admin (`Layout.jsx:15-20`, `App.jsx:27-32`).

**Layout.jsx** — adicionar ao array `navItems` (L11-24), agrupado com os outros catálogos admin (`Clock` já está importado, L5):
```javascript
{ path: '/slots', icon: Clock, label: 'Slots', adminOnly: true },
```
O gating `adminOnly` já é aplicado por `visibleNavItems` (L31: filtra por `userRole === 'admin'`). Defesa real é a API rule (Pattern 3); a nav só esconde a UI.

**App.jsx** — adicionar import + `<Route>` (espelhar L8/L29):
```javascript
import Slots from './pages/Slots'                       // junto dos outros imports L4-16
<Route path="/slots" element={<Slots />} />             // dentro de <Route element={<Layout/>}> L23-36
```

---

## Shared Patterns

### Idempotência de migration
**Fonte:** `1700000005_active_optional.js:33-37` (skip-if-already-applied) + down-path `:53` (`findRecordsByFilter`).
**Aplica a:** ambos migrations (`_006` schema com try/catch no down; `_007` seed com check-then-insert por `horario`).

### Matriz de API rules — catálogo compartilhado admin-only
**Fonte:** `1700000004_api_rules.js:79-85` (bloco `competitor_refs`).
**Aplica a:** `posting_slots` (mesmo modelo — sem owner; list/view authed-active; CUD admin). Espelhar em `deploy/roles/rules.js` (D-11).
```javascript
listRule:   '@request.auth.active = true',
viewRule:   '@request.auth.active = true',
createRule: '@request.auth.active = true && @request.auth.role = "admin"',
updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
```

### CRUD de página React
**Fonte:** `Scenarios.jsx` (`useCollection` + `addItem/updateItem/deleteItem` + `LoadingState/ErrorState/EmptyState` + modal + `inlineError`/`mapPbError`).
**Aplica a:** `Slots.jsx`. Divergência única: soft-delete via `updateItem(id,{status:'inactive'})` em vez de `deleteItem`.

### Carga async sem boilerplate
**Fonte:** `src/lib/useCollection.js` (loading/error/refetch + auto-cancel + StrictMode-safe).
**Aplica a:** `Slots.jsx` e os consumidores (PromptGenerator/BulkGenerator) na estratégia A.

### Convenção `status:'active'` (soft-delete)
**Fonte:** todas as collections de conteúdo; filtros do motor já fazem `status === 'active'` (PromptGenerator L36-41, BulkGenerator L59-64).
**Aplica a:** `posting_slots` (campo `status` select), `getSlotConfig` (filtra active), `Slots.jsx` handleDelete (soft).

## No Analog Found

| Arquivo | Papel | Razão |
|---|---|---|
| `1700000007_seed_posting_slots.js` (parcial) | seed via `new Record()`+`app.save()` em migrate() | **Nenhum migration deste repo cria Records** — só schema/rules. O competitor_refs foi seedado por script externo. A API JSVM é oficial mas não exercitada aqui (Assumption A1 do RESEARCH). Verificar no apply real (PB druska) que os 5 registros aparecem; fallback = script Node admin-auth. |

> Os campos forward-looking `time_bucket`/`environment`/`formality` (D-01b) também não têm análogo de "select canônico" — por isso ficam `text` flexível agora, viram `select` nas Phases 14/16.

## Metadata

**Análogos buscados em:** `prompt-factory-db/deploy/pocketbase/pb_migrations/`, `prompt-factory-db/deploy/roles/`, `prompt-factory/src/lib/`, `prompt-factory/src/pages/`, `prompt-factory/src/components/`
**Arquivos lidos integralmente:** `1700000001`, `1700000004`, `1700000005`, `storage.js`, `useCollection.js`, `Scenarios.jsx`, `App.jsx`; trechos: `1700000000` (header+fields), `promptEngine.js` (getSlotConfig/checkAlerts), `PromptGenerator.jsx`/`BulkGenerator.jsx` (carga+consumo), `Layout.jsx` (nav), `roles/rules.js` (catálogo)
**Pattern extraction date:** 2026-06-04
