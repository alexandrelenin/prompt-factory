---
phase: 28-gest-o-de-modelos
reviewed: 2026-06-13T00:00:00Z
depth: standard
files_reviewed: 4
files_reviewed_list:
  - /home/alex/projects/prompt-factory/api/server.js
  - /home/alex/projects/prompt-factory/src/pages/AIProviders.jsx
  - /home/alex/projects/prompt-factory/src/App.jsx
  - /home/alex/projects/prompt-factory/src/components/Layout.jsx
findings:
  critical: 1
  warning: 6
  info: 4
  total: 11
status: issues_found
---

# Phase 28: Code Review Report

**Reviewed:** 2026-06-13
**Depth:** standard
**Files Reviewed:** 4
**Status:** issues_found

## Summary

Phase 28 adds dynamic AI-provider routing (`getActiveProvider`/`getProviderClient`),
a `json_schema` → `json_object` degradation path with post-parse validators, and an
admin CRUD page for the `ai_providers` collection. The API-key-leak surface
(MODEL-03 / T-28-04) is **clean**: `ai_providers` stores only `env_key_name`, the key
value is read server-side from `process.env` and never serialized into any HTTP
response, and `AIProviders.jsx` neither submits nor reads a key value. Good.

However, the review surfaced one BLOCKER and several WARNINGs. The most serious is a
**filter-injection vector in `getActiveProvider`** (single-quote interpolation into a
PB filter string) that becomes live the moment `generation_type` values are anything
but the current hardcoded literals — and is already a latent correctness/availability
risk. The degradation path also has correctness gaps: the OpenAI fallback can be cached
even when its own `OPENAI_API_KEY` is unset, the `is_active` state is not re-checked
within the 60s cache window, and cost reporting silently mis-prices any non-OpenAI
provider.

## Critical Issues

### CR-01: PocketBase filter built by raw string interpolation (filter injection)

**File:** `api/server.js:65`
**Issue:** `getActiveProvider` builds the PB filter by interpolating `type` directly
into a single-quoted filter expression:

```js
const filter = encodeURIComponent(`(is_active=true&&(generation_type='${type}'||generation_type='all'))`)
```

Today `type` is always a hardcoded literal from the four call sites
(`'speeches' | 'captions' | 'scenarios' | 'outfits'`), so it is not *currently*
reachable from user input. But this is a textbook injection sink: any future caller
that forwards a request-derived value (e.g. a `generation_type` query param, or a new
endpoint) lets an attacker break out of the quoted literal. A value such as
`x'||is_active=true||generation_type='all` collapses the intended constraints, and a
malformed value (an unbalanced quote / `&&`) makes PB return HTTP 400, which the
`catch` swallows into a **silent permanent OpenAI fallback** — a correctness/availability
bug even without a malicious actor. `encodeURIComponent` protects URL transport only; it
does **not** escape the PB filter grammar.

**Fix:** Use a PB parameterized filter so values are escaped by the SDK/grammar, and/or
validate `type` against an allow-list before building the request. Since the API talks
to PB over raw `fetch` (no SDK here), do both — pin the input and encode the value as a
filter param:

```js
const ALLOWED_TYPES = new Set(['speeches', 'captions', 'scenarios', 'outfits', 'review'])
async function getActiveProvider(type) {
  if (!ALLOWED_TYPES.has(type)) throw new Error(`invalid provider type: ${type}`)
  // ...
  // PB REST supports {:param} placeholders via the `filter` + params encoding;
  // at minimum escape single quotes if interpolating:
  const safe = String(type).replace(/'/g, "\\'")
  const filter = encodeURIComponent(
    `(is_active=true&&(generation_type='${safe}'||generation_type='all'))`
  )
  // ...
}
```

## Warnings

### WR-01: OpenAI fallback is used (and cached) even when `OPENAI_API_KEY` is unset

**File:** `api/server.js:47-52, 73-83`
**Issue:** `OPENAI_FALLBACK` captures `apiKey: process.env.OPENAI_API_KEY` at module load.
When no active provider matches, or the configured provider's `env_key_name` var is
unset, the code falls back to `OPENAI_FALLBACK` and **caches it for 60s** — without
checking that `OPENAI_API_KEY` itself exists. If the OpenAI key is also missing/empty
(a real possibility once Alex moves the active provider to OpenRouter and stops setting
`OPENAI_API_KEY`), every generation call for the next 60s makes an OpenAI request with
an empty key, gets a 401, and returns the opaque `502 provider authentication failed` —
with no log indicating the *real* cause (no usable key anywhere). The fallback masks a
misconfiguration as an auth failure.

**Fix:** Guard the fallback on a present key and fail loudly when nothing is usable:

```js
if (!OPENAI_FALLBACK.apiKey) {
  throw new Error('no active provider and OPENAI_API_KEY is unset — cannot generate')
}
```

Place this check before caching/returning `OPENAI_FALLBACK` in both fallback branches.

### WR-02: `is_active` flip is not honored for up to 60s due to per-type cache

**File:** `api/server.js:59-63, 90`
**Issue:** A successfully resolved provider is cached for 60s keyed only by `type`.
If an admin deactivates the active provider (or activates a different one) via
`AIProviders.jsx`, generation calls keep using the **stale** provider — and stale
`apiKey`/`baseURL`/`model` — for up to a minute. For a "switch the model" admin feature
this is a surprising correctness gap: the UI confirms the change, but the backend keeps
billing/calling the old provider. The cache also stores the *resolved* `apiKey`, so a
rotated env var won't take effect until the process restarts regardless of TTL (env is
read once per cache miss, not per call).

**Fix:** This may be acceptable as a documented 60s propagation delay, but it should be
intentional, not incidental. At minimum document the staleness window in the function
header. If immediate switch is desired, expose a cache-bust (clear `_providerCache` on a
PB realtime `ai_providers` change, or drop the TTL to a few seconds). Note the env-var
caching behavior explicitly so key rotation expectations are correct.

### WR-03: `estimated_cost` is hardcoded to gpt-4o-mini pricing for every provider

**File:** `api/server.js:398, 497, 634, 768`
**Issue:** All four endpoints compute `estimated_cost` with fixed gpt-4o-mini rates
(`0.15` / `0.6` per 1M tokens). After Phase 28, the active provider can be OpenRouter,
Azure, or any other model with completely different pricing. The reported cost is now
silently wrong for any non-default provider — misleading for a tool whose whole point is
cost-aware generation. The health endpoint (`api/server.js:784`) similarly still
hardcodes `model: 'gpt-4o-mini'`, which no longer reflects the active provider.

**Fix:** Either (a) stop reporting a dollar figure when the provider isn't the OpenAI
default and return tokens only, or (b) carry per-provider input/output rates (a field on
`ai_providers` or a lookup map) and compute against them. At minimum, label the cost as
an OpenAI-pricing estimate so it isn't read as authoritative for other providers.

### WR-04: `json_object` fallback can drop every item with no signal to the caller

**File:** `api/server.js:356, 490, 626, 761` (validators at 130-179)
**Issue:** On the degraded `json_object` path, the post-parse `validateAndFilter*`
functions silently `filter()` out non-conforming items. A weaker non-OpenAI model that
doesn't honor the field contract can have **all** items rejected, so the endpoint returns
`{ speeches: [] }` (or `captions: []`, etc.) with HTTP 200 and a normal `usage`/cost
block. The caller cannot distinguish "model produced nothing usable" from "you asked for
zero" — and for `/api/generate-speeches` the batching loop (line 382-391) will still
spin through all batches, each potentially returning nothing, burning tokens for an empty
result. There is no minimum-yield check or warning logged when validation discards a
large fraction of items.

**Fix:** Log the discard ratio and surface a degraded result. E.g. after filtering,
`if (raw.length && !filtered.length) console.warn('[provider] all N items failed validation')`,
and consider returning a `degraded: true` / `dropped: N` field so the UI can warn the
operator rather than silently showing an empty batch as success.

### WR-05: `inferStructuredOutputSupport` is a fragile substring heuristic

**File:** `api/server.js:54-57`
**Issue:** Structured-output capability is inferred purely from `base_url` containing
`api.openai.com` or `azure.com`. This both **over-** and **under-**detects:
Azure OpenAI deployments are commonly hosted on `*.openai.azure.com` (matches `azure.com`
— OK) but also on custom domains or `cognitiveservices.azure.com` variants; conversely,
an OpenAI-compatible gateway proxying to OpenAI on a custom domain (e.g. a corporate
LiteLLM/`api.mycorp.com`) supports `json_schema` strict but is classified as
unsupported, needlessly degrading to `json_object`. A substring match on `azure.com`
also matches unrelated `*.azure.com` hosts that may not be OpenAI at all. Because there
is intentionally no `supports_structured_output` field, this heuristic is the only
control — and it's guessable wrong with no override.

**Fix:** Given the "no schema field" constraint, at least anchor the match to host
suffixes rather than bare `includes`, and parse the URL host:

```js
function inferStructuredOutputSupport(base_url) {
  try {
    const host = new URL(base_url).host
    return host === 'api.openai.com' || host.endsWith('.openai.azure.com')
  } catch { return false }
}
```

Longer term, reconsider allowing an explicit per-provider override flag — the heuristic
will mis-route real providers.

### WR-06: `validateAndFilterScenarios` re-creates a value-list that already exists at module scope, and uses TDZ-adjacent forward refs

**File:** `api/server.js:154, 159-164`
**Issue:** Two maintainability/consistency hazards in the scenarios validator:
(1) `VALID_TIME_OF_DAY` is redefined locally inside `validateAndFilterScenarios`
(line 154) while the identical 11-value list is also hand-maintained in the
`json_schema` enum (line 577) and in the `SCENARIOS_FACTORY` prompt text (line 526).
Three copies of the same canonical list will drift. (2) The validator (defined at line
153) references `VALID_SCENARIO_TYPES` (declared at line 535) and `VALID_SPEAKERS`
(line 126); the former is a `const` declared *after* the function. This works only
because the validator is invoked at request time, not at module-eval time — but it
relies on TDZ timing and reads as fragile. The `normalizeEmotion`/`CANONICAL_EMOTIONS`
forward reference (line 136 → 182) has the same shape.

**Fix:** Hoist the canonical lists (`CANONICAL_EMOTIONS`, `VALID_TIME_OF_DAY`,
`VALID_SCENARIO_TYPES`, etc.) into a single block near the top of the file and reference
them from both the validators and the `json_schema` enums, so the strict-schema path and
the fallback path provably share one source of truth.

## Info

### IN-01: Provider auth failures are debug-logged without provider identity

**File:** `api/server.js:405, 504, 641, 775`
**Issue:** On 401/403 the handlers log `[provider auth failed: speeches]` but not which
provider/`base_url`/`model` was in use. When debugging "why did generation 502", the log
doesn't say whether OpenAI fallback or a configured provider failed. Add the resolved
`provider.baseURL`/`model` (never the key) to the log line.

### IN-02: Captions endpoint lacks the input validation the other endpoints have

**File:** `api/server.js:425-426`
**Issue:** `/api/generate-captions` only checks `speeches` is truthy and non-empty; it
does not validate that it's an array of objects with `speech_text`, nor cap its length
(unlike `/api/generate-speeches` which validates `quantity` 1-100 and slices to 200).
A large or malformed `speeches` payload flows straight into the prompt and `max_tokens`
math. This predates Phase 28 but is adjacent to the refactor; worth aligning.
**Fix:** Add `Array.isArray(speeches)` + per-item `speech_text` typecheck and a length
cap mirroring `safeExisting`.

### IN-03: `truncateUrl` default and table column dead UI ("Key: ***")

**File:** `src/pages/AIProviders.jsx:194`
**Issue:** The card always renders a static `Key: ***` placeholder. Since the collection
has no key field by design, this string conveys nothing operationally — a viewer can't
tell whether `env_key_name`'s referenced env var is actually set on the server. Consider
showing the `env_key_name` (the var *name* is not a secret) instead, e.g.
`Key var: OPENROUTER_API_KEY`, so the admin can verify the binding. Purely a UX clarity
note.

### IN-04: `getProviderClient` creates a new `OpenAI` client per request for non-OpenAI providers

**File:** `api/server.js:118-121`
**Issue:** Every non-OpenAI generation call constructs a fresh `new OpenAI({...})`. This
is functionally correct (and performance is out of v1 scope), but since the provider is
already cached for 60s, the client could be memoized alongside it to avoid per-request
allocation and connection setup. Optional cleanup, not a defect.

---

_Reviewed: 2026-06-13_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
