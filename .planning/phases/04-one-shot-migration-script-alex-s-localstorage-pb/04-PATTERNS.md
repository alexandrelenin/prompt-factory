# Phase 4: One-Shot Migration Script — Pattern Map

**Mapped:** 2026-05-28
**Files analyzed:** 3 new files + 1 modified file
**Analogs found:** 4 / 4

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `deploy/migration/migrate.js` | utility/script | batch, CRUD | `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` (structure) + `src/lib/storage.js` (SDK calls) | role-match (no prior Node migration script exists; schema migration is closest structural analog) |
| `deploy/migration/snapshot-alex.json` | config/data | file-I/O | none | no analog (input artifact created by Alex; shape documented in RESEARCH.md §Snapshot Capture) |
| `deploy/migration/migration-log-<timestamp>.json` | output/log | file-I/O | none | no analog (output artifact; shape documented in RESEARCH.md §Audit Log Shape) |
| `prompt-factory/src/lib/storage.js` (modify: remove 3 helpers) | utility | request-response | itself (current file) | exact (surgical delete of `generateId`, `isSeeded`, `markSeeded`) |

---

## Pattern Assignments

### `deploy/migration/migrate.js` (utility/script, batch CRUD)

This is the only genuinely new file requiring pattern extraction. There is no prior Node migration script in the repo, so patterns are drawn from two analogs:

- **Structure / iterate-and-save pattern:** `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js`
- **SDK call semantics (auth, create, getFirstListItem, owner):** `prompt-factory/src/lib/storage.js` + `prompt-factory/src/lib/pb.js`

---

#### Analog A: `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js`

**Why this analog:** Only existing script in the repo that calls the PocketBase SDK sequentially to write data, uses `app.save()` in strict dependency order, and manages a consistent naming/field convention for all 7 collections. The script must follow the exact field names defined here.

**Import order + dependency pattern** (lines 45–330): The migration file saves in parent-before-child order and captures each collection id for later use as a `collectionId`. The migration script mirrors this: personas → pages → scenarios → outfits → technical_specs → speeches → generated_prompts (D-06).

**Field allowlist per collection** — extracted directly from the schema (the migration script must use ONLY these field names when constructing payloads):

`personas` (lines 83–108):
```
persona_name, persona_code, age, nationality, appearance, hair, beard, eyes,
body, skin_texture, emotional_energy, voice_style, personality_rules,
negative_rules, status, owner, legacy_id
```

`pages` (lines 123–147):
```
page_name, niche, target_audience, language, persona_id, daily_video_goal,
status, owner, legacy_id
```

`scenarios` (lines 161–182) — NO `owner` field (D-08 / SCHEMA-04):
```
scenario_code, scenario_name, scenario_description, persona_id,
environment_type, time_of_day, visual_mood, status, legacy_id
```

`outfits` (lines 192–219):
```
outfit_code, outfit_description, persona_id, color_palette, style,
status, owner, legacy_id
```

`technical_specs` (lines 229–248):
```
name, technical_text, status, owner, legacy_id
```

`speeches` (lines 257–282):
```
speech_code, speech_text, language, emotion_category, intensity_level,
engagement_goal, target_audience, status, owner, legacy_id
```

`generated_prompts` (lines 295–327) — `status` is a SELECT enum, not free text:
```
page_id, persona_id, scenario_id, speech_id, outfit_id, technical_id,
final_prompt, production_date, post_slot, status, used_at, notes, owner, legacy_id
```
`status` values locked to: `['generated', 'video_ready', 'posted']` (line 309).

**UNIQUE partial index pattern** (lines 110, 149, 180, etc.):
```js
"CREATE UNIQUE INDEX `idx_personas_legacy_id` ON `personas` (`legacy_id`) WHERE `legacy_id` != ''"
```
This index is the DB-level idempotency backstop — the script's `getFirstListItem` check is the primary guard; this index prevents duplicates even if two runs race.

---

#### Analog B: `prompt-factory/src/lib/pb.js` (lines 1–24)

**Why this analog:** The canonical singleton PocketBase instantiation in this project. The migration script must target the same `PB_URL` and use the same SDK. The `afterSend` browser redirect hook does NOT apply to a Node script — omit it.

**SDK instantiation pattern** (lines 1–6):
```js
import PocketBase from 'pocketbase'

const PB_URL = import.meta.env.VITE_PB_URL || 'https://pb.institutosintonia.com.br'
const pb = new PocketBase(PB_URL)
```

**Migration script adaptation** — replace `import.meta.env.VITE_PB_URL` with `process.env.PB_URL`:
```js
import PocketBase from 'pocketbase'

const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'
const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)  // Critical — prevents cancellation in sequential import loops
```
`pb.autoCancellation(false)` must be called immediately after construction and before any collection call. The `afterSend` 401-redirect hook from pb.js is browser-only — do not copy it.

---

#### Analog C: `prompt-factory/src/lib/storage.js` (lines 1–107)

**Why this analog:** Defines the OWNED set (lines 44–51) and the owner-injection pattern (lines 53–59). The migration script must replicate OWNED membership and the owner-injection logic identically.

**OWNED set** (lines 44–51):
```js
const OWNED = new Set([
  'pages',
  'personas',
  'outfits',
  'technical_specs',
  'speeches',
  'generated_prompts',
])
// NOT in OWNED: 'scenarios' (shared catalog, no owner field — D-08)
// NOT in OWNED: 'users' (is the owner)
```

**Owner injection pattern** (lines 53–59) — adapted for migration script:
```js
// storage.js reads owner lazily from pb.authStore.record?.id per call.
// Migration script captures alexId ONCE after auth (static for the run):
const alexId = pb.authStore.record.id  // captured after authWithPassword()
// Then injects explicitly:
payload.owner = alexId  // for all OWNED collections
// scenarios payloads: omit owner entirely
```

**SDK create pattern** (line 72 — `addItem`):
```js
return pb.collection(name).create(injectOwner(name, payload))
```
Migration script equivalent (with `requestKey: null` to prevent cancellation):
```js
const created = await pb.collection(collection).create(payload, { requestKey: null })
```

**Auth pattern** — storage.js uses `pb.authStore.record?.id` (lazy, per-call). The migration script captures it once after login:
```js
await pb.collection('users').authWithPassword(
  process.env.PB_EMAIL,
  process.env.PB_PASSWORD
)
const alexId = pb.authStore.record.id  // stable for the entire run
```

**Error handling pattern** (pbError.js lines 16–25) — the app maps SDK errors to user strings. The migration script uses the raw `err.status` directly (it's a developer-facing terminal script, not a UI):
```js
try {
  existing = await pb.collection(collection)
    .getFirstListItem(`legacy_id = "${escapeFilter(legacyId)}"`, { requestKey: null })
} catch (err) {
  if (err?.status !== 404) throw err  // propagate unexpected errors
  existing = null                      // 404 = not found = safe to create
}
```

---

### `prompt-factory/src/lib/storage.js` — D-09 cleanup (modify: delete 3 helpers)

**Analog:** itself (current file at `/home/alex/projects/prompt-factory/src/lib/storage.js`)

**Exact lines to remove** (lines 88–107):

```js
// ─── Legacy helpers — KEPT this phase, REMOVED in Phase 4 ─────────────────────
// These remain because removing them is conditional on Phase 4 grep proving
// zero live callers. Phase 3 only ships the wrapper.

export function generateId() {
  // TODO(phase-4): remove after migration script lands. PB assigns 15-char IDs
  // server-side; client-generated IDs become incorrect once writes go through PB.
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}

export function isSeeded() {
  // TODO(phase-4): remove after migration script lands. localStorage-only flag.
  return localStorage.getItem('pf_seeded') === 'true'
}

export function markSeeded() {
  // TODO(phase-4): remove after migration script lands. localStorage-only flag.
  localStorage.setItem('pf_seeded', 'true')
}
```

Also update the JSDoc header comment (lines 18–19) to remove the line:
```
 *   generateId(), isSeeded(), markSeeded()
```

Zero callers confirmed by RESEARCH.md §Legacy Helper Cleanup — grep of `src/` shows these functions are only defined in storage.js, never imported elsewhere. `seedData.js` and `expandData.js` are already absent from the repo (verified by RESEARCH.md §D-09 Cleanup).

---

## Shared Patterns

### Auto-cancellation disable
**Source:** RESEARCH.md §Auto-Cancellation: The Critical Landmine
**Apply to:** `migrate.js` (top of file, immediately after `new PocketBase()`)
```js
pb.autoCancellation(false)
```
Without this, all `getFirstListItem` calls on the same collection within a loop cancel each other. The app (storage.js) does not need this because React components don't make 160 calls to the same collection in a tight loop.

### `requestKey: null` on all SDK calls
**Source:** RESEARCH.md §Idempotency Lookup
**Apply to:** Every `getFirstListItem`, `create`, `delete`, and `getFullList` call in `migrate.js`
```js
{ requestKey: null }
```
Belt-and-suspenders alongside `autoCancellation(false)`.

### Date normalization
**Source:** `prompt-factory/src/lib/dates.js` (lines 1–8) — confirms PB returns `"YYYY-MM-DD 00:00:00.000Z"` format
**Apply to:** `production_date` and `used_at` fields in every `generated_prompts` payload
```js
function toPbDate(v) {
  if (!v) return null
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(v)) return v       // already PB format
  if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return v.replace('T', ' ')       // ISO-8601 with T
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v + ' 00:00:00.000Z'      // date-only
  const d = new Date(v)
  if (!isNaN(d)) return d.toISOString().replace('T', ' ')
  return null
}
```

### Status remapping
**Source:** `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` line 309 (enum) + RESEARCH.md §Status Remapping
**Apply to:** `status` field in every `generated_prompts` payload
```js
const STATUS_MAP = {
  generated:   'generated',
  video_ready: 'video_ready',
  posted:      'posted',
  used:        'video_ready',   // legacy localStorage value → nearest enum member
}
function remapStatus(s) {
  return STATUS_MAP[s] ?? 'generated'
}
```

### idMap population (both create and skip paths)
**Source:** RESEARCH.md §Pitfall 4 + §Re-run Behavior
**Apply to:** Every collection import loop in `migrate.js`
```js
// BOTH branches must set idMap — skip branch populates it for relation resolution
if (existing) {
  idMap[collection][legacyId] = existing.id   // critical on re-runs
  stats.skipped++
} else {
  const created = await pb.collection(collection).create(payload, { requestKey: null })
  idMap[collection][legacyId] = created.id
  stats.imported++
}
```

### Field allowlist (strip unknown fields)
**Source:** `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` (field definitions per collection)
**Apply to:** Payload construction for every collection in `migrate.js`

The snapshot may contain legacy fields not in the PB schema (e.g. old `created_at` text fields). Pass only the field names enumerated in the schema migration. Use per-collection allowlists rather than spreading the entire snapshot record.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `deploy/migration/snapshot-alex.json` | input data | file-I/O | Created by Alex via DevTools snippet; shape defined in RESEARCH.md §Snapshot Capture. No prior snapshot file exists. |
| `deploy/migration/migration-log-<timestamp>.json` | output log | file-I/O | New artifact type; shape defined in RESEARCH.md §Audit Log Shape. No prior log files exist. |

---

## Metadata

**Analog search scope:** `/home/alex/projects/prompt-factory-db/deploy/`, `/home/alex/projects/prompt-factory/src/lib/`
**Files scanned:** 6 (pb.js, storage.js, pb_migrations/1700000000_initial_schema.js, dates.js, pbError.js, exportUtils.js)
**Pattern extraction date:** 2026-05-28
