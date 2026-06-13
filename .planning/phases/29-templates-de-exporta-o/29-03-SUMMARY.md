---
phase: 29-templates-de-exporta-o
plan: "03"
subsystem: ui
tags: [export, templates, react, dropdown, renderTemplate, pocketbase]

requires:
  - phase: 29-01
    provides: renderTemplate() pure function + useExportTemplates() hook
  - phase: 29-02
    provides: ExportTemplates CRUD page (templates live in PB)

provides:
  - ProductionQueue with template dropdown + renderTemplate-aware buildMarkdown/copyDayN
  - GeneratedPrompts with template dropdown + renderTemplate-aware handleCopy/exportFiltered
  - Fallback to legacy export when no templates configured (zero regression)

affects:
  - Phase 30 (AIReviewer): no overlap, but completing all EXPORT-* requirements marks Phase 29 done

tech-stack:
  added: []
  patterns:
    - "Template dropdown: rendered only when exportTemplates.length > 0; consistent select-field styling"
    - "selectedTemplate = useMemo: selectedTemplateId → find in exportTemplates → fallback to defaultTemplate → null"
    - "useEffect pre-selects defaultTemplate.id when selectedTemplateId === null (first load guard)"
    - "buildMarkdown conditional: selectedTemplate ? renderTemplate(...) : formatPromptForExport(...)"
    - "exportFiltered: renderTemplate map → join → exportAsMarkdown; or fallback exportAllAsMarkdown"

key-files:
  created: []
  modified:
    - src/pages/ProductionQueue.jsx
    - src/pages/GeneratedPrompts.jsx

key-decisions:
  - "buildMarkdown keeps the EXPORT_INSTRUCTION + PAGE_MARKER_PREFIX + page-section grouping unchanged; only the per-prompt formatter switches between renderTemplate and formatPromptForExport"
  - "copyDayN left structurally unchanged — it calls buildMarkdown which is now template-aware; Safari clipboard pitfall order preserved"
  - "handleExportOne (GeneratedPrompts) left unchanged — individual raw export not affected by template selection"
  - "Dropdown placement: ProductionQueue → before Export MD/JSON buttons (ml-auto flex group); GeneratedPrompts → alongside Exportar Todos button in header row"

patterns-established:
  - "Dual-path export: all export-producing functions check selectedTemplate non-null before using renderTemplate; null means legacy path"

requirements-completed: [EXPORT-05, EXPORT-06, EXPORT-07]

duration: ~20min
completed: "2026-06-13"
---

# Phase 29 Plan 03: Dropdown de Template em ProductionQueue e GeneratedPrompts Summary

**Template dropdown wired to ProductionQueue (copyDayN/Export MD) and GeneratedPrompts (handleCopy/Exportar Todos) — EXPORT-05/06/07 complete, legacy fallback preserved**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-06-13T19:00:00Z
- **Completed:** 2026-06-13T19:20:00Z
- **Tasks:** 2 auto (+ 1 checkpoint:human-verify awaiting approval)
- **Files modified:** 2

## Accomplishments

- `ProductionQueue.jsx`: `useExportTemplates` + `renderTemplate` imported; `selectedTemplate` derived via `useMemo`; `buildMarkdown` routes through `renderTemplate` when template non-null; dropdown rendered before Export MD/JSON buttons
- `GeneratedPrompts.jsx`: same hook/state pattern; `handleCopy` uses `renderTemplate` when template selected; new `exportFiltered()` replaces `exportAllAsMarkdown` call on button click; dropdown in header alongside Exportar Todos
- Build passes clean (zero Vite errors)

## Task Commits

1. **Task 1: Dropdown de template e renderTemplate em ProductionQueue** - `f6025c6` (feat)
2. **Task 2: Dropdown de template e renderTemplate em GeneratedPrompts** - `7c0571a` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — import useExportTemplates/renderTemplate; selectedTemplate state/memo/effect; buildMarkdown dual-path; template dropdown in filter bar
- `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` — same pattern; handleCopy dual-path; exportFiltered(); template dropdown in header

## Decisions Made

- `buildMarkdown` keeps existing structure (EXPORT_INSTRUCTION, PAGE_MARKER_PREFIX, page grouping, 5-prompt batching) intact; only the per-prompt formatter changes — minimizes diff risk.
- `copyDayN` untouched structurally; inherits template-awareness from `buildMarkdown` (Safari clipboard pitfall order preserved).
- `handleExportOne` (individual download) left on raw `final_prompt` as specified — not a template-controlled action.

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## Known Stubs

None. Both pages load live templates from PocketBase via `useExportTemplates`. Fallback to legacy path when `exportTemplates.length === 0`.

## Threat Flags

No new threat surfaces. T-29-03-02 (prototype pollution via template parts) mitigated: `renderTemplate` iterates only over `EXPORT_PARTS` fixed list. T-29-03-04 (Safari clipboard): confirmed `const text = buildMarkdown(generatedDay)` still executes before `await copyToClipboard(text)` in `copyDayN`.

## Checkpoint: Human Verification Required

**Status:** AWAITING APPROVAL

The following verification steps need to be performed:

1. Access `/export-templates` — confirm at least 1 template with "Padrão" badge exists
2. Access `/queue` (ProductionQueue) — confirm template dropdown appears next to "Export MD"
3. With a generated prompt available, verify "Copiar 5" copies text in expected format (header "# HH:MM - Prompt N", persona, cenário, fala, technical_spec)
4. Switch to a template without `technical_spec` part — verify copied output omits "**technical_specifications:**"
5. Access `/history` (GeneratedPrompts) — confirm template dropdown next to "Exportar Todos"
6. Copy an individual prompt and verify format uses selected template
7. EXPORT-07: with factory default template, output of "Copiar 5" is identical to pre-Phase-29 format

## Self-Check: PASSED

- [x] `src/pages/ProductionQueue.jsx` modified with useExportTemplates + renderTemplate + dropdown
- [x] `src/pages/GeneratedPrompts.jsx` modified with useExportTemplates + renderTemplate + dropdown
- [x] Commit `f6025c6` exists (ProductionQueue)
- [x] Commit `7c0571a` exists (GeneratedPrompts)
- [x] Build: `npx vite build` — no errors

---
*Phase: 29-templates-de-exporta-o*
*Completed: 2026-06-13*
