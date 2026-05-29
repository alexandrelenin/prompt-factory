# Phase 4: One-Shot Migration Script — Research

**Researched:** 2026-05-28
**Domain:** Node.js ESM script + PocketBase JS SDK v0.27.0 — batch import with idempotency
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Snapshot captured via DevTools console snippet → `deploy/migration/snapshot-alex.json`, committed. Gate for the rest of the phase.
- **D-02:** 160 scenarios imported from the snapshot, NOT from seedData.js. No owner on scenarios.
- **D-03:** Orphan prompts (unresolved parent ref) → skip the whole prompt + record which ref caused the skip. No abort, no null-the-ref.
- **D-04:** Audit log = local JSON file `deploy/migration/migration-log-<timestamp>.json`. No `migration_log` PB collection. Per-collection `source_count`, `imported_count`, `skipped_count`, skipped-prompt `legacy_id`s, `completed_at`.
- **D-05:** Run Node script from Alex's machine against prod PB (`pb.institutosintonia.com.br`), authenticated as the `alex` admin user (email/password). `--dry-run` first, Alex reviews counts, then real run.
- **D-06:** Import order: `personas` → `pages` → `scenarios` → `outfits` → `technical_specs` → `speeches` → `generated_prompts` last. Build `legacy_id → new PB id` map as parents are created; re-fetch by `legacy_id` on re-runs.
- **D-07:** `legacy_id` = original localStorage record `id`. Idempotency = `getFirstListItem(filter)` before create; if found, skip and count.
- **D-08:** Normalize `production_date`, `created_at`, `used_at` to PB-acceptable format on write.
- **D-09:** After script lands, remove `generateId` / `isSeeded` / `markSeeded` from storage.js and retire seedData.js / expandData.js if no importers remain.
- **D-10:** Delete Phase-3 canary seeds (1 persona, 1 page, 1 scenario, 3 prompts) as part of the real run.

### Claude's Discretion
None listed beyond the D-05..D-10 items above.

### Deferred Ideas (OUT OF SCOPE)
- Reusable/generic import framework
- `migration_log` PocketBase collection
- Per-user forks of scenarios
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MIGR-01 | Snapshot of Alex's localStorage (JSON dump via DevTools) captured before any cache-clear | §Snapshot Capture documents the exact console snippet and key naming |
| MIGR-02 | Server-side Node script reads snapshot + POSTs to PB using `legacy_id` as idempotency key | §SDK in Node, §Idempotency Lookup document the mechanics |
| MIGR-03 | Dry-run mode: reports what would be created/skipped without writing | §Dry-Run Design documents the pattern |
| MIGR-04 | Migration log persisted per run; re-execution is safe (idempotent) | §Audit Log Shape documents the file format |
| MIGR-05 | Alex's data present in prod with `owner = alex` and `legacy_id` populated after execution | §Relation Remapping, §Owner Injection, §Status Remapping document the write mechanics |
</phase_requirements>

---

## Summary

Phase 4 is a single standalone Node ESM script. All the hard engineering choices are already locked (D-01..D-10). What remains is getting the SDK mechanics exactly right so the script does not surprise at runtime.

The four technical landmines to avoid: (1) the SDK's auto-cancellation of duplicate requests during a sequential import loop — disable it globally or use `requestKey: null` on each write; (2) the PB `date` field expects `"YYYY-MM-DD HH:MM:SS.mmmZ"` format but localStorage will have mixed formats (`"YYYY-MM-DD"` plain dates, ISO-8601, or `null`) — normalize to `"YYYY-MM-DD 00:00:00.000Z"`; (3) the `status` field on `generated_prompts` had a legacy value `"used"` in localStorage that is not in the PB schema enum (`generated`, `video_ready`, `posted`) — must remap before writing; (4) the `scenarios.persona_id` in localStorage holds a localStorage record id (e.g. `"persona-1"`) that must be resolved through the relation map, not written as-is.

The SDK works identically in Node ESM (`import PocketBase from 'pocketbase'`). `LocalAuthStore` silently falls back to in-memory storage when `window` is absent, so no auth store configuration is needed — authenticate once with `pb.collection('users').authWithPassword(email, pass)` and the token lives for the run.

**Primary recommendation:** Write the script as a single `deploy/migration/migrate.js` ESM file with `--dry-run` flag, sequential `await` imports per collection, `requestKey: null` on all write calls, and a status-remap table applied before every `generated_prompts` write.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Auth (email/password) | Node script → PB API | — | Script authenticates as alex user; token stored in-memory for the run |
| Idempotency lookup | Node script (getFirstListItem) | PB UNIQUE index (DB backstop) | Script checks first; DB index prevents duplicates even if check races |
| Relation resolution | Node script (in-memory map) | — | Build legacy_id→PB id map as parents are created; re-fetch on re-runs |
| Owner injection | Node script (explicit in payload) | — | Script sets `owner = alexUserId` directly; no authStore.record.id shortcut needed |
| Status normalization | Node script (remap table) | — | Schema enum does not include old "used" value |
| Date normalization | Node script (format helper) | — | PB expects "YYYY-MM-DD 00:00:00.000Z"; localStorage has mixed formats |
| Canary seed deletion | Node script (delete by id) | — | Fetch canary records (no legacy_id), delete before or after import |
| Audit log | Node script (write local JSON) | — | No PB collection; file written to deploy/migration/ |

---

## Standard Stack

### Core

No new dependencies. The script reuses `pocketbase` already in the sibling repo.

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `pocketbase` (npm) | ^0.27.0 | PB JS SDK — auth, CRUD, filter queries | Already a declared dependency in prompt-factory; same SDK used by the app |
| Node.js built-ins (`fs`, `path`, `process`) | Node 18+ | Read snapshot JSON, write log, parse `--dry-run` argv | Zero additional deps |

**No new npm installs.** The script lives in `deploy/migration/` and is run with `node` directly. It can import `pocketbase` by path from the sibling repo's `node_modules` or the script directory can have its own `package.json` with `"pocketbase": "^0.27.0"` pointing to the same version. The simplest approach: run the script from inside `/home/alex/projects/prompt-factory/` where `node_modules/pocketbase` already exists, or add a sibling `package.json {"type":"module","dependencies":{"pocketbase":"^0.27.0"}}` in `deploy/migration/` and `npm install` there.

### Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| pocketbase | npm | 3+ yrs (2022-07-05) | Very high (official SDK) | github.com/pocketbase/js-sdk | [OK] — verified via npm view + official GitHub | Approved |

**Packages removed due to [SLOP]:** none
**Packages flagged [SUS]:** none

*Note: slopcheck ran on PyPI (wrong ecosystem) and returned [OK] for a different `pocketbase` Python package. The npm package was verified directly via `npm view pocketbase` (version 0.27.0, published 2022, repository `git://github.com/pocketbase/js-sdk.git`) — canonical official SDK from the PocketBase project. [VERIFIED: npm registry + github.com/pocketbase/js-sdk]*

---

## SDK Mechanics in Node.js

### PocketBase in Node ESM

[VERIFIED: github.com/pocketbase/js-sdk README]

```js
// deploy/migration/migrate.js
import PocketBase from 'pocketbase'

const pb = new PocketBase('https://pb.institutosintonia.com.br')
```

- `import PocketBase from 'pocketbase'` works in Node ESM (no polyfill needed for Node 18+; fetch is built in).
- `LocalAuthStore` detects the absence of `window.localStorage` at runtime and silently falls back to an in-memory store. No explicit `BaseAuthStore` override is needed.
- Auth token lives for the duration of the Node process — authenticate once at startup, use for all requests.

### Authentication as `alex` User

[VERIFIED: github.com/pocketbase/js-sdk README]

```js
// Authenticate as the alex admin user (not superuser — D-05)
await pb.collection('users').authWithPassword(
  process.env.PB_EMAIL,    // e.g. alex@institutosintonia.com.br
  process.env.PB_PASSWORD
)
// pb.authStore.record.id is now alex's user record id — use as owner
const alexId = pb.authStore.record.id
```

The script should read `PB_EMAIL` / `PB_PASSWORD` from env vars (not hardcoded). The `alexId` captured here is the PB record id of the `alex` user — used as `owner` for all OWNED collections.

### Auto-Cancellation: The Critical Landmine

[VERIFIED: github.com/pocketbase/js-sdk README]

**The problem:** The SDK auto-cancels duplicate in-flight requests keyed by a default key derived from the method + URL. In a tight sequential `for` loop that calls `getFirstListItem` on the same collection repeatedly, each call cancels the previous one before the response arrives — this produces spurious "autocancelled" errors that look like network failures.

**The fix — two options:**

Option A (global): Disable auto-cancellation globally at the top of the script.
```js
pb.autoCancellation(false)
```

Option B (per-call): Pass `requestKey: null` on every query and write call.
```js
const existing = await pb.collection('personas')
  .getFirstListItem(`legacy_id = "${legacyId}"`, { requestKey: null })
```

**Recommendation: use global disable** (`pb.autoCancellation(false)`) at the top of the migration script. The script is single-threaded sequential — there are no competing requests to cancel. The auto-cancel feature is designed for React re-renders firing duplicate requests; it is actively harmful in a batch import loop.

### Idempotency Lookup: `getFirstListItem`

[VERIFIED: github.com/pocketbase/js-sdk — CrudService.ts source]

```js
// getFirstListItem internally calls getList(1, 1, {filter}) and throws if empty
try {
  const existing = await pb.collection('personas')
    .getFirstListItem(`legacy_id = "${escapeFilter(legacyId)}"`, { requestKey: null })
  // Record exists — skip
  idMap[legacyId] = existing.id
  stats.skipped++
} catch (err) {
  if (err?.status === 404) {
    // Not found — safe to create
    const created = await pb.collection('personas').create(payload, { requestKey: null })
    idMap[legacyId] = created.id
    stats.imported++
  } else {
    throw err  // Unexpected error — propagate
  }
}
```

**Exact error on no match:** `ClientResponseError` with `status: 404` and `message: "The requested resource wasn't found."` [VERIFIED: github.com/pocketbase/js-sdk — CrudService.ts]

**Filter escaping:** Legacy ids from seedData.js follow patterns like `"persona-1"`, `"scenario-10"`, `"speech-1"`, `"outfit-1"`, `"tech-1"`, `"page-1"`. They contain only alphanumeric + hyphen — no quotes, no special characters. Alex's real data ids come from `generateId()` = `Date.now().toString(36) + Math.random().toString(36).substr(2, 9)` which also produces only alphanumeric. Direct string interpolation in the filter is safe. Add a guard that strips `"` from legacy_id values as a precaution:

```js
function escapeFilter(val) {
  return String(val).replace(/"/g, '')
}
```

---

## Snapshot Capture (MIGR-01)

### localStorage Key Naming

[VERIFIED: git history of prompt-factory — original storage.js pre-Phase 3]

The original storage.js used `STORAGE_PREFIX = 'pf_'`. Collections stored under:

| localStorage Key | Maps to PB Collection |
|-----------------|----------------------|
| `pf_personas` | `personas` |
| `pf_pages` | `pages` |
| `pf_scenarios` | `scenarios` |
| `pf_outfits` | `outfits` |
| `pf_technical_specs` | `technical_specs` |
| `pf_speeches` | `speeches` |
| `pf_generated_prompts` | `generated_prompts` |
| `pf_seeded` | (flag — skip) |

**DevTools console snippet for snapshot capture:**

```js
// Run in DevTools console on the prompt-factory app
const snapshot = {}
const keys = ['personas','pages','scenarios','outfits','technical_specs','speeches','generated_prompts']
keys.forEach(k => {
  const raw = localStorage.getItem('pf_' + k)
  snapshot[k] = raw ? JSON.parse(raw) : []
})
console.log(JSON.stringify(snapshot, null, 2))
// Copy the output → paste into deploy/migration/snapshot-alex.json
```

**Snapshot structure** (`snapshot-alex.json`):
```json
{
  "personas": [ { "id": "...", "persona_name": "...", ... } ],
  "pages": [ { "id": "...", "page_name": "...", "persona_id": "...", ... } ],
  "scenarios": [ { "id": "...", "scenario_code": "...", "persona_id": "...", ... } ],
  "outfits": [ { "id": "...", "outfit_code": "...", "persona_id": "...", ... } ],
  "technical_specs": [ { "id": "...", "name": "...", ... } ],
  "speeches": [ { "id": "...", "speech_code": "...", ... } ],
  "generated_prompts": [ { "id": "...", "page_id": "...", "persona_id": "...", ... } ]
}
```

The snapshot `id` field on each record becomes `legacy_id` in PB.

---

## Field Mapping: localStorage Record → PB Payload

### OWNED set (inject `owner = alexId`)

Collections: `pages`, `personas`, `outfits`, `technical_specs`, `speeches`, `generated_prompts`

For each, the migration payload is:
- All fields from the snapshot record, with `id` stripped (PB assigns its own id)
- `legacy_id: record.id` (the original localStorage id)
- `owner: alexId` (the PB user record id of alex — not injected for `scenarios`)

### Relation fields: localStorage id → PB id via `idMap`

| Collection | Relation Fields | Resolution |
|------------|----------------|-----------|
| `pages` | `persona_id` | `idMap['personas'][record.persona_id]` |
| `scenarios` | `persona_id` | `idMap['personas'][record.persona_id]` (may be absent — schema has `required: false`) |
| `outfits` | `persona_id` | `idMap['personas'][record.persona_id]` |
| `generated_prompts` | `page_id`, `persona_id`, `scenario_id`, `speech_id`, `outfit_id`, `technical_id` | all resolved through `idMap` |

**Important:** `pages.persona_id` is also a relation to personas (not just `generated_prompts`). Resolve it in the pages import pass after `idMap['personas']` is populated. [VERIFIED: deploy/pocketbase/pb_migrations/1700000000_initial_schema.js line 129-135]

**Absent optional relations:** If a relation field is `null` or empty in the snapshot, write `null` (or omit the field) — all relation fields on `generated_prompts` have `required: false`.

---

## Import Order and Relation Map Construction

[VERIFIED: 04-CONTEXT.md D-06]

```
1. personas    → populate idMap.personas = { legacyId → pbId }
2. pages       → resolve persona_id via idMap.personas; populate idMap.pages
3. scenarios   → resolve persona_id via idMap.personas; populate idMap.scenarios
4. outfits     → resolve persona_id via idMap.personas; populate idMap.outfits
5. technical_specs → no relations; populate idMap.technical_specs
6. speeches    → no relations; populate idMap.speeches
7. generated_prompts → resolve all 6 relations via idMap; owner = alexId
```

### Re-run Behavior (Idempotency)

On re-runs, records that were already created will be found by `getFirstListItem(legacy_id = ...)`. Their PB id must be added to `idMap` at that point — not just counted as skipped — because later collections in the same run need the id for relation resolution.

```js
// Both create and skip paths must populate idMap
if (found) {
  idMap[collection][legacyId] = found.id   // ← critical on re-run
  stats.skipped++
} else {
  const created = await pb.collection(collection).create(payload, { requestKey: null })
  idMap[collection][legacyId] = created.id
  stats.imported++
}
```

---

## Status Remapping for `generated_prompts`

[VERIFIED: git history PromptGenerator.jsx + schema migration]

The PB schema `status` select field accepts exactly: `['generated', 'video_ready', 'posted']` [VERIFIED: 1700000000_initial_schema.js line 309]

The app's legacy localStorage had a fourth value `'used'` (written by PromptGenerator.jsx when "save as used" was clicked — `status: 'used'`). [VERIFIED: grep of PromptGenerator.jsx line 185]

**Remap table (apply before every `generated_prompts` write):**

```js
const STATUS_MAP = {
  generated:   'generated',
  video_ready: 'video_ready',
  posted:      'posted',
  used:        'video_ready',  // Legacy value → nearest equivalent
}

function remapStatus(s) {
  return STATUS_MAP[s] ?? 'generated'  // Unknown → conservative default
}
```

The comment in `1700000000_initial_schema.js` (line 289) explicitly names this: "Legacy free-text 'used' from PromptGenerator.jsx will be remapped by the Phase 4 migration script." [VERIFIED]

---

## Date Handling (D-08)

[VERIFIED: PocketBase docs — date field format `Y-m-d H:i:s.uZ`; sibling repo dates.js]

PocketBase `date` fields:
- **Accepted write format:** `"YYYY-MM-DD HH:MM:SS.mmmZ"` (e.g. `"2026-05-28 00:00:00.000Z"`)
- **Returned read format:** Same — `"2026-05-27 00:00:00.000Z"` (space-separated, confirmed by Phase-3 deviation D-09-03 and `dates.js`)

localStorage sources:
- `production_date`: written as `new Date().toISOString().split('T')[0]` = `"2026-05-28"` (date-only string)
- `used_at`: written as `new Date().toISOString()` = `"2026-05-28T14:23:00.000Z"` (ISO-8601 with T)

**Normalize helper:**

```js
function toPbDate(v) {
  if (!v) return null
  // Already PB format
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(v)) return v
  // ISO-8601 with T → replace T with space
  if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return v.replace('T', ' ')
  // Date-only YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v + ' 00:00:00.000Z'
  // Fallback: try Date parse
  const d = new Date(v)
  if (!isNaN(d)) return d.toISOString().replace('T', ' ')
  return null
}
```

Apply `toPbDate()` to `production_date` and `used_at` in every `generated_prompts` payload.

---

## Canary Seed Deletion (D-10)

[VERIFIED: STATE.md — "1 Canary Persona, 1 Canary Page, 1 Canary Scenario, 3 generated_prompts"]

The canary seeds have no `legacy_id` (they were created directly via admin UI / script without one). They will NOT be found by the `getFirstListItem(legacy_id = ...)` lookup — so the idempotent import will add Alex's real records alongside them, not overwrite them.

To clean them up as part of the real run, detect them by `legacy_id = ''` (or empty/null) before the import loop:

```js
// Fetch canary records: owned records with no legacy_id
async function deleteCanarySeeds(pb) {
  const collections = ['personas', 'pages', 'scenarios', 'generated_prompts']
  for (const col of collections) {
    const canaries = await pb.collection(col)
      .getFullList({ filter: `legacy_id = ""`, requestKey: null })
    for (const r of canaries) {
      await pb.collection(col).delete(r.id, { requestKey: null })
      console.log(`[canary] deleted ${col} ${r.id}`)
    }
  }
}
```

**Timing:** Delete canaries AFTER the real import succeeds (not before) — this way if the import fails partway through, the canaries are still there as a baseline sanity check. Dry-run: report how many canaries would be deleted but do not delete.

**Caveat:** `scenarios` has no `owner` field. The canary scenario can be identified by `legacy_id = ""` among scenarios. All 160 real scenarios will have `legacy_id` populated after import, so the canary is the one with empty legacy_id.

---

## Orphan Handling (D-03)

A `generated_prompts` record is an orphan if any of its 6 relation fields (`page_id`, `persona_id`, `scenario_id`, `speech_id`, `outfit_id`, `technical_id`) references a legacy id that is absent from the snapshot (and thus absent from `idMap`).

```js
function resolveRelations(prompt, idMap) {
  const refs = {
    page_id:      { map: idMap.pages,           val: prompt.page_id },
    persona_id:   { map: idMap.personas,        val: prompt.persona_id },
    scenario_id:  { map: idMap.scenarios,       val: prompt.scenario_id },
    speech_id:    { map: idMap.speeches,        val: prompt.speech_id },
    outfit_id:    { map: idMap.outfits,         val: prompt.outfit_id },
    technical_id: { map: idMap.technical_specs, val: prompt.technical_id },
  }
  const unresolved = []
  const resolved = {}
  for (const [field, { map, val }] of Object.entries(refs)) {
    if (!val) { resolved[field] = null; continue }
    if (!map[val]) unresolved.push(`${field}=${val}`)
    else resolved[field] = map[val]
  }
  return { resolved, unresolved }
}

// In the import loop:
const { resolved, unresolved } = resolveRelations(prompt, idMap)
if (unresolved.length > 0) {
  log.generated_prompts.skipped.push({
    legacy_id: prompt.id,
    reason: `unresolved refs: ${unresolved.join(', ')}`
  })
  stats.skipped++
  continue
}
```

---

## Dry-Run Design (D-05, MIGR-03)

The dry-run flag (`process.argv.includes('--dry-run')`) gates only the write calls. All lookup, map-building, and decision logic runs identically. The idMap is still populated in dry-run mode (using the existing PB record ids for previously-imported records).

```js
async function upsertRecord(pb, collection, legacyId, payload, idMap, dryRun, stats) {
  let existing
  try {
    existing = await pb.collection(collection)
      .getFirstListItem(`legacy_id = "${escapeFilter(legacyId)}"`, { requestKey: null })
  } catch (err) {
    if (err?.status !== 404) throw err
    existing = null
  }

  if (existing) {
    idMap[collection][legacyId] = existing.id
    stats.skipped++
    return existing
  }

  if (dryRun) {
    // Simulate: assign a placeholder — will not be used for real relations in dry-run
    idMap[collection][legacyId] = `dry-run-${legacyId}`
    stats.imported++
    return null
  }

  const created = await pb.collection(collection).create(payload, { requestKey: null })
  idMap[collection][legacyId] = created.id
  stats.imported++
  return created
}
```

**Dry-run output format (per-collection count table):**

```
DRY RUN — no writes performed
═══════════════════════════════════════════════════════════
Collection          Source  Would Import  Would Skip
───────────────────────────────────────────────────────────
personas                 1             1           0
pages                    1             1           0
scenarios              160           160           0
outfits                  5             5           0
technical_specs          1             1           0
speeches                10            10           0
generated_prompts       10             9           1
═══════════════════════════════════════════════════════════
Total                  188           187           1

Canary seeds that would be deleted: 5

Skipped generated_prompts:
  - legacy_id="l7abc123xyz" reason="unresolved refs: outfit_id=outfit-99"
```

---

## Audit Log Shape (D-04)

File: `deploy/migration/migration-log-<ISO-timestamp>.json`

```json
{
  "run_at": "2026-05-28T15:30:00.000Z",
  "dry_run": false,
  "pb_url": "https://pb.institutosintonia.com.br",
  "completed_at": "2026-05-28T15:31:45.000Z",
  "canary_seeds_deleted": 5,
  "collections": {
    "personas": {
      "source_count": 1,
      "imported_count": 1,
      "skipped_count": 0,
      "skipped_items": []
    },
    "pages": {
      "source_count": 1,
      "imported_count": 1,
      "skipped_count": 0,
      "skipped_items": []
    },
    "scenarios": {
      "source_count": 160,
      "imported_count": 160,
      "skipped_count": 0,
      "skipped_items": []
    },
    "outfits": {
      "source_count": 5,
      "imported_count": 5,
      "skipped_count": 0,
      "skipped_items": []
    },
    "technical_specs": {
      "source_count": 1,
      "imported_count": 1,
      "skipped_count": 0,
      "skipped_items": []
    },
    "speeches": {
      "source_count": 10,
      "imported_count": 10,
      "skipped_count": 0,
      "skipped_items": []
    },
    "generated_prompts": {
      "source_count": 10,
      "imported_count": 9,
      "skipped_count": 1,
      "skipped_items": [
        { "legacy_id": "l7abc123xyz", "reason": "unresolved refs: outfit_id=outfit-99" }
      ]
    }
  }
}
```

---

## Legacy Helper Cleanup (D-09)

### Caller Audit

[VERIFIED: grep of /home/alex/projects/prompt-factory/src/ — 2026-05-28]

```
$ grep -rn "generateId\|isSeeded\|markSeeded\|seedData\|expandData" src/
src/lib/storage.js:19: * generateId(), isSeeded(), markSeeded()
src/lib/storage.js:92: export function generateId()
src/lib/storage.js:98: export function isSeeded()
src/lib/storage.js:103: export function markSeeded()
```

**Result: zero live callers.** The three helpers are only defined and self-referenced in `storage.js`. No page or component imports them.

`seedData.js` and `expandData.js` were already deleted as part of Phase 3 (03-02-PLAN.md — "delete seedData/expandData"). They no longer exist in the repo. [VERIFIED: `ls /home/alex/projects/prompt-factory/src/lib/` output shows no seedData.js or expandData.js]

**Conclusion:** D-09 cleanup is safe to do in a single atomic commit:
- Remove the three exported functions (`generateId`, `isSeeded`, `markSeeded`) from `storage.js`
- Remove the JSDoc reference to them in the header comment
- No other files need changes

---

## Architecture Patterns

### Recommended Project Structure

```
deploy/
└── migration/
    ├── migrate.js              # The script — single ESM file
    ├── snapshot-alex.json      # D-01 capture (gate for everything else)
    ├── migration-log-*.json    # Per-run audit logs (gitignored or committed)
    └── README.md               # How to run: snapshot → dry-run → real run
```

### Data Flow

```
snapshot-alex.json
        │
        ▼
 Parse JSON (7 collections)
        │
        ▼
 pb.collection('users').authWithPassword()  → alexId
        │
        ▼
 [optional] deleteCanarySeeds()
        │
        ▼
 For each collection (in order):
   getFirstListItem(legacy_id = ?) ──exists──▶ idMap[col][legacyId] = existing.id  (skip)
           │ 404
           ▼
    remap fields (dates, status, relations via idMap)
           │
    dryRun? ─yes─▶ idMap[col][legacyId] = placeholder  (count only)
           │ no
           ▼
    pb.collection(col).create(payload)  → idMap[col][legacyId] = created.id
        │
        ▼
 Write migration-log-<ts>.json
```

### Anti-Patterns to Avoid

- **Passing `owner` from `authStore.record.id` indirectly:** In a Node script, `pb.authStore.record.id` works correctly after `authWithPassword`, but it's clearer to capture `alexId = pb.authStore.record.id` once after auth and reference it directly — no authStore mutation happens mid-script.
- **Using `setCollection` pattern (bulk replace):** The script uses `create()` per record with idempotency check. No bulk overwrite.
- **Importing pocketbase inside a loop:** Instantiate `PocketBase` once at top level, not inside collection loops.
- **Letting `--dry-run` skip relation map population:** Dry-run must still populate `idMap` from existing records (from PB) so the orphan detection logic runs identically to the real run.
- **Writing dates as `null` when `used_at` is null:** PB accepts `null` for optional date fields — pass `null` explicitly or omit the field.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Idempotency guard | Custom "check if exists" by field | `getFirstListItem(filter)` + catch 404 | SDK already does list(1,1,filter) efficiently |
| Auth token management | Rolling credentials, token refresh logic | `authWithPassword()` once + SDK's built-in token persistence | Token is valid for the script's lifetime; no refresh needed for a single-run script |
| Duplicate request guard | Manual in-flight tracking | `pb.autoCancellation(false)` | SDK has it; just disable the default behavior |
| Date format validation | Full datetime parser | `toPbDate()` with regex pattern match | 3 known input patterns only |

---

## Common Pitfalls

### Pitfall 1: Auto-Cancellation Kills Sequential Imports

**What goes wrong:** The script loops through 160 scenarios calling `getFirstListItem` on the same `scenarios` collection. The SDK auto-cancels the previous request when a new one with the same default key starts. Result: most lookups fail with a ClientResponseError saying "autocancelled."

**Why it happens:** The SDK's auto-cancel uses a request key derived from the method + URL. All `getFirstListItem` calls on `scenarios` share the same key.

**How to avoid:** Call `pb.autoCancellation(false)` immediately after constructing `new PocketBase(...)`, before any collection calls.

**Warning signs:** Errors like `"The request was autocancelled. You can catch this error and ignore it, or you can disable the autocancellation for all requests."` in the console.

### Pitfall 2: Legacy Status Value `"used"` Fails Schema Validation

**What goes wrong:** `generated_prompts` records with `status: "used"` from localStorage cause a 400 error on create — the PB schema select field only accepts `['generated', 'video_ready', 'posted']`.

**Why it happens:** The app's PromptGenerator.jsx originally wrote `status: 'used'` before the Phase-1 schema enum was finalized.

**How to avoid:** Apply `remapStatus()` to every `status` field before constructing the create payload. The schema migration file explicitly documents this as the script's responsibility.

**Warning signs:** `ClientResponseError { status: 400, data: { status: { code: "validation_not_in_range", ... } } }`

### Pitfall 3: Relation Fields Contain Legacy IDs, Not PB IDs

**What goes wrong:** Writing `page_id: "page-1"` directly fails with 400 (or silently creates a broken relation if the field isn't validated) because `page_id` is a PB relation field that expects a 15-character PB record id.

**Why it happens:** All relation fields in localStorage contain the `generateId()`-generated ids used by the original app. Those are not PB ids.

**How to avoid:** Never write snapshot relation values directly to PB. Always resolve through `idMap`: `page_id: idMap.pages[prompt.page_id]`.

### Pitfall 4: `idMap` Not Populated for Skipped Records on Re-Runs

**What goes wrong:** On a re-run, a persona that was already imported is found by `getFirstListItem` and counted as skipped. But `idMap.personas[legacyId]` is never set. When `generated_prompts` tries to resolve `persona_id` through the map, it gets `undefined` and incorrectly flags the prompt as an orphan.

**Why it happens:** Forgetting to populate `idMap` in the skip branch.

**How to avoid:** Both the create path AND the skip path must set `idMap[collection][legacyId] = <pb id>`.

### Pitfall 5: Date Fields Rejected When Sent as `"YYYY-MM-DD"` Without Time

**What goes wrong:** `production_date: "2026-05-28"` causes a validation error. PB `date` fields require the full datetime format.

**Why it happens:** The app wrote `production_date` as `new Date().toISOString().split('T')[0]` — date-only strings — because the app only needs date-level granularity.

**How to avoid:** Apply `toPbDate()` to convert `"YYYY-MM-DD"` → `"YYYY-MM-DD 00:00:00.000Z"` before writing. [ASSUMED — based on PB docs stating full format required; should verify with a test write if the 400 message isn't obvious]

### Pitfall 6: `persona_id` on `scenarios` References a Persona Absent from the Snapshot

**What goes wrong:** seedData.js scenarios have `persona_id: 'persona-1'`. If Alex's real snapshot has the same convention, the scenarios import would fail to resolve `persona_id` before personas are imported — but since import order puts personas first (D-06), this is only a problem if scenarios are accidentally imported before personas.

**How to avoid:** Strictly follow import order D-06. `scenarios` import (step 3) must always happen after `personas` import (step 1).

---

## Code Examples

### Script Skeleton

```js
// deploy/migration/migrate.js
import PocketBase from 'pocketbase'
import { readFileSync, writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)  // Critical — prevents cancellation in tight loops

const snapshot = JSON.parse(
  readFileSync(join(__dir, 'snapshot-alex.json'), 'utf-8')
)

// Auth
await pb.collection('users').authWithPassword(
  process.env.PB_EMAIL,
  process.env.PB_PASSWORD
)
const alexId = pb.authStore.record.id

// Import order: personas → pages → scenarios → outfits → technical_specs → speeches → generated_prompts
const idMap = { personas: {}, pages: {}, scenarios: {}, outfits: {}, technical_specs: {}, speeches: {}, generated_prompts: {} }
const log = { run_at: new Date().toISOString(), dry_run: DRY_RUN, pb_url: PB_URL, collections: {} }

// ... import loops per collection ...

log.completed_at = new Date().toISOString()
writeFileSync(
  join(__dir, `migration-log-${Date.now()}.json`),
  JSON.stringify(log, null, 2)
)
```

### Filter Escaping for `getFirstListItem`

```js
// Source: analysis of legacy id patterns from generateId() and seedData.js
function escapeFilter(val) {
  return String(val).replace(/"/g, '')
}

const existing = await pb.collection('personas')
  .getFirstListItem(`legacy_id = "${escapeFilter(legacyId)}"`, { requestKey: null })
```

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|-----------------|--------|
| Browser-page migration (SPEC §5.5) | Server-side Node script (MIGR-02) | Script is testable, repeatable, runs without the app being open |
| Seeding from seedData.js on app start | One-shot import from captured snapshot | Real data, not seed data; preserves manual edits |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `"YYYY-MM-DD"` date strings cause a PB 400 error on write (full datetime required) | Date Handling | If PB accepts date-only strings, `toPbDate()` is unnecessary but harmless — low risk |
| A2 | Alex's real snapshot ids follow the same `generateId()` pattern (alphanumeric + hyphen only, no quote chars) | Snapshot Capture / Filter Escaping | If ids contain quotes, filter injection is possible; `escapeFilter()` guards against it regardless |
| A3 | `seedData.js` and `expandData.js` are already deleted (based on 03-02-PLAN.md) | D-09 Cleanup | If they still exist, `grep -r seedData src/` would show importers — verify before removing storage.js helpers |

---

## Open Questions

1. **Does Alex's real snapshot differ from seedData.js shapes?**
   - What we know: seedData.js was the original seed; Alex may have edited persona/page names, added outfits, or generated real prompts
   - What's unclear: exact field names in real localStorage — could have legacy fields not in the schema (e.g., old `created_at` text field not in PB schema)
   - Recommendation: script should strip unknown fields before writing — only pass fields that exist in the schema. Use an allowlist per collection derived from the migration schema file.

2. **Are the canary seeds identifiable solely by `legacy_id = ""`?**
   - What we know: canary seeds were created without legacy_id set; STATE.md says "1 Canary Persona, 1 Canary Page, 1 Canary Scenario, 3 generated_prompts"
   - What's unclear: whether the canary scenario's `legacy_id` field is empty string or null in PB
   - Recommendation: filter `legacy_id = "" || legacy_id = null` for the canary delete query, or use `legacy_id = ""` (PB UNIQUE index uses partial `WHERE legacy_id != ''`, so empty string and non-set are treated the same for index purposes)

3. **Which email/password env vars should the README document?**
   - What we know: script must not hardcode credentials
   - Recommendation: `PB_EMAIL` / `PB_PASSWORD` as env vars, with the README showing `PB_EMAIL=alex@... PB_PASSWORD=... node migrate.js --dry-run`

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js 18+ | Script runtime (ESM + built-in fetch) | [ASSUMED available on Alex's machine] | — | Node 16 would need polyfill |
| `pocketbase` npm | Script SDK | Yes — in prompt-factory/node_modules | 0.27.0 | Run `npm install pocketbase@^0.27.0` in deploy/migration/ |
| prod PB at pb.institutosintonia.com.br | Script target | Yes — deployed Phase 1 | 0.38.2 | — |
| DevTools on Alex's browser | Snapshot capture (MIGR-01) | [ASSUMED — standard tool] | — | — |

---

## Project Constraints (from CLAUDE.md)

- **Operações pequenas, commits atômicos:** The script is one file. D-09 cleanup is a separate commit from the script itself.
- **Validar antes de envio externo:** `--dry-run` is the gate Alex approves before the real run. This satisfies the constraint for any write to prod PB.
- **No scope creep:** No new PB collections, no new schema fields, no framework additions.
- **Tech stack:** PocketBase + `pocketbase` SDK — exactly the stack already in use.
- **Validação antes de envio externo:** The dry-run output (per-collection count table) is the artifact Alex approves before `node migrate.js` (without `--dry-run`) is run.

---

## Sources

### Primary (HIGH confidence)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — exact field names, relation collectionIds, UNIQUE partial indexes, status enum, schema migration comments — [VERIFIED: read directly]
- `git show 35697ac^:src/lib/storage.js` (prompt-factory) — original localStorage storage, `STORAGE_PREFIX = 'pf_'`, key naming, collection names — [VERIFIED: git history]
- `src/lib/storage.js` (prompt-factory, current) — OWNED set, `generateId`/`isSeeded`/`markSeeded` definitions — [VERIFIED: read directly]
- `src/lib/dates.js` (prompt-factory) — PB returns `"YYYY-MM-DD 00:00:00.000Z"` format — [VERIFIED: read directly]
- `.planning/phases/04-one-shot-migration-script-alex-s-localstorage-pb/04-CONTEXT.md` — 10 locked decisions — [VERIFIED: read directly]
- `.planning/STATE.md` — canary seed inventory, permissive rules — [VERIFIED: read directly]
- `grep -rn "generateId\|isSeeded\|markSeeded" src/` (prompt-factory) — zero callers — [VERIFIED: bash grep]
- `npm view pocketbase` — version 0.27.0, published 2022, github.com/pocketbase/js-sdk — [VERIFIED: npm registry]

### Secondary (MEDIUM confidence)
- github.com/pocketbase/js-sdk README via WebFetch — `authWithPassword`, `getFirstListItem`, `autoCancellation(false)`, `requestKey: null`, Node.js LocalAuthStore fallback-to-memory — [CITED: github.com/pocketbase/js-sdk]
- github.com/pocketbase/js-sdk CrudService.ts via WebFetch — `getFirstListItem` throws `ClientResponseError { status: 404 }` when empty — [CITED: github.com/pocketbase/js-sdk]
- pocketbase.io/docs/collections — date field format `Y-m-d H:i:s.uZ` — [CITED: pocketbase.io/docs/collections]

### Tertiary (LOW confidence — training knowledge)
- Status `"used"` as legacy localStorage value — [VERIFIED: PromptGenerator.jsx line 185 grep]

---

## Metadata

**Confidence breakdown:**
- SDK mechanics (Node ESM, auth, autoCancellation, getFirstListItem): HIGH — verified against SDK source
- Field mapping and relation resolution: HIGH — verified against migration schema file and original storage.js
- Date format requirements: MEDIUM — verified against PB docs + Phase 3 deviation, one assumption (A1) about whether date-only strings are rejected
- Status remap: HIGH — verified against schema migration comment + PromptGenerator source
- D-09 cleanup (zero callers): HIGH — verified by grep

**Research date:** 2026-05-28
**Valid until:** 2026-07-28 (stable — SDK 0.27.0 is pinned; PB 0.38.x is pinned)
