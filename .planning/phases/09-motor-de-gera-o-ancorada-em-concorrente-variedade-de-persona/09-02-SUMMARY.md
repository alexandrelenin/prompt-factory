---
phase: 09-motor-de-gera-o-ancorada-em-concorrente-variedade-de-persona
plan: "02"
subsystem: pocketbase-data
tags: [import, competitor-refs, pocketbase, idempotency, dataset]
dependency_graph:
  requires:
    - competitor_refs collection in PocketBase (plan 09-01)
    - deploy/competitor-import/competitor-data.json (plan 09-01)
  provides:
    - 373 records in competitor_refs (live on prod)
    - import-competitor-refs.js (reusable idempotent import script)
  affects:
    - Phase 10+ (motor de geração usa competitor_refs para contexto de fala)
tech_stack:
  added:
    - node:crypto createHash (SHA-256 slice for idempotency key)
  patterns:
    - Sequential loop + pb.autoCancellation(false) (mirrors migrate.js)
    - text_hash as upsert key (getFirstListItem + create)
    - requestKey:null on all PB SDK calls in loop
    - Audit log JSON per run
key_files:
  created:
    - deploy/competitor-import/import-competitor-refs.js
    - deploy/competitor-import/import-log-1780098598978.json
    - deploy/competitor-import/import-log-1780098708525.json
    - deploy/competitor-import/package-lock.json
  modified:
    - deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js
decisions:
  - "API rule syntax: @request.auth.role = 'admin' (not @request.auth.record.role) — PB 0.38.x behavior for non-superuser auth context"
  - "Count is 373 (327 descriptions + 46 transcriptions) — plan's 379 was the research estimate, 09-01 corrected to actual"
  - "Idempotency verified via second run showing imported=0 skipped=373 and sqlite3 COUNT(*) = 373 in container"
metrics:
  duration: "~25 minutes (including API rule debug)"
  completed: "2026-05-29"
  tasks_completed: 2
  files_created: 4
  files_modified: 1
---

# Phase 09 Plan 02: competitor_refs Import Script + Production Data Load Summary

**One-liner:** Idempotent Node.js ESM import script mirrors migrate.js pattern (autoCancellation(false), requestKey:null, textHash SHA-256 slice-16), executed against prod PocketBase loading 373 competitor reference records (327 descriptions + 46 transcriptions) with idempotency verified on second run.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Criar script import-competitor-refs.js | e645fee | deploy/competitor-import/import-competitor-refs.js |
| 2a | Fix API rule bug (deviation) | a997527 | deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js |
| 2b | Executar import real run (373 registros) | fc87941 | import-log-1780098598978.json, import-log-1780098708525.json |

## Verification Results

1. Structural check (5 patterns): `autoCancellation(false)`, `text_hash`, `DRY_RUN`, `requestKey: null`, `upsertRef` — all present
2. Dry-run output: `imported=373 skipped=0 total=373 dry_run=true`
3. Real run log (`import-log-1780098598978.json`): `imported=373 skipped=0 dry_run=false`
4. Idempotency run log (`import-log-1780098708525.json`): `imported=0 skipped=373 dry_run=false`
5. `sqlite3 /app/pb_data/data.db 'SELECT COUNT(*) FROM competitor_refs;'` → `373`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] API rule @request.auth.record.role fails for non-superuser in PB 0.38.x**

- **Found during:** Task 2 (first real run attempt returned 400 on every create)
- **Issue:** Migration `1700000001_competitor_refs.js` used `@request.auth.record.role = "admin"` for createRule/updateRule/deleteRule. In PocketBase 0.38.x, `@request.auth.record` is not available in the filter eval context for regular user auth tokens. The correct syntax is `@request.auth.role = "admin"` (direct field access on the auth record, without the `.record` intermediate).
- **Diagnosis:** Superuser create succeeded (bypasses rules). Temporarily setting createRule to `@request.auth.id != ""` confirmed user token was valid. Systematic test of alternative rule syntaxes identified `@request.auth.role = "admin"` as working.
- **Fix:** PATCH `/api/collections/competitor_refs` via superuser to update createRule/updateRule/deleteRule to correct syntax. Updated migration file for future reprovisioning.
- **Files modified:** `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` (commit a997527)
- **Prod collection updated:** Yes — PATCH applied directly, no container restart needed.

## Known Stubs

None — this plan creates only data import infrastructure and raw data records. No UI components.

## Threat Flags

None — no new network endpoints. The import script runs locally against the existing PB API, using authenticated requests (admin role). Credentials passed via env vars only (T-09-04 mitigated).

## Self-Check: PASSED

- `deploy/competitor-import/import-competitor-refs.js` — EXISTS (e645fee)
- `deploy/competitor-import/import-log-1780098598978.json` — EXISTS (fc87941)
- `deploy/competitor-import/import-log-1780098708525.json` — EXISTS (fc87941)
- `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` — MODIFIED (a997527)
- commit e645fee — EXISTS
- commit a997527 — EXISTS
- commit fc87941 — EXISTS
- competitor_refs count — 373 (sqlite3 verified in container)
- Idempotency — VERIFIED (imported=0 skipped=373 on second run)
