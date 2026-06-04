# Phase 14: Time-of-day Coherence (scene ↔ slot) - Pattern Map

**Mapped:** 2026-06-04
**Files analyzed:** 2 (modified files only; no new files)
**Analogs found:** 2 / 2

---

## File Classification

| Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---------------|------|-----------|----------------|---------------|
| `src/lib/promptEngine.js` | utility (pure engine) | transform | `src/lib/promptEngine.js` lines 270–278 (speech layered fallback) | exact — same file, same cascade pattern |
| `src/pages/BulkGenerator.jsx` | component/caller | request-response | `src/pages/BulkGenerator.jsx` line 66 (slots mapping) + lines 189–201 and 268–281 (call sites) | exact — same file, same pattern extended |

---

## Pattern Assignments

### `src/lib/promptEngine.js` — new constants + functions (before `generateSlotPrompt`)

**What to add:** `TIME_OF_DAY_TO_BUCKET`, `BUCKET_ORDER`, `getAdjacentBuckets`, `deriveSlotBucket`, `sceneBucket`.

No analog elsewhere; these are pure constants/functions following the same style as `SLOT_DEFAULTS` (lines 158–164).

**Existing constant style to copy** (`SLOT_DEFAULTS`, lines 158–164):
```js
export const SLOT_DEFAULTS = [
  { slot: '08:00', label: '08:00 — leve/conexão', intensities: [1, 2], categories: ['conexão emocional', 'vulnerabilidade'] },
  { slot: '11:30', label: '11:30 — curiosidade/comentário', intensities: [2], categories: ['curiosidade', 'pergunta direta'] },
  // ...
]
```
New constants follow the same `export const NAME = ...` style (no class, no default export).

---

### `src/lib/promptEngine.js` — bucket sub-filter inside `generateSlotPrompt` (after line 268)

**Canonical analog:** the speech layered fallback (lines 270–278). This is the exact pattern to replicate for the scene bucket layer.

**Analog — speech layered fallback** (lines 270–278):
```js
// 4. Pool de falas disponíveis com fallbacks em camadas:
//    1ª tentativa: sem dedup + com intensidade
//    2ª: só intensidade (ignora dedup)
//    3ª: só dedup (ignora intensidade)
//    4ª: pool todo
let availableSpeeches = poolSpeeches.filter(s => !usedSpeechIds.has(s.id) && intensities.includes(s.intensity_level))
if (availableSpeeches.length === 0) availableSpeeches = poolSpeeches.filter(s => intensities.includes(s.intensity_level))
if (availableSpeeches.length === 0) availableSpeeches = poolSpeeches.filter(s => !usedSpeechIds.has(s.id))
if (availableSpeeches.length === 0) availableSpeeches = poolSpeeches
```

**New scene bucket layer:** insert AFTER line 268 (`if (availableScenarios.length === 0) availableScenarios = poolScenarios`), replacing the `availableScenarios` variable in place using the same `if (length === 0)` cascade:

```js
// 3b. Bucket sub-filter em camadas (Phase 14 / TIME-02):
//     1ª: cenas do bucket exato do slot
//     2ª: cenas dos buckets adjacentes (±1, sem wrap)
//     3ª: qualquer cena disponível (comportamento anterior)
if (slotBucket) {
  const exactBucket = availableScenarios.filter(s => sceneBucket(s) === slotBucket)
  if (exactBucket.length > 0) {
    availableScenarios = exactBucket
  } else {
    const adj = getAdjacentBuckets(slotBucket)
    const adjacentBucket = availableScenarios.filter(s => adj.includes(sceneBucket(s)))
    if (adjacentBucket.length > 0) availableScenarios = adjacentBucket
    // else: layer 3 = availableScenarios unchanged (full cap-filtered pool)
  }
}
```

Note: scenes with `null` bucket (unmapped/empty `time_of_day`) are NOT filtered out of layer 3 — `availableScenarios` at that point still contains them, per D-14-04.

---

### `src/lib/promptEngine.js` — `generateSlotPrompt` signature (line 228)

**Analog:** existing signature (lines 228–239). New param `slotBucket` is optional and appended last, consistent with `leanMode = false` at the end of the existing list.

**Existing signature** (lines 228–239):
```js
export function generateSlotPrompt({
  persona,
  page,
  scenarios,
  speeches,
  outfits,
  technicalSpecs,
  intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode = false,
}) {
```

**Extended signature** — add `slotBucket = null` after `leanMode`:
```js
export function generateSlotPrompt({
  persona,
  page,
  scenarios,
  speeches,
  outfits,
  technicalSpecs,
  intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode = false,
  slotBucket = null,
}) {
```
Non-breaking: all existing callers that omit `slotBucket` get `null`, which disables the bucket layer (D-14-04 degradation).

---

### `src/pages/BulkGenerator.jsx` — slots mapping (line 66)

**Analog:** the existing `.map()` on line 66 itself. Extend it to preserve `horario` and `time_bucket` so `deriveSlotBucket` can be called before the `#N` suffix is appended.

**Current mapping** (line 66):
```js
const slots = (slotsRaw ?? []).filter(s => s.status === 'active').map(s => ({
  slot: s.horario,
  label: s.label,
  intensities: s.intensities ?? [],
  categories: s.emotion_categories ?? []
}))
```

**Extended mapping** (Option B — derive at map time, cleanest):
```js
const slots = (slotsRaw ?? []).filter(s => s.status === 'active').map(s => ({
  slot: s.horario,
  label: s.label,
  intensities: s.intensities ?? [],
  categories: s.emotion_categories ?? [],
  slotBucket: deriveSlotBucket(s.horario, s.time_bucket),
}))
```

This requires importing `deriveSlotBucket` from `'../lib/promptEngine'`. The existing import on line 8 already imports from that module — add `deriveSlotBucket` to the named imports there.

**Existing import line 8:**
```js
import { buildPrompt, buildAgentInstructions, generateSlotPrompt, SLOT_DEFAULTS } from '../lib/promptEngine'
```

**SLOT_DEFAULTS edge case:** `SLOT_DEFAULTS` entries (lines 158–164) have no `horario` field. When `effectiveSlots` falls back to `SLOT_DEFAULTS`, `slot.slotBucket` will be `undefined`. `deriveSlotBucket(undefined, undefined)` must return `null` (graceful no-bucket degradation per D-14-04). Implement accordingly.

---

### `src/pages/BulkGenerator.jsx` — call site 1: persona-only path (lines 189–201)

**Analog:** the existing `generateSlotPrompt` call at lines 190–201. Add `slotBucket` to the destructured options object.

**Current call** (lines 190–201):
```js
const result = generateSlotPrompt({
  persona,
  page: null,
  scenarios,
  speeches: currentSpeeches,
  outfits,
  technicalSpecs,
  intensities: slot.intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode,
})
```

**Extended call** — add `slotBucket: slot.slotBucket` (last, after `leanMode`):
```js
const result = generateSlotPrompt({
  persona,
  page: null,
  scenarios,
  speeches: currentSpeeches,
  outfits,
  technicalSpecs,
  intensities: slot.intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode,
  slotBucket: slot.slotBucket,
})
```

Note: `slot.slot` at this point is `base.slot + '#' + (i+1)` (line 186). Bucket derivation is NOT done here — it was already done at the `.map()` on line 66, so `slot.slotBucket` carries the correct value from the original `horario`.

---

### `src/pages/BulkGenerator.jsx` — call site 2: pages path (lines 268–281)

**Analog:** identical structure to call site 1 above. Same change: add `slotBucket: slot.slotBucket`.

**Current call** (lines 269–280):
```js
const result = generateSlotPrompt({
  persona,
  page,
  scenarios,
  speeches: currentSpeeches,
  outfits,
  technicalSpecs,
  intensities: slot.intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode,
})
```

**Extended call:**
```js
const result = generateSlotPrompt({
  persona,
  page,
  scenarios,
  speeches: currentSpeeches,
  outfits,
  technicalSpecs,
  intensities: slot.intensities,
  usedSpeechIds,
  usedScenarioCount,
  leanMode,
  slotBucket: slot.slotBucket,
})
```

---

## Shared Patterns

### Layered cascade (if-length-zero)
**Source:** `src/lib/promptEngine.js` lines 275–278 (speech fallback)
**Apply to:** scene bucket sub-filter in `generateSlotPrompt`

The canonical project pattern for multi-layer fallback is:
```js
let pool = bigPool.filter(/* strictest criteria */)
if (pool.length === 0) pool = bigPool.filter(/* relaxed criteria */)
if (pool.length === 0) pool = bigPool.filter(/* even more relaxed */)
if (pool.length === 0) pool = bigPool  // full pool, no filter
```
The scene bucket layer must follow this exact shape — no early return, no exception, always ends with a non-empty pool (given `bigPool` is non-empty, which is guaranteed by the null-check at line 264).

### Archetype+fallback pool pattern
**Source:** `src/lib/promptEngine.js` lines 241–243
**Do NOT change:** the bucket layer goes AFTER `poolScenarios` is established. The archetype filter is untouched.

```js
const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
```

### Random draw
**Source:** `src/lib/promptEngine.js` line 282
**Do NOT change:** the draw always uses `availableScenarios` after all filtering is done. No change needed.

```js
const scenario = availableScenarios[Math.floor(Math.random() * availableScenarios.length)]
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| — | — | — | All changes are extensions of existing code in the same files. No new files. |

The five new pure functions (`TIME_OF_DAY_TO_BUCKET`, `BUCKET_ORDER`, `getAdjacentBuckets`, `deriveSlotBucket`, `sceneBucket`) have no direct analog in the codebase. Their implementation is fully specified by D-14-01 through D-14-04 in CONTEXT.md and the pitfalls in RESEARCH.md. Closest style reference is `SLOT_DEFAULTS` (plain `export const`, no class).

---

## Metadata

**Analog search scope:** `/home/alex/projects/prompt-factory/src/lib/`, `/home/alex/projects/prompt-factory/src/pages/`
**Files scanned:** 2 (promptEngine.js 365 lines, BulkGenerator.jsx ~400 lines)
**Pattern extraction date:** 2026-06-04
