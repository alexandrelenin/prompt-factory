---
phase: "04"
plan: "02"
subsystem: migration
tags: [migration, pocketbase, node, idempotency, dry-run]
dependency_graph:
  requires: ["04-01"]
  provides: ["MIGR-02", "MIGR-03", "MIGR-04"]
  affects: []
tech_stack:
  added: ["pocketbase@^0.27.0 (deploy/migration/node_modules)"]
  patterns: ["idempotent-upsert-via-legacy_id", "field-allowlist-per-collection", "dry-run-flag-gates-writes"]
key_files:
  created:
    - deploy/migration/migrate.js
    - deploy/migration/package.json
    - deploy/migration/package-lock.json
    - deploy/migration/README.md
    - .gitignore
  modified: []
decisions:
  - "D-05: Auth as alex user (not superuser) via PB_EMAIL/PB_PASSWORD env vars"
  - "D-07: idMap populated in BOTH create and skip branches — re-run safety"
  - "D-10: Canary seeds deleted AFTER import completes, dry-run only reports count"
  - "Snapshot has no 'used' status values in practice, but STATUS_MAP is present per spec"
  - "Added .gitignore to exclude deploy/migration/node_modules/ and migration-log-*.json"
metrics:
  duration: "~20min"
  completed: "2026-05-28"
  tasks: 2
  files: 5
---

# Phase 4 Plan 2: Migration Script (localStorage → PocketBase) Summary

One-shot Node ESM migration script that imports Alex's 1,377-record localStorage snapshot into PocketBase with idempotency, dry-run mode, orphan handling, status remapping, date normalization, and a local JSON audit log.

## What Was Built

`deploy/migration/migrate.js` — single self-contained Node ESM file implementing all locked decisions D-01..D-10 from CONTEXT.md.

Snapshot stats (from snapshot-alex.json): 10 personas, 11 pages, 160 scenarios, 45 outfits, 1 technical_spec, 590 speeches, 560 generated_prompts = 1,377 total records.

### Critical Landmine Guards (all present)

1. `pb.autoCancellation(false)` — called immediately after `new PocketBase(PB_URL)`. Prevents the SDK auto-cancellation that kills sequential loops making 1,377+ same-collection lookups.
2. `STATUS_MAP + remapStatus()` — maps legacy `'used'` → `'video_ready'`. The real snapshot has no `'used'` values (all prompts are `posted`/`video_ready`/`generated`), but the guard is correct per spec.
3. Both the create branch AND the skip branch populate `idMap[collection][legacyId]` — re-run re-populates the map so later collections resolve relations correctly.
4. `toPbDate()` — normalizes `YYYY-MM-DD` (production_date) and ISO-8601 with T (used_at) to PB's `YYYY-MM-DD HH:MM:SS.mmmZ` format.
5. `getFirstListItem()` with catch-404 pattern for idempotency lookup.
6. Per-collection field allowlists strip unknown snapshot fields:
   - `personas`: snapshot has `persona_id` field (not in schema) — stripped
   - `pages`: snapshot has `fb_page_id` field (not in schema) — stripped
   - `generated_prompts`: snapshot has `created_at` field (not in schema) — stripped
7. Credentials from `process.env.PB_EMAIL` / `process.env.PB_PASSWORD` — throws clear error if absent.
8. `scenarios` imported with NO owner (shared catalog, D-08).
9. `resolveRelations()` checks all 6 relation fields; skips prompt + logs reason on any unresolved ref (D-03).
10. Canary seed deletion after import, gated by `!DRY_RUN` (D-10).

### Import Order (D-06)

personas → pages → scenarios → outfits → technical_specs → speeches → generated_prompts

### Dry-Run Mode

`--dry-run` flag gates all write calls (`create`, `delete`). Lookup calls still run so idMap is populated from existing PB records. Prints per-collection count table and reports canaries that would be deleted.

### Audit Log (D-04)

Written to `deploy/migration/migration-log-<Date.now()>.json` after every run (real and dry-run). Contains `run_at`, `dry_run`, `pb_url`, `completed_at`, `canary_seeds_deleted`, and per-collection `source_count`, `imported_count`, `skipped_count`, `skipped_items`.

## Commits

| Hash | Message |
|------|---------|
| 6bbdb34 | feat(04-02): add migrate.js + package.json |
| 588d9fa | docs(04-02): add deploy/migration/README.md |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing] Added .gitignore**
- **Found during:** Task 1 — `git status` showed node_modules and future migration-log files would be untracked
- **Issue:** No .gitignore existed in the repo; `deploy/migration/node_modules/` and `migration-log-*.json` would be accidentally committed
- **Fix:** Created `.gitignore` excluding `node_modules/`, `deploy/migration/node_modules/`, and `deploy/migration/migration-log-*.json`
- **Files modified:** `.gitignore`
- **Commit:** 6bbdb34

**2. [Rule 1 - Observation] Snapshot has no 'used' status values**
- **Found during:** Task 1 — inspected snapshot-alex.json field values
- **Note:** Alex's real snapshot has `status` values `posted`, `video_ready`, `generated` only (no `used`). The STATUS_MAP guard is still present per spec for correctness.

**3. [Rule 1 - Observation] Snapshot has extra fields not in schema**
- **Found during:** Task 1 — `personas` has a `persona_id` field, `pages` has `fb_page_id`, `generated_prompts` has `created_at`
- **Fix:** Field allowlists already strip these per the plan's allowlist requirement. No code change needed — this confirms the allowlist approach is essential.

## Live Run Note

The script has NOT been run against prod PocketBase — this is gated behind Alex's dry-run approval per D-05 and Plan 04's acceptance criteria. Alex runs:

```bash
cd deploy/migration
PB_EMAIL=alex@institutosintonia.com.br PB_PASSWORD=<password> node migrate.js --dry-run
# review output
PB_EMAIL=alex@institutosintonia.com.br PB_PASSWORD=<password> node migrate.js
```

The dry-run/real-run gate is the Phase 4 execution step, not part of this plan's scope.

## Known Stubs

None. The script is complete and self-contained. No placeholder values, no TODO items in the implementation.

## Threat Flags

None beyond what was in the plan's threat model. No new network endpoints, auth paths, or trust boundaries introduced beyond what T-04-03 through T-04-SC cover.

## Self-Check: PASSED

- [x] deploy/migration/migrate.js exists
- [x] deploy/migration/package.json exists with "type": "module" and pocketbase@^0.27.0
- [x] deploy/migration/README.md exists with PB_EMAIL, --dry-run, npm install
- [x] node --check deploy/migration/migrate.js exits 0
- [x] Commits 6bbdb34 and 588d9fa exist in git log
- [x] autoCancellation(false): 1 occurrence
- [x] idMap populated in 3 branches (skip, dry-run, create)
- [x] requestKey: null on all 4 SDK loop calls
- [x] No hardcoded credentials in migrate.js or README.md
