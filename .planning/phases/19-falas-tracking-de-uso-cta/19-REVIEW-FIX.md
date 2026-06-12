---
phase: 19-falas-tracking-de-uso-cta
fixed_at: 2026-06-12T00:00:00Z
review_path: .planning/phases/19-falas-tracking-de-uso-cta/19-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
---

# Phase 19: Code Review Fix Report

**Fixed at:** 2026-06-12
**Source review:** .planning/phases/19-falas-tracking-de-uso-cta/19-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 6
- Fixed: 6
- Skipped: 0

## Fixed Issues

### CR-01: Validação de `quantity` e `existingSpeeches` em `/api/generate-speeches`

**Files modified:** `api/server.js`
**Commit:** fd24809
**Applied fix:** Added integer range check for `quantity` (1–100), array-of-strings check for `existingSpeeches`, and capped `existingSpeeches` at 200 entries via `safeExisting`. Returns 400 with descriptive message on invalid input. The combined array passed to `generateBatch` now uses `safeExisting` instead of the raw input.

### WR-01: `savedAll` marcado `true` mesmo após falha parcial

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** 02617ac
**Applied fix:** Changed `setSavedAll(savedCount > 0)` to `setSavedAll(savedCount > 0 && failedCount === 0)`. The save button now stays visible after partial failure, allowing the user to retry unsaved items.

### WR-02: `currentAiIds` não incluía falas do batch atual

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** c216497
**Applied fix:** Moved `let newAiIds = new Set()` declaration outside the `if (useAi)` block. After AI generation, `currentAiIds` is now computed as `new Set([...aiSessionSpeechIds, ...newAiIds])` when `newAiIds.size > 0`, merging the current run's saved IDs with prior-session IDs without depending on the async React state update. The ladder layer-0 (AI session) now correctly recognizes speeches saved in the same `generateBulk` call.

### WR-03: `checkPool` usava `use_count === 0` em vez do seed do PB — divergência causava falsos positivos

**Files modified:** `src/pages/BulkGenerator.jsx`
**Commit:** 2c64e49
**Applied fix:**
- Moved the `globalUsedSpeechIds` PB fetch to the very start of `generateBulk`, before `checkPool` and before AI generation.
- `checkPool` now accepts an optional `usedIdsSeed` param (Set of PB ids); uses `!usedIdsSeed.has(s.id)` when available, falls back to `s.use_count === 0` on PB error.
- `checkPool` call in `generateBulk` passes `globalUsedSpeechIds`.
- Removed the redundant second PB fetch that previously occurred after AI generation (same `requestKey`, now single fetch).
- Pool-warning modal still runs before AI generation (pool check uses the pre-fetched seed, not a second fetch).

### WR-04: `max_tokens` em `/api/generate-captions` sem teto superior

**Files modified:** `api/server.js`
**Commit:** e240d17
**Applied fix:** Changed `max_tokens: speeches.length * 200` to `max_tokens: Math.min(speeches.length * 200, 4000)`. Caps at 4000 tokens (safe for the current 20-item CAPTION_BATCH) and prevents a future batch size increase from exceeding the gpt-4o-mini output limit.

### WR-05: `speech_code` em `Speeches.jsx` usava `speeches.length + i` — colisão após delete ou save concorrente

**Files modified:** `src/pages/Speeches.jsx`
**Commit:** 8e50da5
**Applied fix:** Replaced `const nextCode = speeches.length + 1` / `` `AI${nextCode + i}` `` with `` const nextCode = `AI${Date.now()}` `` / `` `${nextCode}-${i}` ``, matching the pattern already used in `BulkGenerator.jsx` (line 207).

---

_Fixed: 2026-06-12_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
