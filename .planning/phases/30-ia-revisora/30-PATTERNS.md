# Phase 30: IA Revisora — Pattern Map

**Mapped:** 2026-06-13
**Files analyzed:** 5 (1 new page, 1 endpoint block, 1 client utility function, 2 badge extensions, 1 migration)
**Analogs found:** 6 / 6

---

## File Classification

| New / Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---------------------|------|-----------|----------------|---------------|
| `src/pages/AIReviewer.jsx` (NEW) | component/page | request-response (config read + action trigger) | `src/pages/AIProviders.jsx` | exact |
| `api/server.js` — `POST /api/review-pending` block (NEW) | controller + service | request-response + batch | `api/server.js` `/api/generate-speeches` block (lines 372–417) | exact |
| `api/server.js` — `getReviewerConfig()` + `getPbAdminToken()` cache helpers (NEW) | service | request-response | `api/server.js` `refreshPromptCache()` + `getActiveProvider()` (lines 61–103, 664–695) | exact |
| Client `checkForbiddenWords()` utility (NEW, location TBD — likely `src/lib/reviewerUtils.js`) | utility | transform | `api/server.js` `normalizeEmotion()` (lines 201–211) | role-match |
| `src/pages/GeneratedPrompts.jsx` — reviewer badge (MODIFY) | component | request-response | `src/pages/GeneratedPrompts.jsx` `STATUS_COLORS`/`STATUS_LABELS` block (lines 13–25) + card render (lines 222–256) | exact |
| `src/pages/ProductionQueue.jsx` — reviewer badge (MODIFY) | component | request-response | `src/pages/ProductionQueue.jsx` `STATUS_FLOW` (lines 47–51) + card row (lines 742–800) | exact |
| `deploy/pocketbase/pb_migrations/1700000016_reviewer_seed.js` (NEW) | migration | batch | `deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js` (lines 281–315 for additive fields; lines 229–255 for ai_reviewer_config schema) | exact |

---

## Pattern Assignments

### `src/pages/AIReviewer.jsx` (component/page, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/AIProviders.jsx`

**Imports pattern** (lines 1–9):
```jsx
import { useState } from 'react'
import { addItem, updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, X, Cpu, Loader2, RotateCcw, PowerOff } from 'lucide-react'
```

**Data fetch pattern** (lines 23–24):
```jsx
const { data: providers, loading, error, refetch } = useCollection('ai_providers')
const { confirm, modal } = useConfirm()
```
AIReviewer.jsx uses the same hooks but over `'ai_reviewer_config'` (singleton — take index [0]):
```jsx
const { data: configs, loading, error, refetch } = useCollection('ai_reviewer_config')
const { data: providers } = useCollection('ai_providers')   // for provider_id select
const config = configs?.[0] ?? null
```

**Loading/error guard pattern** (lines 32–33):
```jsx
if (loading) return <LoadingState label="Carregando providers…" />
if (error)   return <ErrorState message={error.message} onRetry={refetch} />
```

**Save pattern** (lines 56–85): singleton uses `updateItem` only (no `addItem` — singleton is seeded by migration):
```jsx
async function save() {
  if (saving) return
  setInlineError('')
  const validationError = validate()
  if (validationError) return setInlineError(validationError)
  const payload = { /* fields */ }
  setSaving(true)
  try {
    if (editing) await updateItem('ai_providers', editing.id, payload)
    else         await addItem('ai_providers', payload)
    refetch()
    setShowModal(false)
  } catch (err) {
    setInlineError(mapPbError(err).message)
  } finally {
    setSaving(false)
  }
}
```

**Checkbox toggle pattern** (lines 295–304):
```jsx
<input
  type="checkbox"
  id="is_active"
  checked={form.is_active}
  onChange={e => setForm({ ...form, is_active: e.target.checked })}
  className="w-4 h-4 accent-brand-primary"
/>
<label htmlFor="is_active" className="label mb-0 cursor-pointer">Ativo</label>
```
Apply same pattern for `enabled` toggle in AIReviewer.

**Select field pattern** (lines 285–293) — for `provider_id`:
```jsx
<select
  className="select-field"
  value={form.generation_type}
  onChange={e => setForm({ ...form, generation_type: e.target.value })}
>
  {GENERATION_TYPE_OPTIONS.map(opt => (
    <option key={opt} value={opt}>{opt}</option>
  ))}
</select>
```

**Admin gating:** AIProviders collection has `createRule/updateRule = "@request.auth.role = \"admin\""`. The page itself has no client-side role guard — PocketBase returns 403 on unauthorized writes. AIReviewer follows the same pattern (no explicit role check in JSX; error surfaces via `mapPbError`).

**"Revisar pendentes" button — action pattern** (lines 101–115, `handleDeactivate` as template):
```jsx
async function handleDeactivate(id) {
  if (actionId) return
  const ok = await confirm({ message: 'Desativar este provider?' })
  if (!ok) return
  setActionId(id)
  try {
    await updateItem('ai_providers', id, { is_active: false })
    refetch()
  } catch (err) {
    setInlineError(mapPbError(err).message)
    refetch()
  } finally {
    setActionId(null)
  }
}
```
The review button follows same shape but calls `fetch('/api/review-pending', { method: 'POST', headers: { Authorization: 'Bearer ' + pb.authStore.token } })` instead of `updateItem`.

---

### `api/server.js` — `POST /api/review-pending` endpoint (controller+service, batch)

**Analog:** `/home/alex/projects/prompt-factory/api/server.js` — `/api/generate-speeches` route (lines 372–417)

**Endpoint structure pattern** (lines 372–417):
```javascript
app.post('/api/generate-speeches', requireAuth, async (req, res) => {
  try {
    const { quantity = 10, category, intensity, existingSpeeches = [], pegaMode = false } = req.body
    // ... input validation ...
    // ... processing ...
    res.json({
      speeches: allSpeeches,
      usage: {
        prompt_tokens: totalPromptTokens,
        completion_tokens: totalCompletionTokens,
        estimated_cost: ((totalPromptTokens * 0.15 + totalCompletionTokens * 0.6) / 1000000).toFixed(6)
      }
    })
  } catch (error) {
    console.error('Error generating speeches:', error)
    if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
    if (error.status === 401 || error.status === 403) {
      console.error('[provider auth failed: speeches]')
      return res.status(502).json({ error: 'provider authentication failed' })
    }
    res.status(500).json({ error: error.message })
  }
})
```
`POST /api/review-pending` mirrors this: `requireAuth` guard, try/catch, `res.json({ reviewed, approved, rejected, estimated_cost })`, same error status codes.

**LLM call + structured output pattern** (lines 299–363):
```javascript
// responseFormat switches between json_schema and json_object based on provider capability
const responseFormat = provider.supportsStructuredOutput
  ? {
      type: 'json_schema',
      json_schema: {
        name: 'speeches_batch',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            speeches: { type: 'array', items: { /* ... */ } }
          },
          required: ['speeches'],
          additionalProperties: false,
        },
      },
    }
  : { type: 'json_object' }

if (!provider.supportsStructuredOutput) {
  console.log('[provider] json_schema not supported — using json_object fallback for speeches')
}

const completion = await client.chat.completions.create({
  model: provider.model,
  messages: [
    { role: 'system', content: getSystemPrompt('speeches', SPEECHES_FACTORY) + guideSection },
    { role: 'user', content: userPrompt }
  ],
  temperature: 0.95,       // reviewer uses temperature: 0 (D-10)
  max_tokens: 4000,
  response_format: responseFormat,
})

const choice = completion.choices[0]
if (choice.message.refusal || choice.finish_reason !== 'stop') {
  throw new Error(`batch refused/truncated: ...`)
}
const result = JSON.parse(choice.message.content)
```
For reviewer: `temperature: 0`, `max_tokens: 200`, schema is `{ score: integer, reason: string }`.

**json_object fallback + post-parse validation pattern** (lines 355–363):
```javascript
const speeches = provider.supportsStructuredOutput
  ? rawSpeeches.filter((item) => {
      const normalized = normalizeEmotion(item.emotion_category)
      if (normalized === null) return false
      item.emotion_category = normalized
      return true
    })
  : validateAndFilterSpeeches(rawSpeeches)
```
For reviewer: `const score = typeof raw.score === 'number' ? Math.min(10, Math.max(0, Math.round(raw.score))) : null`

**Provider routing pattern** (lines 61–103) — already accepts `'review'`:
```javascript
const provider = await getActiveProvider('review')   // already in VALID_GENERATION_TYPES (line 47)
const client = getProviderClient(provider)
```

---

### `api/server.js` — cache helpers: `getReviewerConfig()` + `getPbAdminToken()` (service, request-response)

**Analog A — config cache:** `/home/alex/projects/prompt-factory/api/server.js` `refreshPromptCache()` + `getSystemPrompt()` (lines 657–695)

**Cache pattern** (lines 660–695):
```javascript
const PROMPT_CACHE_TTL_MS = 60_000
let promptCacheData = null
let promptCacheTs = 0

async function refreshPromptCache() {
  try {
    const url = `${PB_URL}/api/collections/ai_prompts/records?perPage=50`
    const r = await fetch(url, {
      headers: { 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) return
    const data = await r.json()
    const map = new Map()
    for (const rec of (data.items ?? [])) {
      const text = (rec.content ?? '').trim()
      if (text) map.set(rec.key, text)
    }
    promptCacheData = map
    promptCacheTs = Date.now()
  } catch {
    // falha silenciosa — próxima chamada tentará de novo
  }
}

function getSystemPrompt(key, factory) {
  const now = Date.now()
  if (now - promptCacheTs > PROMPT_CACHE_TTL_MS) {
    refreshPromptCache()  // fire-and-forget
  }
  return promptCacheData?.get(key) ?? factory
}
```
`getReviewerConfig()` follows the same cache shape (module-scope `let _reviewerConfig / _reviewerConfigTs`, TTL 60s, `fetch` with `User-Agent` header, return `null` on miss).

**Analog B — provider cache:** `/home/alex/projects/prompt-factory/api/server.js` `getActiveProvider()` (lines 44–103)

**Admin token cache shape** (same Map+TTL idiom, lines 44–46):
```javascript
const PROVIDER_CACHE_TTL = 60_000
const _providerCache = new Map()
```
`getPbAdminToken()` uses the same pattern: module-scope `let _pbAdminToken / _pbAdminTokenTs`, `30 * 60 * 1000` TTL, fetch POST `/api/collections/users/auth-with-password` with `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD`.

**fetch User-Agent pattern** (lines 74–76, 113–115 — appears in both `getActiveProvider` and `requireAuth`):
```javascript
const r = await fetch(url, {
  headers: { 'User-Agent': 'prompt-factory-api/1.0' },
})
// OR with auth:
const r = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
  method: 'POST',
  headers: { 'Authorization': token, 'User-Agent': 'prompt-factory-api/1.0' },
})
```
All Express→PB fetches MUST include `'User-Agent': 'prompt-factory-api/1.0'` (Cloudflare WAF 403s default Node UA — memory: prod_pb_api_cloudflare_ua).

---

### `src/lib/reviewerUtils.js` — `checkForbiddenWords()` utility (utility, transform)

**Analog:** `/home/alex/projects/prompt-factory/api/server.js` `normalizeEmotion()` (lines 201–211)

**NFD + diacritic strip pattern** (lines 207–209):
```javascript
// WR-02: usa a propriedade Unicode \p{Diacritic} em vez de um range literal de combining
// marks no source — robusto a corrupção de encoding do arquivo por editores/ferramentas.
const stripped = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const match = CANONICAL_EMOTIONS.find(c => stripped(c) === stripped(v))
```
`checkForbiddenWords` extends this exact pattern to word-boundary regex:
```javascript
function stripDiacritics(str) {
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}
// Then for each word: new RegExp(`\\b${escaped}\\b`, 'i').test(stripDiacritics(text.toLowerCase()))
```
The `/gu` flags and `\p{Diacritic}` property are the load-bearing elements — copy verbatim.

**Regex escape pattern** — not in codebase yet; add standard escape before `\b` construction:
```javascript
const escaped = normalizedWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
```

---

### `src/pages/GeneratedPrompts.jsx` — reviewer badge extension (component, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx`

**STATUS_COLORS/STATUS_LABELS pattern** (lines 13–25):
```javascript
const STATUS_COLORS = {
  generated: 'bg-brand-primary/10 text-brand-primary',
  video_ready: 'bg-brand-yellow/10 text-brand-yellow',
  posted: 'bg-brand-green/10 text-brand-green',
  rejected: 'bg-brand-red/10 text-brand-red'
}

const STATUS_LABELS = {
  generated: 'Gerado',
  video_ready: 'Vídeo Pronto',
  posted: 'Postado',
  rejected: 'Rejeitado'
}
```
Add a derived `getReviewerBadge(prompt)` function beside these constants (does NOT extend the STATUS_* maps — reviewer state is derived from `reviewer_score`/`reviewer_pass`, not from the `status` field):
```javascript
function getReviewerBadge(prompt) {
  if (prompt.reviewer_score === null || prompt.reviewer_score === undefined) {
    // Not yet reviewed — subtle pending indicator
    // Special case: forbidden-word rejection has reviewer_pass=false but reviewer_score=null
    if (prompt.reviewer_pass === false && prompt.reviewer_reason) {
      return { label: 'Proibida', color: 'bg-brand-red/10 text-brand-red', reason: prompt.reviewer_reason }
    }
    return null  // truly pending — caller renders subtle indicator separately
  }
  if (!prompt.reviewer_pass) {
    return { label: `Rejeitado (${prompt.reviewer_score}/10)`, color: 'bg-brand-red/10 text-brand-red', reason: prompt.reviewer_reason }
  }
  return { label: `Aprovado (${prompt.reviewer_score}/10)`, color: 'bg-brand-green/10 text-brand-green', reason: null }
}
```

**Badge render site** (lines 225–227 — where status badge is already rendered in the card):
```jsx
<span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[prompt.status] ?? 'bg-dark-500 text-gray-300'}`}>
  {STATUS_LABELS[prompt.status] ?? prompt.status}
</span>
```
Insert the reviewer badge immediately after this span in the same `flex items-center gap-3` row.

---

### `src/pages/ProductionQueue.jsx` — reviewer badge extension (component, request-response)

**Analog:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx`

**STATUS_FLOW pattern** (lines 47–51):
```javascript
const STATUS_FLOW = [
  { key: 'generated',   label: 'Gerado',      icon: Clipboard, color: 'text-gray-400',        bg: 'bg-gray-500/10' },
  { key: 'video_ready', label: 'Vídeo Pronto', icon: Video,     color: 'text-brand-yellow',    bg: 'bg-brand-yellow/10' },
  { key: 'posted',      label: 'Postado',      icon: Send,      color: 'text-brand-green',     bg: 'bg-brand-green/10' },
]
```
Do NOT extend STATUS_FLOW for reviewer state — reviewer badge is orthogonal to the production status. Add inline badge logic beside the STATUS_FLOW usage site.

**Card row render site** (lines 750–762) — where to insert reviewer badge:
```jsx
<div key={p.id} className={`flex items-center gap-3 p-3 rounded-lg transition ...`}>
  {/* Status */}
  <button onClick={() => advanceStatus(p.id)} ...>
    <StatusIcon className="w-3.5 h-3.5" />
    {statusInfo.label}
  </button>
  {/* INSERT reviewer badge here — compact, after status button */}
  {/* Info */}
  <div className="flex-1 min-w-0">...</div>
```
Queue layout is tighter than GeneratedPrompts — use an icon-only badge with tooltip (e.g., red `X` circle for rejected, gray clock for pending). Detailed `reason` goes in the modal (`viewPrompt` — already exists at line 800+).

---

### `deploy/pocketbase/pb_migrations/1700000016_reviewer_seed.js` (migration, batch)

**Analog:** `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js`

**File header pattern** (lines 1–43):
```javascript
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000016_reviewer_seed.js
/*
 * 1700000016_reviewer_seed.js — ai_reviewer_config seed + score_threshold field
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-13
 * PB target: 0.38.x (JSVM migrate API)
 *
 * UP:
 *   1. Adiciona score_threshold (NumberField, required:false) à ai_reviewer_config
 *   2. Semeia o singleton ai_reviewer_config (upsert)
 *
 * DOWN:
 *   Remove score_threshold; delete singleton record (idempotente)
 */
const MID = "1700000016_reviewer_seed";
```

**Additive field pattern** (lines 289–315 of 1700000015 — the `generated_prompts` block):
```javascript
const gp = app.findCollectionByNameOrId("generated_prompts")
let gpModified = false

if (!gp.fields.getByName("reviewer_pass")) {
  gp.fields.add(new BoolField({ name: "reviewer_pass", required: false }))
  gpModified = true
}
if (!gp.fields.getByName("reviewer_score")) {
  gp.fields.add(new NumberField({ name: "reviewer_score", required: false, min: 0, max: 10 }))
  gpModified = true
}
if (gpModified) { app.save(gp) }
```
For `score_threshold` on `ai_reviewer_config`, mirror this exactly (same idempotency guard).

**Singleton upsert pattern** (lines 229–255 — `ai_reviewer_config` block in 1700000015):
```javascript
try {
  app.findCollectionByNameOrId("ai_reviewer_config")
  console.log(`[migration ${MID}] ai_reviewer_config — already exists, skipping`)
} catch (_) {
  const providersId = app.findCollectionByNameOrId("ai_providers").id
  const aiReviewerConfig = new Collection({ ... })
  app.save(aiReviewerConfig)
}
```
For the seed, use `app.findFirstRecordByFilter("ai_reviewer_config", "id != ''", {})` inside a try/catch to upsert.

**`migrate()` signature pattern** (lines 24–64 of 1700000001):
```javascript
migrate((app) => {
  // up: ...
  console.log(`[migration ${MID}] applied`)
}, (app) => {
  // down: ...
  console.log(`[migration ${MID}] reverting`)
})
```

**Field object constructors used in the project** (lines 292–314 of 1700000015):
```javascript
new BoolField({ name: "reviewer_pass", required: false })
new NumberField({ name: "reviewer_score", required: false, min: 0, max: 10 })
new TextField({ name: "reviewer_reason", required: false, max: 2000 })
```
`score_threshold` uses `new NumberField({ name: "score_threshold", required: false, min: 0, max: 10 })`.

**API rules on ai_reviewer_config** (lines 237–241 of 1700000015):
```javascript
listRule: "",
viewRule: "",
createRule: "@request.auth.role = \"admin\"",
updateRule: "@request.auth.role = \"admin\"",
deleteRule: "@request.auth.role = \"admin\"",
```
Same rules apply — `ai_reviewer_config` is public-read, admin-write.

---

## Shared Patterns

### requireAuth middleware
**Source:** `/home/alex/projects/prompt-factory/api/server.js` lines 108–122
**Apply to:** `POST /api/review-pending` (same as all other `/api/generate-*` endpoints)
```javascript
async function requireAuth(req, res, next) {
  const auth = req.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) return res.status(401).json({ error: 'unauthorized' })
  try {
    const r = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { 'Authorization': token, 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) return res.status(401).json({ error: 'unauthorized' })
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized' })
  }
}
```

### Provider client instantiation
**Source:** `/home/alex/projects/prompt-factory/api/server.js` lines 124–128
**Apply to:** `reviewItem()` function inside the review endpoint
```javascript
function getProviderClient(provider) {
  if (provider.baseURL === 'https://api.openai.com/v1') return openai
  return new OpenAI({ baseURL: provider.baseURL, apiKey: provider.apiKey })
}
```

### Error response shape
**Source:** `/home/alex/projects/prompt-factory/api/server.js` lines 408–416
**Apply to:** `POST /api/review-pending` catch block
```javascript
if (error.status === 429) return res.status(429).json({ error: 'provider rate limit — tente novamente em instantes' })
if (error.status === 401 || error.status === 403) {
  console.error('[provider auth failed: ...]')
  return res.status(502).json({ error: 'provider authentication failed' })
}
res.status(500).json({ error: error.message })
```

### useCollection + loading/error guard
**Source:** `/home/alex/projects/prompt-factory/src/pages/AIProviders.jsx` lines 23–33
**Apply to:** `AIReviewer.jsx`
```jsx
const { data, loading, error, refetch } = useCollection('ai_reviewer_config')
if (loading) return <LoadingState label="Carregando configuração…" />
if (error)   return <ErrorState message={error.message} onRetry={refetch} />
```

### mapPbError + inlineError display
**Source:** `/home/alex/projects/prompt-factory/src/pages/AIProviders.jsx` lines 80–84, 157–159
**Apply to:** `AIReviewer.jsx` save handler and "Revisar pendentes" handler
```jsx
} catch (err) {
  setInlineError(mapPbError(err).message)
}
// ...
{inlineError && <p className="text-sm text-brand-red mb-3">{inlineError}</p>}
```

### Badge color tokens
**Source:** `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` lines 13–25
**Apply to:** reviewer badge in both GeneratedPrompts and ProductionQueue — reuse token strings, not the STATUS_COLORS map keys:
- Rejected: `'bg-brand-red/10 text-brand-red'`
- Approved: `'bg-brand-green/10 text-brand-green'`
- Pending: implicit — use `text-gray-500` or a `w-3 h-3` icon (no colored badge)

---

## No Analog Found

No files in this phase lack analogs. All patterns exist in the codebase.

| File | Role | Note |
|------|------|------|
| Express→PB write-back (PATCH via fetch) | service | No existing analog in this project (first write from Express). Pattern is documented in RESEARCH.md §Pattern 1 (ASSUMED — based on PB 0.38.x docs). Planner must include task to verify/adjust `generated_prompts` update rule to allow `@request.auth.role = 'admin' \|\| @request.auth.id = owner`. |

---

## Critical Implementation Notes for Planner

1. **`reviewer_score = null` as "not-reviewed" filter** (not `reviewer_pass = null`). BoolField zero value in Go/SQLite is `false`, so `reviewer_pass=null` never exists. This is documented in migration 1700000015 lines 285–287.

2. **Migration file location:** `deploy/pocketbase/pb_migrations/1700000016_reviewer_seed.js` (same directory as 1700000015). Deploy via `docker cp` + `docker restart` (no Coolify change needed — the volume mount for `/app/pb_migrations` is already configured from Phase 26).

3. **New env vars needed:** `PB_REVIEWER_EMAIL` + `PB_REVIEWER_PASSWORD` in Express container on Coolify before first deploy. Without these, the PATCH write-back in `POST /api/review-pending` will fail (no fallback).

4. **`>=` not `>` for threshold comparison** (D-04): `reviewer_pass = (reviewer_score >= score_threshold)`. A score of 7 with threshold 7 must pass.

5. **Assumption A6 (open question):** the current `generated_prompts` update rule may be strictly `@request.auth.id = owner`, blocking the Express admin token from writing. The planner must include a verification + conditional task to extend the rule to `@request.auth.role = 'admin' || @request.auth.id = owner`.

---

## Metadata

**Analog search scope:** `/home/alex/projects/prompt-factory/api/`, `/home/alex/projects/prompt-factory/src/pages/`, `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/`
**Files scanned:** 7 source files + 2 migration files
**Pattern extraction date:** 2026-06-13
