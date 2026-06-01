---
phase: "05-roles-api-rule-hardening"
plan: "01"
subsystem: "roles-rules-as-code"
tags: [pocketbase, api-rules, role-enforcement, migration, deploy-scripts]
dependency_graph:
  requires: []
  provides:
    - deploy/roles/rules.js (RULES constant — 9 collections × 5 rule slots)
    - deploy/pocketbase/pb_migrations/1700000004_api_rules.js (JSVM migration)
    - deploy/roles/apply-rules.js (idempotent apply script)
  affects:
    - PocketBase collection API rules (all 9 collections, when applied to prod)
tech_stack:
  added: []
  patterns:
    - JSVM migration via findCollectionByNameOrId + direct property assignment + app.save()
    - ESM module with dry-run-first pattern and superuser auth
    - Single RULES constant imported by apply-rules.js, mirrored in migration (D-11)
key_files:
  created:
    - deploy/roles/package.json
    - deploy/roles/.env.example
    - deploy/roles/rules.js
    - deploy/roles/apply-rules.js
    - deploy/roles/package-lock.json
    - deploy/pocketbase/pb_migrations/1700000004_api_rules.js
  modified: []
decisions:
  - "D-10: rules source of truth is 1700000004_api_rules.js (committed migration)"
  - "D-11: apply-rules.js imports RULES from rules.js; migration inlines verbatim copy with sync comment"
  - "T-10-16 guard honored: shared-catalog list/view rules use @request.auth.active = true only (no owner filter)"
  - "Superuser auth (_superusers, not users) required for pb.collections.update() — separate env vars in deploy/roles/.env"
metrics:
  duration: "~3 min"
  completed_date: "2026-06-01"
  tasks_completed: 2
  files_created: 6
---

# Phase 05 Plan 01: Rules-as-Code Scaffold + JSVM Migration Summary

**One-liner:** Hardened 9-collection × 5-rule role matrix as JSVM migration + Node apply-script with dry-run-first, superuser auth, and T-10-16/ROLES-03/ROLES-04 guards.

## What Was Built

Two self-contained deliverables:

1. **`deploy/roles/` scaffold** — ESM module directory with `package.json`, `.env.example`, `rules.js` (RULES constant), and `apply-rules.js` (idempotent dry-run-first Node script).

2. **`deploy/pocketbase/pb_migrations/1700000004_api_rules.js`** — JSVM migration that inlines the same RULES matrix verbatim and applies it to all 9 collections via `findCollectionByNameOrId` + direct property assignment.

### Rule Matrix Applied

| Collection | Type | List/View | Create | Update | Delete |
|------------|------|-----------|--------|--------|--------|
| pages, personas, technical_specs, generated_prompts | Owned | admin OR owner=self | owner must be self | admin OR owner, no reassign | admin OR owner |
| scenarios, outfits, speeches, competitor_refs | Shared catalog | any active user | admin only | admin only | admin only |
| users | Auth | admin only (list); admin OR self (view) | admin only | admin OR self (no role/active change) | admin only |

### Security Invariants Enforced

- **T-05-01 / ROLES-03:** owned `createRule` contains `@request.body.owner = @request.auth.id` — owner-forge blocked server-side
- **T-05-02 / ROLES-04:** owned `updateRule` contains `@request.body.owner:isset = false` — owner-reassign blocked
- **T-05-03 / T-10-16:** shared-catalog `listRule`/`viewRule` = `@request.auth.active = true` only — no owner filter (ownerless records visible to all active users)
- **T-05-04 / D-02:** owned list/view scoped to `owner = @request.auth.id` for non-admin
- **T-05-05 / ROLES-05:** users `createRule` = admin-only (no public signup)
- **T-05-06 / ROLES-06:** every rule includes `@request.auth.active = true`
- **T-05-07 / D-07:** users `updateRule` blocks role/active self-elevation via `:isset = false`

## Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | deploy/roles scaffold | 388ba0f | deploy/roles/package.json, .env.example, rules.js |
| 2 | JSVM migration + apply-rules.js | 7ec5d5c | 1700000004_api_rules.js, apply-rules.js, package-lock.json |

## Deviations from Plan

None — plan executed exactly as written.

Note: `npm install` was run in `deploy/roles/` to enable local dry-run testing (pocketbase package required). `node_modules/` is gitignored. `package-lock.json` was committed as a standard lockfile artifact (not mentioned in plan but expected for Node projects).

## Verification Results

All automated checks passed:

- `rules.js` assertions: 9 collections × 5 slots, T-10-16 guard, ROLES-03, ROLES-04 — PASSED
- `grep -c "listRule:" deploy/pocketbase/pb_migrations/1700000004_api_rules.js` = 9 — PASSED
- `grep "_superusers" deploy/roles/apply-rules.js` shows `pb.collection('_superusers').authWithPassword` — PASSED
- `@request.body.owner = @request.auth.id` count: rules.js=4, migration=4 — PASSED (ROLES-03 greppable check)
- `node deploy/roles/apply-rules.js --dry-run` (no env vars) exits 0, prints rule strings — PASSED
- `node deploy/roles/apply-rules.js` (no env vars, no flag) exits 1 with PB_SUPERUSER_EMAIL error — PASSED

## Next Steps

- Plan 05-02: Apply rules to prod via apply-rules.js and verify with smoke-test.js
- Plan 05-03: Role-based UI hiding in Layout.jsx (ROLES-08)

## Known Stubs

None.

## Threat Flags

None — no new network endpoints, auth paths, or schema changes introduced. All files are operator tooling (deploy-side only).

## Self-Check: PASSED

- deploy/roles/package.json: FOUND
- deploy/roles/.env.example: FOUND
- deploy/roles/rules.js: FOUND
- deploy/roles/apply-rules.js: FOUND
- deploy/pocketbase/pb_migrations/1700000004_api_rules.js: FOUND
- commit 388ba0f: FOUND
- commit 7ec5d5c: FOUND
