---
phase: 13-configurable-slots-crud
reviewed: 2026-06-04T00:00:00Z
depth: standard
files_reviewed: 9
files_reviewed_list:
  - deploy/pocketbase/pb_migrations/1700000006_posting_slots.js
  - deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js
  - deploy/roles/rules.js
  - /home/alex/projects/prompt-factory/src/App.jsx
  - /home/alex/projects/prompt-factory/src/components/Layout.jsx
  - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
  - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
  - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
  - /home/alex/projects/prompt-factory/src/pages/Slots.jsx
findings:
  critical: 2
  warning: 4
  info: 2
  total: 8
status: issues_found
---

# Phase 13: Code Review Report

**Reviewed:** 2026-06-04
**Depth:** standard
**Files Reviewed:** 9
**Status:** issues_found

## Summary

Phase 13 moves posting-slot config from hardcoded JS to a `posting_slots` PocketBase collection. The schema migration, seed, and rules are structurally sound. The main concern is a crash-level divide-by-zero in BulkGenerator when the PB collection is empty and `getSlotConfig` fallback is not used by the consumers, plus a missing field on caption results that silently produces wrong output for every AI-generated caption. There are also client-side-only admin gates (route reachable by URL for funcionarios) and a non-integer intensity filter that lets garbage values through to the DB.

---

## Critical Issues

### CR-01: Division by zero crash when `posting_slots` is empty (BulkGenerator)

**File:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx:184` and `:262`

**Issue:** `slotsToGenerate` is built with `slots[i % slots.length]`. If the PB collection returns zero active slots (fresh deploy before seed runs, or all slots deactivated), `slots.length` is `0` and `i % 0` is `NaN`, causing `base` to be `undefined`. Dereferencing `base.slot`, `base.label`, and `base.intensities` on the next line crashes the generate function with an unhandled TypeError. This path is reached before any null-check. The `getSlotConfig` fallback in `promptEngine.js` exists but is never called by BulkGenerator — the page reads slots via `useCollection` directly (line 55) and does no guard.

**Fix:**
```js
// Before building slotsToGenerate, guard against empty slots.
// Fall back to SLOT_DEFAULTS from promptEngine if needed.
import { SLOT_DEFAULTS } from '../lib/promptEngine'   // export SLOT_DEFAULTS from promptEngine.js

const effectiveSlots = slots.length > 0 ? slots : SLOT_DEFAULTS

const slotsToGenerate = Array.from({ length: qty }, (_, i) => {
  const base = effectiveSlots[i % effectiveSlots.length]
  return { ...base, slot: `${base.slot}#${i + 1}`, label: `Prompt ${i + 1}` }
})
```
Same fix applies to the identical block at line 261-263.

---

### CR-02: `r.emotionCategory` is always `undefined` — AI captions always use wrong fallback category

**File:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx:326`

**Issue:** The caption batch request is built from `results` items:
```js
emotion_category: r.emotionCategory || 'conexão emocional'
```
But `results` items are pushed at lines 208–236 and 286–315, and neither block sets an `emotionCategory` field. The speech object inside `generateSlotPrompt`'s return value has `speech.emotion_category` (snake_case), but that value is never propagated onto the result item. Consequently every single AI-generated caption is sent to the server as `emotion_category: 'conexão emocional'`, ignoring the actual emotion of the speech. This causes systematically wrong captions for every non-`conexão emocional` slot when AI mode is on.

**Fix:**
Add `emotionCategory: speech.emotion_category` (or `emotion_category`) to both `results.push()` blocks:
```js
results.push({
  // ... existing fields ...
  intensity: speech.intensity_level,
  emotionCategory: speech.emotion_category,   // ADD THIS LINE
  prompt: finalPrompt,
  // ...
})
```
Then line 326 will correctly use `r.emotionCategory || 'conexão emocional'`.

---

## Warnings

### WR-01: `/slots` route is accessible by URL to `funcionario` users — admin guard is nav-only

**File:** `/home/alex/projects/prompt-factory/src/App.jsx:37` and `/home/alex/projects/prompt-factory/src/pages/Slots.jsx`

**Issue:** The `/slots` route is wrapped only in `RequireAuth` (authentication check), not in any admin-role guard. The `adminOnly: true` flag in `Layout.jsx` hides the nav link from funcionario users, but a funcionario who knows the URL can navigate directly to `/slots`. Once there, the `save()` and `handleDelete()` functions call `updateItem`/`addItem` on `posting_slots`. Those calls will fail at the PB API rule level (admin-only write rules), but the page renders fully with the "Novo Slot" button and all slot data visible, and the error is only surfaced after the user attempts a write. The same pattern applies to all other `adminOnly: true` pages, so this is not new to Phase 13 — but since Slots.jsx is the only new CRUD page in this phase, it is the one being shipped now.

**Fix:** Add an early role guard inside `Slots.jsx`:
```jsx
import pb from '../lib/pb'

export default function Slots() {
  const userRole = pb.authStore.record?.role
  if (userRole !== 'admin') {
    return <div className="p-6 text-gray-500">Acesso restrito a administradores.</div>
  }
  // ... rest of component
}
```

---

### WR-02: `allLoading` uses `&&` (AND) instead of `||` (OR) — loading guard fires only when ALL collections load simultaneously

**File:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx:57` and `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx:34`

**Issue:** `allLoading = lPages && lPersonas && lScenarios && lSpeeches && lOutfits && lTechSpecs`. This expression is `true` only when every loading flag is simultaneously `true`, which realistically only happens in the very first render. As soon as the first collection resolves (its flag flips to `false`), `allLoading` becomes `false` even though the remaining 5 collections still have `null` data. The component renders immediately with partial data: `(pagesRaw ?? [])` handles the null gracefully via `??`, but downstream code (e.g. `personas.find(...)` returning `undefined`, `technicalSpecs[0]` being `undefined`) is unguarded. The correct expression should be `||` to show the loading screen until all collections have settled. This bug predates Phase 13 but is present unchanged in both files touched by this phase.

**Fix:**
```js
// BulkGenerator.jsx:57 and PromptGenerator.jsx:34
const allLoading = lPages || lPersonas || lScenarios || lSpeeches || lOutfits || lTechSpecs
```

---

### WR-03: Intensity validation accepts non-integer and negative floats (e.g. `1.5`, `-0.1`)

**File:** `/home/alex/projects/prompt-factory/src/pages/Slots.jsx:38-40`

**Issue:** The intensity parse-and-validate step is:
```js
const ints = form.intensities.split(',')
  .map(s => Number(s.trim()))
  .filter(n => !isNaN(n) && n !== 0)
if (ints.length === 0 || ints.some(n => n < 1 || n > 5)) { ... }
```
The guard `n < 1 || n > 5` correctly blocks values outside `[1,5]`, but values like `1.5` or `4.9` pass through and are stored as JSON floats in `intensities`. Downstream code in `generateSlotPrompt` checks `intensities.includes(s.intensity_level)` where `intensity_level` is an integer (1–5). A float like `1.5` will never match any speech's integer intensity, effectively making the slot filter always miss and fall back to the full pool. The bug manifests silently — no error, wrong behavior.

**Fix:**
```js
.filter(n => !isNaN(n) && n !== 0 && Number.isInteger(n))
```

---

### WR-04: `getSlotConfig` in `promptEngine.js` is dead code — no caller exists

**File:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js:166-184`

**Issue:** `getSlotConfig` was the original async function for fetching slot config from PB. Phase 13 migrated BulkGenerator and PromptGenerator to use `useCollection('posting_slots')` directly. A grep across all files in `src/` shows `getSlotConfig` is exported but never imported or called anywhere. It remains as dead code that will confuse future contributors into thinking it is the canonical slot-fetch path (it is not — the hook is). It also calls `getCollection('posting_slots')` internally, which would result in a redundant second fetch if someone does call it.

**Fix:** Either delete `getSlotConfig` from `promptEngine.js`, or add an `@deprecated` JSDoc note and a TODO to remove it. Exporting `SLOT_DEFAULTS` is still useful (see CR-01), so keep that constant.

---

## Info

### IN-01: `horario` field `max: 5` constraint is tight — rejects valid extended formats

**File:** `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js:47`

**Issue:** `max: 5` is the exact length of `HH:MM`. This is intentional and correct for the current use case. However, the comment says `time_bucket` will become a select in Phase 14 and the field may evolve. If the `horario` field is ever repurposed to carry a display label like `"08:00h"` (6 chars), existing records would need migration. This is a low-risk forward-compat note, not a current bug.

**Fix:** No immediate action needed. Keep `max: 5` as-is; it enforces the intended HH:MM format. Document in schema comments that `horario` is the raw 5-char key, distinct from `label`.

---

### IN-02: Seed migration filter uses string interpolation instead of parameterized filter

**File:** `deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js:48` and `:71`

**Issue:** The dedup check uses template-literal interpolation:
```js
app.findRecordsByFilter("posting_slots", `horario = "${s.horario}"`, "", 1, 0)
```
The values come from the hardcoded `SLOTS` constant, so there is no real injection risk here. However, PocketBase's JSVM `findRecordsByFilter` accepts a 5th argument for named params (`{ "horario": s.horario }`) which is the safe pattern:
```js
app.findRecordsByFilter("posting_slots", `horario = {:horario}`, "", 1, 0, { horario: s.horario })
```
This is an info-level note only because the current interpolated values are static constants, not user input. If this pattern is copy-pasted to a migration that handles external input, it becomes a security issue.

---

_Reviewed: 2026-06-04_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
