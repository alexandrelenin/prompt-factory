---
phase: 25-fechar-gaps-auditoria-v3-0
plan: 03
subsystem: ui
tags: [react, pocketbase, status-enum, confirm-modal, caption]

# Dependency graph
requires:
  - phase: 25-01
    provides: caption display pattern (p.caption || extractCaption fallback) in ProductionQueue
  - phase: 24-01
    provides: useConfirm/ConfirmModal foundation (reused here)
provides:
  - GeneratedPrompts.jsx with canonical status enum (generated|video_ready|posted|rejected)
  - GeneratedPrompts.jsx delete flow via useConfirm/ConfirmModal (no native confirm())
  - GeneratedPrompts.jsx view modal displays and copies persisted caption (viewPrompt.caption)
  - PromptGenerator.jsx handleMarkUsed writes status 'posted' (was 'used')
affects: [ProductionQueue, GeneratedPrompts, PromptGenerator]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - useConfirm/ConfirmModal reuse pattern extended to GeneratedPrompts (matches Personas/Outfits/Pages/Slots)
    - STATUS_LABELS map alongside STATUS_COLORS for pt-BR display of canonical enum
    - caption gated display: only renders when viewPrompt.caption is non-empty (no regression on legacy records)

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx
    - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx

key-decisions:
  - "GeneratedPrompts caption display uses viewPrompt.caption directly (no extractCaption fallback — sanctioned: GeneratedPrompts never parsed legacy markers, so adding extractCaption would be scope creep; caption block is gated on non-empty)"
  - "STATUS_LABELS map added in GeneratedPrompts alongside STATUS_COLORS so badge shows pt-BR labels without changing the status value comparison logic"
  - "Legacy-status badge fallback added (STATUS_COLORS[s] ?? 'bg-dark-500 text-gray-300') to handle any pre-migration records gracefully"

patterns-established:
  - "Canonical status enum everywhere: generated|video_ready|posted|rejected; 'posted' records used_at timestamp"
  - "useConfirm/ConfirmModal pattern: all CRUD delete actions in the app now use the Phase-24 modal, not native confirm()"

requirements-completed: [VAR-06, PROD-04, FIX-04]

# Metrics
duration: 15min
completed: 2026-06-12
---

# Phase 25 Plan 03: GeneratedPrompts canonical enum + ConfirmModal + caption display Summary

**GeneratedPrompts migrated to canonical status enum (generated|video_ready|posted|rejected), ConfirmModal wired for delete, and persisted caption displayed in view modal; PromptGenerator handleMarkUsed now writes 'posted' instead of 'used'**

## Performance

- **Duration:** 15 min
- **Started:** 2026-06-12T00:00:00Z
- **Completed:** 2026-06-12T00:15:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- All legacy status values (draft/approved/used) purged from GeneratedPrompts.jsx — STATUS_COLORS, filter dropdown, view-modal select, and updateStatus all use canonical enum only
- GeneratedPrompts delete now uses useConfirm/ConfirmModal (Phase-24 foundation), removing the last native `confirm()` call in the app
- GeneratedPrompts view modal shows and copies persisted `caption` field when non-empty (F1/VAR-06 — last screen that ignored caption)
- PromptGenerator handleMarkUsed writes `status: 'posted'` with `used_at` timestamp — records now recognized by ProductionQueue STATUS_FLOW without falling through to default 'generated' badge

## Task Commits

1. **Tasks 1+2: GeneratedPrompts + PromptGenerator canonical status + ConfirmModal + caption** - `04fedd4` (fix) — committed in sibling repo `/home/alex/projects/prompt-factory`

## Files Created/Modified
- `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` — canonical STATUS_COLORS+STATUS_LABELS, filter/select options, updateStatus 'posted' branch, useConfirm/ConfirmModal for delete, caption display block in view modal, `{modal}` render
- `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` — handleMarkUsed status 'used' → 'posted'

## Decisions Made
- Caption in GeneratedPrompts view modal uses `viewPrompt.caption` directly without `extractCaption` fallback — per plan specification: GeneratedPrompts never had extractCaption before, adding it would be scope creep. Caption block is conditionally rendered only when non-empty, so legacy records without caption are unaffected.
- Added `STATUS_LABELS` map alongside `STATUS_COLORS` to display pt-BR labels (Gerado/Vídeo Pronto/Postado/Rejeitado) in badges and selects without changing the underlying status comparison logic.
- Added fallback color class `?? 'bg-dark-500 text-gray-300'` on STATUS_COLORS lookups to handle any records with pre-migration status values gracefully in the UI.

## Deviations from Plan

None — plan executed exactly as written. Tasks 1 and 2 were batched into a single atomic commit since all changes to GeneratedPrompts.jsx were sequenced without clobber risk (each edit targeted a distinct block).

## Deploy/Browser Verification

**DEFERRED to orchestrator.** The plan's must_have browser confirmations (ConfirmModal appearing on delete, 'Marcar postado' writing 'posted' in prod, legenda visible in view modal for a v3 prompt) require:
1. `git push origin main` in the sibling repo (needs orchestrator approval)
2. Coolify deploy trigger (uuid nlcuerhphhsx5colix4qteam)
3. Hard reload after bundle hash change

These steps are explicitly deferred per plan constraints — no push, no deploy without owner approval.

## Issues Encountered
None.

## Next Phase Readiness
- F1 (VAR-06), F3 (PROD-04), F4 (FIX-04) are fully implemented and build-verified
- Ready for deploy + browser smoke test once orchestrator approves push
- F2 (VAR-04 / scenarios.speaker) is the remaining open gap from the v3.0 milestone audit (handled in 25-02)

---
*Phase: 25-fechar-gaps-auditoria-v3-0*
*Completed: 2026-06-12*
