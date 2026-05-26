---
phase: 01-pocketbase-deploy-schema-first-superuser
plan: "03"
subsystem: deploy
tags: [pocketbase, schema, migration, jsvm, sqlite, infra]
dependency_graph:
  requires:
    - "plan 01-02 (superuser exists in /app/pb_data persistent volume)"
  provides:
    - deploy/pocketbase/pb_migrations/1700000000_initial_schema.js
    - deploy/pocketbase/checks/05-schema-snapshot.sh
    - "deploy/pocketbase/README.md (## Schema Apply + Schema Trade-offs + post-v1 workflow + After container recreation)"
    - "8 collections live in /app/pb_data/data.db with D-04/05/06/07/08 invariants"
  affects:
    - "plan 01-04 (Bind Subdomain + Run Deploy Gate — needs schema in place to be useful)"
    - "phase 02 (Auth + Roles) and phase 03 (Data layer) — consume these field shapes verbatim"
tech_stack:
  added: []
  patterns:
    - "JS migrations with plain field objects + explicit type strings (the format pocketbase migrate collections emits — Goja interop preserves it)"
    - "Existing-collection extension via users.fields.add(new SelectField(...)) (Go-side extracts on add)"
    - "Schema-as-code source of truth in pb_migrations/, hand-authored for initial seed (D-02 revised), admin-UI → export for subsequent edits"
    - "Operational-discipline replacement for missing PB schema-level restrict/setNull (D-06/D-03 revised)"
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000000_initial_schema.js
    - deploy/pocketbase/checks/05-schema-snapshot.sh
  modified:
    - deploy/pocketbase/README.md
---

# Plan 01-03 Summary — Schema Migration (8 collections)

## What was built

1. **`deploy/pocketbase/pb_migrations/1700000000_initial_schema.js`** — single hand-authored JS migration that extends the built-in `users` collection with `role`/`active`/`legacy_id` and creates the 7 data collections: `personas`, `pages`, `scenarios` (no owner per D-08), `outfits`, `technical_specs`, `speeches`, `generated_prompts`. Status enum locked to `['generated','video_ready','posted']` (D-04). Every relation `cascadeDelete: false`. Indexes per D-07: unique `legacy_id` on all 8, `owner` on the 6 owned, `status` on `generated_prompts`. Down migration reverses in dependency order and strips the users extension fields. File header cites D-02 revised, the D-06/D-03 operational-discipline framing, and the verbatim future-edit policy.

2. **`deploy/pocketbase/checks/05-schema-snapshot.sh`** — pure-shell authenticated probe (no jq). POSTs `/api/collections/_superusers/auth-with-password`, then GETs `/api/collections/<name>` for each expected collection. Asserts the 8 names, owner+legacy_id on the 6 owned, no owner on scenarios, generated_prompts.status select with the D-04 enum values. Reusable in Phase 7 restore drill against a scratch container (per D-13).

3. **`deploy/pocketbase/README.md`** appended with four new subsections of `## Schema Apply (D-02)`:
   - the docker cp + restart runbook (handles both "repo on druska" and "scp from workstation" paths)
   - `### Schema Trade-offs (v1)` — explicit operational-discipline disclosure for D-06 (user deletion) and D-03 (persona deletion); names a future JSVM hook escape valve
   - `### How to add a schema change AFTER v1` — admin-UI → `pocketbase migrate collections` → `docker cp` back to repo
   - `### After container recreation` — D-14 recovery: `docker cp deploy/pocketbase/pb_migrations/. "$CTR":/app/pb_migrations/`

## Live state after handoff

Executed end-to-end on druska under the standing druska/Coolify authorization (see project memory `handoffs_vs_direct_execution.md`):

- Container `355d590276bd` healthy, image `ghcr.io/coollabsio/pocketbase:0.38.2`.
- `/app/pb_migrations/1700000000_initial_schema.js` copied in (the directory did not exist on the image — created via `docker exec mkdir -p` before `docker cp`; deviation D2 below).
- `docker restart` applied the migration. Logs show exactly:
  ```
  [migration 1700000000_initial_schema] applying initial 8-collection schema
  [migration 1700000000_initial_schema] applied: 8 collections (users extended + 7 created)
  ```
- `docker logs --since 60s | grep -iE 'error|panic|fail' | grep -v 'previously applied'` → empty.
- `_collections` table (sqlite3 inspection of `/app/pb_data/data.db`):
  - 8 user-level collections present: `generated_prompts`, `outfits`, `pages`, `personas`, `scenarios`, `speeches`, `technical_specs`, `users`.
  - `users.role`: select, required, values=`['admin','funcionario']`.
  - `users.active`: bool, required.
  - `users.legacy_id`: text, max=255, not required.
  - `scenarios.fields` field names: `id, scenario_code, scenario_name, scenario_description, persona_id, environment_type, time_of_day, visual_mood, status, legacy_id` — **no owner** (D-08 confirmed).
  - `generated_prompts.status`: type=select, required=True, values=`['generated','video_ready','posted']` (D-04 confirmed).
  - `pages.owner`: relation, required=True, maxSelect=1, cascadeDelete=false, collectionId=`_pb_users_auth_` (users built-in id; confirms relation wiring).
  - Indexes:
    - `users`: idx_users_legacy_id (+ PB built-ins)
    - `pages`, `personas`, `outfits`, `technical_specs`, `speeches`, `generated_prompts`: idx_<name>_legacy_id + idx_<name>_owner
    - `scenarios`: idx_scenarios_legacy_id only (no owner index — D-08 confirmed)
    - `generated_prompts`: + idx_generated_prompts_status (D-07 confirmed)
- `_superusers` count = 1 (superuser persisted across restart).
- Re-run of check 01 (`/api/health` via docker exec) → PASS.
- `/api/collections/_superusers/records?perPage=1` returns HTTP 403 — the same signal `04-superuser-login-page.sh` interprets as PASS ("superuser exists, /_/ would show login page").

## Deviations

**D1 — Plan verify grep `owner` count assertion was over-specified.** The plan's automated verify block included `AUDIT=$(grep -v -E "^\\s*(//|\\*|/\\*|$)" ... | grep -c "owner") && [ "$AUDIT" -eq 6 ]`. The actual file has 12 non-comment `owner` matches (6 `name: "owner"` field definitions + 6 index strings like `idx_pages_owner` that reference the column). The semantic intent — *exactly 6 owned collections define an owner field, scenarios defines none* — is fully met and verified directly: `grep -c 'name: "owner"'` is exactly 6, and `awk '/name: "scenarios"/,/^  }\);/'` over the file yields zero `owner` references in the scenarios block. The index strings were an unintended pollutant in the literal `grep -c` count; the planner's grep should have anchored on `name: "owner"` to be tight. Recording so future plan-writers can scope similar counts more precisely.

**D2 — `/app/pb_migrations/` did not exist on the running container; created it before `docker cp`.** The coollabsio v0.38.2 image ships with `/app/pocketbase`, `/app/pb_data` (mount target), `CHANGELOG.md`, `LICENSE.md` — no `pb_migrations` directory. PocketBase auto-creates `<data-dir>/../pb_migrations` only when it has a migration to run or when invoked with `--migrationsDir`. Solution applied: `docker exec "$CTR" mkdir -p /app/pb_migrations` then `docker cp` then `docker restart`. The directory is on the ephemeral container layer, so it gets wiped on container recreation — this is exactly the case the README §"After container recreation" recovery procedure addresses. No code change needed; the runbook already covers it. The README's apply runbook should be considered to implicitly require `mkdir -p` before the first `docker cp` on a fresh container — adding a small note to plan 04 or to the README is a nice-to-have but not load-bearing.

**D3 — First apply silently dropped all fields except `id`; rewrote and re-applied.** The first version of the migration used `new TextField({...})`, `new RelationField({...})`, etc. nested inside `new Collection({ fields: [<instances>] })`. The migration logged `applied: 8 collections` and committed the `_migrations` row, but inspection of `_collections.fields` showed every freshly-created collection contained ONLY the system `id` field. Root cause: PocketBase v0.38 Goja → Go interop loses the Go-side field-type reference when field-type-constructor instances are nested inside another Goja object's `fields:` array. The `users.fields.add(new SelectField(...))` path (existing-collection extension) DID survive because the Go side extracts the field as it is added to the FieldsList. Recovery: `docker exec -i "$CTR" /app/pocketbase migrate down 1 <<< "y"` cleanly reverted (the down function deletes the empty collections and strips the users extensions); rewrote the migration using **plain JS object literals with explicit `type:` strings** (the format `pocketbase migrate collections` emits from the admin UI); re-applied. Second apply materialized all fields correctly (verified above). Two commits on `main` reflect the trail: `8fe74f7` (initial author) and `0ff56d4` (the interop fix). The file header now calls out this format requirement explicitly so future hand-edits avoid the same trap. No CONTEXT.md change needed — this is a Goja-interop quirk, not a decision change.

**D4 — Check 05 was not run end-to-end against the API.** Running `05-schema-snapshot.sh` requires the v1 superuser password (held only in Alex's 1Password vault per D-11), which the agent does not have. After Alex's confirmation in this session ("Finalize on DB-level evidence"), the equivalent proof was taken directly from `/app/pb_data/data.db` via sqlite3 (the source the API reads from) — see "Live state after handoff" above. This is strictly more granular evidence than check 05 itself emits. Check 05 remains in the repo for Phase 7's restore drill, where the password environment is set up anyway, and for any future re-verification Alex chooses to run. **Open follow-up:** Alex can run check 05 himself with `PB_SUPERUSER_EMAIL=… PB_SUPERUSER_PASSWORD=…` whenever he wants to attach the literal `PASS: all 8 collections present with required fields and indexes` line to this SUMMARY — it is not on the critical path for moving to plan 01-04.

## Decisions reaffirmed (no changes)

- D-02 revised (initial seed = hand-authored; subsequent = admin-UI export) — encoded in file header + README §"How to add a schema change AFTER v1".
- D-03 revised (scenarios.persona_id cascadeDelete=false; stale persona_id tolerated) — encoded in migration field comment + README §"Schema Trade-offs (v1)".
- D-04 (status enum exactly {generated, video_ready, posted}) — encoded + DB-verified.
- D-05 (every collection has unique legacy_id) — encoded + DB-verified (8/8 unique indexes).
- D-06 revised (owner cascadeDelete=false, required=true; operational discipline replaces DB-level restrict) — encoded in migration field comments + README §"Schema Trade-offs (v1)".
- D-07 (indexes: legacy_id unique on all; owner on owned; status on generated_prompts) — encoded + DB-verified.
- D-08 (scenarios has NO owner; shared catalog) — encoded + DB-verified.
- D-09 (no subdomain bound yet) — still holds; plan 01-04 binds it, gated on explicit Alex re-approval for the Cloudflare scope.
- D-14 (container recreation wipes /app/pb_migrations) — encoded in README §"After container recreation"; deviation D2 above is a live example of this concern.

## What plan 04 needs from here

- Schema is live; the admin UI under `/_/` will show the 8 collections once a subdomain is bound. The visual cross-check from plan 04 step 4 will pass.
- `checks/05-schema-snapshot.sh` is reusable in `run-all.sh` (plan 04 task 2) as long as the runner exports `PB_SUPERUSER_EMAIL` + `PB_SUPERUSER_PASSWORD`.
- The Bind Subdomain runbook + Cloudflare grey-cloud DNS record (plan 04) remain explicitly gated on Alex's re-approval per CLAUDE.md — not implicitly authorized by the wave 3 go-ahead.
