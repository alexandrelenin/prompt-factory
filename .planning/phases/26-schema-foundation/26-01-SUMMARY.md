---
phase: 26-schema-foundation
plan: "01"
subsystem: pocketbase-migrations
tags: [schema, pocketbase, jsvm, migration, ai-prompts, ai-providers, ai-reviewer-config, export-templates, generated-prompts]
dependency_graph:
  requires: [pocketbase-container-running]
  provides: [ai_prompts-schema, ai_providers-schema, ai_reviewer_config-schema, export_templates-schema, generated_prompts-reviewer-fields]
  affects: [phase-27-prompt-management, phase-28-model-management, phase-29-export-templates, phase-30-ai-reviewer]
tech_stack:
  added: []
  patterns: [jsvm-migration, plain-object-fields-for-new-collections, constructor-fields-for-existing-collections, upsert-by-natural-key, idempotent-guards]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js
  modified: []
decisions:
  - "Seed stores ONLY static portion of SYSTEM_PROMPT* constants — guideSection excluded (runtime-injected by Phase 27)"
  - "veo3_template seeded as empty string — Phase 27 Alex fills via PB admin UI"
  - "reviewer_pass as BoolField(required:false); false = not-reviewed OR rejected; Phase 30 refines semantics"
  - "providersId read via findCollectionByNameOrId after app.save(aiProviders) — never hardcoded"
metrics:
  duration_minutes: 15
  completed_date: "2026-06-13"
  tasks_completed: 1
  tasks_total: 1
  files_created: 1
  files_modified: 0
---

# Phase 26 Plan 01: Schema Foundation Summary

**One-liner:** JSVM migration creating 4 v4 config collections (ai_prompts seeded with 5 verbatim prod prompts, 3 schema-only) and adding 3 optional reviewer fields to generated_prompts.

## What Was Built

`deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js` — a complete, idempotent PocketBase JSVM migration that:

1. **ai_prompts** — base collection with `key` (unique), `label`, `content`, `default_content`; UNIQUE index `idx_ai_prompts_key`; 5 seed records upserted by natural key: `speeches`, `captions`, `scenarios`, `outfits`, `veo3_template`. Seed content is the verbatim static portion of each `SYSTEM_PROMPT*` constant from `server.js` — guideSection excluded.

2. **ai_providers** — schema-only; fields: `name`, `base_url`, `model`, `env_key_name`, `generation_type` (select: speeches/captions/scenarios/outfits/review/all), `is_active`. No records seeded (Phase 28).

3. **ai_reviewer_config** — schema-only; fields: `enabled`, `generation_types` (json), `provider_id` (relation → ai_providers, collectionId read after save), `forbidden_words` (json), `max_repetition_days`. No records seeded (Phase 29).

4. **export_templates** — schema-only; fields: `name`, `parts` (json), `is_default`. No records seeded (Phase 30).

5. **generated_prompts** — 3 additive fields with `required: false`: `reviewer_pass` (BoolField), `reviewer_score` (NumberField 0–10), `reviewer_reason` (TextField max:2000). Idempotent guard per field.

All 4 new collections: `listRule: ""`, `viewRule: ""` (public), `createRule/updateRule/deleteRule: "@request.auth.role = \"admin\""` (D-13).

down() reverts in reverse FK order: generated_prompts reviewer fields → export_templates → ai_reviewer_config → ai_providers → ai_prompts.

## Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Author migration file 1700000015_v4_schema_foundation.js | 9cfd7ab | deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js |

## Verification

All 15 automated checks passed (exit 0):
- has migrate() call ✓
- has MID constant ✓
- creates ai_prompts ✓
- creates ai_providers ✓
- creates ai_reviewer_config ✓
- creates export_templates ✓
- modifies generated_prompts ✓
- has UNIQUE index on key ✓
- no required: true on additive fields reviewer_pass ✓
- seeds 5 keys ✓
- public listRule on new collections ✓
- admin write rules ✓
- providers collectionId read after save ✓
- guideSection NOT in seed ✓
- down() present ✓

Visual spot-checks:
- SEED_SPEECHES starts with "Eres un copywriter experto en engagement para Reels de Instagram." ✓
- "PADRÕES DO CONCORRENTE" absent from file ✓
- veo3_template content is `""` with Phase 27 comment ✓
- reviewer_pass, reviewer_score, reviewer_reason all have `required: false` ✓

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

- `veo3_template` content seeded as `""` (empty string) — intentional per D-07/A2. Alex fills via PB admin UI in Phase 27 after configuring the Google Flow Agent Instructions.

## Threat Flags

None. Migration creates no new network endpoints and introduces no new trust boundaries beyond what is documented in the plan's threat model (T-26-01..T-26-04).

## Self-Check: PASSED

- File exists: `deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js` ✓
- Commit 9cfd7ab exists in git log ✓
- All 15 automated checks passed (node verification exited 0) ✓
