---
phase: 09-motor-de-gera-o-ancorada-em-concorrente-variedade-de-persona
plan: "01"
subsystem: pocketbase-schema
tags: [migration, competitor-refs, pocketbase, dataset]
dependency_graph:
  requires: []
  provides:
    - competitor_refs collection in PocketBase (live on prod)
    - competitor-data.json dataset (373 refs)
  affects:
    - deploy/competitor-import/import-competitor-refs.js (plan 09-02, not yet created)
tech_stack:
  added: []
  patterns:
    - Plain-object fields in new Collection (JSVM safe)
    - text_hash (SHA-256 slice) as idempotency key
    - Node.js readFileSync + line-by-line accumulator to extract ESM array literals
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js
    - deploy/competitor-import/competitor-data.json
    - deploy/competitor-import/package.json
  modified: []
decisions:
  - "Counts: actual file has 327 descriptions + 46 transcriptions = 373 total (research estimated 379; verified by counting in source)"
  - "text_hash field added to collection for robust idempotency key (avoids filtering by 600-char text strings)"
  - "API rules embedded in migration (not deferred to Phase 5) so collection is secure on creation"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-29"
  tasks_completed: 2
  files_created: 3
---

# Phase 09 Plan 01: competitor_refs Schema + Weuker Dataset Summary

**One-liner:** PocketBase collection `competitor_refs` (shared catalog, 5 fields, UNIQUE index on text_hash, admin-only write rules) created via migration applied to prod druska container, plus 373-record JSON dataset extracted from the Weuker snapshot.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Migration schema-as-code competitor_refs | d5cc663 | deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js |
| 2 | Extrair dataset do Weuker para competitor-data.json | 07bceef | deploy/competitor-import/competitor-data.json, deploy/competitor-import/package.json |

## Verification Results

1. `curl -s https://pb.institutosintonia.com.br/api/health` → `{"message":"API is healthy.","code":200,"data":{}}`
2. GET `/api/collections/competitor_refs` (superuser auth) → `name: competitor_refs, type: base, 6 fields (id + 5 custom), listRule: @request.auth.id != "", createRule: @request.auth.record.role = "admin"`
3. Indexes confirmed: `CREATE UNIQUE INDEX idx_competitor_refs_text_hash ... WHERE text_hash != ''` + `CREATE INDEX idx_competitor_refs_type`
4. `node -e "..."` → `327 46` (descriptions + transcriptions)
5. `git log --oneline -3` → shows both commits (d5cc663, 07bceef)

## Deviations from Plan

### Dataset count discrepancy

**Rule 1 — corrected research assumption**
- **Found during:** Task 2
- **Issue:** Research claimed 331 descriptions + 48 transcriptions = 379 total. Actual count by line-by-line parse of source file: 327 descriptions + 46 transcriptions = 373 total.
- **Fix:** Used actual counts. The JSON contains 373 real strings with zero nulls. Commit message documents the discrepancy.
- **Files modified:** deploy/competitor-import/competitor-data.json (commit 07bceef)

## Known Stubs

None — this plan creates only schema and raw data. No UI components, no import script (plan 09-02).

## Threat Flags

None — no new network endpoints introduced. The `competitor_refs` collection was already in the threat model (T-09-03 mitigated: admin-only write rules applied in migration).

## Self-Check: PASSED

- `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` — EXISTS
- `deploy/competitor-import/competitor-data.json` — EXISTS
- `deploy/competitor-import/package.json` — EXISTS
- commit d5cc663 — EXISTS (`git log --oneline -3` confirmed)
- commit 07bceef — EXISTS (`git log --oneline -3` confirmed)
- competitor_refs collection — LIVE at pb.institutosintonia.com.br (API verified)
