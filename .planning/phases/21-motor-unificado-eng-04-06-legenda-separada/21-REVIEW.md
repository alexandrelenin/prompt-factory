---
phase: 21-motor-unificado-eng-04-06-legenda-separada
reviewed: 2026-06-12T19:37:07Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
  - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
  - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
findings:
  critical: 1
  warning: 3
  info: 2
  total: 6
status: issues_found
---

# Phase 21: Code Review Report

**Reviewed:** 2026-06-12T19:37:07Z
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Phase 21 refactored `buildPrompt()` to return `{ prompt, caption }`, delegated `generateRandomPrompt()` to `generateSlotPrompt()`, and updated `PromptGenerator.jsx` to display two separate textareas with a "Legenda IA" toggle. The `BulkGenerator.jsx` correctly handles the new return shape throughout. However, `PromptGenerator.jsx` contains a key-name mismatch that causes a TypeError crash on every "Random Generate" invocation — the single worst regression introduced by the refactor.

## Critical Issues

### CR-01: `result.technicalSpec` is `undefined` — TypeError crash on Random Generate

**File:** `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx:160`

**Issue:** `generateSlotPrompt()` returns `{ speech, scenario, outfit, techSpec, prompt, caption }` (key is `techSpec`). `generateRandomPrompt()` spreads that result directly: `return { page, persona, ...result }`. `PromptGenerator.handleRandomGenerate()` then reads `result.technicalSpec.id` — but the key in the spread object is `techSpec`, not `technicalSpec`. `result.technicalSpec` is `undefined`, so `.id` throws a `TypeError: Cannot read properties of undefined (reading 'id')`. This crash fires every time the user clicks "Random Generate", regardless of data state.

**Evidence:**
- `promptEngine.js:653`: `return { speech, scenario, outfit, techSpec, prompt, caption }`
- `promptEngine.js:714`: `return { page, persona, ...result }` — spreads `techSpec`
- `PromptGenerator.jsx:160`: `setSelectedTechId(result.technicalSpec.id)` — reads non-existent key

**Fix:**
```js
// PromptGenerator.jsx line 160 — fix key name to match generateSlotPrompt return shape
setSelectedTechId(result.techSpec.id)
```

## Warnings

### WR-01: `technicalSpec.technical_text` accessed without null guard in `!leanMode` path

**File:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js:176`

**Issue:** When `leanMode` is `false`, `buildPrompt()` pushes `technicalSpec.technical_text` into the sections array as a bare property access — no optional chaining or fallback. If `technical_text` is absent from a record (empty field, schema migration gap), the string `"undefined"` is silently embedded in the output prompt. `validatePromptSelection` checks `!technicalSpec` but does not check `technical_text`. The same spec object used in `buildAgentInstructions` (line 191) correctly guards with `?.technical_text`.

**Fix:**
```js
// promptEngine.js line 176 — guard technical_text
`---\n\n**technical_specifications:**\n${technicalSpec.technical_text ?? '(sem especificação técnica)'}`,
```

### WR-02: `persona.negative_rules` interpolated without null guard — outputs literal `"undefined"` in prompt

**File:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js:177`

**Issue:** `persona.negative_rules` is interpolated directly in a template string. If the field is absent or null in PocketBase (optional field on creation, or a persona created before the field existed), the output prompt contains `**negative_rules:** undefined`. Unlike `technical_text`, there is no guard anywhere in this call path.

**Fix:**
```js
// promptEngine.js line 177
`---\n\n**negative_rules:** ${persona.negative_rules ?? ''}`,
```

### WR-03: Caption not shown or copyable in BulkGenerator view modal

**File:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx:1065`

**Issue:** Phase 21 introduced separate caption storage (`g.caption`, `g.promptData.caption`). The BulkGenerator list view shows the prompt but the "Ver" modal (`viewPrompt`) only renders `viewPrompt.prompt` — the caption is never displayed or offered for copying. `copyAll` and `exportAll` also only export the prompt text. For the persona-only bulk path (the primary use case), there is no UI path to retrieve the generated caption after the bulk run.

**Fix:** Add a caption section to the view modal:
```jsx
{/* After the prompt pre block, inside the view modal */}
{viewPrompt.caption && (
  <div className="mt-4">
    <div className="flex items-center justify-between mb-2">
      <h3 className="text-sm font-semibold text-gray-400">Legenda</h3>
      <button onClick={() => copyToClipboard(viewPrompt.caption)} className="p-1.5 hover:bg-dark-600 rounded text-gray-500 hover:text-white">
        <Copy className="w-3.5 h-3.5" />
      </button>
    </div>
    <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4 max-h-[200px] overflow-y-auto">
      {viewPrompt.caption}
    </pre>
  </div>
)}
```

## Info

### IN-01: `effectiveSlots` in `PromptGenerator` does not apply the chronological sort that `BulkGenerator` uses

**File:** `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx:50`

**Issue:** `BulkGenerator.jsx:80` sorts `effectiveSlots` by minute-of-day before use. `PromptGenerator.jsx:50` does not sort — `effectiveSlots` may arrive in arbitrary PocketBase order. The slot dropdown is displayed in unsorted order. This is not a data-correctness issue (the engine picks by closest time, not by array position) but the user-facing slot list is confusing if slots are out of order.

**Fix:** Apply the same sort:
```js
// PromptGenerator.jsx line 50
const slotMinutes = (s) => { const [h, m] = String(s.slot || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER }
const effectiveSlots = (slots.length > 0 ? slots : SLOT_DEFAULTS).slice().sort((a, b) => slotMinutes(a) - slotMinutes(b))
```

### IN-02: `generateRandomPrompt` re-parses `best.slot` on every `reduce` iteration via nested IIFE

**File:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js:684`

**Issue:** The `bestDiff` calculation inside the `reduce` callback wraps a fresh string-split+parseInt of `best.slot` in an IIFE on every iteration, making it O(n) string parsing per step instead of O(1). With `SLOT_DEFAULTS` having 5 entries this is harmless, but the pattern is unnecessarily complex and harder to read than pre-computing slot minutes once.

**Fix:** Pre-compute slot minutes before the reduce:
```js
const toMinutes = s => {
  const [h, m] = String(s.slot || '').split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : Infinity
}
const closestSlot = slots.reduce((best, s) => {
  const diff = Math.abs(toMinutes(s) - nowMinutes)
  return diff < Math.abs(toMinutes(best) - nowMinutes) ? s : best
}, slots[0])
```

---

_Reviewed: 2026-06-12T19:37:07Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
