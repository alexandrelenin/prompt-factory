# Phase 5: Roles + API Rule Hardening — Pattern Map

**Mapped:** 2026-06-01
**Files analyzed:** 6 new/modified files
**Analogs found:** 6 / 6

---

## File Classification

| New/Modified File | Repo | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|------|-----------|----------------|---------------|
| `deploy/pocketbase/pb_migrations/1700000004_api_rules.js` | prompt-factory-db | migration | batch | `pb_migrations/1700000003_owner_optional.js` | exact |
| `deploy/roles/rules.js` | prompt-factory-db | config | — | `deploy/migration/migrate.js` (ALLOWLISTS const pattern) | role-match |
| `deploy/roles/apply-rules.js` | prompt-factory-db | utility | request-response | `deploy/migration/migrate.js` | role-match (auth level differs — see note) |
| `deploy/roles/smoke-test.js` | prompt-factory-db | utility | request-response | `deploy/migration/migrate.js` | role-match |
| `src/components/Layout.jsx` (modify) | prompt-factory | component | event-driven | `src/components/Layout.jsx` itself (self-analog) | exact |
| `deploy/roles/RUNBOOK.md` | prompt-factory-db | doc | — | none (no prior runbook in repo) | no analog |

---

## Pattern Assignments

### `deploy/pocketbase/pb_migrations/1700000004_api_rules.js` (migration, batch)

**Analog:** `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js`

**File header pattern** (lines 1–19 of 1700000003):
```javascript
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000004_api_rules.js
/*
 * 1700000004_api_rules.js — hardened role×owner×active rule matrix (Phase 5)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-01
 * PB target: 0.38.x (JSVM migrate API)
 */

const MID = "1700000004_api_rules";
```

**Core up() pattern** — `findCollectionByNameOrId` + direct property assignment + `app.save()` (lines 21–43 of 1700000003). This is the correct technique for updating *existing* collections. Do NOT use `new Collection({ ... })` constructor — that pattern is only for creating new collections, and nested field constructors are silently dropped (JSVM pitfall documented in `1700000000_initial_schema.js` lines 36–41).

```javascript
migrate((app) => {
  console.log(`[migration ${MID}] applying role×owner×active rule matrix`);

  const RULES = {
    // owned collections
    pages: {
      listRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
      deleteRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    },
    // ... (personas, technical_specs, generated_prompts — same shape)
    // shared catalog
    scenarios: {
      listRule:   '@request.auth.active = true',
      viewRule:   '@request.auth.active = true',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },
    // ... (outfits, speeches, competitor_refs — same shared shape)
    users: {
      listRule:   '@request.auth.active = true && @request.auth.role = "admin"',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || id = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || (id = @request.auth.id && @request.body.role:isset = false && @request.body.active:isset = false))',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },
  }

  for (const [name, r] of Object.entries(RULES)) {
    const col = app.findCollectionByNameOrId(name)
    col.listRule   = r.listRule   ?? null
    col.viewRule   = r.viewRule   ?? null
    col.createRule = r.createRule ?? null
    col.updateRule = r.updateRule ?? null
    col.deleteRule = r.deleteRule ?? null
    app.save(col)
    console.log(`[migration ${MID}] rules applied to ${name}`)
  }

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  // Down: restore permissive Phase-3 rules
  const PERMISSIVE = '@request.auth.id != ""'
  const names = ['pages', 'personas', 'technical_specs', 'generated_prompts',
                 'scenarios', 'outfits', 'speeches', 'competitor_refs', 'users']
  for (const name of names) {
    const col = app.findCollectionByNameOrId(name)
    col.listRule = col.viewRule = col.createRule = col.updateRule = col.deleteRule = PERMISSIVE
    app.save(col)
  }
  console.log(`[migration ${MID}] revert complete`);
});
```

**Idempotency pattern** — mirror from `1700000003_owner_optional.js` lines 33–37: check current state before writing to make re-runs safe. For rules, idempotency is naturally safe (overwriting a string with the same string is a no-op from the DB perspective), but log a message per collection.

**Also note the `competitor_refs` migration at `1700000001_competitor_refs.js` lines 30–34** — it shows the Collection constructor form that sets rules at creation time. The Phase 5 migration does NOT use this form; it updates existing collections via `findCollectionByNameOrId`.

---

### `deploy/roles/rules.js` (config — shared constant)

**Analog:** `deploy/migration/migrate.js` lines 96–134 (the ALLOWLISTS + OWNED constant pattern — a module-level named export used by downstream functions).

**Pattern:** Export the entire RULES matrix as a named const so both `apply-rules.js` and the migration file can import (or manually mirror) it. This eliminates drift (D-11 planner reconciliation note).

```javascript
// deploy/roles/rules.js
// Single source of truth for the Phase 5 rule matrix.
// Imported by apply-rules.js; mirrored verbatim in 1700000004_api_rules.js.
// RULES constant must stay identical in both — any edit here must be copied to the migration.

export const OWNED_COLLECTIONS = ['pages', 'personas', 'technical_specs', 'generated_prompts']
export const CATALOG_COLLECTIONS = ['scenarios', 'outfits', 'speeches', 'competitor_refs']

export const RULES = {
  pages: { /* ... full matrix per RESEARCH.md §API Rule Matrix ... */ },
  personas: { /* ... same as pages ... */ },
  technical_specs: { /* ... same as pages ... */ },
  generated_prompts: { /* ... same as pages ... */ },
  scenarios: { /* ... catalog shape ... */ },
  outfits: { /* ... catalog shape ... */ },
  speeches: { /* ... catalog shape ... */ },
  competitor_refs: { /* ... catalog shape ... */ },
  users: { /* ... users shape ... */ },
}
```

**package.json pattern** — copy from `deploy/migration/package.json` (lines 1–15). Same `"type": "module"`, same `pocketbase@^0.27.0` dep. Drop `dotenv` and `openai` unless needed:

```json
{
  "type": "module",
  "name": "roles",
  "version": "1.0.0",
  "scripts": {
    "dry-run": "node apply-rules.js --dry-run",
    "apply": "node apply-rules.js",
    "smoke": "node smoke-test.js --dry-run",
    "smoke-real": "node smoke-test.js"
  },
  "dependencies": {
    "pocketbase": "^0.27.0"
  }
}
```

---

### `deploy/roles/apply-rules.js` (utility, request-response)

**Analog:** `deploy/migration/migrate.js`

**CRITICAL DIFFERENCE from analog:** `migrate.js` authenticates as `pb.collection('users').authWithPassword()` (line 267). The apply-rules script MUST use `pb.collection('_superusers').authWithPassword()` because `pb.collections.update()` is a superuser-only API endpoint. A users-collection token returns 403 even for admin-role users.

**Scaffold pattern** — copy these blocks verbatim from `deploy/migration/migrate.js`:

**Setup block** (migrate.js lines 19–31):
```javascript
import PocketBase from 'pocketbase'

const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // Critical: same as all deploy scripts
```

**Env validation pattern** (migrate.js lines 34–39) — adapt for superuser vars:
```javascript
if (!process.env.PB_SUPERUSER_EMAIL || !process.env.PB_SUPERUSER_PASSWORD) {
  console.error('ERROR: PB_SUPERUSER_EMAIL and PB_SUPERUSER_PASSWORD are required.')
  console.error('Usage: PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... node apply-rules.js [--dry-run]')
  process.exit(1)
}
```

**Auth block** — REPLACED (do NOT copy migrate.js lines 266–276, which auth as `users`):
```javascript
// MUST auth as _superusers — pb.collections.update() is superuser-only
await pb.collection('_superusers').authWithPassword(
  process.env.PB_SUPERUSER_EMAIL,
  process.env.PB_SUPERUSER_PASSWORD
)
```

**Core apply loop** — new for this script (import RULES from rules.js):
```javascript
import { RULES } from './rules.js'

for (const [name, rules] of Object.entries(RULES)) {
  if (DRY_RUN) {
    console.log(`[dry-run] would apply rules to ${name}:`)
    console.log(JSON.stringify(rules, null, 2))
    continue
  }
  await pb.collections.update(name, {
    listRule:   rules.listRule   ?? null,
    viewRule:   rules.viewRule   ?? null,
    createRule: rules.createRule ?? null,
    updateRule: rules.updateRule ?? null,
    deleteRule: rules.deleteRule ?? null,
  }, { requestKey: null })
  console.log(`[apply-rules] applied to ${name}`)
}
```

**Error handling pattern** (migrate.js lines 571–574):
```javascript
main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
```

**.env.example** (new file in `deploy/roles/`):
```
PB_URL=https://pb.institutosintonia.com.br
PB_SUPERUSER_EMAIL=
PB_SUPERUSER_PASSWORD=
PB_ADMIN_EMAIL=
PB_ADMIN_PASSWORD=
PB_FUNC_EMAIL=
PB_FUNC_PASSWORD=
```

---

### `deploy/roles/smoke-test.js` (utility, request-response)

**Analog:** `deploy/migration/migrate.js`

**Scaffold pattern** — same setup/env/auth blocks as apply-rules.js. The smoke-test needs BOTH a superuser client (for seeding/cleanup) AND regular user clients (for assertions).

**Multi-client pattern** (new — no direct analog in migrate.js, but follows PB SDK pattern):
```javascript
// Three separate PB clients — each with its own auth state
const pbSuper = new PocketBase(PB_URL)  // for seed + cleanup (bypasses rules)
pbSuper.autoCancellation(false)

const pbAdmin = new PocketBase(PB_URL)  // for admin-role assertions
pbAdmin.autoCancellation(false)

const pbFunc  = new PocketBase(PB_URL)  // for funcionario-role assertions
pbFunc.autoCancellation(false)
```

**Assertion helper pattern** (from RESEARCH.md §Pattern 3):
```javascript
async function expect403(fn, label) {
  try {
    await fn()
    console.error(`FAIL: ${label} — expected 403/400 but request succeeded`)
    process.exit(1)
  } catch (err) {
    if (err?.status === 403 || err?.status === 400) {
      console.log(`PASS: ${label} → ${err.status}`)
    } else {
      console.error(`FAIL: ${label} — got status ${err?.status}: ${err?.message}`)
      process.exit(1)
    }
  }
}
```

**Cleanup-in-finally pattern** (RESEARCH.md Pitfall 6 — always clean up, even on failure):
```javascript
let tempFuncId = null
let tempRecordId = null
try {
  // seed + assert
} finally {
  // cleanup with superuser client (bypasses the rules being tested)
  if (tempRecordId) {
    await pbSuper.collection('generated_prompts').delete(tempRecordId, { requestKey: null }).catch(() => {})
  }
  if (tempFuncId) {
    await pbSuper.collection('users').delete(tempFuncId, { requestKey: null }).catch(() => {})
  }
}
```

**Seed unique user pattern** (RESEARCH.md Pitfall 6, assumption A4):
```javascript
const SMOKE_EMAIL = `smoke-test-func-${Date.now()}@example.com`
const SMOKE_PASSWORD = 'SmokeTest2026!'
// Create via superuser (bypasses createRule — needed before rules are under test)
const tempFunc = await pbSuper.collection('users').create({
  email: SMOKE_EMAIL, password: SMOKE_PASSWORD, passwordConfirm: SMOKE_PASSWORD,
  role: 'funcionario', active: true,
  name: 'Smoke Test Func',
}, { requestKey: null })
tempFuncId = tempFunc.id
```

**requestKey: null** — copy from `migrate.js` everywhere (line 210, 244, etc.): all write operations in deploy scripts pass `{ requestKey: null }` to prevent SDK auto-cancellation (T-10-09).

---

### `src/components/Layout.jsx` (modify — component, event-driven)

**Analog:** `src/components/Layout.jsx` itself (self-modification).

**Current state** (lines 11–24 in Layout.jsx): flat `navItems` array, 12 items, no `adminOnly` property. `pb.authStore.record?.email` read at line 29 — proves `pb.authStore.record` is already available synchronously.

**Auth record access pattern** (Layout.jsx line 29 — extend this):
```jsx
const userEmail = pb.authStore.record?.email || ''
// ADD below:
const userRole = pb.authStore.record?.role  // 'admin' | 'funcionario' | undefined
```

**navItems modification** — add `adminOnly: true` to catalog-management items (lines 15–22):
```jsx
const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/generator', icon: Wand2, label: 'Prompt Generator' },
  { path: '/bulk', icon: Zap, label: 'Bulk Generator' },
  { path: '/pages', icon: Globe, label: 'Pages', adminOnly: true },
  { path: '/personas', icon: User, label: 'Personas', adminOnly: true },
  { path: '/scenarios', icon: MapPin, label: 'Scenarios', adminOnly: true },
  { path: '/speeches', icon: MessageSquare, label: 'Speeches', adminOnly: true },
  { path: '/outfits', icon: Shirt, label: 'Outfits', adminOnly: true },
  { path: '/technical', icon: Settings, label: 'Technical Specs', adminOnly: true },
  { path: '/history', icon: History, label: 'Prompts History' },
  { path: '/queue', icon: Play, label: 'Production Queue' },
  { path: '/calendar', icon: Calendar, label: 'Production Calendar' },
]
```

**Render filter** — replace the `navItems.map(...)` call at line 57 with a filtered version:
```jsx
// After navItems declaration, before return:
const visibleNavItems = navItems.filter(item => !item.adminOnly || userRole === 'admin')

// In JSX (line 57): replace navItems.map with visibleNavItems.map
{visibleNavItems.map(item => (
  // ... exact same NavLink JSX as current lines 58–73 ...
))}
```

**No new state, no new hooks** — `pb.authStore.record` is synchronously available (same pattern as `userEmail` at line 29). No `useState` or `useEffect` needed for the role read.

**RequireAuth.jsx** — no changes needed for Phase 5 (confirmed by RESEARCH.md §Role-Based UI Hiding). The file at `/home/alex/projects/prompt-factory/src/components/RequireAuth.jsx` only checks `pb.authStore.isValid` (line 10) — not role. No admin-only route guards are added this phase.

---

### `deploy/roles/RUNBOOK.md` (doc)

**Analog:** None — no prior runbook in the repo.

**Content source:** RESEARCH.md §Onboarding Runbook Content (lines 452–469). Write that content directly. No code pattern to extract.

---

## Shared Patterns

### PocketBase SDK setup (all deploy scripts)

**Source:** `deploy/migration/migrate.js` lines 19–31

```javascript
import PocketBase from 'pocketbase'

const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)  // prevents autocancellation on sequential/parallel loops
```

**Apply to:** `apply-rules.js`, `smoke-test.js`

### requestKey: null on all writes

**Source:** `deploy/migration/migrate.js` lines 210, 244 — every `.create()`, `.update()`, `.delete()` call passes `{ requestKey: null }`.

**Apply to:** All write operations in `apply-rules.js` and `smoke-test.js`.

### Fatal error exit pattern

**Source:** `deploy/migration/migrate.js` lines 571–574

```javascript
main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
```

**Apply to:** `apply-rules.js`, `smoke-test.js`

### JSVM migration file structure

**Source:** `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js` — reference type declaration, `const MID`, `migrate(up, down)` wrapper, `console.log` with `[migration ${MID}]` prefix, idempotency guard in up(), explicit error in down() if state prevents safe revert.

**Apply to:** `1700000004_api_rules.js`

### Dry-run guard pattern

**Source:** `deploy/migration/migrate.js` lines 204–208

```javascript
if (DRY_RUN) {
  // log what would happen — no writes
  continue  // or return
}
// real write below
```

**Apply to:** `apply-rules.js` (dry-run prints each collection's rule set then exits), `smoke-test.js` (if a `--dry-run` flag is added; the smoke test could skip the actual assertions and just validate env + auth).

### storage.js OWNED set (read-only reference for understanding app-side owner injection)

**Source:** `src/lib/storage.js` lines 47–52 and 54–59

```javascript
const OWNED = new Set([
  'pages',
  'personas',
  'technical_specs',
  'generated_prompts',
])

function injectOwner(name, payload) {
  if (!OWNED.has(name)) return payload
  const ownerId = pb.authStore.record?.id
  if (!ownerId) return payload
  return { ...payload, owner: ownerId }
}
```

The app auto-injects `owner = @request.auth.id` for OWNED collections on create, and deliberately does NOT inject for `outfits`, `speeches`, `scenarios`. This is exactly what the Phase 5 `createRule` enforces server-side. The smoke test's "owner forge" test works because it sends an explicit `owner: <other_id>` that overrides the app's injection — the server must reject it.

Also note `storage.js` lines 78–84: the `updateItem` function already has a comment anticipating the Phase 5 update rule ("The Phase-5 update rule rejects owner reassignment anyway"). The existing code sends `owner` only if the caller explicitly includes it in the patch — correct behavior for the new `@request.body.owner:isset = false` rule.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `deploy/roles/RUNBOOK.md` | doc | — | No prior runbook exists in the repo; content comes from RESEARCH.md §Onboarding Runbook Content |

---

## Key Constraints for Planner

1. **Superuser auth vs users auth:** `apply-rules.js` MUST use `pb.collection('_superusers').authWithPassword()`. The existing `migrate.js` uses `pb.collection('users').authWithPassword()` — that pattern cannot call `pb.collections.update()`. Separate env vars (`PB_SUPERUSER_EMAIL`/`PB_SUPERUSER_PASSWORD`) required in `deploy/roles/.env`.

2. **No owner filter on shared catalog:** `scenarios`, `outfits`, `speeches` listRule/viewRule must be `@request.auth.active = true` ONLY — no `owner` clause (T-10-16: ownerless records return empty under owner filter).

3. **`@request.body.*` not `@request.data.*`:** Post-v0.23 syntax. The migration and apply-script must use `@request.body.owner` and `@request.body.owner:isset`.

4. **`findCollectionByNameOrId` + direct assignment + `app.save()`:** The only correct pattern for updating existing collection rules in JSVM. Never reconstruct the Collection object from scratch with `new Collection({ fields: [...] })` — see initial_schema.js lines 36–41 for why.

5. **RULES constant must be identical** in `rules.js` (imported by apply-rules.js) and in the migration file (inlined copy) — D-11 planner reconciliation note. Keep a comment in the migration pointing to `rules.js` as the human-readable source.

---

## Metadata

**Analog search scope:** `deploy/pocketbase/pb_migrations/`, `deploy/migration/`, `/home/alex/projects/prompt-factory/src/`
**Files read:** 9 (migrate.js, 4 migration files, package.json, storage.js, Layout.jsx, RequireAuth.jsx, pb.js)
**Pattern extraction date:** 2026-06-01
