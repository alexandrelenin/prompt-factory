---
phase: 28-gest-o-de-modelos
plan: "02"
subsystem: api
tags: [openai, provider-routing, cache, json_schema, json_object, validation, express]

requires:
  - phase: 26-schema-foundation
    provides: ai_providers collection with is_active, generation_type, base_url, model, env_key_name fields
  - phase: 27-gest-o-de-prompts
    provides: getSystemPrompt()/refreshPromptCache() pattern (stale-while-revalidate, 60s TTL, User-Agent header)
provides:
  - getActiveProvider(type): per-type 60s cache, reads ai_providers from PB, returns { baseURL, apiKey, model, supportsStructuredOutput }
  - inferStructuredOutputSupport(base_url): heuristic (OpenAI/Azure = true, else false)
  - OPENAI_FALLBACK constant for when no active provider or env var unset
  - getProviderClient(provider): reuses global openai for OpenAI, creates ad-hoc OpenAI({baseURL,apiKey}) for others
  - validateAndFilter{Speeches,Captions,Scenarios,Outfits}: post-parse validation for json_object fallback path
  - Dynamic provider + model in all 4 generation endpoints (MODEL-02)
  - json_schema -> json_object degradation with inline schema hint + post-parse discard of invalid items (MODEL-04)
  - HTTP 429/401/403 error normalization across all 4 endpoints
affects: [28-03, 30-ia-revisora]

tech-stack:
  added: []
  patterns:
    - "Per-type provider cache: Map<string, {data, ts}> with 60s TTL, same stale-while-revalidate pattern as prompt cache"
    - "getProviderClient(): reuse global client for default OpenAI, create ad-hoc for other baseURLs"
    - "Structured output degradation: supportsStructuredOutput gates json_schema vs json_object + inline schema hint in user prompt"
    - "Post-parse validation: validateAndFilter*() functions discard items with missing/invalid fields instead of crashing"
    - "Error normalization: check error.status 429/401/403 before generic 500 fallback"

key-files:
  modified:
    - /home/alex/projects/prompt-factory/api/server.js

key-decisions:
  - "Cache is per type (Map key=type), not global flat — each generation type gets independent TTL so a providers change for 'speeches' doesn't invalidate the 'captions' cache"
  - "inferStructuredOutputSupport uses base_url heuristic (OpenAI/Azure = true) instead of a PB field — Phase 26 schema has no supports_structured_output field"
  - "json_object fallback injects inline schema example into user prompt to guide provider output format"
  - "validateAndFilter* returns valid items only, silently discarding invalid ones — never crashes, never saves corrupted data to PB (T-28-05)"
  - "apiKey never included in HTTP responses — getActiveProvider() is internal-only (T-28-04)"

requirements-completed: [MODEL-02, MODEL-04]

duration: ~25min
completed: 2026-06-13
---

# Phase 28 Plan 02: Dynamic Provider Routing + json_object Degradation Summary

**getActiveProvider() with 60s per-type cache wires all 4 generation endpoints to ai_providers in PocketBase, with json_schema -> json_object graceful degradation and post-parse validation for non-OpenAI providers.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-06-13T~17:00Z
- **Completed:** 2026-06-13
- **Tasks:** 2
- **Files modified:** 1 (api/server.js in sibling repo)

## Accomplishments

- `getActiveProvider(type)` reads `ai_providers` PB collection with 60s per-type cache; graceful fallback to OpenAI when no active provider or env var unset
- All 4 generation endpoints (generateBatch/speeches, captions, scenarios, outfits) now use `provider.model` instead of hardcoded `gpt-4o-mini`, and instantiate the correct client via `getProviderClient()`
- `json_object` degradation path fully implemented: inline schema hint injected into user prompt + `validateAndFilter*()` functions discard invalid items before saving to PB

## Task Commits

1. **Task 1: getActiveProvider() + cache + fallback** — `efb5ddd` (feat) — committed together with Task 2 as a single atomic change
2. **Task 2: Refactor 4 endpoints + validateAndFilter* + error normalization** — `efb5ddd` (feat)

Both tasks committed atomically in the sibling repo `/home/alex/projects/prompt-factory/`.

## Files Created/Modified

- `/home/alex/projects/prompt-factory/api/server.js` — Added `getActiveProvider()`, `getProviderClient()`, `inferStructuredOutputSupport()`, `OPENAI_FALLBACK`, `validateAndFilterSpeeches/Captions/Scenarios/Outfits()`; refactored all 4 generation handlers

## Decisions Made

- Tasks 1 and 2 committed atomically (single commit `efb5ddd`) because all functions are in one file and the validation helpers referenced in Task 2 are defined in the same edit block as the provider cache from Task 1.
- Per-type cache Map (not a single flat cache) so changing a provider for `speeches` doesn't stale-hit for `captions`.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

No new security surface beyond what was mapped in the plan's threat model.

| Boundary | Status |
|----------|--------|
| T-28-04 (apiKey in HTTP response) | MITIGATED — grep confirms 0 occurrences of apiKey in res.* |
| T-28-05 (invalid data from non-OpenAI provider saved to PB) | MITIGATED — validateAndFilter*() discards invalid items |
| T-28-06 (429 without clear message) | MITIGATED — HTTP 429/401/403 normalized across all 4 endpoints |
| T-28-07 (env var name leak in logs) | ACCEPTED — logs are internal to container |

## Self-Check: PASSED

- [x] `/home/alex/projects/prompt-factory/api/server.js` exists and modified: VERIFIED
- [x] `node --check api/server.js` passes: syntax OK
- [x] All 11 automated checks PASS: getActiveProvider, TTL 60s, OPENAI_FALLBACK, inferStructuredOutputSupport, env_key_name resolution, model dynamic, json_object, validateAndFilter*, supportsStructuredOutput, >=4 getActiveProvider calls
- [x] Security check (apiKey in res.*): 0 occurrences
- [x] Build: ✓ built in 1.83s
- [x] Commit `efb5ddd` exists in `/home/alex/projects/prompt-factory`: VERIFIED
