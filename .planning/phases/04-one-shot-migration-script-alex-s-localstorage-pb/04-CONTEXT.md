# Phase 4: One-Shot Migration Script (Alex's localStorage → PB) - Context

**Gathered:** 2026-05-28
**Status:** Ready for planning

<domain>
## Phase Boundary

A **server-side Node script** that imports Alex's existing localStorage data (~10 prompts, 160 scenarios, personas, pages, outfits, technical_specs, speeches) into the deployed PocketBase, under his admin account. The import is **idempotent** via the per-collection `legacy_id` unique index (re-running, or running from a second device after success, is a no-op), supports a **`--dry-run`** mode that reports per-collection create/skip counts without writing, and emits an **auditable per-run log**. After the import, admin sees the data in PB with `owner = alex` and `legacy_id` populated.

**Out of scope:** the storage.js refactor (Phase 3, done), per-role API rules / forge-owner hardening (Phase 5), realtime (Phase 6), backup ops (Phase 7). This phase moves data only — it does not change permissions, schema (no new collections), or open WebSockets. Note: SPEC.md §5.5 originally sketched an in-app `/admin/migrate` browser page — that is **superseded**; REQUIREMENTS MIGR-02 and the ROADMAP lock a **server-side Node script**, not a browser page.

</domain>

<decisions>
## Implementation Decisions

### Area 1: Snapshot capture & location (MIGR-01 gate)
- **D-01:** Alex captures his localStorage via a **DevTools console snippet** that dumps all `pf_*` keys to one JSON object, saved to **`deploy/migration/snapshot-alex.json`** and committed (private repo → recoverable, satisfies success-criterion #1 "snapshot stored in repo or known location"). The script reads this file as its input. This capture MUST happen before any cache-clear or device migration. **Not yet captured** — it is the gate for the rest of the phase.

### Area 2: Scenarios source
- **D-02:** The 160 scenarios are **imported from the snapshot**, not re-seeded from `seedData.js`. Rationale: single source of truth (same path as every other collection) and it preserves any manual edits Alex made to scenarios. `seedData.js`/`expandData.js` are NOT used as the import source. Scenarios import with **no `owner`** (shared catalog — SCHEMA-04 / Phase 1 D-08).

### Area 3: Orphan relation handling
- **D-03:** When a `generated_prompts` record references a parent entity (`page_id` / `persona_id` / `scenario_id` / `speech_id` / `outfit_id` / `technical_id`) whose `legacy_id` is absent from the snapshot/import map, the script **skips the entire prompt** and records it in the log for Alex to review. Chosen over null-the-ref (more conservative — a prompt with broken provenance is flagged, not silently degraded) and over abort (no full-run halt on one bad ref).

### Area 4: Migration log (MIGR-04)
- **D-04:** The audit log is a **local JSON file**: `deploy/migration/migration-log-<timestamp>.json`, one per run. Each run records per-collection `source_count`, `imported_count`, `skipped_count`, the list of skipped-prompt `legacy_id`s (with the unresolved ref that caused the skip), and `completed_at`. **No `migration_log` PocketBase collection** — no schema change this phase (MIGR-04 explicitly allows "or equivalent").

### Claude's Discretion (locked unless overridden during planning)
- **D-05 (auth/run context):** Run the Node script from Alex's machine against **prod PB** (`pb.institutosintonia.com.br`), authenticated **as the `alex` admin user** (email/password or admin auth), NOT as superuser. Reason: writes go through the same path as the app, `owner = alex` is set naturally, and current live rules are permissive (`@request.auth.id != ""`). `--dry-run` runs first and Alex reviews the reported counts before the real run (covers CLAUDE.md "validar antes de envio externo" for this external write).
- **D-06 (import order / relation remapping):** Import parents first — `personas`, `pages`, `scenarios`, `outfits`, `technical_specs`, `speeches` — then `generated_prompts` last. Build a `legacy_id → new PB record id` map as parents are created (or fetch existing by `legacy_id` on re-runs) and resolve each prompt relation through it. `pages.persona_id` is also a relation — resolve it in the same pass.
- **D-07 (`legacy_id` derivation + idempotency):** `legacy_id` = the original localStorage record `id` for every collection. Idempotency = before create, look up by `legacy_id`; if a record exists, skip and count it. This is what makes re-runs and second-device runs no-ops (success-criterion #4).
- **D-08 (date handling):** localStorage dates are written into PB `date` fields in a PB-acceptable format (cf. Phase 3 deviation D-09-03 — PB returns `"YYYY-MM-DD 00:00:00.000Z"`). The script normalizes `production_date` / `created_at` / `used_at` on write.
- **D-09 (legacy helper cleanup):** After the migration script lands and proves zero live callers, remove `generateId` / `isSeeded` / `markSeeded` from `prompt-factory/src/lib/storage.js` (the `TODO(phase-4)` markers) and retire `seedData.js` / `expandData.js` if nothing else imports them. This is the Phase-3-deferred cleanup that Phase 4 owns.
- **D-10 (existing canary seeds):** Prod PB currently holds Phase-3 canary seeds (1 persona, 1 page, 1 scenario, 3 prompts — see STATE.md). They have no real `legacy_id` matching the snapshot, so the idempotent import will simply add Alex's real records alongside them. Claude decides during planning whether to delete the canary seeds before/after the run; default = delete them as part of the real run so admin sees only real data.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 4 spec + requirements
- `.planning/ROADMAP.md` Phase 4 section (lines ~111-127) — goal, dependency on Phase 3, the 5 success criteria.
- `.planning/REQUIREMENTS.md` §"Data Migration" — MIGR-01..MIGR-05 (locked requirements). Also §"Schema" SCHEMA-07 (`legacy_id` unique-optional on all collections for idempotency).

### Schema (the contract the script writes against — CRITICAL)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — exact field names per collection, the relation `collectionId` wiring on `generated_prompts` (`page_id`, `persona_id`, `scenario_id`, `speech_id`, `outfit_id`, `technical_id`, `owner`) and `pages.persona_id`, and the `legacy_id` UNIQUE partial indexes (`WHERE legacy_id != ''`) on every collection. The script's payload field names MUST match this file.

### Write-path semantics (mirror these so the import behaves like an in-app write)
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — the `OWNED` set (`pages`, `personas`, `outfits`, `technical_specs`, `speeches`, `generated_prompts`; `scenarios` and `users` excluded) and lazy owner-injection. The script sets `owner = alex` for OWNED collections and omits it for `scenarios`.
- `/home/alex/projects/prompt-factory/src/lib/pb.js` — singleton + `VITE_PB_URL`; the script targets the same PB base URL.

### Source data shape (for understanding the snapshot, NOT as import source)
- `/home/alex/projects/prompt-factory/src/lib/seedData.js` and `expandData.js` — how the 160 scenarios were seeded into localStorage; useful to understand scenario field shapes / `scenario_code` patterns. D-02: import comes from the snapshot, not from these.

### Carried decisions + project context
- `.planning/phases/03-data-layer-refactor-storage-js-wrapper-page-by-page-async/03-CONTEXT.md` — owner-injection (D-08) and the legacy-helper-cleanup deferral that Phase 4 now owns (D-09 here).
- `.planning/phases/01-pocketbase-deploy-schema-first-superuser/01-CONTEXT.md` — `scenarios` has no owner (D-08), `cascadeDelete: false` decisions.
- `.planning/STATE.md` — canary seed inventory (D-10 here), and the note that 7 base collections have permissive `@request.auth.id != ""` rules installed live (not in `pb_migrations/`) — Phase 5 hardens them. Relevant to D-05 auth choice.
- `SPEC.md` §5.5 — original (superseded) browser-page migration sketch; §6 pending decisions. Kept for traceability only.
- `CLAUDE.md` (project root) — operational prefs: operações pequenas, commits atômicos, validar antes de envio externo (gates D-05's dry-run-first), no scope creep.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`pocketbase` JS SDK** — already a dependency in the sibling repo; the Node script can `import PocketBase from 'pocketbase'` and reuse `getFirstListItem({filter})` for `legacy_id` idempotency lookups and `create()` for writes. Same SDK semantics as the app.
- **`legacy_id` UNIQUE partial indexes** (schema) — DB-level guard backing idempotency; even if the script's skip-check races, the unique index prevents duplicates.
- **Phase 3 `storage.js` OWNED set** — copy the canonical owned-collection list rather than re-deriving it.

### Established Patterns
- No new runtime deps; the script is a standalone Node file (likely under `deploy/migration/` alongside the snapshot and logs).
- Dry-run-first then real-run is the project's pattern for external/prod-touching actions (matches CLAUDE.md + Phase 1/8 deploy-gate discipline).

### Integration Points
- Reads `deploy/migration/snapshot-alex.json` (D-01); writes `deploy/migration/migration-log-<timestamp>.json` (D-04).
- Targets prod PB at the `VITE_PB_URL` host; authenticates as `alex` (D-05).
- Touches the sibling repo only for the D-09 cleanup (storage.js legacy helpers, seedData/expandData retirement) — separate atomic commits there.

</code_context>

<specifics>
## Specific Ideas

- Skipped-prompt log entries (D-03) should name the specific unresolved ref (e.g. `scenario_id=<legacy_id>`) so Alex can fix the snapshot and re-run — the re-run picks up only the previously-skipped records (idempotency).
- The `--dry-run` output (D-05) is the artifact Alex approves before the real write; format it as a per-collection count table so it's scannable.

</specifics>

<deferred>
## Deferred Ideas

- A reusable/generic import framework for future data loads — not needed; this is a genuine one-shot. Keep the script simple and self-contained.
- A `migration_log` PocketBase collection with admin-UI auditability — rejected for v1 (D-04); revisit only if migrations become recurring.
- Adding `owner` per-user forks of scenarios — out of scope (scenarios stay shared per Phase 1 D-08); would be a v2 multi-tenancy concern.

None of the above belong in Phase 4.

</deferred>

---

*Phase: 04-one-shot-migration-script-alex-s-localstorage-pb*
*Context gathered: 2026-05-28*
