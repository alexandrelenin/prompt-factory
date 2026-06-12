---
phase: "19"
plan: "01"
subsystem: promptEngine
tags: [speech-selection, dedup, ai-session, repeat-layer]
dependency_graph:
  requires: []
  provides: [generateSlotPrompt-ai-layer, generateSlotPrompt-allowRepeat, generateRandomPrompt-global-dedup]
  affects: [BulkGenerator.jsx, PromptGenerator.jsx]
tech_stack:
  added: []
  patterns: [layered-speech-selection, global-dedup-via-pb-query]
key_files:
  created:
    - src/lib/__tests__/promptEngine.speechLayers.test.js
  modified:
    - src/lib/promptEngine.js
decisions:
  - "D-09/D-10: AI layer filters by slot emotion_category + intensity_level before resolving to ensure coerência is preserved"
  - "D-06: allowRepeat repeat layer placed at end of existing ladder; dateOrMin normalizes empty string to 0 to avoid NaN in sort comparator"
  - "D-04: generateRandomPrompt dedup now uses pb.getFullList(use_count > 0, fields:id) rather than client-side 7-day history"
metrics:
  duration: "15min"
  completed: "2026-06-12"
  tasks_completed: 2
  files_modified: 2
---

# Phase 19 Plan 01: Engine de Falas — Camada IA + Dedup Global Summary

**One-liner:** AI session speech priority layer + global use_count dedup replacing 7-day history in generateSlotPrompt and generateRandomPrompt.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 (RED) | Test: AI speech layer + allowRepeat | 531fe0a | src/lib/__tests__/promptEngine.speechLayers.test.js |
| 1 (GREEN) | Implement AI layer + allowRepeat in generateSlotPrompt | 10c684b | src/lib/promptEngine.js |
| 2 | Refactor generateRandomPrompt dedup | c358809 | src/lib/promptEngine.js |

## What Was Built

### Task 1: generateSlotPrompt — camada IA + allowRepeat

Added two optional params to `generateSlotPrompt`:
- `aiSessionSpeechIds = new Set()` — IDs of speeches saved by AI in the current session
- `allowRepeat = false` — enables the repeat layer when all other layers return empty

**Layer 0 (camada IA, D-08/D-09/D-10):** Inserted before the existing emotion/intensity ladder. Filters `poolSpeeches` to those in `aiSessionSpeechIds` that are NOT in `usedSpeechIds`, then applies the same slot filters (emotion_category + intensity_level). If any eligible AI speeches exist, they are used directly — existing ladder is skipped.

**Repeat layer (D-06):** Inserted at the end of the existing ladder, before the random draw. Only activates when `allowRepeat=true` AND all prior layers returned empty. Sorted by `use_count` ascending, then `last_used_at` ascending with empty string normalized to 0 (avoids NaN in comparator — Pitfall 1).

Existing callers in BulkGenerator.jsx (lines 195, 289) are unaffected: new params use safe defaults.

### Task 2: generateRandomPrompt — dedup global via use_count

- Added `import pb from './pb'` at the top of promptEngine.js
- Replaced the 7-day `recentSpeechIds` computation (client-side filter on prompts array) with a direct PocketBase query: `pb.collection('speeches').getFullList({ filter: 'use_count > 0', fields: 'id', requestKey: 'random-used-speech-ids' })`
- Built `globalUsedIds = new Set(result.map(s => s.id))` as a global dedup set
- Fallback to full `pageSpeaches` preserved when all speeches have been used

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

None. Filter `use_count > 0` is a hardcoded string literal with no user-controlled interpolation (T-19-01-01 per threat model). `getFullList` with `fields: 'id'` fetches ~2000 IDs max (T-19-01-02 accepted).

## Self-Check: PASSED

- [x] src/lib/__tests__/promptEngine.speechLayers.test.js created and committed (531fe0a)
- [x] src/lib/promptEngine.js modified with AI layer (10c684b) and dedup refactor (c358809)
- [x] `grep -c aiSessionSpeechIds promptEngine.js` → 3
- [x] `grep -c allowRepeat promptEngine.js` → 4
- [x] `import pb from './pb'` present at line 2
- [x] `use_count > 0` filter present at line 578
- [x] `npm run build` passes without errors
- [x] 3/3 in-memory behavior tests pass
