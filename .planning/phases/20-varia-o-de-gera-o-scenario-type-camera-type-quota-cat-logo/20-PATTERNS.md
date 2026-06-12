# Phase 20: Variação de Geração — Pattern Map

**Mapped:** 2026-06-12
**Files analyzed:** 7 (4 modified, 1 new frontend, 1 new script, 1 new migration)
**Analogs found:** 7 / 7

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/lib/promptEngine.js` | utility/engine | transform | self (existing file, extend) | self |
| `src/pages/Scenarios.jsx` | component | CRUD + batch | self (existing file, extend) | self |
| `src/pages/TechnicalSpecs.jsx` | component | CRUD | self (existing file, extend) | self |
| `src/pages/BulkGenerator.jsx` | component | batch + transform | self (existing file, extend) | self |
| `api/server.js` (endpoint `/api/generate-scenarios`) | route/service | request-response | self (existing endpoint, extend) | self |
| `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` | migration | transform | `deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js` | exact |
| `scripts/retag-scenarios.mjs` | utility/script (dev-only) | batch + CRUD | `deploy/pocketbase/catalog-generation/classify-dress-code.js` | role-match |

---

## Pattern Assignments

### `src/lib/promptEngine.js` (utility/engine, transform)

**Analog:** Self — extend existing file. All patterns extracted from the file as read.

**Existing constant pattern** (lines 242–256, `TIME_OF_DAY_TO_BUCKET`):
```js
export const TIME_OF_DAY_TO_BUCKET = {
  'sunrise': 'manhã',
  'morning': 'manhã',
  // ...
}
export const BUCKET_ORDER = ['manhã', 'tarde', 'fim-de-tarde', 'noite']
```
New constant `SCENARIO_TYPE_TO_CAMERA_TYPE` follows this exact pattern: exported plain object literal, values are enumerated strings. Place it immediately after `FORMALITY_ORDER` (line 273).

**Existing lookup function pattern** (lines 7–9, `pickDefaultTechSpec`):
```js
export function pickDefaultTechSpec(technicalSpecs) {
  const active = (technicalSpecs || []).filter(t => t.status === 'active')
  return active.find(t => /standard/i.test(t.name || '')) || active[0] || null
}
```
New `pickCompatibleTechSpec` extends this: same `.filter(t => t.status === 'active')` guard, same `|| active[0] || null` fallback chain. Do NOT remove `pickDefaultTechSpec` — it is still used by `generateRandomPrompt` (line 581) and `copyAgentInstructions` in BulkGenerator.

**Existing `buildPrompt` detection pattern** (lines 111–126):
```js
const techName = (technicalSpec?.name || '').toLowerCase()
let tipo = 'solo'
let cameraStyle = 'selfie'
let isDaughter = false
if (techName.includes('daughter')) {
  tipo = 'filha + pai (filha filma selfie com o pai e fala sobre ele)'
  cameraStyle = 'daughter selfie — both in frame'
  isDaughter = true
} else if (techName.includes('mini scene') || techName.includes('dialogue')) {
  // ...
}
```
Replace the `techName.includes(...)` chain with `camera_type` enum lookup. Keep substring fallback during transition (see Pitfall 1 in RESEARCH.md). New variable `isCompanion` replaces `isDaughter`. The `leanMode` sections block (lines 141–150) is NOT touched.

**`generateSlotPrompt` parameter pattern** (lines 329–352):
```js
export function generateSlotPrompt({
  // existing params...
  aiSessionSpeechIds = new Set(),
  allowRepeat = false,
}) {
```
New quota parameters (`nonSoloUsedInRun`, etc.) are NOT added to the function signature. The pool filtering for quota happens in BulkGenerator BEFORE calling `generateSlotPrompt` — the engine receives a pre-filtered `scenarios` array. No signature change required.

**Pool selection pattern** (lines 354–357):
```js
const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
```
The quota pre-filtering in BulkGenerator operates on the outer `scenarios` array (passed via `useCollection`) before it reaches this pool-resolution step. This is confirmed: line 357 `poolScenarios` is derived from `scenarios` parameter, so a pre-filtered array propagates correctly.

---

### `src/pages/Scenarios.jsx` (component, CRUD + batch)

**Analog:** Self — extend existing file.

**Existing `emptyForm` pattern** (line 15–18):
```js
const emptyForm = {
  persona_id: '', scenario_code: '', scenario_name: '', scenario_description: '',
  environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: '', categoria_variedade: '', status: 'active'
}
```
Add `archetype: ''` and `scenario_type: ''` to this object. Both fields must be in `emptyForm` so that: (a) edit pre-populates them from the record, (b) clearing the modal resets them.

**Existing filter pattern** (lines 61–63):
```js
const categories = [...new Set(scenarios.map(s => s.scenario_code?.replace(/\d+/g, '')).filter(Boolean))]
const filtered = filterCategory ? scenarios.filter(s => s.scenario_code?.startsWith(filterCategory)) : scenarios
```
Replace the `filterCategory` / `CATEGORY_LABELS` pattern entirely. New state is `filterScenarioType`. New filter:
```js
const filtered = filterScenarioType
  ? scenarios.filter(s => s.scenario_type === filterScenarioType)
  : scenarios
```
`CATEGORY_LABELS` dict (lines 51–60) and `categories` derivation (line 61) can be removed together.

**Existing modal select field pattern** (lines 266–269, persona select):
```jsx
<div>
  <label className="label">Persona</label>
  <select className="select-field" value={form.persona_id} onChange={e => setForm({...form, persona_id: e.target.value})}>
    <option value="">Selecionar...</option>
    {(personas ?? []).map(p => <option key={p.id} value={p.id}>{p.persona_name}</option>)}
  </select>
</div>
```
Copy this wrapper `<div>` pattern for both new fields in the modal (`archetype` and `scenario_type`). Use `ARCHETYPES` array (already imported, line 10–13) for the archetype select options.

**Existing badge pattern on cards** (lines 185–186, 193–195):
```jsx
<span className={`text-xs px-2 py-0.5 rounded ${scenario.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
  {scenario.status}
</span>
// ...
{scenario.categoria_variedade && <span className="px-2 py-0.5 bg-dark-700 rounded text-brand-accent">{scenario.categoria_variedade}</span>}
```
New `scenario_type` badge follows the `categoria_variedade` conditional badge pattern: `{scenario.scenario_type && <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.scenario_type}</span>}`.

**`Promise.all` → `Promise.allSettled` + count pattern** — analog in `src/pages/Speeches.jsx` lines 92–100 and `BulkGenerator.jsx` lines 503–539. The exact chunked allSettled pattern from Speeches.jsx:
```js
const CHUNK = 10
let savedCount = 0
for (let i = 0; i < aiSpeeches.length; i += CHUNK) {
  const batch = aiSpeeches.slice(i, i + CHUNK)
  const results = await Promise.allSettled(batch.map(s => addItem('speeches', s)))
  savedCount += results.filter(r => r.status === 'fulfilled').length
}
refetch()
setAiResult({ count: savedCount, cost: data.usage?.estimated_cost })
```
Apply this exact pattern in `generateAiScenarios()` replacing the bare `await Promise.all(...)` at line 134 of Scenarios.jsx.

**FIX-01 EmptyState** (lines 43–49): The existing EmptyState already lacks a "create" button. The analog with a working EmptyState + button is `BulkGenerator.jsx` — but more directly, look at the button JSX already present in the `return` header (line 159). The fix is to add the same button to the EmptyState `body` prop or wrap with a create trigger:
```jsx
if (scenarios.length === 0) return (
  <EmptyState
    icon={MapPin}
    heading="Nenhum cenário ainda"
    body='Crie um cenário pelo botão "Novo Cenário" abaixo.'
    action={<button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2"><Plus className="w-4 h-4" /> Novo Cenário</button>}
  />
)
```
Check `EmptyState` component props first — if it doesn't accept `action`, add the button directly inside `body` as JSX or promote the EmptyState to a local render. Check `/home/alex/projects/prompt-factory/src/components/EmptyState.jsx` before implementing.

---

### `src/pages/TechnicalSpecs.jsx` (component, CRUD)

**Analog:** Self — extend existing file.

**Existing `emptyForm` pattern** (line 10):
```js
const emptyForm = { name: '', technical_text: '', status: 'active' }
```
Add `camera_type: ''` to this object.

**Existing modal select pattern** (lines 118–123, status select):
```jsx
<div>
  <label className="label">Status</label>
  <select className="select-field" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
    <option value="active">Active</option>
    <option value="inactive">Inactive</option>
  </select>
</div>
```
Copy this `<div>` wrapper for new `camera_type` field. Add it before the Status field with enum options: `standard`, `companion`, `dialogue`, `walk`, `vehicle`.

**Note on enum values:** The migration `1700000011` used `companion_daughter`, `walk_movement` (with underscores) but DECISIONS.md Phase 20 uses `companion`, `walk`. The RESEARCH.md engine code uses `companion` and `walk`. Use the RESEARCH.md values. This may require a new migration to update the SelectField values in technical_specs (or the migration 14 can also update the values). Verify against prod before implementing.

**Existing badge in card** (lines 86–88):
```jsx
<span className={`text-xs px-2 py-0.5 rounded ${spec.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
  {spec.status}
</span>
```
Add `camera_type` badge after the status badge using the same pattern: `{spec.camera_type && <span className="text-xs px-2 py-0.5 bg-dark-700 rounded ml-2">{spec.camera_type}</span>}`.

**FIX-01 EmptyState** (lines 22–28): Same pattern as Scenarios — add a create button to the EmptyState.

---

### `src/pages/BulkGenerator.jsx` (component, batch + transform)

**Analog:** Self — extend existing file.

**Import pattern** (line 9):
```js
import { buildPrompt, buildAgentInstructions, generateSlotPrompt, SLOT_DEFAULTS, deriveSlotBucket, sceneBucket, pickDefaultTechSpec } from '../lib/promptEngine'
```
Add new exports from promptEngine to this import: `isNonSolo`, `NON_SOLO_SCENARIO_TYPES` (or just `isNonSolo`).

**Slot loop pattern** (lines 296–356, persona-only path; lines 388–449, page path):
Both paths share this structure inside the slot loop:
```js
for (const slot of slotsToGenerate) {
  const result = generateSlotPrompt({ ...existingParams, scenarios })
  if (!result) continue
  const { speech, scenario, outfit, techSpec, prompt: finalPrompt } = result
  usedSpeechIds.add(speech.id)
  usedScenarioCount[scenario.id] = (usedScenarioCount[scenario.id] || 0) + 1
  // ...
  results.push({ ... })
}
```
The quota logic wraps the `scenarios` variable BEFORE this call. New state to declare before the loop (per page/persona block):
```js
let nonSoloCount = 0
const TARGET_NON_SOLO_MIN = 1
const TARGET_NON_SOLO_MAX = 2
const totalSlots = slotsToGenerate.length
```
Inside the loop, before `generateSlotPrompt`:
```js
const slotIdx = slotsToGenerate.indexOf(slot)  // or use a for-of with index
const slotsRemaining = totalSlots - slotIdx
const nonSoloPool = scenarios.filter(s => isNonSolo(s))
const soloPool    = scenarios.filter(s => !isNonSolo(s))
const mustForceNonSolo = nonSoloCount < TARGET_NON_SOLO_MIN && slotsRemaining <= (TARGET_NON_SOLO_MIN - nonSoloCount)
const mustForceSolo    = nonSoloCount >= TARGET_NON_SOLO_MAX
let scenariosForSlot = scenarios
if (mustForceNonSolo && nonSoloPool.length > 0) scenariosForSlot = nonSoloPool
else if (mustForceSolo && soloPool.length > 0)  scenariosForSlot = soloPool
const result = generateSlotPrompt({ ...existingParams, scenarios: scenariosForSlot })
```
After the result:
```js
if (result && isNonSolo(result.scenario)) nonSoloCount++
```
The loop uses `scenarios` (the filtered-active array from line 70), not `scenariosRaw`. The `scenariosForSlot` override is scoped to this slot only — `nonSoloCount` persists across slots within the same page/persona block.

Note: `for (const slot of slotsToGenerate)` must become `for (let slotIdx = 0; slotIdx < slotsToGenerate.length; slotIdx++)` (or use `entries()`) to get the index for `slotsRemaining`.

**`Promise.allSettled` + chunked save pattern** (lines 503–539, `saveAll`):
This is already the correct pattern in BulkGenerator — no changes needed. Use it as the reference for Scenarios.jsx FIX-05.

---

### `api/server.js` — endpoint `/api/generate-scenarios` (route, request-response)

**Analog:** Self — extend existing endpoint.

**Existing `SCENARIO_SYSTEM_PROMPT` pattern** (lines 294–311):
```js
const SCENARIO_SYSTEM_PROMPT = `...
CAMPO categoria_variedade: en cada escenario incluye "categoria_variedade"...` + guideSection
```

**Existing `userPrompt` pattern** (line 321):
```js
const userPrompt = `Genera exactamente ${quantity} escenarios NUEVOS, únicos y coherentes con el personaje.\n${personaCtx}${existingList}\n\nResponde SOLO con un JSON array. Formato:\n[{"scenario_name":"...","scenario_description":"...","environment_type":"...","time_of_day":"...","visual_mood":"...","categoria_variedade":"..."}]`
```
Add `scenario_type` to the JSON schema in the `userPrompt` format string and to the `SCENARIO_SYSTEM_PROMPT` instructions. Values: `solo | situational_character | vehicle | movement`. Add classification guidance: "solo = protagonista sozinho; movement = em movimento; vehicle = interior de veículo; situational_character = cena com outro personagem".

No change to the OpenAI model, temperature, or response parsing — the `jsonMatch` regex handles any JSON array.

---

### `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` (migration)

**Analog:** `deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js` — exact match.

**Migration file pattern** (lines 1–48 of 1700000011):
```js
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000014_speaker_field.js

const MID = "1700000014_speaker_field";

migrate((app) => {
  console.log(`[migration ${MID}] adding speaker field to scenarios`);

  const sc = app.findCollectionByNameOrId("scenarios");
  if (sc.fields.getByName("speaker")) {
    console.log(`[migration ${MID}] speaker already present — skipping`);
  } else {
    try {
      sc.fields.add(new SelectField({
        name: "speaker",
        required: false,           // CRITICAL: false — existing records have no value
        values: ["main", "companion"],
        maxSelect: 1,
      }));
      app.save(sc);
      console.log(`[migration ${MID}] speaker added to scenarios`);
    } catch (e) {
      throw new Error(`[migration ${MID}] failed: ${e}`);
    }
  }
  console.log(`[migration ${MID}] applied`);
}, (app) => {
  try {
    const sc = app.findCollectionByNameOrId("scenarios");
    sc.fields.removeByName("speaker");
    app.save(sc);
  } catch (e) {
    console.log(`[migration ${MID}] down: could not remove speaker: ${e}`);
  }
  console.log(`[migration ${MID}] revert complete`);
});
```

Key rules copied from 1700000011:
- `required: false` is mandatory — all 456 existing records have no value for `speaker`.
- `getByName` guard before add — idempotent, safe to re-apply.
- Up + down functions — both present.
- `app.save(sc)` called immediately after each `fields.add()`.
- File naming: next sequential number `1700000014`.

**Note on default value:** PB `SelectField` has no built-in `default` property in JSVM API. The engine uses `scenario?.speaker === 'companion'` (strict equality), so `undefined` and `''` both evaluate to `false` — equivalent to `main`. No backfill script needed.

---

### `scripts/retag-scenarios.mjs` (utility script, batch + CRUD)

**Analog:** `deploy/pocketbase/catalog-generation/classify-dress-code.js` — role-match (both are standalone Node.js one-shot data operation scripts using the PB SDK).

**Script structure pattern** (lines 18–61 of classify-dress-code.js):
```js
import 'dotenv/config'
import PocketBase from 'pocketbase'

const DRY = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'
const EMAIL = process.env.PB_ADMIN_EMAIL
const PASSWORD = process.env.PB_ADMIN_PASSWORD
if (!EMAIL || !PASSWORD) { console.error('Missing env: PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD'); process.exit(1) }

const pb = new PocketBase(PB_URL); pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(EMAIL, PASSWORD)
```

**Auth pattern:** Use `_superusers` collection with `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` env vars (not hardcoded credentials, not smoke@example.com which is a regular user).

**PATCH loop pattern** (lines 53–60 of classify-dress-code.js):
```js
for (const r of high) {
  try {
    await pb.collection('outfits').update(r.id, { dress_code: r.dress_code })
    saved++
  } catch (err) { console.error(`ERROR ${r.outfit_code} (${r.id}):`, err.message); errors++ }
}
console.log(`\nSaved (high-confidence): ${saved} | Errors: ${errors}`)
if (errors > 0) process.exit(1)
```

**retag-scenarios.mjs specific additions:**
- Batch of 20 scenarios per Claude API call (not 1:1 like classify-dress-code)
- Sequential batches with `await` (not `Promise.all`) to respect PB rate limiting
- Idempotent: skip records where `scenario_type !== ''`
- Claude API: use `@anthropic-ai/sdk` (dev dep), temperature 0 for determinism
- Post-run verification query: `pb.collection('scenarios').getList(1, 1, { filter: "scenario_type = '' && status = 'active'" })` — count must be 0

**`package.json` for scripts/:** If `scripts/` is a new directory, needs its own `package.json` with `"type": "module"` (for ESM `.mjs`) and dev dep `pocketbase` + `@anthropic-ai/sdk`. Or copy the `catalog-generation/package.json` pattern.

---

## Shared Patterns

### `emptyForm` + `handleEdit` sync pattern
**Source:** `src/pages/Scenarios.jsx` lines 15–18, 82–86; same in TechnicalSpecs.jsx lines 10, 44–48.
**Apply to:** All new fields added to modals in Scenarios.jsx and TechnicalSpecs.jsx.
```js
// emptyForm must contain every field that the form renders
const emptyForm = { ...existingFields, newField: '' }

// handleEdit copies the full record — new fields auto-populate if present in PB
function handleEdit(record) {
  setForm(record)
  setEditing(record)
  setShowModal(true)
}
```
If a field is NOT in `emptyForm`, edit-then-cancel leaves it in state. If a field is NOT in `handleEdit` record spread, edit silently drops it on save (the existing FIX-02 bug).

### `inlineError` + `mapPbError` pattern
**Source:** `src/pages/Scenarios.jsx` lines 29, 77–78; TechnicalSpecs.jsx lines 19, 39–40.
**Apply to:** All `save()` functions in modified pages.
```js
const [inlineError, setInlineError] = useState('')

try {
  // ...
} catch (err) {
  setInlineError(mapPbError(err).message)
}
```

### Graceful fallback on empty pool
**Source:** `src/lib/promptEngine.js` lines 381–382, 392–395 (scene bucket layers).
**Apply to:** Quota pre-filtering in BulkGenerator slot loop.
```js
// Pattern: try the filtered pool; if empty, fall back silently
const mustForcePool = mustForceNonSolo && nonSoloPool.length > 0
  ? nonSoloPool
  : scenarios  // graceful: no cenas non-solo → use full pool without error
```

### PocketBase SelectField with getByName guard
**Source:** `deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js` lines 36–48.
**Apply to:** Migration 1700000014.
```js
if (collection.fields.getByName("fieldName")) {
  console.log(`already present — skipping`);
} else {
  collection.fields.add(new SelectField({ name: "fieldName", required: false, values: [...], maxSelect: 1 }));
  app.save(collection);
}
```

---

## No Analog Found

No files are without analogs in this phase. All patterns map to existing code in the codebase.

---

## Important Notes for Planner

1. **camera_type enum mismatch:** Migration 1700000011 added `camera_type` to `technical_specs` with values `["standard", "companion_daughter", "dialogue", "walk_movement", "vehicle"]` (underscores). RESEARCH.md engine code uses `companion` and `walk` (short form). Migration 1700000014 must also update the `camera_type` SelectField values in `technical_specs` to `["standard", "companion", "dialogue", "walk", "vehicle"]`, OR the engine must match against `companion_daughter` and `walk_movement`. Resolve this before planning the engine plan.

2. **Plan ordering constraint:** Migration 1700000014 (`speaker` field) must be deployed BEFORE the engine code that reads `scenario.speaker` goes live. This is a Wave 0 dependency.

3. **Script location:** `scripts/` is a new top-level directory in `/home/alex/projects/prompt-factory` (not in the DB planning repo). Confirm location with planner.

4. **`pickDefaultTechSpec` NOT deleted:** It remains used in `generateRandomPrompt` (promptEngine.js line 581) and `copyAgentInstructions` in BulkGenerator.jsx (line 92). Phase 21 refactors those paths.

---

## Metadata

**Analog search scope:** `/home/alex/projects/prompt-factory/src/`, `/home/alex/projects/prompt-factory-db/deploy/pocketbase/`
**Files read directly:** promptEngine.js, Scenarios.jsx, TechnicalSpecs.jsx, BulkGenerator.jsx, Outfits.jsx (partial), Speeches.jsx (partial), server.js (partial), pb_migrations/1700000011, catalog-generation/classify-dress-code.js
**Pattern extraction date:** 2026-06-12
