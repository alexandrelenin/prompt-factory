---
phase: 27-gest-o-de-prompts
reviewed: 2026-06-13T16:11:11Z
depth: standard
files_reviewed: 4
files_reviewed_list:
  - /home/alex/projects/prompt-factory/api/server.js
  - /home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx
  - /home/alex/projects/prompt-factory/src/App.jsx
  - /home/alex/projects/prompt-factory/src/components/Layout.jsx
findings:
  critical: 0
  warning: 4
  info: 3
  total: 7
status: issues_found
---

# Phase 27: Code Review Report

**Reviewed:** 2026-06-13T16:11:11Z
**Depth:** standard
**Files Reviewed:** 4
**Status:** issues_found

## Summary

Phase 27 wires a 60s-TTL prompt cache in `api/server.js` (`refreshPromptCache()` / `getSystemPrompt()`) that reads the `ai_prompts` PocketBase collection and falls back to in-source factory strings, plus an admin CRUD page (`AIPrompts.jsx`) and route/nav wiring (`App.jsx`, `Layout.jsx`).

The wiring is correct on the surface: imports resolve, the unauthenticated cache fetch is legitimate (the `ai_prompts` collection has `listRule:""` — public read, confirmed in `1700000015_v4_schema_foundation.js`), and `guideSection` is appended exactly once per call site (the seed deliberately stores content WITHOUT `guideSection`, so no double-append). No critical security or data-loss defects found.

The substantive defects are behavioral: the stale-while-revalidate cache is wrong on the **triggering** call (cold start and every TTL expiry serve factory/stale text, never the just-fetched value), there is no startup warm-up, refreshes are not de-duplicated against a dead backend, and the "Restaurar Padrão" action diverges from the documented design (sets `content=''` instead of `content=default_content`).

## Warnings

### WR-01: Cache cold-start and every TTL expiry serve stale/factory text — DB edits do not "reflect em até 60s" on the next call

**File:** `/home/alex/projects/prompt-factory/api/server.js:489-495`
**Issue:** `getSystemPrompt()` triggers `refreshPromptCache()` fire-and-forget (no `await`) and immediately returns `promptCacheData?.get(key) ?? factory` using the value that exists *right now*. On cold start `promptCacheData` is `null`, so the **first** generation after every process restart uses the in-source factory string, not the admin-edited DB value. The same happens on the first call after each 60s expiry: it returns the *old* cached value (or factory) and only the *next* request benefits from the refresh. There is no warm-up call before `app.listen()` (line 579). The AIPrompts UI promises "alterações refletem em até 60s" (`AIPrompts.jsx:73`), but in practice an edit is invisible until *two* requests after the TTL window — and a freshly restarted container ignores admin edits entirely on its first speech/caption/scenario/outfit generation.
**Fix:** Warm the cache at boot and await it on cold start. Minimal change:
```js
// at boot, before/after app.listen:
refreshPromptCache()

// in getSystemPrompt — block only when we have nothing cached yet:
async function getSystemPrompt(key, factory) {
  const now = Date.now()
  if (promptCacheData === null) {
    await refreshPromptCache()        // cold start: pay the latency once
  } else if (now - promptCacheTs > PROMPT_CACHE_TTL_MS) {
    refreshPromptCache()              // warm: stale-while-revalidate is fine
  }
  return promptCacheData?.get(key) ?? factory
}
```
(Note this makes `getSystemPrompt` async — update the four call sites to `await`, or keep it sync and accept that the very first request per process always uses factory text, but then fix the doc/UI copy to say so.)

### WR-02: No in-flight de-duplication — a down/slow PocketBase causes one fetch per request

**File:** `/home/alex/projects/prompt-factory/api/server.js:489-495`
**Issue:** While `promptCacheTs` is stale (e.g. PB unreachable, so `promptCacheTs` stays `0` forever), *every* call to `getSystemPrompt` passes the `now - promptCacheTs > TTL` check and fires a fresh `refreshPromptCache()`. With four call sites and concurrent generations, this spawns unbounded concurrent fetches against an already-failing backend, and never backs off. It is also semantically odd: a *failed* refresh never updates `promptCacheTs`, so the "stale" gate never closes during an outage.
**Fix:** Guard with an in-flight promise and stamp the attempt time even on failure (or use a short failure-backoff):
```js
let inflight = null
async function refreshPromptCache() {
  if (inflight) return inflight
  inflight = (async () => {
    try { /* ...existing fetch + map... */ }
    catch { /* swallow */ }
    finally { promptCacheTs = Date.now(); inflight = null }
  })()
  return inflight
}
```
Stamping `promptCacheTs` on every attempt (success or fail) closes the gate for the TTL window and stops the per-request fetch storm.

### WR-03: "Restaurar Padrão" sets content to empty string, diverging from the documented design (content ← default_content)

**File:** `/home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx:56-57`
**Issue:** `handleRestore` writes `{ content: '' }` and sets local state to `''`, relying on the server-side empty→factory fallback in `getSystemPrompt` (`?? factory`). The Phase 26 migration explicitly documents D-08: "restore-default is client-side: content ← default_content" (`1700000015_v4_schema_foundation.js:29`), and each record carries a `default_content` field precisely for this. Today the seed text and the in-source factory string are identical, so the *generated prompt* is correct — but this is a latent trap: if anyone ever edits `default_content` in the admin UI (or the factory string drifts from the seed), "Restaurar Padrão" will restore to the factory constant, NOT to `default_content`, silently contradicting the field's purpose. It also blanks the textarea (showing only the placeholder), which reads as "the prompt was deleted" rather than "restored to default".
**Fix:** Restore to the record's own default:
```js
await updateItem('ai_prompts', rec.id, { content: rec.default_content })
setLocalContents(prev => ({ ...prev, [rec.id]: rec.default_content }))
```
This matches D-08, keeps the textarea populated, and decouples the UI from the server fallback behavior.

### WR-04: `useCollection('ai_prompts')` has no explicit sort — record order is non-deterministic

**File:** `/home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx:11`
**Issue:** The hook is called without a `sort` option, so the five prompt cards render in whatever order PocketBase returns (effectively insertion/`id` order). After an admin edits and `refetch()` runs, or across deploys, the cards can reorder, making the editing surface jumpy and the "which prompt am I editing" mapping unstable. Not a correctness bug, but a real UX regression for a config screen people return to.
**Fix:** Pass a stable sort, e.g. by `key` or `label`:
```js
const { data, loading, error, refetch } = useCollection('ai_prompts', { sort: 'key' })
```

## Info

### IN-01: `refreshPromptCache` swallows all errors with no logging

**File:** `/home/alex/projects/prompt-factory/api/server.js:464-481`
**Issue:** Both the `!r.ok` branch and the `catch {}` are completely silent. When prompts silently fall back to factory text (the symptom of WR-01/WR-02), there is no log line to diagnose whether PB was unreachable, returned 4xx, or returned malformed JSON. Given the rest of `server.js` logs liberally, this is an observability gap.
**Fix:** Add a `console.warn('[prompt-cache] refresh failed', r?.status ?? err)` in the non-OK and catch paths (keep the fallback behavior — just make it visible).

### IN-02: `perPage=50` is an undocumented magic number vs. a 5-record collection

**File:** `/home/alex/projects/prompt-factory/api/server.js:466`
**Issue:** The collection seeds exactly 5 records and the schema implies a small, fixed set of system prompts. `perPage=50` is a fine safety margin, but it's an unexplained literal and there's no handling for the (unlikely) case where the collection ever exceeds 50 — the cache would silently miss keys on page 2. For a config collection this is acceptable, but worth a one-line comment noting the assumption "≤ 50 system prompts; single page is sufficient".
**Fix:** Add a brief comment, or pull `perPage` to a named constant alongside `PROMPT_CACHE_TTL_MS`.

### IN-03: `localContents` never re-syncs from server after the initial seed

**File:** `/home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx:19-30`
**Issue:** The init effect only sets `next[rec.id]` when `!(rec.id in next)`, so once a record's local value exists it is never overwritten by a `refetch()`. This is the correct behavior for an active editor (don't clobber in-progress typing), but it means if the same admin edits the prompt in another tab, this tab's textarea silently keeps the old value with no indication of drift. Acceptable for a single-admin tool; flag only so the assumption is explicit.
**Fix:** None required for v1. If multi-tab editing becomes a concern, surface a "record changed on server" hint rather than auto-overwriting.

---

_Reviewed: 2026-06-13T16:11:11Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
