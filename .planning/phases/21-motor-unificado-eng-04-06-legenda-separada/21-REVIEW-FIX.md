---
phase: 21-motor-unificado-eng-04-06-legenda-separada
fixed_at: 2026-06-12T20:00:00Z
review_path: .planning/phases/21-motor-unificado-eng-04-06-legenda-separada/21-REVIEW.md
iteration: 1
findings_in_scope: 4
fixed: 4
skipped: 0
status: all_fixed
---

# Phase 21: Code Review Fix Report

**Fixed at:** 2026-06-12T20:00:00Z
**Source review:** `.planning/phases/21-motor-unificado-eng-04-06-legenda-separada/21-REVIEW.md`
**Iteration:** 1

**Summary:**
- Findings in scope: 4 (CR-01, WR-01, WR-02, WR-03)
- Fixed: 4
- Skipped: 0

## Fixed Issues

### CR-01: `result.technicalSpec` is `undefined` — TypeError crash on Random Generate

**Files modified:** `src/pages/PromptGenerator.jsx`
**Commit:** a56b45a
**Applied fix:** Changed `result.technicalSpec.id` → `result.techSpec.id` on line 160. The key returned by `generateSlotPrompt()` (and spread via `generateRandomPrompt()`) is `techSpec`, not `technicalSpec`. Fix eliminates the TypeError crash on every "Random Generate" click.

### WR-01: `technicalSpec.technical_text` accessed without null guard in `!leanMode` path

**Files modified:** `src/lib/promptEngine.js`
**Commit:** 4fb6852
**Applied fix:** Added `?? '(sem especificação técnica)'` fallback to `technicalSpec.technical_text` interpolation on line 176. Prevents literal `"undefined"` from appearing in generated prompts when the field is absent.

### WR-02: `persona.negative_rules` interpolated without null guard

**Files modified:** `src/lib/promptEngine.js`
**Commit:** 4fb6852
**Applied fix:** Added `?? ''` fallback to `persona.negative_rules` interpolation on line 177. Prevents `**negative_rules:** undefined` from appearing in generated prompts for personas missing this optional field. Both WR-01 and WR-02 were applied in the same atomic commit since they are adjacent lines in the same `!leanMode` block.

### WR-03: Caption not shown or copyable in BulkGenerator view modal

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** cd83a79
**Applied fix:** Added a conditional caption section below the prompt `<pre>` block in the "Ver" modal. The section renders only when `viewPrompt.caption` is truthy, showing a `<pre>` with the caption text and a `Copy` button that calls `copyToClipboard(viewPrompt.caption)`. Both `copyToClipboard` and `Copy` were already imported in the file — no new imports needed.

## Skipped Issues

None.

---

_Fixed: 2026-06-12T20:00:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
