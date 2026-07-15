---

> **Resolução (2026-06-13):** WR-01/WR-02/WR-03 corrigidos no app commit `778d784` e verificados ao vivo no staging (re-trigger: 20 itens, 0 com reason vazio, sem re-revisão dos anteriores). WR-04 + Info → `.planning/todos/pending/30-reviewer-followups.md`.
phase: 30-ia-revisora
reviewed: 2026-06-13T00:00:00Z
depth: standard
files_reviewed: 9
files_reviewed_list:
  - api/server.js
  - src/lib/reviewerUtils.js
  - src/pages/AIReviewer.jsx
  - src/pages/GeneratedPrompts.jsx
  - src/pages/ProductionQueue.jsx
  - src/pages/BulkGenerator.jsx
  - src/pages/PromptGenerator.jsx
  - src/App.jsx
  - src/components/Layout.jsx
findings:
  critical: 0
  warning: 4
  info: 4
  total: 8
status: resolved
---

# Phase 30: Code Review Report

**Reviewed:** 2026-06-13
**Depth:** standard
**Files Reviewed:** 9 (app repo `/home/alex/projects/prompt-factory/`, diff `a93dafb..c64a5ab`)
**Status:** issues_found

## Summary

Phase 30 adds the IA Revisora: a manual `POST /api/review-pending` endpoint (first Express→PB write), a deterministic forbidden-word check wired into save paths, reviewer badges in two list pages, and a config page. Security posture is sound — admin credentials never logged or returned, the write endpoint is `requireAuth`-gated, and forbidden-word regex inputs are escaped before `\b` embedding.

The discriminator fix from c64a5ab (`reviewer_reason` emptiness instead of `reviewer_score === null`) **is complete and consistent**: server filter (`reviewer_reason = ""`), `getReviewerBadge` (GeneratedPrompts.jsx), and `getReviewerIcon` (ProductionQueue.jsx) all key on `reviewer_reason` emptiness. No leftover `reviewer_score === null` decision checks remain. Threshold logic uses `>=` correctly. Forbidden-word terminal reject correctly skips the LLM.

However, the discriminator design has a **structural weakness**: the only way an item leaves the pending set is by acquiring a non-empty `reviewer_reason`. Three code paths in the review loop (`continue` on type-disabled, `continue` on `score === null`, and an LLM-returned empty `reason`) leave the item with an empty `reviewer_reason`. Because the batch is fetched with `perPage=20` ordered the same way each run, those un-markable items re-fill the batch every invocation, re-incurring LLM cost and/or starving reviewable items behind them. These are the main concerns below.

## Warnings

### WR-01: LLM-returned empty `reason` makes the item permanently re-reviewable (cost loop)

**File:** `api/server.js:869-872` (in `reviewItem`), consumed at `api/server.js:1086-1091`
**Issue:** `reviewItem` computes `reason = typeof raw.reason === 'string' ? raw.reason.slice(0,120) : ''`. If the model returns `reason: ""` (or whitespace), the endpoint writes `reviewer_reason: ''` to the record. The pending discriminator is `reviewer_reason = ""`, so that record is fetched again on the **next** run and re-sent to the LLM — indefinitely. With `temperature: 0` a model that emits an empty reason will do so every time, producing an unbounded per-run cost on the same item. The discriminator's core invariant ("after review, `reviewer_reason` is always non-empty") is not enforced at the write site.
**Fix:** Guarantee a non-empty reason at the patch site:
```js
const reason = result.reason?.trim() ? result.reason.slice(0, 120)
             : (reviewerPass ? 'aprovado' : 'rejeitado pela IA')
await patchReviewerFields(item.id, { reviewer_pass: reviewerPass, reviewer_score: result.score, reviewer_reason: reason }, adminToken)
```

### WR-02: Type-disabled and invalid-score items are skipped without marking → batch starvation

**File:** `api/server.js:1040` (`if (!typeEnabled) continue`), `api/server.js:1080` (`if (result.score === null) continue`), `api/server.js:1043`
**Issue:** When an item's type isn't in `generation_types`, or the LLM returns a non-numeric score, or the item has neither speech nor caption text, the loop `continue`s without ever calling `patchReviewerFields`. The item keeps `reviewer_reason = ""`, so it stays in the pending set forever. Since the pending query is a fixed `perPage=20` with no skip/offset, every future run re-fetches these same un-markable items in the first 20 slots. Once ≥20 such items accumulate (e.g. a persona whose type is permanently disabled, or items whose speech was deleted), the batch is entirely consumed by them and **no reviewable item is ever reached** — the "Revisar pendentes" button silently does nothing. For `score === null` the item is also re-sent to the LLM every run (cost).
**Fix:** Mark skipped items terminally so they exit the pending set, e.g. patch `reviewer_reason: 'tipo não habilitado'` / `'sem conteúdo'` / `'revisão indisponível'` (with `reviewer_pass: false`), or change the pending filter to also exclude a sentinel. At minimum, the type-disabled and no-content cases must not leave `reviewer_reason` empty.

### WR-03: Truncated LLM response not handled — silently skips the item

**File:** `api/server.js:862-866`
**Issue:** `reviewItem` checks `choice.message.refusal` but not `choice.finish_reason`. Every sibling endpoint in this file (speeches L348, captions L490, scenarios L618, outfits L936) treats `finish_reason !== 'stop'` as an error. With `max_tokens: 200`, a long `reason` can truncate the JSON; `JSON.parse(choice.message.content)` then throws, is caught at L1075-1077, and the item is skipped — leaving `reviewer_reason` empty and re-queuing it (compounds WR-01/WR-02). The inconsistency also means a `length`-truncated response is indistinguishable from a transient failure.
**Fix:** Mirror the sibling pattern:
```js
const choice = completion.choices[0]
if (choice.message.refusal || choice.finish_reason !== 'stop')
  throw new Error(`reviewer refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
```
Consider raising `max_tokens` slightly given the schema allows a 120-char reason plus JSON envelope.

### WR-04: `recentSpeeches` repetition window is partly self-referential and unfiltered by `generation_types`

**File:** `api/server.js:1017-1031`
**Issue:** The recent-speeches fetch (REVIEW-04) pulls `generated_prompts` for the persona within the cutoff window and feeds their `speech_text` into the prompt as "falas recientes". This set includes the very items being reviewed in this batch (they match `persona_id` and are recent), so the LLM is told the candidate's own (or sibling-batch) phrases are "recent" and penalizes them as repetition. The window also ignores `generation_types` and applies no status filter, so drafts/rejected items count as "recent". The cutoff uses a day-only string (`...split('T')[0]`) with `created >= 'YYYY-MM-DD'`, which is correct for `>=` (unlike equality, per the project's date-filter gotcha), but the window is effectively "today + N days back" with today's own batch included.
**Fix:** Exclude the items under review from the recent set (filter out `id`s in the current batch, or restrict the recent query to records older than the batch / with a committed status like `posted`). Optionally scope the recent query to the enabled `generation_types`.

## Info

### IN-01: `persona_id` interpolated unescaped into the PB filter

**File:** `api/server.js:1021`
**Issue:** `persona_id = '${personaId}'` interpolates the value directly into the filter string. `personaId` derives from PB record relations (15-char alphanumeric IDs), so practical injection risk is near zero, but a stray quote would 400 the recent-speeches fetch (caught and degraded to `[]`). The codebase already hardened the analogous `generation_type` case (CR-01, L46-47, L62-66) with an allow-list; relation IDs aren't user-free-text but consistency favors quoting/escaping or relying on `{:param}` style.
**Fix:** Use PB's bound-param filter form, or skip non-`/^[a-z0-9]{15}$/` ids defensively.

### IN-02: `max_repetition_days` is read by the server but not editable in the config UI

**File:** `api/server.js:1015` reads `config.max_repetition_days`; `src/pages/AIReviewer.jsx` form omits it
**Issue:** The endpoint honors `config.max_repetition_days` (default 7), but the AIReviewer config page only edits `enabled`, `score_threshold`, `forbidden_words`, `provider_id`. The repetition window can only be changed via the PB admin UI. Likely intentional for v1, but worth flagging as a config/UI gap.
**Fix:** Either add the field to the form or document that it's admin-only.

### IN-03: `getReviewerConfig` reads `ai_reviewer_config` with no auth token

**File:** `api/server.js:705-711`
**Issue:** The config fetch sends only a `User-Agent`, no `Authorization`. This works only if the collection's list rule is public (or the record happens to be readable unauthenticated). If the collection later gets an `@request.auth.id`-scoped list rule, `r.ok` will be false and the endpoint silently treats the reviewer as disabled (returns `skipped: 'reviewer disabled'`) — a confusing failure mode. The provider cache (`getActiveProvider`) has the same unauthenticated pattern, so this is consistent with prior art, but the silent-disable on a future rule change is a latent footgun.
**Fix:** No action needed for v1 if the collection list rule is intentionally public; if it is locked down, fetch with `adminToken` and distinguish "disabled" from "fetch failed".

### IN-04: Cost estimate hardcodes gpt-4o-mini pricing regardless of active provider

**File:** `api/server.js:1108`
**Issue:** `estimated_cost` uses `prompt*0.15 + completion*0.6 per 1M` (gpt-4o-mini rates), but the review provider can be any configured model (`getActiveProvider('review')`). When a non-OpenAI / different-priced model runs, the reported cost is wrong. Cosmetic (display only), not a correctness issue.
**Fix:** Either label the figure as "estimativa (gpt-4o-mini)" or carry per-provider pricing.

---

_Reviewed: 2026-06-13_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
