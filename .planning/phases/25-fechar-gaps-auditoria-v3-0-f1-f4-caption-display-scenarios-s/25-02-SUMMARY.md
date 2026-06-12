---
phase: 25-fechar-gaps-auditoria-v3-0
plan: "02"
subsystem: ui
tags: [react, pocketbase, openai, structured-outputs, scenarios, speaker]

# Dependency graph
requires:
  - phase: 20-scenarios-tagging
    provides: scenario_type select pattern in Scenarios.jsx modal
  - phase: 24-confirm-modal-foundation
    provides: Phase-24 clean-payload discipline (no owner injection)
provides:
  - Scenarios.jsx modal with speaker select (main|companion), default main
  - /api/generate-scenarios json_schema emitting speaker with strict-mode compliance
  - AI-generated scenarios validated + normalized to main|companion before persist
affects:
  - promptEngine (speakerIsCompanion now writable end-to-end)
  - Phase 19/20 UAT (companion scenario test can now be exercised)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "speaker select follows exact scenario_type select pattern (Phase 20)"
    - "form.speaker || 'main' guards undefined on legacy records loaded via handleEdit"
    - "json_schema strict mode: new field must appear in BOTH properties AND required"
    - "safety normalization loop mirrors scenario_type validation pattern (WR-03)"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Scenarios.jsx
    - /home/alex/projects/prompt-factory/api/server.js

key-decisions:
  - "Default speaker='main' in emptyForm; || 'main' in value= guards legacy records"
  - "speaker added to json_schema required[] — strict:true requires all properties listed"
  - "CAMPO speaker in SYSTEM_PROMPT: companion only when scenario_type=situational_character"
  - "No bulk backfill of existing 456 scenarios — writer existing satisfies VAR-04"

patterns-established:
  - "Phase 25 F2: speaker select in Scenarios modal after scenario_type select"

requirements-completed: [VAR-04]

# Metrics
duration: 8min
completed: 2026-06-12
---

# Phase 25 Plan 02: Scenarios Speaker Writer Summary

**speaker (main|companion) selector added to Scenarios modal + emitted in /api/generate-scenarios strict json_schema, making speakerIsCompanion writable end-to-end (VAR-04/F2)**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-06-12T00:00:00Z
- **Completed:** 2026-06-12T00:08:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- emptyForm gains `speaker: 'main'`; modal has "Quem fala" select (Protagonista/Acompanhante) mirroring the scenario_type pattern; `form.speaker || 'main'` protects legacy records loaded via handleEdit
- generateAiScenarios map validates speaker against `['main','companion']`, falling back to 'main'
- /api/generate-scenarios json_schema: `speaker: {type:'string', enum:['main','companion']}` added to both `properties` and `required` (strict mode); SCENARIO_SYSTEM_PROMPT instructs companion only for situational_character
- Safety normalization loop in server.js: `if (!['main','companion'].includes(s.speaker)) s.speaker = 'main'`
- `node --check api/server.js` and `npx vite build` both pass

## Task Commits

1. **Task 1 + Task 2 (combined atomic commit)** - `56d9b84` — feat(25-02): scenarios.speaker writer — modal select + generate-scenarios schema (VAR-04/F2)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — speaker in emptyForm, speaker select in modal, speaker mapping in generateAiScenarios
- `/home/alex/projects/prompt-factory/api/server.js` — speaker in json_schema properties + required; CAMPO speaker in SYSTEM_PROMPT; normalization in safety loop

## Decisions Made

- Used a single atomic commit for both tasks since they form one indivisible feature (modal + schema need to ship together for end-to-end function)
- `|| 'main'` in `value={form.speaker || 'main'}` chosen over converting undefined in handleEdit — matches existing codebase style for the scenario_type field
- `CAMPO speaker` instruction in SYSTEM_PROMPT placed as final block (after scenario_type), consistent with prompt structure

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## Must-Have: Deploy / Browser Verification

**DEFERRED-to-orchestrator.** Per hard rule in CRITICAL_CROSS_REPO_AND_NO_DEPLOY_RULES, no push, no Coolify deploy, and no chrome-devtools browser verification were performed in this execution. The orchestrator will handle:
- `git push origin main` in prompt-factory
- Coolify deploy (uuid nlcuerhphhsx5colix4qteam)
- Browser smoke test: create a situational_character scenario with Acompanhante, verify scenarios.speaker='companion' in PB admin; generate a prompt from it and confirm speakerIsCompanion=true in the Veo3 output

## User Setup Required

None — schema migration `1700000014_speaker_field.js` was already deployed in a prior phase.

## Next Phase Readiness

- VAR-04/F2 is complete from a code perspective; speakerIsCompanion is writable end-to-end once deployed
- Phase 19/20 UAT for companion scenarios can be exercised after deploy
- Orchestrator should push + deploy before triggering UAT or the Phase 25 integration checker

---
*Phase: 25-fechar-gaps-auditoria-v3-0*
*Completed: 2026-06-12*
