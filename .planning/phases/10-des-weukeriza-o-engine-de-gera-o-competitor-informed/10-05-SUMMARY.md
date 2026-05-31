---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
plan: "05"
subsystem: ui
tags: [react, pocketbase, archetypes, shared-catalog, generation-engine]

# Dependency graph
requires:
  - phase: 10-01
    provides: archetype schema (scenarios.archetype, outfits.archetype, speeches without persona_id)
  - phase: 10-04
    provides: generate-outfits endpoint + style-guide injection (no competitor_refs body needed)
provides:
  - Scenarios.jsx migrated from persona_id to archetype model — generates and saves shared-catalog scenarios
  - Speeches.jsx simplified — competitor_refs fetch removed (style-guide lives server-side)
  - Outfits.jsx with full AI generation modal — archetype select, calls /api/generate-outfits, saves ownerless
affects: [10-06, phase-11-roles]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Archetype-scoped generation: filter existing records by archetype, pass existingNames/Descriptions to API, save with archetype field and without persona_id/owner"
    - "Shared-catalog ownerless writes: PocketBase collection must have owner.required=false for ownerless creates to succeed — removing from storage.js OWNED is not enough"
    - "AI modal pattern: overlay div, archetype select (11 slugs), qty input, Loader2 spinner, aiResult display — reused across Scenarios and Outfits"

key-files:
  created:
    - migrations/1700000003_owner_optional.js
  modified:
    - prompt-factory/src/pages/Scenarios.jsx
    - prompt-factory/src/pages/Speeches.jsx
    - prompt-factory/src/pages/Outfits.jsx

key-decisions:
  - "owner.required=false migration required at PB schema level — removing from storage.js OWNED alone causes HTTP 400 on ownerless creates"
  - "Speeches simplification: competitor_refs body removed entirely (style-guide injected server-side in 10-04); no modal change visible to user"
  - "Archetype slugs defined as a constant ARCHETYPES in each page component (not a shared module) — sufficient for 3 pages, refactor if more pages need it"

patterns-established:
  - "Archetype-scoped AI generation: filter by archetype before building existingNames, POST body has {archetype, quantity, existingScenarios/existingOutfits}, save with archetype: aiArchetype and no persona_id"
  - "Shared-catalog PB schema: owner field kept but required=false — non-destructive, existing records with owners untouched"

requirements-completed: []

# Metrics
duration: ~90min
completed: 2026-05-31
---

# Phase 10 Plan 05: Frontend — Archetype Catalog Across Scenarios, Speeches, Outfits Summary

**Three generation pages migrated to shared archetype catalog: Scenarios drops persona_id, Speeches drops competitor_refs fetch, Outfits gains full AI modal — all via a schema fix (owner.required=false) needed but absent from prior plans**

## Performance

- **Duration:** ~90 min
- **Started:** 2026-05-31
- **Completed:** 2026-05-31
- **Tasks:** 3 (+ 1 deviation fix)
- **Files modified:** 4 (3 frontend pages + 1 migration)

## Accomplishments

- Scenarios.jsx fully migrated: aiPersonaId → aiArchetype, generateAiScenarios filters/saves by archetype, modal uses 11-option archetype select, no persona_id in saved records
- Speeches.jsx simplified: useCompetitorRefs state and full competitor_refs fetch block removed; generate-speeches body no longer sends competitorRefs (server handles style-guide injection via 10-04)
- Outfits.jsx gains AI generation modal: Sparkles/Loader2 imports, generateAiOutfits function calling /api/generate-outfits, archetype select, saves ownerless shared-catalog records
- Schema deviation fixed: migration 1700000003_owner_optional.js sets owner.required=false on outfits and speeches in prod PB — without this, all shared-catalog writes failed with HTTP 400

## Task Commits

1. **Task 1+2: Adapt Scenarios.jsx + Speeches.jsx + Outfits.jsx** — `0e8fee9` (feat — prompt-factory repo)
2. **Deviation fix: owner.required=false migration** — `a322a9b` (fix — prompt-factory-db repo)

## Files Created/Modified

- `prompt-factory/src/pages/Scenarios.jsx` — aiPersonaId→aiArchetype, ARCHETYPES const, generateAiScenarios by archetype, saves without persona_id
- `prompt-factory/src/pages/Speeches.jsx` — removed useCompetitorRefs, competitor_refs fetch block, and competitorRefs body field; removed unused pb import
- `prompt-factory/src/pages/Outfits.jsx` — added Sparkles/Loader2 imports, showAiModal/aiArchetype/aiQty/aiGenerating/aiResult states, ARCHETYPES const, generateAiOutfits function, "Gerar com IA" header button, full modal JSX
- `migrations/1700000003_owner_optional.js` — sets owner.required=false on outfits and speeches collections (non-destructive, existing records with owners preserved)

## Decisions Made

- **owner.required=false is a schema migration, not a frontend concern.** Removing owner from storage.js OWNED only stops the frontend from sending the field — the PB collection schema still enforced required=true server-side. The fix must live in a migration. This was missed by plans 10-04 and 10-05 which both modified the OWNED config.
- **Speeches change is invisible to users** — the competitor_refs removal is purely internal (network request eliminated); the modal UI and output quality are unchanged or improved (server now uses the distilled style-guide).
- **ARCHETYPES defined per-component** for now. Three pages is not enough to justify a shared constants module; revisit in Phase 11 if more pages need it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] owner.required=false migration for outfits and speeches**
- **Found during:** Task 3 smoke test (after deploy of 0e8fee9)
- **Issue:** Plans 10-04 and 10-05 removed owner from storage.js OWNED so the frontend stops sending it (correct for shared-catalog D-02). However, both the outfits and speeches PocketBase collections still had `owner` defined as a required field. Any ownerless create returned HTTP 400 "owner: Cannot be blank". The smoke test on /outfits caught this immediately — a direct ownerless POST to /api/collections/outfits/records failed until the migration was applied.
- **Fix:** Migration `1700000003_owner_optional.js` — fetches both collections and sets `owner.required = false` via the JSVM API, then saves. Non-destructive: the field is kept, existing records with an owner value are untouched. Deployed to prod PB by docker cp + restart.
- **Files modified:** `migrations/1700000003_owner_optional.js`
- **Verification:** sqlite3 on prod container confirmed `owner.required=0` on outfits and speeches after migration; direct ownerless POST to /api/collections/outfits/records returned a record id (cleanup confirmed); smoke test passed.
- **Committed in:** `a322a9b` (prompt-factory-db repo)
- **Key learning:** Shared-catalog architecture requires owner.required=false at the PB schema level. Future plans that remove a field from OWNED must also include a migration to set required=false on the corresponding PocketBase collection field.

---

**Total deviations:** 1 auto-fixed (Rule 2 — missing critical schema constraint)
**Impact on plan:** Required for correctness — without it all shared-catalog writes fail. Non-destructive. No scope creep.

## Issues Encountered

- Without the owner-optional migration, ownerless outfits/speeches creates returned HTTP 400. The PB admin UI showed T-10-16 (threat register) as already resolved for API rules (permissive rules in prod from earlier phases), but the schema required-field constraint is enforced before API rules fire. Fixed by migration before smoke completion.

## Visual Smoke Evidence

All smoke tests run via chrome-devtools-mcp as smoke@example.com (admin):

- **/scenarios:** "Gerar com IA" modal opens with archetype select showing all 11 archetypes + helper text "salva no catálogo compartilhado (sem persona_id)". No persona dropdown.
- **/outfits:** "Gerar com IA" button visible in header. Modal opens with 11-archetype select. Ownerless outfit create verified working post-migration (POST returned record id; record cleaned up).
- **/outfits (side effect visible):** O01–O17 shown as inactive — the 17 unlinked American-persona outfits deactivated by plan 10-03. Expected state confirmed.
- **/scenarios (side effect visible):** R01–R10 shown as inactive — the 10 unlinked American-persona scenarios deactivated by plan 10-03. Expected state confirmed.
- **/speeches:** Network panel shows only `speeches` and `personas` fetches — no `competitor_refs` request. Verified the fetch block was fully removed.

## User Setup Required

None — migration applied to prod PB automatically; no manual steps required.

## Next Phase Readiness

- All three generation pages operate on the shared archetype catalog (D-02). Alex can generate scenarios, outfits, and speeches by archetype directly in the app.
- Inactive records (O01–O17, R01–R10) remain in place — deactivated, not deleted; available for reactivation or deletion.
- Phase 11 (roles/multi-user) can now rely on owner being optional on outfits/speeches; admin vs funcionario visibility is the next gate.
- Known gap: outfits/speeches generated without owner are visible to all authenticated users (no role filtering yet). Acceptable for single-user v1; Phase 11 closes this.

---
*Phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed*
*Completed: 2026-05-31*
