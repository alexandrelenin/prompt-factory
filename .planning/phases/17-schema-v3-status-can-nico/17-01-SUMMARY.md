---
phase: 17-schema-v3-status-can-nico
plan: "01"
subsystem: pocketbase-migrations
tags: [schema, migrations, pocketbase, v3]
dependency_graph:
  requires: []
  provides: [schema-v3-fields, status-rejected-enum]
  affects: [generated_prompts, speeches, scenarios, technical_specs]
tech_stack:
  added: []
  patterns: [pocketbase-jsvm-migrations, additive-fields, idempotent-migration]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js
    - deploy/pocketbase/pb_migrations/1700000012_status_canonical_enum.js
  modified: []
decisions:
  - "camera_type values use underscores (companion_daughter, walk_movement) — not slashes"
  - "rejected added to status enum in Phase 17; draft/approved/used removal deferred to Phase 18 (frontend must update first)"
metrics:
  duration: ~10min
  completed: 2026-06-11
  tasks_completed: 2
  tasks_total: 2
---

# Phase 17 Plan 01: Schema v3 Additive Fields + Status Enum Summary

Two PocketBase JSVM migration files that add 7 new fields to 4 collections and expand the `generated_prompts.status` enum with the `rejected` value — prerequisite schema for all Phase 17-21 work.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Migration 1700000011 — 7 campos aditivos em 4 collections | c52006c | deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js |
| 2 | Migration 1700000012 — adicionar "rejected" ao enum de status | ab7d1ff | deploy/pocketbase/pb_migrations/1700000012_status_canonical_enum.js |

## What Was Built

### 1700000011_schema_v3_additive_fields.js

Adds 7 fields to 4 existing collections, all with `required: false`:

| Collection | Campo | Tipo | Notes |
|-----------|-------|------|-------|
| generated_prompts | copied_for_flow_at | DateField | PROD-02 — nullable datetime for flow copy tracking |
| generated_prompts | caption | TextField | VAR-06 — max 4000 chars |
| speeches | last_used_at | DateField | SPK-01 — populated by migration 1700000013 (backfill) |
| speeches | use_count | NumberField | SPK-01 — min: 0; populated by migration 1700000013 |
| speeches | cta_type | SelectField | SPK-05 — values: pergunta_ab, opiniao_direta, experiencia, desafio |
| scenarios | scenario_type | SelectField | VAR-01 — values: solo, situational_character, vehicle, movement |
| technical_specs | camera_type | SelectField | VAR-05 — values: standard, companion_daughter, dialogue, walk_movement, vehicle |

Pattern: `getByName` guard before each `fields.add`; `removeByName` in individual `try/catch` blocks on the down-path.

### 1700000012_status_canonical_enum.js

Expands the `generated_prompts.status` SelectField from `[generated, video_ready, posted]` to `[generated, video_ready, posted, rejected]`.

Guard: `statusField.values.includes("rejected")` before push. Down-path: `splice` removes `rejected` if present.

**Does not remove** `draft`/`approved`/`used` — those values are deferred to Phase 18 after `GeneratedPrompts.jsx` is updated to use the canonical enum.

## Verification Passed

- `node` check Task 1: all 7 fields present, `getByName` guard, no slash in select values, `required: false` — PASSED
- `grep -c "required: false"` returns 8 (> 7 minimum) — PASSED
- `node` check Task 2: `rejected` present, `includes("rejected")` guard, `getByName("status")` — PASSED

## Deviations from Plan

None — plan executed exactly as written.

## Threat Surface Scan

No new network endpoints, auth paths, or trust boundaries introduced. Both migrations are additive-only schema changes. T-17-02 mitigation (required: false) verified by automated check.

## Known Stubs

None — these are schema-only migrations with no UI components.

## Self-Check: PASSED

- [x] deploy/pocketbase/pb_migrations/1700000011_schema_v3_additive_fields.js — FOUND
- [x] deploy/pocketbase/pb_migrations/1700000012_status_canonical_enum.js — FOUND
- [x] commit c52006c — Task 1
- [x] commit ab7d1ff — Task 2
