---
phase: 15-catalog-expansion
plan: "01"
subsystem: schema+ui
tags: [pocketbase, migration, react, outfits, scenarios, dress_code, catalog]
dependency_graph:
  requires: []
  provides: [dress_code field on outfits, categoria_variedade field on scenarios]
  affects: [Phase 16 coherence (D-15-05 — formality/dress_code alignment)]
tech_stack:
  added: []
  patterns: [JSVM migration Technique B (fields.add on existing collection), idempotent up-path, required:false for existing records]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000009_catalog_expansion_fields.js
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Outfits.jsx
    - /home/alex/projects/prompt-factory/src/pages/Scenarios.jsx
decisions:
  - "Migration numbered 1700000009 (1700000008 was already taken by normalize_emotion_category from Phase 16)"
  - "Migration directory in prod container is /app/pb_migrations/ (not /app/pb_data/migrations/ — first cp attempt was to wrong path)"
metrics:
  duration: "~20 min"
  completed: "2026-06-05"
  tasks: 2
  files_created: 1
  files_modified: 2
---

# Phase 15 Plan 01: Catalog Expansion — Schema + UI Summary

**One-liner:** JSVM migration adds `dress_code` (select 4 values) to outfits and `categoria_variedade` (text) to scenarios in prod PocketBase; both fields wired into React forms and card display.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Migration 1700000009 — dress_code + categoria_variedade | 49ca8bb (prompt-factory-db) | deploy/pocketbase/pb_migrations/1700000009_catalog_expansion_fields.js |
| 2 | UI — dress_code em Outfits.jsx + categoria_variedade em Scenarios.jsx | c524af3 (prompt-factory) | src/pages/Outfits.jsx, src/pages/Scenarios.jsx |

## Verification Results

- `dress_code` in migration file: 11 occurrences (>=3 required) — PASS
- `dress_code` in Outfits.jsx: 3 occurrences — PASS
- `categoria_variedade` in Scenarios.jsx: 3 occurrences — PASS
- PB health after restart: `{"message":"API is healthy.","code":200}` — PASS
- Migration logs confirm: `dress_code added to outfits`, `categoria_variedade added to scenarios` — PASS
- outfit records fetched post-migration: `dress_code` key present, existing records intact — PASS
- scenario records fetched post-migration: `categoria_variedade` key present, existing records intact — PASS
- App deploy: Coolify built commit c524af3, app returns HTTP 200 — PASS

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Migration number collision**
- **Found during:** Task 1, pre-write check
- **Issue:** Plan specified `1700000008_catalog_expansion_fields.js` but `1700000008_normalize_emotion_category.js` already existed (Phase 16 migration)
- **Fix:** Renamed to `1700000009_catalog_expansion_fields.js`; updated MID constant accordingly
- **Files modified:** deploy/pocketbase/pb_migrations/1700000009_catalog_expansion_fields.js
- **Commit:** 49ca8bb

**2. [Rule 3 - Blocking] Wrong migrations directory on first docker cp**
- **Found during:** Task 1 deploy step
- **Issue:** First `docker cp` targeted `/app/pb_data/migrations/` which did not exist; migration did not run on first restart
- **Fix:** Identified correct path `/app/pb_migrations/` by inspecting container filesystem; re-copied and restarted
- **Impact:** Required one extra restart; no data impact

## Known Stubs

None — both fields are wired to real PB schema fields, forms write through to prod.

## Threat Surface Scan

No new network endpoints or auth paths introduced. Migration is schema-only (no data write). No threat flags.

## Self-Check: PASSED

- [x] `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/1700000009_catalog_expansion_fields.js` — exists
- [x] Commit 49ca8bb in prompt-factory-db — confirmed
- [x] Commit c524af3 in prompt-factory — confirmed
- [x] dress_code field in prod outfits records — confirmed via curl
- [x] categoria_variedade field in prod scenarios records — confirmed via curl
