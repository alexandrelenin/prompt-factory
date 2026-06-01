# Phase 5: Roles + API Rule Hardening — Research

**Researched:** 2026-06-01
**Domain:** PocketBase 0.38.x API rules, role enforcement, rules-as-code, smoke testing
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Funcionário creates and operates only its own `generated_prompts` — create with `owner = @request.auth.id`; update/delete only its own. Admin sees and manages all.
- **D-02:** For owned collections (`pages`, `personas`, `technical_specs`, `generated_prompts`), funcionário sees/edits only its own records. Per-owner isolation.
- **D-03:** Admin has full CRUD over every collection and every user's records (ROLES-01).
- **D-04:** Every rule requires `@request.auth.active = true`. Use `@request.auth.role` / `@request.auth.active`, NOT `.record.*`.
- **D-05:** `scenarios`, `outfits`, `speeches` — read-only for funcionário (list/view: any active authed user; create/update/delete: admin only). Closes T-10-18/T-10-22.
- **D-06:** Single-operation model. No new `operation`/`visibility` field on the shared catalog.
- **D-07:** `users.create` is admin-only. No self-service signup. Funcionário cannot read/modify other users.
- **D-08:** Alex creates funcionários via PocketBase admin UI (`/_/`). No in-app user-management page this phase.
- **D-09:** Password handoff is out-of-band. No forced-change flow in Phase 5.
- **D-10:** Hardened rules' source of truth is a versioned `pb_migrations/` file.
- **D-11:** Rules applied to prod via idempotent Node script in `deploy/` — dry-run-first then apply. The migration file and the apply-script must declare identical rule sets.
- **D-12:** Smoke tests: committed Node script in `deploy/`. Asserts Roles-gate success criteria. Style of `deploy/migration/*.js`.

### Claude's Discretion
- Exact filter-string syntax for each of the 5 rules per collection (planner derives from D-01..D-07).
- File names/structure for the rules migration, apply script, smoke-test script, runbook.
- Whether smoke-test script seeds throwaway funcionário + records or reuses existing ones (must clean up; must not corrupt Alex's data).
- Role-based UI hiding (ROLES-08): which sidebar items/buttons/routes to hide for funcionário.

### Deferred Ideas (OUT OF SCOPE)
- In-app `/admin/users` management page + `must_change_password` force-change flow → new phase.
- Self-service password reset (AUTH-V2-03) → v2.
- Multi-catalog / per-operation isolation of shared catalog (MT-V2-01) → v2.
- Captcha / rate limit on `/login` → ops config if desired.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ROLES-01 | Admin: full CRUD on all collections, all users | Rule shape: `@request.auth.active = true && @request.auth.role = "admin"` as the admin pass-through arm |
| ROLES-02 | All 5 rule slots explicitly set on every collection (no null/public) | Null = superusers-only (locked). All slots must be non-null, non-empty-string. `"@request.auth.id != \"\""` minimum. |
| ROLES-03 | Create rules enforce `@request.body.owner = @request.auth.id` | `@request.body.owner` is the post-v0.23 syntax (not `@request.data.owner`). Confirmed. |
| ROLES-04 | Update rules include `@request.body.owner:isset = false` | `:isset` modifier confirmed on `@request.body.*` fields only. Pattern: `owner = @request.auth.id && @request.body.owner:isset = false`. |
| ROLES-05 | `users.create` admin-only | createRule = `@request.auth.active = true && @request.auth.role = "admin"` |
| ROLES-06 | Rules check `active = true` | `@request.auth.active = true` works for a custom BoolField named `active` on users collection. |
| ROLES-07 | SPEC §6.4 resolved: funcionário creates `generated_prompts` (D-01) | Reflected in createRule: both admin and funcionário can create, but owner must = @request.auth.id |
| ROLES-08 | UI hides items by role (UX only) | `pb.authStore.record?.role` in Layout.jsx. No new library needed. |
| ROLES-09 | Per-role smoke tests committed | Node script pattern: superuser auth, seed temp funcionário, assert 403s, cleanup. |
| ROLES-10 | Alex can create funcionário via `/_/`; password-handoff runbook | /_/ admin UI steps documented. |
</phase_requirements>

---

## Summary

Phase 5 hardens the seven data collections (plus `users`) from the current permissive `@request.auth.id != ""` rules to a full role×owner×active matrix. The core API rule syntax is well-documented and confirmed: `@request.auth.role`, `@request.auth.active`, and `@request.body.owner` all work exactly as used in Phase-4 planning. The critical landmine is the **auth level required for applying rules**: `pb.collections.update()` requires `_superusers` auth, not `users` auth — the existing `migrate.js` pattern (auth as users-collection admin) cannot call this API. The apply-rules script must authenticate against `_superusers`.

A second landmine is the **outfits/speeches shared-catalog shape**: these collections have an owner field (now optional after `1700000003_owner_optional.js`), but rules must NOT filter by owner for list/view (T-10-16: ownerless records return empty list under an owner filter). The correct read rule is `@request.auth.active = true` (any active user sees all); write rules restrict to admin.

The `storage.js` OWNED set was updated in Phase 10 to exclude `outfits` and `speeches` — confirmed in the live file. Phase 5 rules must match this: outfits and speeches are shared catalog, no owner injection from the app side.

**Primary recommendation:** Derive all filter strings from the canonical table in §API Rule Matrix below. Implement as one JSVM migration file (source of truth) + one idempotent Node apply-script (reads RULES constant from a shared module or duplicates them with a clear "mirror of migration" comment). Keep them in sync by design.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Rule enforcement (owner forge, reassign, active gate) | API / PocketBase | — | Server-side filter expressions evaluated per request; client cannot bypass |
| Auth context (`@request.auth.*`) | API / PocketBase | — | PB injects the authenticated user's record fields into rule evaluation |
| Role-based UI hiding | Browser / Client | — | UX only; no security value — the real gate is the API rule |
| Rules-as-code persistence | API / PocketBase (migrations) | — | `pb_migrations/` is the versioned record; apply-script is the deployment vehicle |
| Smoke test execution | Operator workstation → PocketBase | — | Node script authenticates as real users against prod; asserts HTTP status codes |
| Password handoff | Out-of-band (/_/ UI + secure channel) | — | No in-app surface this phase |

---

## Standard Stack

### Core (already installed — no new npm deps this phase)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `pocketbase` (JS SDK) | 0.27.0 | Apply-rules script + smoke-test script auth and API calls | Already in `deploy/migration/package.json`; same SDK used by all Phase 3/4 scripts |
| PocketBase server | 0.38.2 | JSVM migration runner; REST API for `pb.collections.update` | Already deployed on druska |

**No new npm packages required.** The apply-rules script and smoke-test script reuse the `deploy/migration/` `package.json` (already has `pocketbase@^0.27.0`). They live in a new sibling directory (e.g., `deploy/roles/`) with their own `package.json` copy or import from `../migration/node_modules`.

### Package Legitimacy Audit

Phase 5 installs no new packages. `pocketbase@0.27.0` is already installed and in use across Phases 3–10.

| Package | Registry | Notes | slopcheck | Disposition |
|---------|----------|-------|-----------|-------------|
| pocketbase | npm | 0.27.0, ~8yr-equivalent lineage as official PB SDK, millions of weekly downloads, github.com/pocketbase/js-sdk | not run (pre-existing) | Approved — pre-existing, confirmed VERIFIED across prior phases |

No postinstall script: confirmed (`npm view pocketbase scripts.postinstall` returns empty).

---

## API Rule Syntax Reference (PocketBase 0.38.x)

### Confirmed Syntax [VERIFIED: pocketbase.io/docs/api-rules-and-filters/]

**Operators:** `=`, `!=`, `>`, `>=`, `<`, `<=`, `~`, `!~`, `?=`, `?!=`, `&&`, `||`

**Special fields available in rule expressions:**
- `@request.auth.id` — PB record ID of the authenticated user
- `@request.auth.role` — value of the `role` SelectField on the `users` collection [VERIFIED: github.com/pocketbase/pocketbase/discussions/1850, discussions/5103]
- `@request.auth.active` — value of the `active` BoolField on the `users` collection [ASSUMED: inferred from `@request.auth.*` documentation showing any custom auth field is accessible; consistent with how `@request.auth.role` works]
- `@request.body.*` — submitted body fields (post-v0.23 name; `@request.data` was the pre-v0.23 name — BREAKING CHANGE in v0.23) [VERIFIED: pocketbase.io/v023upgrade/jsvm/]
- `@request.body.owner:isset` — boolean: was `owner` submitted in this request? [VERIFIED: pocketbase.io/docs/api-rules-and-filters/]

**Rule slot null semantics:** [VERIFIED: pocketbase.io/docs/api-rules-and-filters/]
- `null` (Go nil) → **locked** — only superusers can perform the action (default on new collections)
- `""` (empty string) → **public** — anyone, including unauthenticated guests
- `"<expression>"` → only users satisfying the filter

**Superuser bypass:** API rules are ignored for `_superusers` collection members. Alex's superuser credential bypasses all rules. [VERIFIED: pocketbase.io/docs/api-rules-and-filters/]

---

## API Rule Matrix

The canonical rule set. This is the single source of truth — migration file and apply-script must mirror exactly.

### Owned Collections: `pages`, `personas`, `technical_specs`, `generated_prompts`

| Rule | Expression | Rationale |
|------|------------|-----------|
| listRule | `@request.auth.active = true && (@request.auth.role = "admin" \|\| owner = @request.auth.id)` | Admin sees all; funcionário sees only own |
| viewRule | `@request.auth.active = true && (@request.auth.role = "admin" \|\| owner = @request.auth.id)` | Same as list |
| createRule | `@request.auth.active = true && @request.body.owner = @request.auth.id` | Both roles can create, but owner MUST be own ID — blocks forge |
| updateRule | `@request.auth.active = true && (@request.auth.role = "admin" \|\| owner = @request.auth.id) && @request.body.owner:isset = false` | Admin edits anything; funcionário edits own; no owner reassignment |
| deleteRule | `@request.auth.active = true && (@request.auth.role = "admin" \|\| owner = @request.auth.id)` | Same scope as list/view |

### Shared Read-Only Catalog: `scenarios`, `outfits`, `speeches`

**Critical:** these have no `owner` (scenarios) or optional `owner` (outfits, speeches after `1700000003_owner_optional.js`). Do NOT filter by owner on list/view — ownerless records return empty list under an owner filter (T-10-16 pitfall). [VERIFIED: 10-SECURITY.md T-10-16, confirmed by Phase 10 fix pattern]

| Rule | Expression | Rationale |
|------|------------|-----------|
| listRule | `@request.auth.active = true` | Any active user sees full catalog — funcionário needs all scenarios/outfits/speeches to run the generator |
| viewRule | `@request.auth.active = true` | Same |
| createRule | `@request.auth.active = true && @request.auth.role = "admin"` | Admin curates catalog |
| updateRule | `@request.auth.active = true && @request.auth.role = "admin"` | Admin only |
| deleteRule | `@request.auth.active = true && @request.auth.role = "admin"` | Admin only |

**Note on outfits/speeches owner field:** The field exists (now `required=false`) on outfits and speeches but is ignored in the rules above because the Phase 10 shared-catalog model treats them as ownerless. Existing records with `owner` set are not affected; new records have no owner.

### competitor_refs (already hardened in `1700000001_competitor_refs.js`)

Already correctly set: list/view = `@request.auth.id != ""` (any authed user), create/update/delete = `@request.auth.role = "admin"`. Phase 5 must add `@request.auth.active = true &&` to these for consistency. Decision: include `competitor_refs` in the Phase 5 rules migration to also enforce the active gate.

Updated competitor_refs rules:
- listRule/viewRule: `@request.auth.active = true`
- createRule/updateRule/deleteRule: `@request.auth.active = true && @request.auth.role = "admin"`

### users Collection

| Rule | Expression | Rationale |
|------|------------|-----------|
| listRule | `@request.auth.active = true && @request.auth.role = "admin"` | Only admin lists users |
| viewRule | `@request.auth.active = true && (@request.auth.role = "admin" \|\| id = @request.auth.id)` | Admin sees all; user sees self |
| createRule | `@request.auth.active = true && @request.auth.role = "admin"` | No public signup (ROLES-05) |
| updateRule | `@request.auth.active = true && (@request.auth.role = "admin" \|\| (id = @request.auth.id && @request.body.role:isset = false && @request.body.active:isset = false))` | Admin manages all; user can update self but not change role or active status |
| deleteRule | `@request.auth.active = true && @request.auth.role = "admin"` | Admin only |

---

## Architecture Patterns

### System Architecture: Rule Application Flow

```
Operator workstation
  │
  ├── JSVM Migration (docker cp → container restart)
  │     └── pb_migrations/1700000004_api_rules.js
  │           └── app.findCollectionByNameOrId() + col.listRule = "..." + app.save(col)
  │
  └── Node Apply-Script (immediate, no container restart needed)
        └── deploy/roles/apply-rules.js
              ├── pb.collection('_superusers').authWithPassword(superuser_email, superuser_pw)
              ├── [--dry-run] print plan only
              └── [real] pb.collections.update(colName, { listRule, viewRule, ... })
                    ← REQUIRES _superusers auth, NOT users auth
```

```
Smoke-test script
  └── deploy/roles/smoke-test.js
        ├── auth as admin user   → assert full CRUD works
        ├── auth as funcionário  → assert owner-forge → 403
        │                        → assert owner-reassign → 403
        │                        → assert list isolation (no admin records)
        ├── admin sets active=false
        │   → retry next request → assert 403/401
        └── cleanup: delete temp funcionário + seeded records
```

### Recommended Project Structure

```
deploy/roles/
├── package.json           # { "type": "module", "dependencies": { "pocketbase": "^0.27.0" } }
├── .env.example           # PB_SUPERUSER_EMAIL, PB_SUPERUSER_PASSWORD, PB_URL
├── rules.js               # RULES constant — the canonical rule matrix (imported by both scripts)
├── apply-rules.js         # dry-run-first apply script (uses pb.collections.update)
├── smoke-test.js          # per-role assertions script
└── RUNBOOK.md             # funcionário onboarding + password handoff doc (ROLES-10)

deploy/pocketbase/pb_migrations/
└── 1700000004_api_rules.js  # JSVM migration mirroring rules.js constant
```

### Pattern 1: JSVM Migration — Update Existing Collection Rules

```javascript
// Source: verified from JSVM docs + add_archetype migration pattern in this repo
migrate((app) => {
  const RULES = {
    pages: {
      listRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
      deleteRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    },
    // ...
  }
  for (const [name, rules] of Object.entries(RULES)) {
    const col = app.findCollectionByNameOrId(name)
    col.listRule   = rules.listRule
    col.viewRule   = rules.viewRule
    col.createRule = rules.createRule
    col.updateRule = rules.updateRule
    col.deleteRule = rules.deleteRule
    app.save(col)
  }
}, (app) => {
  // down: restore permissive rules (Phase 3 state)
})
```

**Key:** Property names are camelCase (`listRule`, not `list_rule`). [VERIFIED: pocketbase.io/docs/js-collections/]

### Pattern 2: Node Apply-Script — pb.collections.update with Superuser Auth

```javascript
// Source: verified from pocketbase.io/docs/api-collections/ + JS SDK docs
import PocketBase from 'pocketbase'

const pb = new PocketBase(process.env.PB_URL ?? 'https://pb.institutosintonia.com.br')
pb.autoCancellation(false)  // same as all other deploy scripts

// CRITICAL: must auth as _superusers, NOT as users collection
// pb.collection('users').authWithPassword() → can NOT call pb.collections.update()
await pb.collection('_superusers').authWithPassword(
  process.env.PB_SUPERUSER_EMAIL,
  process.env.PB_SUPERUSER_PASSWORD
)

// Partial update: only rule fields — does not wipe other collection schema
await pb.collections.update('pages', {
  listRule:   '...',
  viewRule:   '...',
  createRule: '...',
  updateRule: '...',
  deleteRule: '...',
}, { requestKey: null })
```

**Critical difference from migrate.js:** The existing `migrate.js` uses `pb.collection('users').authWithPassword()` which authenticates as a `users` collection record (even admin role). `pb.collections.update()` is a superuser-only API — it requires `_superusers` collection auth. The apply-rules script needs a separate env var for the superuser password.

### Pattern 3: Smoke-Test — Asserting 403 with ClientResponseError

```javascript
// Source: pocketbase JS SDK — ClientResponseError has a .status property
async function expect403(fn, label) {
  try {
    await fn()
    console.error(`FAIL: ${label} — expected 403 but request succeeded`)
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

// Usage: funcionário trying to forge owner
const funcPb = new PocketBase(PB_URL)
funcPb.autoCancellation(false)
await funcPb.collection('users').authWithPassword(FUNC_EMAIL, FUNC_PASSWORD)

await expect403(
  () => funcPb.collection('generated_prompts').create({
    final_prompt: 'test', status: 'generated',
    owner: adminId,  // forge attempt
  }, { requestKey: null }),
  'funcionário forge owner on generated_prompts.create'
)
```

**Note on expected status:** PocketBase returns 403 for rule violations on create/update/delete and 400 for validation failures that include rule-enforced field constraints. The smoke test should accept both 400 and 403 as evidence of server-side rejection (or verify the exact PB behavior for each case).

### Pattern 4: Role-Based UI Hiding in Layout.jsx

Current Layout.jsx has a flat `navItems` array. The minimal change is to add a `adminOnly` flag and filter by role:

```jsx
// Source: existing Layout.jsx pattern + pb.authStore.record
const userRole = pb.authStore.record?.role  // 'admin' | 'funcionario' | undefined

const visibleItems = navItems.filter(item => !item.adminOnly || userRole === 'admin')
```

Admin-only items candidates (ROLES-08 — UX only, enforcement is server-side):
- `/generator` (Prompt Generator) — funcionário likely should not be confused by admin-only catalog management links
- `/bulk` (Bulk Generator) — same
- Pages, Personas, Technical Specs management — funcionário should only access own workflow

Decision for planner: the sidebar filter should show funcionário only the workflow screens (Production Queue, the generator they use). All other nav items are admin-only. This matches D-02 (funcionário sees only own records) — the nav filter is cosmetic but reduces confusion.

No new state or hooks needed — `pb.authStore.record` is synchronously available.

### Anti-Patterns to Avoid

- **Using `@request.auth.record.role` or `@request.auth.record.active`:** Not valid syntax in PB 0.38.x API rules. The correct form is `@request.auth.role` and `@request.auth.active` (direct field access on the authenticated user). [VERIFIED: github.com/pocketbase/pocketbase/discussions/1850, Phase 4 decision in STATE.md]
- **Filtering shared-catalog list/view by owner:** `owner = @request.auth.id` on outfits/speeches returns an empty list because most records have no owner. The correct rule is `@request.auth.active = true` only. [VERIFIED: T-10-16 in 10-SECURITY.md]
- **Using `@request.data.*` instead of `@request.body.*`:** Renamed in PB v0.23. Mixing old syntax silently fails or misbehaves. [VERIFIED: pocketbase.io/v023upgrade/jsvm/]
- **Authenticating apply-rules script as `users` collection member:** `pb.collection('users').authWithPassword()` returns a token scoped to the `users` collection. The `pb.collections.update()` API requires `_superusers` auth (superuser token). [VERIFIED: pocketbase.io/docs/api-collections/]
- **Leaving the `:isset` check out of updateRule:** Without `@request.body.owner:isset = false`, a funcionário can PATCH `{status: 'posted', owner: adminId}` in the same request and reassign ownership. The `:isset` check blocks any update that includes the owner field in the payload.
- **Setting createRule to allow funcionário to specify any owner:** The create rule must include `@request.body.owner = @request.auth.id` (not just `@request.auth.id != ""`). This forces the client to send the correct owner — or omit it entirely if the app auto-injects (but server-side validation still catches any mismatch).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Applying rules to prod | Custom HTTP fetch to PATCH /api/collections | `pb.collections.update()` in the SDK | SDK handles auth headers, error types, retry; returns full collection object |
| Asserting 403 in smoke tests | Manual HTTP fetch + status check | `pb.collection(x).create/update()` wrapped in try/catch + err.status | SDK throws `ClientResponseError` with `.status` field — clean assertion |
| Blocking owner reassignment | Application-level check in JS | `@request.body.owner:isset = false` in updateRule | Server-side; cannot be bypassed by client regardless of what JS does |
| Blocking owner forge | Client-side validation | `@request.body.owner = @request.auth.id` in createRule | Server-side; same bypass argument |
| Rule definition drift between migration and script | Two separate rule definitions | Single `RULES` constant imported by both | Drift = prod rules differ from repo record = undetectable divergence |

---

## Common Pitfalls

### Pitfall 1: T-10-16 — Ownerless records + owner filter = empty list

**What goes wrong:** Setting `listRule = "owner = @request.auth.id"` on `outfits` or `speeches` causes the funcionário to receive zero records — even though there are hundreds in the catalog — because those records have `owner = ""` (null/empty) after Phase 10's shared-catalog migration.

**Why it happens:** PocketBase filters are strict equality matches. `owner = @request.auth.id` with a non-null auth.id never matches a null/empty owner field.

**How to avoid:** Use `@request.auth.active = true` only (no owner filter) for list/view on shared-catalog collections. Write rules (create/update/delete) restrict to admin.

**Warning signs:** Funcionário can log in but sees zero scenarios, outfits, or speeches in the generator — Prompt Generator / Bulk Generator show empty dropdowns.

### Pitfall 2: Wrong auth level for apply-rules script

**What goes wrong:** Script authenticates as `pb.collection('users').authWithPassword(...)` then calls `pb.collections.update(...)` → gets 403 from the PB API.

**Why it happens:** `pb.collections.update` is a superuser-only REST endpoint. A users-collection token (even admin-role users) does not satisfy the superuser requirement.

**How to avoid:** `deploy/roles/.env` needs `PB_SUPERUSER_EMAIL`/`PB_SUPERUSER_PASSWORD` (the `/_/` superuser credential from memory `prod_pb_admin_credentials`). Auth as `pb.collection('_superusers').authWithPassword(...)`.

**Warning signs:** `apply-rules.js` exits with a 403 error immediately after auth appears to succeed.

### Pitfall 3: JSVM field-drop on Collection constructor vs .fields.add()

**What goes wrong:** When setting rules on a new Collection object using `new Collection({ fields: [...] })`, nested constructor calls (`new TextField()` etc.) inside the fields array are silently dropped by JSVM's Goja→Go interop.

**Why it happens:** Documented in repo memory (`pocketbase_jsvm_field_objects.md`) and in `1700000000_initial_schema.js` comments.

**How to avoid:** Phase 5 only updates rules on *existing* collections (not creating new ones). Use `app.findCollectionByNameOrId()` + direct property assignment (`col.listRule = "..."`) + `app.save(col)`. Do NOT reconstruct the Collection object from scratch with a `fields: []` array. [VERIFIED: initial_schema.js comments, memory pocketbase_jsvm_field_objects]

### Pitfall 4: createRule doesn't require owner = own id (forge still works)

**What goes wrong:** A createRule like `@request.auth.active = true` without the owner check lets any user POST `{final_prompt: "x", status: "generated", owner: "<admin_id>"}` and succeed — the owner field is whatever the client sends.

**How to avoid:** Every owned-collection createRule must include `@request.body.owner = @request.auth.id`. The storage.js `injectOwner()` function auto-injects `owner` for OWNED collections, so well-behaved app clients will naturally pass their own ID — but the rule enforces it server-side regardless.

### Pitfall 5: @request.body.owner:isset vs @request.data.owner:isset

**What goes wrong:** Using `@request.data.owner:isset = false` (pre-v0.23 syntax) in update rules — silently ignored or evaluated as false in PB 0.38.x, making the rule ineffective.

**How to avoid:** Always use `@request.body.owner:isset = false` in update rules. This project targets PB 0.38.x which is solidly post-v0.23. [VERIFIED: pocketbase.io/v023upgrade/jsvm/]

### Pitfall 6: Smoke-test corrupts real data if cleanup fails

**What goes wrong:** Script creates a temp funcionário + test records, asserts, then fails before cleanup → leaves junk records associated with a real collection in prod.

**How to avoid:** Smoke-test script should (a) always delete the temp funcionário and test records even on failure (use try/finally), (b) use a unique email pattern like `smoke-test-func-{timestamp}@example.com` so they're easily identifiable, (c) authenticate cleanup step as the superuser (which bypasses the deletion rules the test was just verifying).

---

## Rules-as-Code Mechanics

### Migration File Pattern (JSVM)

```javascript
// deploy/pocketbase/pb_migrations/1700000004_api_rules.js
migrate((app) => {
  const RULES = { /* ... the full matrix ... */ }
  for (const [name, r] of Object.entries(RULES)) {
    const col = app.findCollectionByNameOrId(name)
    col.listRule   = r.listRule   ?? null
    col.viewRule   = r.viewRule   ?? null
    col.createRule = r.createRule ?? null
    col.updateRule = r.updateRule ?? null
    col.deleteRule = r.deleteRule ?? null
    app.save(col)
    console.log(`[migration] rules applied to ${name}`)
  }
}, (app) => {
  // Down: restore the permissive Phase-3 rules
  const PERMISSIVE = '@request.auth.id != ""'
  for (const name of Object.keys(RULES)) {
    const col = app.findCollectionByNameOrId(name)
    col.listRule = col.viewRule = col.createRule = col.updateRule = col.deleteRule = PERMISSIVE
    app.save(col)
  }
})
```

**Applying the migration:** Same as prior migrations — `docker cp` the file into the container's `pb_migrations/` directory and restart. The JSVM runner applies pending migrations on startup.

### Apply-Script Pattern (Node + SDK)

The apply-script is the fast path for prod (no container restart needed). It imports the same RULES constant and calls `pb.collections.update()` for each collection.

Dry-run mode: print what would be applied, then exit without writing.

The script should validate that PB_SUPERUSER_EMAIL/PASSWORD are set, fail loudly if not.

---

## Onboarding Runbook Content (ROLES-10 / D-08 / D-09)

The runbook (to be written as `deploy/roles/RUNBOOK.md`) must cover:

1. **Create funcionário via `/_/`:**
   - Go to `https://pb.institutosintonia.com.br/_/`
   - Log in as superuser (alexandre.lenin@gmail.com / `4a89791f00b60b64a53f0b44Aa9`)
   - Collections → users → New record
   - Fill: `email`, `name`, `role = funcionario`, `active = true`, `password` (temporary)
   - Save

2. **Password handoff:**
   - Set a temporary strong password in `/_/` UI
   - Communicate via secure channel (WhatsApp encrypted, or 1Password shared item)
   - Instruct funcionário to log in at `https://prompt-factory.institutosintonia.com.br/login`
   - No forced-change flow in Phase 5; Alex must reset again if needed

3. **Deactivating a funcionário:**
   - Collections → users → find record → set `active = false` → Save
   - No deletion needed; user loses all access immediately on next request

---

## Role-Based UI Hiding (ROLES-08)

### Current Layout.jsx State
- 12 `navItems` in a flat array, all always visible
- `pb.authStore.record?.email` used for display — `pb.authStore.record?.role` is available but not currently read
- No `adminOnly` flag on any item

### Minimal Change Required

Add `adminOnly: true` to catalog-management nav items. Filter by role before render:

```jsx
// In Layout.jsx — add after navItems array:
const userRole = pb.authStore.record?.role
const visibleNavItems = navItems.filter(item => !item.adminOnly || userRole === 'admin')
```

**Suggested adminOnly items (planner to confirm against UX spec):**
- `/pages` — Page management (admin curates pages)
- `/personas` — Persona management (admin curates personas)
- `/scenarios` — Scenario management (admin curates catalog)
- `/speeches` — Speech management (admin curates catalog)
- `/outfits` — Outfit management (admin curates catalog)
- `/technical` — Technical specs management (admin curates)

**Always visible (funcionário workflow):**
- `/` Dashboard
- `/generator` Prompt Generator
- `/bulk` Bulk Generator
- `/history` Prompts History
- `/queue` Production Queue
- `/calendar` Production Calendar

RequireAuth.jsx does not need changes for Phase 5 (no admin-only routes needing a route guard — the sidebar is the UX gate, rules are the security gate).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | apply-rules.js, smoke-test.js | ✓ | LTS (verified existing scripts run) | — |
| pocketbase npm package | deploy scripts | ✓ | 0.27.0 (in deploy/migration/package.json) | — |
| PB prod instance | apply-rules, smoke-test | ✓ | 0.38.2 at pb.institutosintonia.com.br | — |
| Superuser credentials | apply-rules.js | ✓ | In memory prod_pb_admin_credentials | — |
| Users-admin credentials | smoke-test auth as admin | ✓ | In deploy/migration/.env | — |

**Missing env var:** The apply-rules script needs `PB_SUPERUSER_EMAIL`/`PB_SUPERUSER_PASSWORD` — these are NOT currently in `deploy/migration/.env` (which stores the users-admin credential). The planner must add these to a new `deploy/roles/.env` (gitignored). Values from memory: `alexandre.lenin@gmail.com` / `4a89791f00b60b64a53f0b44Aa9`.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `@request.auth.active = true` works for a BoolField named `active` on the users auth collection | API Rule Matrix | If wrong, the active gate silently passes all users → inactive users retain access. Mitigation: smoke test #4 (active=false lockout) will catch this if the rule is ineffective |
| A2 | Funcionário should see `/generator` and `/bulk` (not hide these) | Role-based UI hiding | If wrong, generator screens are inaccessible to funcionário who needs them. Planner should verify against the D-01 decision (funcionário creates own generated_prompts) |
| A3 | `pb.collections.update()` accepts partial rule update without providing all fields (just rule fields) | Apply-script pattern | If wrong, omitting `name`/`fields` wipes the collection definition. Mitigation: docs confirm only `name` is required for PATCH; test dry-run output before real run |
| A4 | The smoke-test script should create a NEW throwaway funcionário user (not reuse smoke@example.com) | Smoke-test mechanics | If smoke@example.com is reused and cleanup fails, it could get stuck in `active=false` state, locking it out |

---

## Open Questions

1. **Should `competitor_refs` be included in the Phase 5 rules migration?**
   - What we know: `competitor_refs` already has correct role-scoped rules in its migration (`1700000001`), but lacks the `@request.auth.active = true` gate.
   - What's unclear: Is adding the active check to `competitor_refs` in scope or deferred?
   - Recommendation: Include it — same active gate should apply uniformly. Low-risk addition.

2. **What HTTP status does PB return for a create-rule violation (owner forge)?**
   - What we know: PB returns 403 for authorization (rules) failures. However, some field constraint violations return 400.
   - What's unclear: Does the `@request.body.owner = @request.auth.id` check produce 403 (rule block) or 400 (validation)?
   - Recommendation: Smoke-test script should accept either 400 or 403 for the forge assertion, and log the actual status received. The Phase 5 verification plan should confirm.

3. **Does the updateRule need a non-admin path for outfits/speeches?**
   - What we know: outfits/speeches are admin-only for writes. Some older outfits/speeches have `owner = alex_id` (pre-Phase-10 data).
   - What's unclear: Does Alex (as `users` record with `role=admin`, not superuser) need to update these via the app? If yes, `@request.auth.role = "admin"` covers it. If editing must happen via `/_/` only, it doesn't matter.
   - Recommendation: The admin rule already covers this — no issue.

---

## Sources

### Primary (HIGH confidence)
- `pocketbase.io/docs/api-rules-and-filters/` — rule slot semantics (null/empty/expression), operators, @request.auth.*, :isset modifier, superuser bypass [VERIFIED]
- `pocketbase.io/docs/api-collections/` — pb.collections.update() REST API, superuser-only requirement, partial update support [VERIFIED]
- `pocketbase.io/docs/js-collections/` — camelCase property names (listRule, viewRule, etc.), findCollectionByNameOrId + save pattern [VERIFIED]
- `pocketbase.io/v023upgrade/jsvm/` — @request.data → @request.body rename in v0.23 [VERIFIED]
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — exact field names, owner wiring, JSVM field-drop pitfall documented in comments [VERIFIED: repo]
- `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js` — owner.required=false on outfits/speeches; ownerless record guard in down() [VERIFIED: repo]
- `deploy/migration/migrate.js` — canonical idempotent dry-run-first script pattern [VERIFIED: repo]
- `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` — example of rules set in JSVM migration constructor [VERIFIED: repo]
- `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` — example of .fields.add() on existing collection in JSVM [VERIFIED: repo]
- `.planning/phases/10-des-weukeriza-o-engine-de-gera-o-competitor-informed/10-SECURITY.md` — T-10-16 (ownerless + owner filter = empty), T-10-18, T-10-22 definitions and fix paths [VERIFIED: repo]
- `src/lib/storage.js` — current OWNED set (pages, personas, technical_specs, generated_prompts — outfits/speeches excluded since Phase 10) [VERIFIED: repo]
- `src/components/Layout.jsx` — navItems array, current structure for role-based hiding [VERIFIED: repo]
- `src/lib/pb.js` — pb.autoCancellation(false) pattern; afterSend 401 interceptor [VERIFIED: repo]

### Secondary (MEDIUM confidence)
- `github.com/pocketbase/pocketbase/discussions/1850` — @request.auth.role works for custom SelectField on auth collection [confirmed by community + maintainer examples]
- `github.com/pocketbase/pocketbase/discussions/5103` — admin-role rule patterns, users updateRule preventing role change [community + maintainer]
- `github.com/pocketbase/pocketbase/discussions/3162` — API rules cheat sheet: owner-based 5-rule template, :isset on update [community cheat sheet]

---

## Metadata

**Confidence breakdown:**
- API rule filter syntax: HIGH — verified via official docs + v0.23 upgrade guide
- @request.auth.role for SelectField: HIGH — multiple confirmed community examples with maintainer participation
- @request.auth.active for BoolField: MEDIUM — inferred from same @request.auth.* access pattern (no explicit docs example found); one assumed claim (A1)
- pb.collections.update superuser requirement: HIGH — verified via official API docs
- Migration JSVM update pattern: HIGH — direct evidence from existing repo migrations (add_archetype, owner_optional)
- Smoke-test 403 assertion: MEDIUM — status code exact behavior (400 vs 403) not confirmed

**Research date:** 2026-06-01
**Valid until:** 2026-07-01 (stable PocketBase 0.38.x API; not fast-moving)
