# Phase 5: Roles + API Rule Hardening - Context

**Gathered:** 2026-06-01
**Status:** Ready for planning

<domain>
## Phase Boundary

The two-role model (`admin` / `funcionario`) is enforced **server-side by PocketBase API rules**. The five-rule matrix (list/view/create/update/delete) is explicitly set on every collection — no rule silently empty/admin-only by accident, never public. Clients cannot forge or reassign `owner`; inactive users lose access without being deleted. The shared ownerless catalog (`scenarios`, `outfits`, `speeches`) is scoped by role, closing the carried-in gaps **T-10-18** and **T-10-22**.

**Collection landscape (current prod state):**
- **Owned (have `owner` field):** `pages`, `personas`, `technical_specs`, `generated_prompts` (this is the current `OWNED` set in `storage.js` — Phase 10 removed `outfits`/`speeches` from it).
- **Shared ownerless catalog:** `scenarios`, `outfits`, `speeches`.
- **`users`** (built-in) with `role` (enum admin/funcionario) + `active` (bool).

**Current rules state:** all 7 base collections carry permissive `@request.auth.id != ""` rules **installed live in the admin UI via API — NOT in the repo** (`pb_migrations/` only holds the initial schema + `competitor_refs`). Phase 5 inherits these and hardens them.

**In scope:** ROLES-01..ROLES-10 — the rule matrix, owner-forge/reassign hardening, `active` enforcement, role-scoped shared catalog, role-based UI hiding (UX only), per-role smoke tests, and the minimal `/_/`-based funcionario onboarding + password-handoff runbook.

**Out of scope (this phase):** the in-app `/admin/users` management page and the `must_change_password` force-change flow (split into a new phase — see Deferred Ideas); realtime (Phase 6); any schema change beyond what rules need (catalog stays ownerless — no `operation`/visibility field, single-operation model confirmed).

</domain>

<decisions>
## Implementation Decisions

### Funcionário capability model (SPEC §6.4 — blocking decision RESOLVED)
- **D-01:** Funcionário **creates and operates only its own `generated_prompts`** — create with `owner = @request.auth.id`; update/delete only its own. Admin sees and manages all. (Resolves the blocking SPEC §6.4 in favor of the recommended "funcionario runs own pipeline".)
- **D-02:** For owned collections (`pages`, `personas`, `technical_specs`, `generated_prompts`), **funcionário sees/edits only its own records** (list/view filtered by `owner = @request.auth.id`). Per-owner isolation.
- **D-03:** **Admin has full CRUD over every collection and every user's records** (ROLES-01). The list/view/update/delete rules grant admin a blanket pass: `@request.auth.role = "admin" || owner = @request.auth.id` shape on owned collections.
- **D-04:** **Every rule additionally requires `@request.auth.active = true`** (ROLES-06) — a deactivated user (admin or funcionario) loses all access without being deleted. Use `@request.auth.role` / `@request.auth.active`, NOT `.record.*` (PB 0.38.x non-superuser auth context — carried from Phase 4).

### Shared catalog access (criterion #6, closes T-10-18 / T-10-22)
- **D-05:** `scenarios`, `outfits`, `speeches` are **read-only for funcionário** (list/view: any active authed user; create/update/delete: admin only). Admin curates the catalog; funcionário consumes it to generate prompts. Aligns with SPEC §6.3 ("admin cura, funcionário read-only").
- **D-06:** **Single-operation model confirmed.** All of Alex's funcionários share the one catalog with no isolation between them. T-10-18/22 are closed purely by role-scoped rules (read-only for funcionario) — **no new `operation`/`visibility` field** is added. (Multi-catalog isolation would be near-multi-tenant — explicitly out of scope, v2.)

### Users collection rules (ROLES-05)
- **D-07:** `users.create` is **admin-only** (public signup stays disabled — no self-service signup). List/view/update/delete on `users` scoped so funcionário cannot read/modify other users; admin manages all.

### Onboarding & password handoff (ROLES-10 — Phase 5 minimal)
- **D-08:** For Phase 5, Alex creates a funcionário **via the PocketBase admin UI (`/_/`)**: a `users` record with `role=funcionario`, `active=true`, and a temporary password. **No in-app user-management page in this phase.**
- **D-09:** Password handoff is **out-of-band** (Alex sets the temp password in `/_/` and communicates it via a secure channel — 1Password/WhatsApp). No forced password-change flow in Phase 5 (that ships with the deferred in-app UI phase). Self-service reset stays v2 (AUTH-V2-03). **Document this in a runbook** (success criterion #5: password-handoff flow works end-to-end).

### Rules as code & application mechanic (SCHEMA-08)
- **D-10:** The hardened rules' **source of truth is a versioned `pb_migrations/` file** in the repo (recoverable on rebuild, reviewable in PR). This closes the current "rules live-only / not in repo" risk.
- **D-11:** Rules are **applied to prod via an idempotent Node script in `deploy/`** (admin API), **dry-run-first** then apply — same pattern as the Phase 3 permissive-rule install and `deploy/migration/migrate.js`. Works without a container rebuild. **Planner reconciliation note:** the `pb_migrations/` file and the API apply-script must declare the *identical* rule set — keep one canonical definition (ideally the migration file) and have the script mirror it, so they cannot drift.

### Per-role smoke tests (ROLES-09)
- **D-12:** Smoke tests are a **committed Node script in `deploy/`** that logs in as admin and as funcionário (real tokens) and asserts the Roles-gate success criteria: funcionário forging `owner=<admin_id>` → 403; same record with own/no owner → succeeds; funcionário PATCHing own record to reassign `owner` → 403; `active=false` blocks subsequent calls; funcionário cannot see admin's prompts via list/view/realtime. Same style as the deploy/migration scripts; dry-run-safe / read-mostly.

### Claude's Discretion
- Exact filter-string syntax for each of the 5 rules per collection (planner derives from D-01..D-07; e.g. owned-collection list rule `@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)`).
- File names/structure for the rules migration, the apply script, the smoke-test script, and the runbook.
- Whether the smoke-test script seeds a throwaway funcionário + records or reuses existing ones (must clean up after; must not corrupt Alex's real data).
- Role-based UI hiding (ROLES-08): which sidebar items/buttons/routes the funcionário role hides (UX only — real enforcement is the rules). Planner maps against the existing `Layout.jsx` sidebar.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 5 spec + requirements
- `.planning/ROADMAP.md` (Phase 5 section) — goal, the 6 success criteria (Roles gate), the carried-in security gaps T-10-18/T-10-22 and their fix path.
- `.planning/REQUIREMENTS.md` §"Roles & API Rules" — ROLES-01..ROLES-10 (locked requirements). Also §"Schema" SCHEMA-08 (schema-as-code in `pb_migrations/`).

### Carried-in security gaps (the gaps this phase must close)
- `.planning/phases/10-des-weukeriza-o-engine-de-gera-o-competitor-informed/10-SECURITY.md` — T-10-16 (ownerless outfits + owner-filtered rule pitfall), T-10-18 (ownerless outfits leak to employees), T-10-22 (ownerless speeches/outfits visible to any authed user). All accepted in Phase 10 *because single-user*; Phase 5 closes them.

### Schema (the contract the rules are written against — CRITICAL)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — exact field names, the `owner` relation wiring, `role`/`active` fields on `users`, the relation `collectionId`s. Rules reference these field names.
- `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js` — `owner.required = false` on `outfits`/`speeches` (Phase 10) — why those two are now ownerless shared catalog.

### Apply-path & test patterns to mirror
- `deploy/migration/migrate.js` — canonical idempotent, dry-run-first Node script targeting prod PB via `PB_URL` env; the apply-rules script and smoke-test script follow this shape (`pb.autoCancellation(false)`, `requestKey: null` on writes — cf. T-10-09).
- `.planning/phases/03-data-layer-refactor-storage-js-wrapper-page-by-page-async/03-02-SUMMARY.md` — the permissive `@request.auth.id != ""` rule-install script (live-instance-only); Phase 5 replaces these rules. If PB is rebuilt before Phase 5, this is the script to know about.

### App code (sibling repo where UI changes land): `/home/alex/projects/prompt-factory/`
- `src/lib/storage.js` — the `OWNED` set (`pages`, `personas`, `technical_specs`, `generated_prompts`) and the lazy owner-injection; the Phase-5 update rule rejects owner reassignment (comment at `:79-82` already anticipates this).
- `src/lib/pb.js` — singleton; `beforeSend` 401 interceptor; `@request.auth` context comes from the user token.
- `src/components/Layout.jsx` — sidebar; where role-based hiding (ROLES-08) is applied.
- `src/components/RequireAuth.jsx` — route guard; admin-only routes (if any) gate here.
- `src/pages/ProductionQueue.jsx` — the owner-filtered `generated_prompts` view; funcionário must see only own (and realtime in Phase 6 must respect the same scoping).

### Prod data access (for applying rules + running smoke tests)
- PB: `https://pb.institutosintonia.com.br` — superuser + users-admin credentials in memory `prod-pb-admin-credentials` + `deploy/migration/.env` (gitignored).

### Project conventions
- `CLAUDE.md` (project root) — operações pequenas, commits atômicos, **validar antes de envio externo** (gates D-11's dry-run-first on prod rule changes), no scope creep, single-tenant Alex only.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`deploy/migration/migrate.js`** — idempotent dry-run-first Node + PB SDK pattern; copy its scaffold for both the apply-rules script and the smoke-test script.
- **Phase 3 permissive rule-install script** (in 03-02-SUMMARY) — the exact set of collections + the rule slots to overwrite; Phase 5 hardens the same slots.
- **`storage.js` `OWNED` set** — the canonical owned-collection list (`pages`, `personas`, `technical_specs`, `generated_prompts`); rules treat these per-owner, the rest (`scenarios`/`outfits`/`speeches`) as shared read-only.
- **`pb_migrations/` schema-as-code** — established pattern for committing PB config (D-10 adds a rules migration here).

### Established Patterns
- `@request.auth.role` / `@request.auth.active` (NOT `.record.*`) for non-superuser auth context in PB 0.38.x (Phase 4 decision in STATE.md).
- Mass/script writes always `pb.autoCancellation(false)` + `requestKey: null` (T-10-09; "Salvar Todos saves only 3" bug).
- Dry-run-first → human review → apply, for any prod-touching action (CLAUDE.md + Phase 1/8 deploy-gate discipline).
- Owner-injection lives in `storage.js` for OWNED collections; the create rule must enforce `@request.body.owner = @request.auth.id` server-side regardless (ROLES-03), and the update rule `@request.body.owner:isset = false` (ROLES-04).

### Integration Points
- Rules migration → new file under `deploy/pocketbase/pb_migrations/`.
- Apply script + smoke-test script → `deploy/` (likely a new `deploy/roles/` or alongside `deploy/migration/`).
- Sibling repo `prompt-factory/`: `Layout.jsx` (role-based sidebar hiding, ROLES-08), possibly `RequireAuth.jsx` for admin-only routes. Separate atomic commits there.
- Runbook (ROLES-10 password handoff) → a markdown doc in the repo (README section or `deploy/` runbook).

</code_context>

<specifics>
## Specific Ideas

- The shared-catalog read-only rule must let funcionário **list/view the FULL catalog** (they need all scenarios/outfits/speeches to generate prompts) — the only restriction is no create/update/delete. This is what closes criterion #6 without starving the generator. (Watch T-10-16: an owner-filtered rule on an ownerless collection returns an empty list — do NOT apply owner filters to `scenarios`/`outfits`/`speeches`.)
- Smoke-test assertions map 1:1 to ROADMAP success criteria #2–#5; write them in that order so the test output reads as a Roles-gate checklist.
- Exported collections JSON (criterion #1) should be captured as evidence showing all 5 rules explicitly set on every collection — none silently empty.

</specifics>

<deferred>
## Deferred Ideas

- **In-app user management + force password change → NEW PHASE (Alex chose to split this out of Phase 5).** Captured specs for that phase:
  - Page `/admin/users` (admin-only route guard) that can: **create funcionário** (name, email, temp password, role=funcionario), **toggle `active`** (true/false, no delete — ROLES-06), **reset password** (admin-generated temp), **list users** (table: name, role, active).
  - **Force password change on first login:** a boolean field `must_change_password` on `users` (default `true` on create); after login, `RequireAuth` checks the flag and redirects to `/change-password`; after a successful change, set it `false`.
  - This was deferred from Phase 2 ("phase 5 ou v2") and now gets its own phase to keep Phase 5 focused on the security gate. Add via `/gsd-phase add`.
- Self-service password reset (email-based) — v2 (AUTH-V2-03).
- Multi-catalog / per-operation isolation of the shared catalog — v2 multi-tenancy (MT-V2-01); out of scope by D-06 (single-operation).
- Captcha / rate limit on `/login` — noted in Phase 2 deferred as "phase 5 hardening"; PB v0.38 has native rate limiting (configure in admin UI if desired) — not a code deliverable, leave to ops config unless Alex flags it.

</deferred>

---

*Phase: 5-roles-api-rule-hardening*
*Context gathered: 2026-06-01*
