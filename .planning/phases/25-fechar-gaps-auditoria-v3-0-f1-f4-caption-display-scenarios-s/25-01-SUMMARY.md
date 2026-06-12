---
phase: 25-fechar-gaps-auditoria-v3-0
plan: 01
subsystem: ui
tags: [react, pocketbase, caption, production-queue, vite]

requires:
  - phase: 21-motor-unificado-eng-04-06-legenda-separada
    provides: generated_prompts.caption field persisted by BulkGenerator and PromptGenerator

provides:
  - ProductionQueue reads p.caption with fallback to extractCaption(final_prompt) for legacy records
  - getCaption(p) helper used in all 5 call-sites (copyCaption, captionTitle, exportJson, row gate, modal gate)
  - "Copiar Legenda" button now renders for v3 prompts (VAR-06/F1 closed)

affects:
  - 25-02
  - 25-03

tech-stack:
  added: []
  patterns:
    - "getCaption(p) = p.caption || extractCaption(p.final_prompt) || '' — precedence pattern for caption reads"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx

key-decisions:
  - "Add getCaption(p) helper alongside extractCaption to keep the fallback pure and the call-sites clean"
  - "extractCaption(string) retained intact — getCaption delegates to it for legacy records"
  - "Browser/deploy verification deferred to orchestrator per phase constraint (no push/no deploy)"

requirements-completed: [VAR-06]

duration: 8min
completed: 2026-06-12
---

# Phase 25 Plan 01: VAR-06/F1 Caption Display Summary

**ProductionQueue now reads `generated_prompts.caption` directly with legacy fallback via `getCaption(p)`, making "Copiar Legenda" visible and functional for v3 prompts**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-06-12T00:00:00Z
- **Completed:** 2026-06-12
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Added `getCaption(p)` helper implementing the locked precedence: `p.caption || extractCaption(p.final_prompt) || ''`
- Replaced all 5 direct `extractCaption(p.final_prompt)` call-sites with `getCaption(p)`: copyCaption, captionTitle, exportJson, row button gate, modal button gate
- `extractCaption(string)` kept intact as a pure string parser called only by `getCaption`
- `vite build` passes cleanly (407 kB bundle, no errors)
- Atomic commit `0ba1984` in sibling repo (`prompt-factory`)

## Task Commits

1. **Task 1: Helper getCaption(p) with precedence caption → fallback parse** — `0ba1984` (feat)

**Plan metadata:** (to be committed in this repo as docs commit)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — Added `getCaption(p)` helper at line ~355; replaced 5 call-sites

## Decisions Made

- `getCaption` placed right after `extractCaption` in component scope, before `copyCaption`, so all downstream functions can use it naturally
- Kept `|| ''` at the end of `getCaption` (not just `|| null`) so `captionTitle` and `exportJson` never get null — consistent with how captionTitle already had `|| ''`
- `extractCaption(p.final_prompt)` inside `getCaption` is the only remaining direct call — verified by grep

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. The grep check confirmed exactly 6 usages of `getCaption` (definition + 5 call-sites) and zero remaining direct `extractCaption(p.final_prompt)` / `extractCaption(viewPrompt.final_prompt)` outside the helper.

## User Setup Required

None - no external service configuration required.

## Deferred to Orchestrator

The following verification steps from the plan's `must_haves` are intentionally deferred per the phase constraint (no push, no deploy):

- **Deploy to Coolify** (uuid nlcuerhphhsx5colix4qteam) — orchestrator deploys once for all 3 plans under owner approval
- **Browser verification via chrome-devtools** — orchestrator drives after deploy; must confirm "Copiar Legenda" button renders for a v3 prompt with `caption` set, and clicking copies the persisted value

These are NOT failures — they are explicitly excluded from this execution boundary.

## Next Phase Readiness

- 25-02 (F2/VAR-04 speaker writer in Scenarios.jsx) and 25-03 (F3/PROD-04 + F4/FIX-04 in GeneratedPrompts) are independent and can proceed
- All three plans share the same Coolify deploy after completion

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — confirmed modified (getCaption present, 6 usages, 0 residual direct calls)
- Commit `0ba1984` — confirmed in sibling repo `prompt-factory` on branch `main`
- `vite build` — passed, 0 errors

---
*Phase: 25-fechar-gaps-auditoria-v3-0*
*Completed: 2026-06-12*
