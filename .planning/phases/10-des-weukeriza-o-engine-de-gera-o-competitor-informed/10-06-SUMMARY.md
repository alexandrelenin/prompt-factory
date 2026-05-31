---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
plan: "06"
subsystem: database
tags: [pocketbase, migration, regen, pool, archetype, legacy-retire, openai]

# Dependency graph
requires:
  - phase: "10-01"
    provides: archetype schema on personas/scenarios/outfits/speeches collections
  - phase: "10-03"
    provides: cleanup-legacy.js pattern for safe inactivation + legacy audit
  - phase: "10-04"
    provides: promptEngine.generateRandomPrompt fixed to filter by archetype
  - phase: "10-05"
    provides: style-guide distillation + app endpoints (/api/generate-*) injecting competitor-informed context
provides:
  - 11 personas backfilled with correct archetype slug (P01=rancheiro … P11=arquiteto)
  - 110 scenarios + 55 outfits + 275 speeches generated competitor-informed (floors met: 10/5/25 per archetype)
  - 150 scenarios + 28 outfits + 150 speeches (Weuker legacy) retired to status=inactive
  - 447 AI* speeches preserved active as fallback
  - BulkGenerator and PromptGenerator archetype-selection fix (prompt-factory repo ff60dbb)
  - Phase 10 complete end-to-end
affects:
  - phase-11
  - any plan touching BulkGenerator/PromptGenerator inline selection logic

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Migration scripts call app endpoints, not OpenAI directly — style-guide injected at the server layer"
    - "Floor-verify-then-retire: never inactivate legacy before all archetype floors confirmed"
    - "Deficit-based idempotent regen: calculate gap before each round, safe to resume after interruption"

key-files:
  created:
    - "deploy/migration/regen-pool.js (prompt-factory-db repo)"
  modified:
    - "prompt-factory/src/components/BulkGenerator.jsx (archetype selection fix, 2 sites)"
    - "prompt-factory/src/components/PromptGenerator.jsx (archetype selection fix, 1 site)"

key-decisions:
  - "Keep 447 AI* speeches active as fallback (user decision after dry-run review)"
  - "5 persona-linked scenarios (with persona_id) intentionally out of Phase 3 scope — generic-only retirement"
  - "Coolify stale-bundle cache requires hard-reload to pick up new JS — note for future deploys"

patterns-established:
  - "UI consumers that duplicate selection logic must all be audited when fixing promptEngine — grep for filter/find on scenarios/outfits before declaring fix complete"
  - "After Coolify deploy, always hard-reload (Ctrl+Shift+R) before smoke-testing JS behavior"

requirements-completed: []

# Metrics
duration: ~90min (including resume after timeout + E2E verification + deviation fix)
completed: 2026-05-31
---

# Phase 10 Plan 06: Backfill + Pool Regen + Legacy Retire Summary

**Competitor-informed pool fully live: 11 archetypes each at 10 scenarios / 5 outfits / 25 speeches; Weuker legacy retired; archetype-selection bug fixed in all UI consumers (BulkGenerator + PromptGenerator)**

## Performance

- **Duration:** ~90 min (including script resume after subagent timeout, deviation fix, and E2E verification)
- **Started:** 2026-05-31
- **Completed:** 2026-05-31
- **Tasks:** 3 (Task 1 auto, Task 2 checkpoint-verify, Task 3 checkpoint-verify)
- **Files modified:** 3 (regen-pool.js + BulkGenerator.jsx + PromptGenerator.jsx)

## Accomplishments

- Backfilled archetype slug on all 11 active personas (P01–P11) idempotently via regen-pool.js Phase 1.
- Generated 110 scenarios + 55 outfits + 275 speeches (competitor-informed via app endpoints), meeting floors of 10/5/25 per archetype across all 11 archetypes. Total OpenAI cost ~$0.004.
- Retired 150 scenarios + 28 outfits + 150 speeches (Weuker legacy without archetype) to status=inactive; 447 AI* speeches preserved active per user decision.
- Fixed a goal-blocking deviation: BulkGenerator.jsx (2 sites) and PromptGenerator.jsx (1 site) had inline scenario/outfit selection still using persona_id instead of archetype — causing cross-archetype contamination (rancheiro Mateo getting MUS003 musico outfit). Fixed and deployed (commit ff60dbb in prompt-factory repo).
- E2E verified: Mateo (rancheiro P01) now yields scenario RAN-S1 + outfit RAN004 + original Spanish speech ("La autenticidad es un regalo que pocos valoran…").

## Task Commits

1. **Task 1: Criar script regen-pool.js** — `d22e5bc` (feat)
2. **Task 2: Dry-run + real run** — no separate commit (execution-only; audit log gitignored)
3. **Task 3: Archetype-selection fix (deviation)** — `ff60dbb` in prompt-factory repo (fix)

**Plan metadata:** this SUMMARY commit (docs)

## Files Created/Modified

- `prompt-factory-db/deploy/migration/regen-pool.js` — 3-phase migration script: backfill personas, regen pool to floors via app endpoints, retire legacy after floors verified. Deficit-based + idempotent. Dry-run mode included.
- `prompt-factory/src/components/BulkGenerator.jsx` — fixed 2 inline scenario/outfit selection blocks to match by `archetype` (with `!o.persona_id` fallback) instead of `persona_id`.
- `prompt-factory/src/components/PromptGenerator.jsx` — fixed 1 inline selection block with same archetype-match pattern.

## Decisions Made

- **Keep AI* speeches active:** After dry-run showed 447 AI* speeches that would be preserved (already archetype-less but speech_code starts with 'AI'), user confirmed: keep them as fallback. Phase 3 filter excludes speech_code LIKE 'AI%' regardless.
- **5 persona-linked scenarios stay active:** Scenarios with `persona_id` set (linked to a specific persona, not generic catalog) are intentionally out of scope for Phase 3 retirement. Phase 3 only retires generic (no `persona_id`) legacy. These 5 remain active and are correct.
- **Hard-reload required after Coolify deploy:** Coolify serves stale `index.html` (and thus stale JS bundle hash) until the browser does a hard refresh (Ctrl+Shift+R). Soft reload was showing pre-fix behavior. Added to smoke-test checklist for future deploys.

## Deviations from Plan

### Goal-Blocking Issues Fixed

**1. [Rule 1 - Bug] BulkGenerator and PromptGenerator selecting by persona_id instead of archetype**

- **Found during:** Task 3 visual verification (E2E smoke via chrome-devtools-mcp)
- **Issue:** Plan 10-04 fixed `promptEngine.generateRandomPrompt` to filter scenarios/outfits by archetype. However, BulkGenerator.jsx (2 inline selection blocks) and PromptGenerator.jsx (1 block) each contained their own independent filter logic — `.filter(s => s.persona_id === persona.id)`. With the new shared catalog (no `persona_id` on assets), this predicate returned an empty set and fell through to `!o.persona_id`, which matched ALL catalog items across ALL archetypes. Result: a rancheiro persona (Mateo) was receiving a musico outfit (MUS003).
- **Fix:** Mirror promptEngine's archetype match-then-fallback pattern in all 3 UI sites:
  ```js
  const archetypeScenarios = pool.filter(s => s.archetype === persona.archetype);
  const candidates = archetypeScenarios.length > 0 ? archetypeScenarios : pool.filter(s => !s.archetype);
  ```
- **Files modified:** `prompt-factory/src/components/BulkGenerator.jsx`, `prompt-factory/src/components/PromptGenerator.jsx`
- **Verification:** E2E — Mateo (rancheiro) now yields RAN-S1 (scenario) + RAN004 (outfit) + original Spanish speech. Before fix: MUS003 musico outfit.
- **Committed in:** `ff60dbb` (prompt-factory repo, deployed via Coolify)

**Key learning:** When fixing promptEngine alone, that fixes the engine-layer generation path but does NOT fix UI consumers that duplicate selection logic. Before declaring an archetype-selection fix complete, grep all components for inline `.filter(s => s.persona_id` or similar patterns. The actual generation surface has multiple entry points.

---

**Total deviations:** 1 goal-blocking bug auto-fixed (Rule 1)
**Impact on plan:** Essential — without this fix, the archetype pool would be ignored for the primary user-facing generation flow. No scope creep.

## Issues Encountered

- **Script timeout on first invocation:** The initial `node regen-pool.js` run was killed when the subagent turn timed out mid-execution (after backfilling 11 personas + ~9 archetypes' scenarios). The script is deficit-based and idempotent: re-running it resumed from where it left off, skipping already-completed work. Phase 3 (legacy retirement) had not yet triggered because not all floors were met at interruption, so no premature inactivation occurred. The resume run completed cleanly with 0 errors.
- **Coolify stale-bundle cache:** After deploying the archetype-selection fix (ff60dbb), initial smoke test (soft reload) still showed the old behavior. Hard-reload (Ctrl+Shift+R) was required to bust the cached bundle hash. Subsequent tests passed correctly.

## Final Verification Evidence

Prod SQLite (via regen-pool-log audit + direct query):

| Metric | Value | Floor |
|--------|-------|-------|
| Scenarios per archetype (min) | 10 | 10 |
| Outfits per archetype (min) | 5 | 5 |
| Speeches per archetype (min) | 25 | 25 |
| AI* speeches preserved | 447 | — |
| Active legacy scenarios (no archetype, no persona_id) | 0 | — |
| Active legacy outfits (no archetype) | 0 | — |
| Persona-linked scenarios (with persona_id, intentional) | 5 | out-of-scope |

E2E (chrome-devtools-mcp after hard-reload):
- Mateo (rancheiro): scenario RAN-S1 + outfit RAN004 + Spanish speech "La autenticidad es un regalo que pocos valoran…"
- No "pool vazio" errors on any of the 11 persona pages.
- D-08 confirmed: speech text is original Spanish, not verbatim competitor copy.

## User Setup Required

None — all changes deployed to prod automatically.

## Next Phase Readiness

- Phase 10 is complete. All 6 plans done.
- Pool is competitor-informed, archetype-filtered, and correctly selected by all UI consumers.
- Phase 11 (if planned) can safely assume: all archetypes have floors met; shared catalog assets have no `persona_id`; `promptEngine.generateRandomPrompt` + BulkGenerator + PromptGenerator all filter by archetype.
- Known gap: 5 persona-linked scenarios (with `persona_id`) remain active. They are correctly scoped to their persona and do not pollute the shared catalog. No action needed unless a future phase redesigns the persona-linked asset model.

---
*Phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed*
*Completed: 2026-05-31*
