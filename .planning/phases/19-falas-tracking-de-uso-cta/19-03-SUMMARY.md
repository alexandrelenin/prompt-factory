---
phase: 19-falas-tracking-de-uso-cta
plan: "03"
subsystem: api
tags: [openai, structured-output, json-schema, system-prompt, cta]

# Dependency graph
requires:
  - phase: 17-schema-v3-status-can-nico
    provides: cta_type field already exists in speeches collection schema (Phase 17-01)
provides:
  - SYSTEM_PROMPT instructs OpenAI to embed CTA in each speech and classify into 4 cta_type categories
  - generateBatch JSON Schema enforces cta_type enum via OpenAI Structured Output
  - cta_type returned by every AI-generated speech batch henceforth
affects:
  - 19-04 (BulkGenerator persists cta_type from AI response into PB)
  - 19-05 (Speeches page persists cta_type from AI response into PB)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "OpenAI Structured Output enum enforcement for classification fields"
    - "Weighted CTA category instruction in SYSTEM_PROMPT (desafio <= 20%)"

key-files:
  created: []
  modified:
    - api/server.js (prompt-factory repo)

key-decisions:
  - "CTA instruction placed inside SYSTEM_PROMPT body (before guideSection injection) so it applies to all generateBatch calls uniformly"
  - "desafio weight constraint expressed as percentage in prose ('máximo 20% de las frases del lote') rather than via schema — schema only enforces valid enum values, not proportions"
  - "Instruction written in Spanish to match the SYSTEM_PROMPT language context"

patterns-established:
  - "Enum classification fields: add both to JSON Schema properties (with enum) and required array when additionalProperties: false is set"

requirements-completed:
  - SPK-05

# Metrics
duration: 8min
completed: 2026-06-12
---

# Phase 19 Plan 03: SYSTEM_PROMPT CTA + schema cta_type Summary

**OpenAI generateBatch now instructs 4 CTA categories (pergunta_ab, opiniao_direta, experiencia, desafio) with desafio weight cap and enforces cta_type as a required enum field in the Structured Output schema**

## Performance

- **Duration:** 8 min
- **Started:** 2026-06-12T15:00:00Z
- **Completed:** 2026-06-12T15:08:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments
- Added `CALL TO ACTION EMBUTIDO` block to `SYSTEM_PROMPT` in `api/server.js` defining all 4 cta_type categories with examples and explicit cap for desafio (≤20% of batch)
- Prohibited explicit CTAs ("comenta abajo", "dale like", "sigue mi cuenta") at prompt level
- Added `cta_type: { type: 'string', enum: [...] }` to `generateBatch` JSON Schema properties
- Added `'cta_type'` to `required` array — OpenAI Structured Output now guarantees the field on every speech item

## Task Commits

1. **Task 1: SYSTEM_PROMPT e schema JSON — CTA embutido + campo cta_type** - `72fccd1` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `api/server.js` (prompt-factory repo) — SYSTEM_PROMPT CTA block + schema cta_type field + required

## Decisions Made
- Instruction written in Spanish to match the tone and language of the existing SYSTEM_PROMPT body
- `desafio` cap expressed in natural language prose rather than attempting to encode proportional constraints in JSON Schema (which is not possible in OpenAI Structured Output strict mode)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Plan 03 complete: `cta_type` now returned in every AI-generated speech batch
- Plans 04 and 05 can persist `cta_type` from the AI response payload into PocketBase speeches records
- No blockers

---
*Phase: 19-falas-tracking-de-uso-cta*
*Completed: 2026-06-12*
