---
phase: quick-260605-iuu
plan: 01
subsystem: posting_slots / BulkGenerator / Slots CRUD
tags: [coh-04, formality, migration, prod-apply]
dependency_graph:
  requires: []
  provides: [posting_slots.formality, Slots.jsx formality CRUD, BulkGenerator formality coerce]
  affects: [promptEngine.js outfit-by-formality block]
tech_stack:
  added: []
  patterns: [JSVM idempotent migration, formality select CRUD]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000010_backfill_slot_formality.js
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Slots.jsx
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
decisions:
  - Migration number corrected from 1700000008 (taken) to 1700000010 (1700000008=normalize_emotion_category, 1700000009=catalog_expansion_fields)
  - Docker cp target is /app/pb_migrations/ not /app/pb_data/migrations/ (coollabsio image reads from baked /app/pb_migrations dir; pb_data/migrations is a separate auto-migrations path)
metrics:
  duration: 12m
  completed: 2026-06-05
---

# Quick Task 260605-iuu: Close Audit Gap COH-04 — Slot Formality

**One-liner:** Idempotent JSVM migration backfills formality on 5 prod slots (08:00/11:30=casual, 14:00/16:30=smart-casual, 20:00=formal); Slots.jsx gains formality CRUD; BulkGenerator coerces '' to null.

## What Was Done

### Task 1: Migration 1700000010_backfill_slot_formality.js (prompt-factory-db)

Created idempotent JSVM migration following the 1700000007 pattern exactly (MID const, double-quoted filter, console.log per slot, up + down). Guard: only writes formality when field is currently empty. Down-path: only clears if value == what migration wrote.

Applied in prod: docker cp to `/app/pb_migrations/` (correct dir for coollabsio image — see deviation below), container restart. Migration ran on boot, all 5 slots updated.

**Commit:** `60ae79d` in prompt-factory-db

### Task 2: Slots.jsx + BulkGenerator.jsx (prompt-factory)

- BulkGenerator.jsx line 66: `s.formality ?? null` → `s.formality || null` (coerces '' to null)
- Slots.jsx: formality added to emptyForm, handleEdit, payload, modal select (casual/smart-casual/formal/black-tie + sem filtro), card display badge

**Commit:** `caa1580` in prompt-factory — pushed to `origin` (alexandrelenin/prompt-factory) → Coolify deploy triggered

## Verification

### API check (authed):
```
Total items: 5
08:00 'casual'
11:30 'casual'
14:00 'smart-casual'
16:30 'smart-casual'
20:00 'formal'
MISSING formality: 0
```

### Code checks:
- `grep -n formality Slots.jsx` → 7 occurrences (emptyForm, payload, handleEdit, card display x2, modal select x2)
- `grep -n formality BulkGenerator.jsx` → `formality: s.formality || null` confirmed on line 66

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected migration number from 1700000008 to 1700000010**
- **Found during:** Pre-execution (CRITICAL_CORRECTION in task prompt)
- **Issue:** Plan named file 1700000008 but 1700000008_normalize_emotion_category.js and 1700000009_catalog_expansion_fields.js both exist
- **Fix:** Used 1700000010 throughout (file, MID const)
- **Files modified:** deploy/pocketbase/pb_migrations/1700000010_backfill_slot_formality.js
- **Commit:** 60ae79d

**2. [Rule 3 - Blocker] Docker cp target dir corrected from /app/pb_data/migrations to /app/pb_migrations/**
- **Found during:** Task 1 prod apply
- **Issue:** Migration file copied to /app/pb_data/migrations/ didn't trigger on serve. Discovered coollabsio/pocketbase reads JSVM user migrations from /app/pb_migrations/ (baked into image layer); /app/pb_data/migrations/ is used for auto-generated schema migrations only
- **Fix:** Additional `docker cp` to /app/pb_migrations/ + container restart
- **Verification:** All 5 migration log lines appeared in `docker logs`, _migrations table updated

**3. [Rule 3 - Blocker] Remote name correction: alexandrelenin → origin**
- **Found during:** Task 2 push
- **Issue:** Plan said `git push alexandrelenin main` but the remote is named `origin` (pointing to git@github.com:alexandrelenin/prompt-factory.git); `alexandrelenin` remote does not exist
- **Fix:** Used `git push origin main` instead — same destination (weuker remote is DISABLED with a guard URL)

## Known Stubs

None.

## Threat Flags

None — no new network endpoints, auth paths, or schema trust boundaries introduced. The formality field is a text field on an existing collection with existing API rules.

## Self-Check: PASSED

- [x] 1700000010_backfill_slot_formality.js exists: CONFIRMED
- [x] Commit 60ae79d in prompt-factory-db: CONFIRMED
- [x] Commit caa1580 in prompt-factory: CONFIRMED
- [x] Push to origin main: CONFIRMED (pushed to github.com:alexandrelenin/prompt-factory.git)
- [x] 5/5 slots have non-empty formality in prod API: CONFIRMED
- [x] BulkGenerator uses `|| null`: CONFIRMED (line 66)
- [x] Slots.jsx has formality in 7 locations: CONFIRMED
