---
phase: 19-falas-tracking-de-uso-cta
plan: "05"
subsystem: ui
tags: [bulk-generator, pocketbase, speech-tracking, promise-allsettled, chunking, cta-type]

requires:
  - phase: 19-04
    provides: aiSessionSpeechIds state, saveProgress state, poolWarningResolverRef, checkPool, allowRepeat

provides:
  - saveAll with Promise.allSettled + CHUNK=10 loop in BulkGenerator
  - speech use_count and last_used_at tracking on successful prompt save
  - granular save progress counter (Salvando X de Y / X de Y salvos!)
  - cta_type field in AI speech payload
  - IA badge on result row for unsaved AI-session speeches

affects: [19-checkpoint-uat, phase-20]

tech-stack:
  added: []
  patterns:
    - Promise.allSettled chunking with per-result tracking
    - non-fatal .catch on PB tracking updates
    - speech_id lookup via speechesRaw for use_count increment

key-files:
  created: []
  modified:
    - src/pages/BulkGenerator.jsx (prompt-factory repo)

key-decisions:
  - "use_count fetched from speechesRaw at save time, not from generated item — generated items store speech_text not the full speech object"
  - "IA badge uses item.promptData.speech_id (not item.speech?.id) because generated items store speech text as string in item.speech"
  - "Tracking failure is non-fatal: .catch(() => {}) ensures PB 404 for funcionario role does not block the save"

patterns-established:
  - "saveAll chunking: CHUNK=10 + Promise.allSettled + per-result state update + setSaveProgress after each batch"
  - "Speech tracking: updateItem('speeches', id, { use_count, last_used_at }) — never include owner"

requirements-completed: [SPK-01, SPK-03, SPK-04, SPK-05, FIX-05]

duration: 15min
completed: 2026-06-12
---

# Phase 19 Plan 05: BulkGenerator — saveAll Chunking + Speech Tracking + IA Badge Summary

**saveAll rewritten with Promise.allSettled + CHUNK=10, speech use_count tracking per saved prompt, cta_type in AI payload, and IA badge in result row**

## Performance

- **Duration:** 15 min
- **Started:** 2026-06-12T~15:30Z
- **Completed:** 2026-06-12
- **Tasks:** 2 (+ checkpoint awaiting UAT)
- **Files modified:** 1

## Accomplishments

- `saveAll` replaced Promise.all with Promise.allSettled + chunking loop (CHUNK=10); partial failures counted and reported without blocking successful saves
- Speech use tracking: `updateItem('speeches', id, { use_count, last_used_at })` called only for prompts that saved successfully (D-03); non-fatal `.catch(() => {})`
- Progress counter visible during save: "Salvando N de Y…" with spinner; "N de Y salvos!" with CheckCircle on completion; "(Z falharam)" suffix on partial failure
- `cta_type: s.cta_type || ''` added to AI speech payload in `aiSpeeches` map
- Conditional IA badge after speechCode chip: `bg-brand-yellow/10 text-brand-yellow` label "IA" — shown when `aiSessionSpeechIds.has(item.promptData?.speech_id) && !item.saved`

## Task Commits

1. **Task 1: saveAll with chunking + allSettled + speech use tracking** - `7c1e97b` (feat)
2. **Task 2: cta_type in AI speech payload + IA badge in result row** - `32ecc4a` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — saveAll rewrite + cta_type payload + IA badge + updateItem import

## Decisions Made

- `use_count` increment reads from `speechesRaw` (current useCollection data) rather than from `g.speech` — because the `generated` array stores `speech: speech.speech_text` (plain string), not the full speech record with `use_count`. Using `speechesRaw?.find(s => s.id === speech_id)?.use_count ?? 0` is the correct read path.
- Badge condition uses `item.promptData?.speech_id` instead of `item.speech?.id` for the same reason — `item.speech` is a string.

## Deviations from Plan

**1. [Rule 1 - Bug] use_count read path adjusted**
- **Found during:** Task 1 (implementation review)
- **Issue:** Plan suggested `(batch[j].speech?.use_count ?? 0) + 1` but `generated` items store `speech` as a plain string (speech_text), so `speech?.use_count` would always be undefined
- **Fix:** Read current use_count from `speechesRaw?.find(s => s.id === g.promptData.speech_id)?.use_count ?? 0`
- **Files modified:** src/pages/BulkGenerator.jsx
- **Committed in:** 7c1e97b

**2. [Rule 1 - Bug] IA badge condition uses promptData.speech_id not speech?.id**
- **Found during:** Task 2 (implementation review)
- **Issue:** Plan suggested `aiSessionSpeechIds.has(item.speech?.id)` but `item.speech` is the speech text string, not an object with `.id`
- **Fix:** Used `aiSessionSpeechIds.has(item.promptData?.speech_id)` — correct path to the speech record ID
- **Files modified:** src/pages/BulkGenerator.jsx
- **Committed in:** 32ecc4a

---

**Total deviations:** 2 auto-fixed (Rule 1 - bug fixes for correct data access paths)
**Impact on plan:** Both fixes necessary for correct behavior. No scope creep.

## Issues Encountered

None beyond the two auto-fixed read-path bugs above.

## Known Stubs

None. All data flows are wired end-to-end.

## Threat Flags

None. Trust boundaries match threat model T-19-05-01 through T-19-05-SC. Patch for speeches never includes `owner`. `.catch` on tracking update prevents PB 404 from surfacing.

## Next Phase Readiness

- Plans 01–05 of Phase 19 are code-complete; checkpoint UAT awaiting approval
- Phase 20 (Variação de Geração) can begin after UAT approval
- cta_type field now flows: server SYSTEM_PROMPT → API response → aiSpeeches payload → PB speeches collection → GeneratedPrompts audit

---
*Phase: 19-falas-tracking-de-uso-cta*
*Completed: 2026-06-12*
