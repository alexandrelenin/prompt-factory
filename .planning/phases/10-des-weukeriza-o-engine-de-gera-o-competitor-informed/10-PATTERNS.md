# Phase 10: Des-Weukerização + Engine de Geração Competitor-Informed — Pattern Map

**Mapped:** 2026-05-30
**Files analyzed:** 10 (new or modified)
**Analogs found:** 9 / 10

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` | migration | transform | `pb_migrations/1700000000_initial_schema.js` lines 54–73 | exact |
| `deploy/migration/cleanup-legacy.js` | utility (one-shot script) | CRUD | `deploy/migration/migrate.js` | exact |
| `deploy/migration/distill-style-guide.js` | utility (one-shot script) | request-response | `deploy/migration/migrate.js` (setup/auth/env) | role-match |
| `src/lib/competitor-style-guide.json` | config/data | — | NEW (no analog) | none |
| `api/server.js` (extend 3 endpoints + add `/api/generate-outfits`) | service | request-response | `api/server.js` itself — extend existing pattern | exact self-ref |
| `src/lib/storage.js` (remove `outfits`, `speeches` from OWNED) | utility | CRUD | `src/lib/storage.js` lines 46–53 | exact self-ref |
| `src/lib/promptEngine.js` (remove `captionTemplates` + update `generateRandomPrompt` filter) | utility | transform | `src/lib/promptEngine.js` lines 7–79 (remove) + 193–196 (replace) | exact self-ref |
| `src/pages/Scenarios.jsx` (adapt `generateAiScenarios` → archetype, remove `persona_id` save) | component | request-response | `src/pages/Scenarios.jsx` lines 97–142 | exact self-ref |
| `src/pages/Speeches.jsx` (remove raw `competitorRefs` fetch; pass nothing — style-guide now in server) | component | request-response | `src/pages/Speeches.jsx` lines 55–116 | exact self-ref |
| `src/pages/Outfits.jsx` (add "Gerar com IA" modal — new) | component | request-response | `src/pages/Scenarios.jsx` (full AI modal pattern) | role-match |

---

## Pattern Assignments

---

### `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` (migration, transform)

**Analog:** `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/1700000000_initial_schema.js`

**Critical technique:** Use Technique B (`.fields.add(new SelectField(...))`) for extending existing collections. Technique A (plain objects in `fields: [...]` on a new `Collection`) does NOT work here — these collections already exist in prod.

**Header pattern** (lines 1–2, 43):
```javascript
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000002_add_archetype.js
const MID = "1700000002_add_archetype";
```

**Extend-existing-collection pattern — Technique B** (analog: lines 54–73 of initial_schema.js):
```javascript
// ANALOG (users extension in initial_schema.js, lines 54–73):
const users = app.findCollectionByNameOrId("users");
users.fields.add(new SelectField({
  name: "role",
  required: true,
  values: ["admin", "funcionario"],
  maxSelect: 1,
}));
app.save(users);

// APPLY THIS PATTERN — required MUST be false (existing records have no archetype):
migrate((app) => {
  console.log(`[migration ${MID}] adding archetype field to 4 collections`);
  const ARCHETYPES = [
    "rancheiro", "magnata", "capitao", "medico",
    "vinhateiro", "escritor", "bombeiro", "chef",
    "musico", "carpinteiro", "arquiteto"
  ]
  for (const name of ["personas", "scenarios", "outfits", "speeches"]) {
    const col = app.findCollectionByNameOrId(name)
    col.fields.add(new SelectField({
      name: "archetype",
      required: false,   // CRITICAL: false or migration fails on ~1000 existing records
      values: ARCHETYPES,
      maxSelect: 1,
    }))
    app.save(col)
    console.log(`[migration ${MID}] archetype added to ${name}`)
  }
}, (app) => {
  // Down: remove the field from all 4 collections
  for (const name of ["personas", "scenarios", "outfits", "speeches"]) {
    const col = app.findCollectionByNameOrId(name)
    col.fields.removeByName("archetype")
    app.save(col)
  }
});
```

**Down-migration log pattern** (analog: lines 333–369 of initial_schema.js):
```javascript
// Log the revert at start and end, catch errors gracefully per collection
console.log(`[migration ${MID}] reverting`);
// ... operations ...
console.log(`[migration ${MID}] revert complete`);
```

---

### `deploy/migration/cleanup-legacy.js` (one-shot script, CRUD)

**Analog:** `/home/alex/projects/prompt-factory-db/deploy/migration/migrate.js`

**Import + setup pattern** (lines 19–31 of migrate.js):
```javascript
import PocketBase from 'pocketbase'
import { writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)   // CRITICAL: prevents autocancellation in sequential loops
```

**Env guard pattern** (lines 35–39 of migrate.js):
```javascript
if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  console.error('ERROR: PB_EMAIL and PB_PASSWORD environment variables are required.')
  process.exit(1)
}
```

**Auth pattern** (lines 265–276 of migrate.js):
```javascript
await pb.collection('users').authWithPassword(
  process.env.PB_EMAIL,
  process.env.PB_PASSWORD
)
const alexId = pb.authStore.record.id
console.log(`Authenticated as ${process.env.PB_EMAIL} (id: ${alexId})`)
```

**Idempotent query-before-act pattern** (lines 188–213 of migrate.js):
```javascript
// Check state before acting — never hardcode counts; query instead
let existing = null
try {
  existing = await pb.collection(collection)
    .getFirstListItem(`filter_condition`, { requestKey: null })
} catch (err) {
  if (err?.status !== 404) throw err
  existing = null
}
// Act only if needed
if (existing) { stats.skipped++; return existing }
```

**Stats + dry-run gate pattern** (lines 204–213 of migrate.js):
```javascript
if (DRY_RUN) {
  stats.imported++
  return null   // no write
}
const updated = await pb.collection(collection).update(id, patch, { requestKey: null })
stats.updated++
return updated
```

**Audit log + fatal catch pattern** (lines 550–574 of migrate.js):
```javascript
log.completed_at = new Date().toISOString()
const logPath = join(__dir, `cleanup-log-${Date.now()}.json`)
writeFileSync(logPath, JSON.stringify(log, null, 2))
console.log(`Audit log written to: ${logPath}`)

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
```

**Weuker persona IDs** — the script must derive these by querying, not hardcoding:
```javascript
// Query pattern for weukerPersonaIds (adapt from migrate.js getFirstListItem pattern):
const weukerPersonas = await pb.collection('personas')
  .getFullList({ filter: 'status = "inactive"', requestKey: null })
// Note: B-01 already marked the 10 American personas inactive; use that as the filter source.
```

---

### `deploy/migration/distill-style-guide.js` (one-shot script, request-response)

**Analog:** `/home/alex/projects/prompt-factory-db/deploy/migration/migrate.js` (setup/env/auth sections) + `/home/alex/projects/prompt-factory/api/server.js` (OpenAI call pattern)

**Setup pattern** (same as cleanup-legacy.js above — import PocketBase, import OpenAI, DRY_RUN flag, PB_URL, autoCancellation).

**OpenAI call pattern** (api/server.js lines 87–100):
```javascript
const completion = await openai.chat.completions.create({
  model: 'gpt-4o-mini',
  messages: [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userPrompt }
  ],
  temperature: 0.9,
  max_tokens: 4000,
})
const content = completion.choices[0].message.content
const jsonMatch = content.match(/\[[\s\S]*\]/)   // or /\{[\s\S]*\}/ for object output
if (!jsonMatch) throw new Error('Failed to parse style guide JSON')
const styleGuide = JSON.parse(jsonMatch[0])
```

**Output** — write to `src/lib/competitor-style-guide.json` (relative to the app repo root):
```javascript
import { writeFileSync } from 'fs'
// path relative to this script in deploy/migration/:
writeFileSync(join(__dir, '../../src/lib/competitor-style-guide.json'), JSON.stringify(styleGuide, null, 2))
```

**Competitor refs fetch** (modeled on Speeches.jsx lines 64–73, but fetching all 373 without shuffle):
```javascript
const allRefs = await pb.collection('competitor_refs').getFullList({ requestKey: null })
const descriptions = allRefs.filter(r => r.type === 'description').map(r => r.text)
const transcriptions = allRefs.filter(r => r.type === 'transcription').map(r => r.text)
// Both go into userPrompt as labeled sections
```

---

### `src/lib/competitor-style-guide.json` (config/data)

**No analog** — this is a new artifact type in the project.

**Recommended location:** `/home/alex/projects/prompt-factory/src/lib/competitor-style-guide.json`

**Shape (as decided in RESEARCH.md §3):**
```json
{
  "generated_at": "YYYY-MM-DD",
  "source": "Corazones que Conectan (373 refs)",
  "hook_patterns": ["..."],
  "cta_types": [{"type": "...", "example_structure": "..."}],
  "comment_triggers": ["..."],
  "emotional_arc": ["..."],
  "tone_rules": ["..."],
  "language_note": "..."
}
```

**How server.js reads it** (RESEARCH.md §3):
```javascript
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
const __dirname = dirname(fileURLToPath(import.meta.url))
// Read once at startup — it's static, not per-request
const styleGuide = JSON.parse(
  readFileSync(join(__dirname, '../src/lib/competitor-style-guide.json'), 'utf-8')
)
```

---

### `api/server.js` — extend 3 existing endpoints + add `/api/generate-outfits` (service, request-response)

**Analog:** `/home/alex/projects/prompt-factory/api/server.js` — self-extension

**File-level read pattern** (server.js lines 1–11):
```javascript
import express from 'express'
import OpenAI from 'openai'
import { config } from 'dotenv'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import path from 'path'
config()
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
// Add after existing imports:
const styleGuide = JSON.parse(
  readFileSync(path.join(__dirname, '../src/lib/competitor-style-guide.json'), 'utf-8')
)
```

**System-prompt extension pattern** (to apply to all 3 existing SYSTEM_PROMPTs):
```javascript
// Append to existing SYSTEM_PROMPT / SCENARIO_SYSTEM_PROMPT / captions system content:
const guideSection = `\n\nPADRÕES DO CONCORRENTE (estrutura de engajamento comprovado — usar como referência de estilo, NUNCA copiar):
HOOKS: ${styleGuide.hook_patterns.join(' | ')}
CTAs: ${styleGuide.cta_types.map(c => c.type).join(' | ')}
GATILHOS: ${styleGuide.comment_triggers.join(' | ')}
ARCO EMOCIONAL: ${styleGuide.emotional_arc[0]}
REGRA DE IDIOMA: ${styleGuide.language_note}`
```

**`/api/generate-speeches` change** — remove `competitorRefs` from request body (style-guide replaces it):
```javascript
// BEFORE (lines 108–141):
const { quantity = 10, category, intensity, existingSpeeches = [], competitorRefs = [] } = req.body
// AFTER:
const { quantity = 10, category, intensity, existingSpeeches = [] } = req.body
// competitorRefs param removed; style-guide injected in SYSTEM_PROMPT instead
```

**`/api/generate-scenarios` change** — add `archetype` input, use it in persona context (lines 201–237):
```javascript
// BEFORE (line 203):
const { quantity = 8, persona = {}, existingScenarios = [] } = req.body
const personaCtx = `PERSONAJE:\n- Nombre: ${persona.persona_name || '—'}\n- Arquetipo/aparencia: ${persona.archetype || persona.appearance || '—'}\n...`
// AFTER (archetype is now a real DB field, not a fallback to appearance):
const { quantity = 8, persona = {}, existingScenarios = [], archetype = '' } = req.body
const personaCtx = `PERSONAJE:\n- Nombre: ${persona.persona_name || '—'}\n- Arquetipo: ${archetype || persona.archetype || '—'}\n- Nacionalidad: ${persona.nationality || '—'}`
```

**New `/api/generate-outfits` endpoint** — copy the full structure of `/api/generate-scenarios` (lines 189–237) and adapt system prompt + output fields:
```javascript
// ANALOG: /api/generate-scenarios (lines 189–237)
// OUTFIT system prompt → describe clothing coherent with archetype, NOT a scene
// Output fields: { outfit_code, outfit_description, color_palette, style }
// Same: batch = quantity (outfits are simpler, no sub-batching needed)
// Same: requestKey pattern does not apply here (server-side, no PB SDK)
// Same: error response: res.status(500).json({ error: error.message })
```

**gpt-4o-mini call skeleton** (lines 87–100, 211–218 of server.js — copy this exactly):
```javascript
const completion = await openai.chat.completions.create({
  model: 'gpt-4o-mini',
  messages: [
    { role: 'system', content: SYSTEM_PROMPT_ENRICHED },  // style-guide injected
    { role: 'user',   content: userPrompt }
  ],
  temperature: 0.9,
  max_tokens: Math.min(4000, quantity * 240),
})
const content = completion.choices[0].message.content
const jsonMatch = content.match(/\[[\s\S]*\]/)
if (!jsonMatch) return res.status(500).json({ error: 'Failed to parse' })
res.json({
  items: JSON.parse(jsonMatch[0]),
  usage: {
    prompt_tokens: completion.usage.prompt_tokens,
    completion_tokens: completion.usage.completion_tokens,
    estimated_cost: ((completion.usage.prompt_tokens * 0.15 + completion.usage.completion_tokens * 0.6) / 1000000).toFixed(6)
  }
})
```

---

### `src/lib/storage.js` — remove `outfits`, `speeches` from OWNED (utility, CRUD)

**Analog:** `/home/alex/projects/prompt-factory/src/lib/storage.js` lines 46–53 (self-modification)

**Current OWNED set** (lines 46–53):
```javascript
const OWNED = new Set([
  'pages',
  'personas',
  'outfits',        // ← REMOVE (D-02: shared catalog)
  'technical_specs',
  'speeches',       // ← REMOVE (D-02: shared catalog)
  'generated_prompts',
])
```

**Target OWNED set** (after change):
```javascript
const OWNED = new Set([
  'pages',
  'personas',
  'technical_specs',
  'generated_prompts',
])
// scenarios already absent (D-08 from Phase 1)
// outfits and speeches removed: now shared catalog filtered by archetype (D-02)
```

**No other changes needed in storage.js** — `injectOwner`, `getCollection`, `addItem`, `updateItem`, `deleteItem` are all unchanged. The OWNED set change alone stops owner injection on new outfits/speeches writes.

---

### `src/lib/promptEngine.js` — remove `captionTemplates`, update `generateRandomPrompt` filter (utility, transform)

**Analog:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` (self-modification)

**Code to DELETE** (lines 7–79): the full `captionTemplates` object and `hashtagSets` array and `generateCaption` function.

**`buildPrompt` change** (line 91 — remove `generateCaption` call):
```javascript
// BEFORE (lines 81–122):
export function buildPrompt({ persona, scenario, speech, outfit, technicalSpec }) {
  // ...
  const caption = generateCaption(speech)   // ← DELETE this line
  const prompt = `...
**📱 LEGENDA PARA O REELS:**
${caption}`   // ← replace caption with placeholder
  return prompt
}

// AFTER — fallback placeholder until PromptGenerator gets AI captions button:
export function buildPrompt({ persona, scenario, speech, outfit, technicalSpec }) {
  // ... same assembly ...
  const prompt = `...
**📱 LEGENDA PARA O REELS:**
[Legenda gerada com IA — usar BulkGenerator com IA ativada]`
  return prompt
}
```

**`generateRandomPrompt` filter change** (lines 193–196 — replace persona_id filter with archetype filter):
```javascript
// BEFORE (lines 193–196):
const ownScenarios = scenarios.filter(s => s.persona_id === persona.id && s.status === 'active')
const pageScenarios = ownScenarios.length > 0
  ? ownScenarios
  : scenarios.filter(s => (!s.persona_id || s.persona_id === 'all') && s.status === 'active')

// AFTER (D-02 archetype filter):
const matchScenarios = scenarios.filter(
  s => s.archetype === persona.archetype && s.status === 'active'
)
const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
const pageScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios

// Apply same pattern for outfits (lines 198):
// BEFORE: outfits.filter(o => (o.persona_id === persona.id || !o.persona_id || ...) && o.status === 'active')
// AFTER:
const matchOutfits = outfits.filter(o => o.archetype === persona.archetype && o.status === 'active')
const fallbackOutfits = outfits.filter(o => !o.archetype && o.status === 'active')
const pageOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
```

---

### `src/pages/Scenarios.jsx` — adapt AI generation to archetype model (component, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` lines 97–142 (self-modification)

**State change** — replace `aiPersonaId` selector with `aiArchetype` selector:
```javascript
// BEFORE (line 27):
const [aiPersonaId, setAiPersonaId] = useState('')
// AFTER:
const [aiArchetype, setAiArchetype] = useState('')
```

**`generateAiScenarios` changes** (lines 97–142):
```javascript
// BEFORE (lines 103–128):
const sameP = scenarios.filter(s => s.persona_id === aiPersonaId)
const existingNames = sameP.map(s => s.scenario_name)
// persona lookup used for context:
const persona = activePersonas.find(p => p.id === aiPersonaId)
body: JSON.stringify({
  quantity: aiQty,
  persona: { persona_name: persona.persona_name, archetype: persona.appearance, ... },
  existingScenarios: existingNames,
})
// Saves with persona_id: aiPersonaId

// AFTER (D-02 — catalog without persona_id, keyed by archetype):
const sameArch = scenarios.filter(s => s.archetype === aiArchetype)
const existingNames = sameArch.map(s => s.scenario_name)
body: JSON.stringify({
  quantity: aiQty,
  archetype: aiArchetype,
  existingScenarios: existingNames,
})
// newScenarios saved WITHOUT persona_id, WITH archetype:
const newScenarios = data.scenarios.map((s, i) => ({
  scenario_code: `${aiArchetype.toUpperCase().slice(0,3)}-S${sameArch.length + i + 1}`,
  scenario_name: s.scenario_name,
  scenario_description: s.scenario_description,
  environment_type: s.environment_type || 'outdoor',
  time_of_day: s.time_of_day || 'sunset',
  visual_mood: s.visual_mood || '',
  archetype: aiArchetype,   // the new field
  status: 'active',
  // NO persona_id — shared catalog (D-02)
}))
```

**Save pattern** (lines 129–137 — unchanged, copy as-is):
```javascript
await Promise.all(newScenarios.map(s => addItem('scenarios', s)))
refetch()
setAiResult({ count: newScenarios.length, cost: data.usage?.estimated_cost })
```

---

### `src/pages/Speeches.jsx` — remove raw competitor_refs fetch (component, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` lines 55–116 (self-modification)

**Delete state variable** (line 37): `const [useCompetitorRefs, setUseCompetitorRefs] = useState(true)`

**Delete the competitor_refs fetch block** (lines 63–73):
```javascript
// DELETE THIS ENTIRE BLOCK:
let competitorRefTexts = []
if (useCompetitorRefs) {
  try {
    const allRefs = await pb.collection('competitor_refs').getFullList({ ... })
    const shuffled = allRefs.sort(() => Math.random() - 0.5)
    competitorRefTexts = shuffled.slice(0, 80).map(r => r.text)
  } catch (_err) { }
}
```

**Simplify fetch body** (lines 79–85):
```javascript
// BEFORE:
body: JSON.stringify({
  quantity: aiQty,
  category: aiCategory || undefined,
  existingSpeeches: existingTexts.slice(-100),
  competitorRefs: competitorRefTexts,   // ← DELETE
})
// AFTER:
body: JSON.stringify({
  quantity: aiQty,
  category: aiCategory || undefined,
  existingSpeeches: existingTexts.slice(-100),
  // competitorRefs removed — style-guide is now in server system-prompt
})
```

**Modal button + rest of component** — unchanged; keep the Gerar com IA button and modal exactly as-is (lines 177–183).

---

### `src/pages/Outfits.jsx` — add "Gerar com IA" modal (component, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — full AI modal pattern (lines 1–142 for setup, lines 144–158 for header buttons, lines 230–290 approx for the modal JSX)

**Imports to add** (copy from Scenarios.jsx line 8):
```javascript
import { Plus, Edit2, Trash2, X, Shirt, Sparkles, Loader2 } from 'lucide-react'
// Add Sparkles, Loader2 alongside existing imports
```

**State to add** (copy from Scenarios.jsx lines 25–29):
```javascript
const [showAiModal, setShowAiModal] = useState(false)
const [aiArchetype, setAiArchetype] = useState('')
const [aiQty, setAiQty] = useState(6)
const [aiGenerating, setAiGenerating] = useState(false)
const [aiResult, setAiResult] = useState(null)
```

**API_URL pattern** (Scenarios.jsx lines 32–34 — copy verbatim):
```javascript
const API_URL = window.location.hostname === 'localhost'
  ? 'http://localhost:3050'
  : window.location.origin
```

**`generateAiOutfits` function** — model on `generateAiScenarios` (Scenarios.jsx lines 97–142), adapted for outfits:
```javascript
async function generateAiOutfits() {
  if (!aiArchetype) return
  setAiGenerating(true)
  setAiResult(null)
  try {
    const sameArch = outfits.filter(o => o.archetype === aiArchetype)
    const existingDescriptions = sameArch.map(o => o.outfit_description)
    const response = await fetch(`${API_URL}/api/generate-outfits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quantity: aiQty,
        archetype: aiArchetype,
        existingOutfits: existingDescriptions,
      })
    })
    if (!response.ok) throw new Error('API error')
    const data = await response.json()
    const newOutfits = data.items.map((o, i) => ({
      outfit_code: `${aiArchetype.toUpperCase().slice(0,3)}-O${sameArch.length + i + 1}`,
      outfit_description: o.outfit_description,
      color_palette: o.color_palette || '',
      style: o.style || '',
      archetype: aiArchetype,
      status: 'active',
      // NO persona_id — shared catalog (D-02); NO owner — removed from OWNED
    }))
    try {
      await Promise.all(newOutfits.map(o => addItem('outfits', o)))
      refetch()
      setAiResult({ count: newOutfits.length, cost: data.usage?.estimated_cost })
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
      setAiResult({ error: err.message })
    }
  } catch (err) {
    setAiResult({ error: err.message })
  }
  setAiGenerating(false)
}
```

**Header button** (Scenarios.jsx line 152–154 — copy and adapt):
```javascript
<button onClick={() => { setAiResult(null); setShowAiModal(true) }}
        className="btn-secondary flex items-center gap-2 border-brand-yellow/50 text-brand-yellow hover:bg-brand-yellow/10">
  <Sparkles className="w-4 h-4" /> Gerar com IA
</button>
```

**AI modal JSX** — copy the Scenarios.jsx AI modal structure (the `{showAiModal && ...}` block, which contains: overlay div, modal div, X close button, archetype selector `<select>`, quantity input, generate button with `aiGenerating` spinner, and `aiResult` display). Replace persona dropdown with archetype selector using the same ARCHETYPES list as the migration.

**Archetype selector** (replace Scenarios.jsx persona dropdown):
```jsx
// ANALOG: aiPersonaId dropdown in Scenarios.jsx modal
// REPLACE WITH archetype select using the fixed enum:
const ARCHETYPES = ["rancheiro","magnata","capitao","medico","vinhateiro","escritor","bombeiro","chef","musico","carpinteiro","arquiteto"]
<select className="select-field w-full" value={aiArchetype} onChange={e => setAiArchetype(e.target.value)}>
  <option value="">Selecione o arquétipo</option>
  {ARCHETYPES.map(a => <option key={a} value={a}>{a}</option>)}
</select>
```

---

## Shared Patterns

### requestKey: null — anti-autocancellation (all mutations)
**Source:** `/home/alex/projects/prompt-factory/src/lib/storage.js` lines 74–90
**Apply to:** Every `pb.collection(x).create/update/delete()` call in scripts AND new page code.
```javascript
// storage.js addItem already wraps this — callers using addItem/updateItem/deleteItem get it for free.
// Direct SDK calls (scripts) must pass explicitly:
await pb.collection(col).update(id, patch, { requestKey: null })
await pb.collection(col).create(payload, { requestKey: null })
```

### Error handling — inline error + refetch on partial failure
**Source:** `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` lines 103–111
**Apply to:** All page-level AI generation functions (Scenarios, Speeches, Outfits).
```javascript
try {
  await Promise.all(items.map(item => addItem(collection, item)))
  refetch()
  setAiResult({ count: items.length, cost: data.usage?.estimated_cost })
} catch (err) {
  setInlineError(mapPbError(err).message)
  refetch()  // reconcile partial successes before showing error
  setAiResult({ error: err.message })
}
```

### Error handling — Express endpoint
**Source:** `/home/alex/projects/prompt-factory/api/server.js` lines 137–140, 234–236
**Apply to:** New `/api/generate-outfits` endpoint and any system-prompt extension that could throw.
```javascript
} catch (error) {
  console.error('Error generating X:', error)
  res.status(500).json({ error: error.message })
}
```

### DRY_RUN gate in one-shot scripts
**Source:** `/home/alex/projects/prompt-factory-db/deploy/migration/migrate.js` lines 27, 204–213
**Apply to:** `cleanup-legacy.js` and any script that writes to prod PB.
```javascript
const DRY_RUN = process.argv.includes('--dry-run')
// Before every write:
if (DRY_RUN) { stats.wouldUpdate++; continue }
await pb.collection(col).update(id, patch, { requestKey: null })
stats.updated++
```

### Loading/error/empty state triad
**Source:** `/home/alex/projects/prompt-factory/src/pages/Outfits.jsx` lines 24–33 (and Scenarios/Speeches)
**Apply to:** Any new page component; Outfits already has it — do not remove.
```javascript
if (loading) return <LoadingState label="Carregando outfits…" />
if (error)   return <ErrorState message={error.message} onRetry={refetch} />
if (outfits.length === 0) return <EmptyState icon={Shirt} heading="…" body="…" />
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `src/lib/competitor-style-guide.json` | config/data | — | No existing JSON data artifact in the app; first static-file input to a backend endpoint |

---

## Metadata

**Analog search scope:**
- `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/` — 2 migration files read
- `/home/alex/projects/prompt-factory-db/deploy/migration/` — migrate.js read (557 lines)
- `/home/alex/projects/prompt-factory/api/server.js` — read in full (256 lines)
- `/home/alex/projects/prompt-factory/src/lib/` — storage.js (92 lines), promptEngine.js (254 lines) read in full
- `/home/alex/projects/prompt-factory/src/pages/` — Scenarios.jsx (230+ lines), Speeches.jsx (250 lines), Outfits.jsx (50 lines, structure only), BulkGenerator.jsx (target section 340–384)

**Files scanned:** 10 source files read directly
**Pattern extraction date:** 2026-05-30
