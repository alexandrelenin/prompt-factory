# Phase 14: Time-of-day Coherence (scene ↔ slot) - Research

**Researched:** 2026-06-04
**Domain:** promptEngine.js — scene selection layer inside generateSlotPrompt
**Confidence:** HIGH (all findings from direct code inspection)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**D-14-01 — TIME_OF_DAY_TO_BUCKET map (10 terms → 4 buckets)**
- manhã ← `sunrise`, `morning`
- tarde ← `midday`, `afternoon`
- fim-de-tarde ← `sunset`, `dusk`, `golden hour`
- noite ← `twilight`, `early evening`, `evening`, `night`
- Case-insensitive + trim. Lives as a constant in the engine (e.g. `TIME_OF_DAY_TO_BUCKET`).

**D-14-02 — Bucket derivation: from horario + optional override**
- Derive bucket from `horario` (HH:MM):
  - manhã `05:00–11:59` · tarde `12:00–15:59` · fim-de-tarde `16:00–18:59` · noite `19:00–04:59`
- `posting_slots.time_bucket` is an optional override: if present and valid (one of the 4 canonical values), it wins. If empty or invalid, fall back to derivation.
- Confirmed against 5 live slots: 08:00→manhã, 11:30→manhã, 14:00→tarde, 16:30→fim-de-tarde, 20:00→noite.

**D-14-03 — Layered fallback (TIME-02)**
Inside the archetype pool (`poolScenarios`), scene selection goes:
1. Exact bucket of the slot
2. Adjacent buckets (±1 in linear order manhã < tarde < fim-de-tarde < noite; **no wrap** — noite is NOT adjacent to manhã)
3. Any active scene in the pool (current behavior)
The 2/day cap applies **above** all layers: filter by cap first, then apply bucket layers. Never return null for lack of bucket.

**D-14-04 — Orphan terms / unknown time_of_day**
Unmapped or empty `time_of_day` → treat scene as "no bucket" → eligible in any bucket (does not block selection, does not force artificial fallback).

### Claude's Discretion
- Exact names of constants/functions, position in the file
- Whether adjacent bucket gathers both neighbors into a single pool or tries one neighbor at a time — planner/executor decides, as long as D-14-03 is respected.

### Deferred Ideas (OUT OF SCOPE)
- Coverage of manhã for magnata/musico/vinhateiro (0 morning scenes today) — handled by fallback adjacent → tarde; feed Phase 15 (Catalog Expansion) to fill.
- Normalize time_of_day vocabulary in the database (10 terms with singletons: midday/dusk/twilight/early evening) → Phase 15-16 catalog work, not here.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TIME-01 | Motor casa a cena ao bucket de horário do slot (manhã/tarde/fim-de-tarde/noite) usando `time_of_day` da cena | D-14-01 map + bucket derivation (D-14-02) wired into `generateSlotPrompt` scene selection at lines 267–283 |
| TIME-02 | Fallback em camadas quando não há cena no bucket exato (bucket adjacente → qualquer cena do archetype) | D-14-03 layered fallback — exact → adjacent → pool; 2/day cap applies before layers |
| TIME-03 | Geração do dia respeita o horário do slot — verificável no output | Verifiable by generating for night slot (20:00) and checking that selected scenarios have time_of_day in {twilight, early evening, evening, night} when available |
</phase_requirements>

---

## Summary

This phase is a pure engine-layer change: thread the slot's time-bucket into `generateSlotPrompt`'s scene selection, between the existing archetype pool filter (line 243) and the random draw (line 282). No UI, no schema migration, no new collection.

The engine currently selects a scene from `poolScenarios` (lines 267–268) by applying only the 2/day repetition cap. Phase 14 adds a bucket sub-filter on top of that pool — three nested fallback levels — before the random draw. The slot's bucket must be derived from `horario` (or the `time_bucket` override) at the call site and passed into `generateSlotPrompt` as a new parameter.

**generateRandomPrompt** (PromptGenerator's "Random Generate" button) does NOT need the bucket layer for TIME-01/02/03 compliance. It is a slot-agnostic path (no slot object, no `horario`) that selects by wall-clock `hour`, and TIME-03 specifically says "geração do dia respeita o horário do **slot**". Out of scope for this phase.

**Primary recommendation:** Add a `slotBucket` parameter to `generateSlotPrompt`; derive bucket in BulkGenerator before the call (using `horario` from the raw slot record, before the `.map()` strips it); apply layered scene filter at lines 267–268.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Bucket derivation from horario | Frontend (engine module) | — | Pure function on a string; no async, no DB |
| TIME_OF_DAY_TO_BUCKET map | Frontend (engine module) | — | Constant colocated with derivation function |
| Layered scene filter | Frontend (engine module) | — | Inline within generateSlotPrompt, same file |
| Slot horario threading | Frontend (BulkGenerator caller) | — | Caller must propagate horario before mapping strips it |
| time_bucket override read | Frontend (BulkGenerator caller) | — | Raw slot record from PocketBase has both horario and time_bucket |

---

## Code Touch-Points (line-anchored)

### File: `/home/alex/projects/prompt-factory/src/lib/promptEngine.js`

**Lines 228–239 — `generateSlotPrompt` signature**
Current params: `persona, page, scenarios, speeches, outfits, technicalSpecs, intensities, usedSpeechIds, usedScenarioCount, leanMode`.
Change needed: add `slotBucket` (string | null | undefined). When `null`/`undefined`, the layer degrades to current behavior (D-14-04 — no bucket = eligible everywhere).

**Lines 241–243 — archetype pool (no change needed)**
```js
const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
```
`poolScenarios` is the correct insertion point — bucket filter goes AFTER this line, on the already-archetype-filtered pool.

**Lines 267–268 — repetition cap (current code)**
```js
let availableScenarios = poolScenarios.filter(s => (usedScenarioCount[s.id] || 0) < 2)
if (availableScenarios.length === 0) availableScenarios = poolScenarios
```
The bucket layer slots in AFTER the cap: `availableScenarios` is derived first (lines 267-268 unchanged), then the bucket sub-filter is applied on top of it.

**Lines 270–278 — speech fallback layers (reference pattern)**
```js
let availableSpeeches = poolSpeeches.filter(s => !usedSpeechIds.has(s.id) && intensities.includes(s.intensity_level))
if (availableSpeeches.length === 0) availableSpeeches = poolSpeeches.filter(s => intensities.includes(s.intensity_level))
if (availableSpeeches.length === 0) availableSpeeches = poolSpeeches.filter(s => !usedSpeechIds.has(s.id))
if (availableSpeeches.length === 0) availableSpeeches = poolSpeeches
```
The scene bucket layer should follow the identical `if (length === 0)` cascade pattern, applied to `availableScenarios` after the cap.

**Line 282 — random draw (no change needed)**
```js
const scenario = availableScenarios[Math.floor(Math.random() * availableScenarios.length)]
```
No change: just uses whatever `availableScenarios` has been narrowed to.

**New functions to add (before `generateSlotPrompt`):**

1. `TIME_OF_DAY_TO_BUCKET` — const map object (D-14-01)
2. `BUCKET_ORDER` — const array `['manhã', 'tarde', 'fim-de-tarde', 'noite']` for adjacency logic
3. `getAdjacentBuckets(bucket)` — returns array of ±1 neighbors, no wrap
4. `deriveSlotBucket(horario, timeBucketOverride)` — pure function implementing D-14-02
5. `sceneBucket(scenario)` — maps `scenario.time_of_day` through `TIME_OF_DAY_TO_BUCKET`; returns null for unmapped/empty (D-14-04)

### File: `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx`

**Line 66 — slots mapping (critical gap)**
```js
const slots = (slotsRaw ?? []).filter(s => s.status === 'active').map(s => ({
  slot: s.horario,
  label: s.label,
  intensities: s.intensities ?? [],
  categories: s.emotion_categories ?? []
}))
```
`horario` is mapped to `slot` (renamed), and `time_bucket` is **dropped entirely**. The object passed into the generation loop does NOT carry the original `horario` or `time_bucket`.

**Lines 263–265 — slotsToGenerate construction (also drops horario)**
```js
const slotsToGenerate = Array.from({ length: qty }, (_, i) => {
  const base = effectiveSlots[i % effectiveSlots.length]
  return { ...base, slot: `${base.slot}#${i + 1}`, label: `Prompt ${i + 1}` }
})
```
`base.slot` at this point is already `horario` (the renamed field). The `#N` suffix is for uniqueness in the result table. The `slotBucket` needed by the engine is NOT in `base` because it was stripped in the `.map()` at line 66.

**Fix options (Claude's Discretion — two viable approaches):**

Option A — Keep `horario` and `time_bucket` in the mapped slot object:
```js
// In the .map() at line 66:
map(s => ({
  slot: s.horario,
  horario: s.horario,          // keep original for bucket derivation
  time_bucket: s.time_bucket,  // keep override field
  label: s.label,
  intensities: s.intensities ?? [],
  categories: s.emotion_categories ?? []
}))
```
Then in the generation loop, derive `slotBucket = deriveSlotBucket(slot.horario, slot.time_bucket)` before calling `generateSlotPrompt`.

Option B — Derive bucket at mapping time:
```js
map(s => ({
  slot: s.horario,
  label: s.label,
  intensities: s.intensities ?? [],
  categories: s.emotion_categories ?? [],
  slotBucket: deriveSlotBucket(s.horario, s.time_bucket),
}))
```
Then pass `slot.slotBucket` directly. This requires importing `deriveSlotBucket` in BulkGenerator.

Option A is slightly safer (no import side-effect in the UI layer); Option B is cleaner. Either is correct.

**Lines 189–201 and 268–281 — two call sites for generateSlotPrompt**
Both need the `slotBucket` parameter added to the destructured options. The persona-only path (lines 189–201) uses `slot.slot` which has the `#N` suffix — bucket derivation must use the original `horario` before the suffix is appended.

### File: `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx`

**Lines 32–44 — slots mapping**
```js
const slots = (slotsRaw ?? []).filter(s => s.status === 'active').map(s => ({
  slot: s.horario,
  label: s.label,
  intensities: s.intensities ?? [],
  categories: s.emotion_categories ?? []
}))
```
Same pattern as BulkGenerator — horario dropped. BUT PromptGenerator does NOT call `generateSlotPrompt`. It calls `buildPrompt` (manual path, user picks everything) or `generateRandomPrompt` (random path, slot-agnostic). No change needed for TIME-01/02/03.

---

## Scenarios.jsx — time_of_day Field Analysis

The form (line 294–299) exposes only 5 values as a `<select>`:
`sunrise`, `morning`, `afternoon`, `sunset`, `night`

The AI generation path (line 126) falls back to `'sunset'` if the API returns nothing.

**Key finding:** The form vocabulary is a SUBSET of the 10 actual production values. The other 5 terms (`midday`, `dusk`, `golden hour`, `twilight`, `early evening`) exist only in already-saved records. New manual records via the form will always use one of the 5 form values. The D-14-01 map covers all 10 — this is already handled.

**No form change needed for Phase 14.** The mismatch between form options (5) and actual data (10 terms) is a Phase 15/16 catalog concern.

---

## Standard Stack

No new libraries. Engine-only change in pure JavaScript.

| Scope | File | Change Type |
|-------|------|-------------|
| New constants + pure functions | `promptEngine.js` (before `generateSlotPrompt`) | Add |
| `generateSlotPrompt` signature | `promptEngine.js` line 228 | Extend (non-breaking — new optional param) |
| Bucket sub-filter in scene selection | `promptEngine.js` lines 267–268 | Insert after (no deletion) |
| Slot object threading | `BulkGenerator.jsx` line 66 | Extend mapping to preserve horario/time_bucket |
| Call sites | `BulkGenerator.jsx` lines 189–201 and 268–281 | Add `slotBucket` to options |

---

## Package Legitimacy Audit

No packages installed in this phase. Engine-only change.

---

## Architecture Patterns

### generateSlotPrompt Scene Selection — Current Flow

```
[persona.archetype] ──→ matchScenarios (line 241)
[no archetype]      ──→ fallbackScenarios (line 242)
                           └─ poolScenarios (line 243)
                                  │
                    usedScenarioCount cap (line 267–268)
                                  │
                         availableScenarios
                                  │
                     random draw (line 282)
                                  │
                              scenario
```

### generateSlotPrompt Scene Selection — After Phase 14

```
[persona.archetype] ──→ matchScenarios (line 241)
[no archetype]      ──→ fallbackScenarios (line 242)
                           └─ poolScenarios (line 243)
                                  │
                    usedScenarioCount cap (line 267–268)
                                  │
                         availableScenarios
                                  │
             ┌─── slotBucket exact filter ──────────────┐
             │         (layer 1)                        │ empty
             │                                          ▼
             │    adjacent buckets filter          layer 2
             │         (layer 2)               ───────────
             │                                          │ empty
             │                                          ▼
             │    full availableScenarios          layer 3
             │         (current behavior)
             └───────────────────────────────────────────┘
                                  │
                         final availableScenarios
                                  │
                     random draw (line 282, unchanged)
                                  │
                              scenario
```

### Bucket Derivation Flow (BulkGenerator)

```
posting_slots record
   ├─ horario: "20:00"
   └─ time_bucket: "" (empty in prod today)
          │
    deriveSlotBucket(horario, time_bucket)
          │
    ┌─────┴──────────────────────────────┐
    │ time_bucket valid and non-empty?   │
    │ yes → return time_bucket            │
    │ no  → parse HH from horario        │
    │       apply faixa → return bucket  │
    └────────────────────────────────────┘
          │
      slotBucket ("noite" for 20:00)
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Adjacency with wrap (circular buckets) | noite→manhã wrap | Linear array, no wrap (D-14-03 explicit) |
| Re-fetching scenarios inside the engine | Async getCollection inside generateSlotPrompt | Collections already loaded and passed as params — keep engine synchronous |
| New DB queries for time_bucket | Runtime DB call per generation | Derive from horario in the caller; engine receives a scalar string |

---

## Common Pitfalls

### Pitfall 1: horario stripped before bucket derivation
**What goes wrong:** The `.map()` at BulkGenerator line 66 renames `horario` → `slot` and drops `time_bucket`. By the time `slotsToGenerate` is built (lines 263–265), the `#N` suffix is appended to `slot`. Passing `slot.slot` (e.g. `"20:00#3"`) to `deriveSlotBucket` breaks the HH:MM parse.
**How to avoid:** Preserve `horario` (or pre-derive `slotBucket`) in the `.map()` before the suffix is appended. Always parse the original `horario` string, not the display/dedup `slot` value.

### Pitfall 2: time_bucket override accepts invalid values
**What goes wrong:** `time_bucket` field is a free-text field in the schema (not a select). Alex could enter "noite " (trailing space) or "Noite" (capital). If the override check is case-sensitive or whitespace-sensitive, it silently falls through to derivation — which is actually the correct fallback but may surprise if Alex set the field intentionally.
**How to avoid:** In `deriveSlotBucket`, normalize the override before checking: `timeBucketOverride?.trim().toLowerCase()`. Check it against the canonical bucket set before accepting.

### Pitfall 3: D-14-04 scenes with empty time_of_day are not filtered out
**What goes wrong:** `sceneBucket(scenario)` returns null for empty `time_of_day`. If the bucket filter treats null as "no match", these scenes drop out of layer 1 and 2 but return in layer 3. That is CORRECT per D-14-04.
**Danger:** If the layer filter is `=== bucket` equality without null handling, and later `availableScenarios` ends up filtered to only null-bucket scenes, layer 3 (full pool including nulls) correctly rescues them. Verify that null-bucket scenes are NOT excluded from `availableScenarios` in layer 3.
**How to avoid:** Layer 3 must be the unmodified `availableScenarios` (post-cap only), not filtered-by-bucket. The cascade pattern from speeches (lines 270–278) naturally does this — just follow it.

### Pitfall 4: Adjacent bucket logic for noite (circular wrap)
**What goes wrong:** If adjacency is implemented as `index ± 1 % length`, noite (index 3) would wrap to manhã (index 0). D-14-03 explicitly forbids this.
**How to avoid:** Use `Math.max(0, index - 1)` and `Math.min(length - 1, index + 1)`, filtering out the bucket itself. Or check index explicitly.

### Pitfall 5: generateRandomPrompt is slot-agnostic — do NOT add bucket layer there
**What goes wrong:** The engine has two generation paths. `generateRandomPrompt` (lines 291–364) also has a scene pool (lines 307–309, same archetype pattern). Adding the bucket layer there would require threading a slot bucket through an async function that has no slot concept — it uses wall-clock `hour` for intensity (lines 341–348), not a slot.
**How to avoid:** Only touch `generateSlotPrompt`. Leave `generateRandomPrompt` untouched. TIME-03 says "respeita o horário do **slot**" — `generateRandomPrompt` has no slot.

### Pitfall 6: persona-only path in BulkGenerator uses synthetic slot labels
**What goes wrong:** The persona-only path (lines 183–241) builds slots as `Array.from({ length: qty }, (_, i) => effectiveSlots[i % effectiveSlots.length])` with a synthetic label `Prompt ${i + 1}`. The `slot.slot` value here is `base.slot + '#' + (i+1)` (line 185). This is fine for display/dedup. Bucket derivation must use `base.horario` (or pre-derived `base.slotBucket`) before the `#N` suffix.

---

## generateRandomPrompt — Scope Assessment (TIME-03)

`generateRandomPrompt` (lines 291–364) is called only by PromptGenerator's "Random Generate" button (PromptGenerator.jsx line 121). It:
- Fetches all collections itself via `getCollection` (async)
- Uses wall-clock `hour` (line 341) for intensity targeting, not a slot
- Has NO slot parameter and NO `horario` access
- Is not called from BulkGenerator (which uses `generateSlotPrompt`)

TIME-03 requirement: "Geração do dia respeita o horário do slot." The "slot" in TIME-03 refers to the `posting_slots` objects, which are only used in the BulkGenerator path. `generateRandomPrompt` is intentionally slot-agnostic. **No change needed.**

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected in prompt-factory repo (no jest.config, no vitest.config, no test/ dir) |
| Config file | none |
| Quick run command | manual inspection in browser DevTools or Node REPL |
| Full suite command | manual |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | Notes |
|--------|----------|-----------|-------------------|-------|
| TIME-01 | Night slot selects night-bucket scene when available | manual | — | Generate for slot 20:00 with musico/escritor/bombeiro (have night scenes); verify `scenario.time_of_day` in {twilight, early evening, evening, night} |
| TIME-02 | Morning slot for magnata falls back to tarde | manual | — | Generate for slot 08:00 with magnata (0 morning scenes); verify scenario bucket is tarde or fim-de-tarde |
| TIME-03 | Different slots produce different time_of_day distributions across a batch | manual | — | BulkGenerator: generate 5 slots × 1 day; inspect scenarioCode row in output table; confirm variety |

### Wave 0 Gaps
No automated test infrastructure exists in prompt-factory. All validation is manual browser inspection. Recommend the planner include a smoke-test task that generates a batch and inspects `scenario.time_of_day` in console/DevTools.

---

## Security Domain

Not applicable. Engine-only pure function change. No auth, no API rules, no new collections, no network calls.

---

## Open Questions (RESOLVED)

> Both resolved during planning (Phase 14 plans 14-01/14-02):
> - **Q1 (adjacency strategy):** RESOLVED → Option B (pool both neighbors into one set, 3 layers). Implemented in 14-01 Task 2.
> - **Q2 (SLOT_DEFAULTS edge case):** RESOLVED → `deriveSlotBucket(undefined, undefined)` returns `null` (no-bucket → eligible everywhere per D-14-04). Verified in 14-01 Task 1 behavior; no `horario` alias added to SLOT_DEFAULTS.

1. **Which adjacency pool strategy to use (Claude's Discretion)**
   - Option A: Try bucket-1 first, then bucket+1, as separate cascade steps (4 total layers)
   - Option B: Pool both neighbors into a single set (3 layers, simpler code)
   - What we know: D-14-03 only specifies "adjacent buckets (±1)", not the order within adjacent
   - Recommendation: Option B (pool both neighbors) is simpler and produces equivalent quality for a dataset where the gap case (manhã for magnata/musico/vinhateiro) goes to tarde either way

2. **SLOT_DEFAULTS backward compat after signature change**
   - `SLOT_DEFAULTS` (line 158) has no `horario`/`time_bucket` fields — it uses `slot` as the time string
   - When `effectiveSlots` falls back to `SLOT_DEFAULTS`, the bucket derivation will use `slot.horario` which will be `undefined`
   - Fix: either add `horario` to `SLOT_DEFAULTS` entries (same value as `slot`), or in `deriveSlotBucket` treat a missing horario as a no-bucket case (degrade gracefully per D-14-04)
   - **This is the only non-trivial compatibility edge case** — the planner must address it

---

## Sources

### Primary (HIGH confidence — direct code inspection)
- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — complete file read; all line numbers verified
- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — complete file read; slot mapping and call sites verified
- `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` — complete file read; confirmed no generateSlotPrompt call
- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — form field and AI path verified; 5-value select confirmed
- `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` — schema confirmed; `time_bucket` field type = text, not select
- `.planning/phases/14-time-of-day-coherence-scene-slot/14-CONTEXT.md` — decisions D-14-01 through D-14-04, research findings table

### No assumptions made
All claims in this research were verified from source code and CONTEXT.md. No WebSearch or training-data assumptions required.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| — | — | — | — |

**All claims verified from direct code inspection. Assumptions log is empty.**

---

## Metadata

**Confidence breakdown:**
- Touch-points and line numbers: HIGH — direct file read
- Scope (generateRandomPrompt excluded): HIGH — code confirms no slot parameter
- Pitfalls: HIGH — derived from actual code patterns, not hypothetical
- SLOT_DEFAULTS edge case: HIGH — identified by reading line 158 + slot mapping logic

**Research date:** 2026-06-04
**Valid until:** Until promptEngine.js or BulkGenerator.jsx are modified (stable; no external deps)
