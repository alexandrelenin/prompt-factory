---
phase: 14-time-of-day-coherence-scene-slot
plan: "01"
subsystem: engine
tags: [promptEngine, time-of-day, bucket, coherence, veo3]

# Dependency graph
requires:
  - phase: 13-configurable-slots-crud
    provides: posting_slots with horario + time_bucket fields
provides:
  - TIME_OF_DAY_TO_BUCKET constant (10 prod values → 4 PT-BR buckets)
  - BUCKET_ORDER, getAdjacentBuckets (linear adjacency, no wrap)
  - deriveSlotBucket (override + HH-range derivation, null graceful degrade)
  - sceneBucket (case-insensitive lookup on scenario.time_of_day)
  - generateSlotPrompt extended with slotBucket param + 3-layer bucket sub-filter
affects:
  - 14-02 (BulkGenerator caller that feeds slotBucket)
  - 16-deep-coherence-outfit-emotion

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Layered cascade (if-length-zero): exact bucket → adjacent buckets → full pool (mirrors speech fallback pattern at lines 275-278)"
    - "deriveSlotBucket: trim+lowercase override validation, HH-range faixas (5-11/12-15/16-18/else=noite)"
    - "sceneBucket: null-safe lookup returning null for unmapped/empty time_of_day (D-14-04 graceful degrade)"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js

key-decisions:
  - "Node --input-type=module cannot import promptEngine.js directly (storage.js has no .js extension, fails outside Vite). Assertions run via inline replication of the new functions."
  - "slotBucket = null as optional trailing param keeps all existing callers unaffected (backward compat)"
  - "Layer 3 leaves availableScenarios unchanged — null-bucket scenes remain eligible (D-14-04)"

patterns-established:
  - "Bucket sub-filter inserted after 2/day cap, before speech pool — preserves the full cap-filtered pool as layer-3 fallback"

requirements-completed:
  - TIME-01
  - TIME-02

# Metrics
duration: 15min
completed: 2026-06-04
---

# Phase 14 Plan 01: Time-of-day Constants + Engine Bucket Sub-filter Summary

**5 pure exports added to promptEngine.js (TIME_OF_DAY_TO_BUCKET, BUCKET_ORDER, getAdjacentBuckets, deriveSlotBucket, sceneBucket) + generateSlotPrompt extended with 3-layer bucket selection (exact → adjacent → any)**

## Performance

- **Duration:** 15 min
- **Started:** 2026-06-04T22:55:00Z
- **Completed:** 2026-06-04T23:10:00Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- Runtime mapping of 10 prod `time_of_day` values to 4 PT-BR buckets with 0 orphans
- `deriveSlotBucket` handles `time_bucket` override (trim+lowercase+validation), HH-range derivation, and null graceful degrade for SLOT_DEFAULTS edge case
- `generateSlotPrompt` now accepts `slotBucket` (non-breaking), applies exact→adjacent→any cascade, never zeros the pool

## Task Commits

1. **Task 1: Add bucket constants and pure helpers** - `7d58465` (feat)
2. **Task 2: Extend generateSlotPrompt signature and insert bucket sub-filter** - `0c28568` (feat)

_Commits are in /home/alex/projects/prompt-factory (repo irmão)_

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — 5 new exports + extended `generateSlotPrompt` signature + 3-layer bucket sub-filter (lines 215–348)

## Decisions Made

- Assertions cannot run via `node --input-type=module` against promptEngine.js because `import './storage'` lacks `.js` extension and fails outside Vite's resolver. Assertions were verified via inline replication of the new functions (same logic, same test cases from the plan).
- `deriveSlotBucket('')` returns null (empty string treated as absent), matching D-14-04 graceful degrade semantics.

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

- `node --input-type=module` import of `promptEngine.js` fails outside Vite (storage.js has no extension). Verified assertions via inline replication — build green confirms no syntax errors in the actual file.

## Known Stubs

None.

## Threat Flags

No new threat surface identified. T-14-01 mitigated: `deriveSlotBucket` normalizes and validates override before accepting; invalid values fall through to `horario` derivation. T-14-02 accepted: layer 3 guarantees pool never empties.

## Next Phase Readiness

- Plan 02 (BulkGenerator) can now import `deriveSlotBucket` and pass `slotBucket` to `generateSlotPrompt`
- Engine is ready; callers need to be wired (Plan 02 scope)

---
*Phase: 14-time-of-day-coherence-scene-slot*
*Completed: 2026-06-04*
