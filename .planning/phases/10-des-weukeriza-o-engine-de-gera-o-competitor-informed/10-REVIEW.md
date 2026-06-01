---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
reviewed: 2026-06-01T01:31:18Z
depth: standard
files_reviewed: 5
files_reviewed_list:
  - deploy/migration/cleanup-legacy.js
  - deploy/migration/distill-style-guide.js
  - deploy/migration/regen-pool.js
  - deploy/pocketbase/pb_migrations/1700000002_add_archetype.js
  - deploy/pocketbase/pb_migrations/1700000003_owner_optional.js
findings:
  critical: 2
  warning: 7
  info: 5
  total: 14
status: issues_found
---

# Phase 10: Code Review Report

**Reviewed:** 2026-06-01T01:31:18Z
**Depth:** standard
**Files Reviewed:** 5
**Status:** issues_found

## Scope determination

The orchestrator's example file list (Express routes, React pages, csvParser, veo3Generator, etc.) does **not** match what Phase 10 actually changed in this repo. Those files live in the **sibling `prompt-factory` repo**, which is out of scope for a review of files changed in `prompt-factory-db`.

Git diff `4a58f71^..HEAD` (oldest phase-10 commit `4a58f71` through HEAD) restricted to source files, cross-checked against the 6 SUMMARY frontmatters, yields exactly these reviewable source files in this repo:

- `deploy/migration/cleanup-legacy.js` (10-03, new)
- `deploy/migration/distill-style-guide.js` (10-02, new)
- `deploy/migration/regen-pool.js` (10-06, new)
- `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` (10-01, new)
- `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js` (10-05, new)

Excluded: `.gitignore`, `deploy/migration/.gitignore` (config), `package.json` / `package-lock.json` (dep manifest only — `openai`/`dotenv` added, verified present), and all `.planning/` artifacts. The `package.json` `scripts` still point at `migrate.js` (pre-existing, not a phase-10 file) — noted in IN-05.

**Correction:** A prior draft of this review analyzed a fabricated set of 19 files that do not exist in this repo. That draft has been discarded. All findings below are grounded in the five files actually on disk.

## Summary

Phase 10 is delivered as one-shot Node migration/regen scripts plus two PocketBase JSVM schema migrations. The scripts are well-structured: dry-run guards, env guards, per-item try/catch, audit logs, idempotency, and `autoCancellation(false)` + `requestKey:null` to avoid the documented sequential-loop cancellation bug. Quality is notably higher than a typical first pass.

The two Critical findings are correctness/data-integrity gaps in the **destructive** paths. `cleanup-legacy.js` builds a PocketBase filter by interpolating ids and, more importantly, selects its target set purely by `status = "inactive"` with a comment claiming those are "American/Weuker" personas — there is no attribute actually proving that, so any persona that happens to be inactive for an unrelated reason gets its scenarios/outfits unlinked and deactivated (irreversible content loss against prod). `regen-pool.js` Phase 3 retires "legacy" scenarios/outfits by emptying-string filters with the same unproven-identity assumption, gated only on floors that are auto-assumed met in dry-run — and its dedup keys (`scenario_name`, generated `*_code`) can collide and silently overwrite or skip.

Warnings cluster around: filter-string injection via interpolated ids/archetypes (low exploitability here since inputs are code-controlled, but a latent footgun), unbounded OpenAI input in `distill-style-guide.js` (373 refs × 800 chars with no total cap → cost/token-limit risk), non-atomic multi-collection writes with no rollback, and a down-migration that can throw mid-loop and leave schema half-reverted.

No secrets are hardcoded (credentials come from a gitignored `.env`); audit logs that may contain data are gitignored.

## Critical Issues

### CR-01: cleanup-legacy.js identifies destructive targets only by `status="inactive"` — over-broad deletion risk

**File:** `deploy/migration/cleanup-legacy.js:63-90`
**Issue:** The script's entire target set is `personas` where `status = "inactive"` (line 64-65), commented as "Weuker americanas". There is no field that actually proves a record is an American/Weuker persona — the only predicate is `inactive`. It then unlinks (`persona_id = ''`) and sets `status='inactive'` on every scenario/outfit referencing those personas (lines 108-149). If any persona is inactive for an *unrelated* reason (paused, draft, future soft-delete), its linked assets are silently unlinked and deactivated against **prod**. The unlink is irreversible: once `persona_id` is blanked, the asset→persona association is gone and the script's own idempotency filter can never find it again to restore it. This is a data-loss path keyed on a coincidental status rather than identity.
**Fix:** Gate on an explicit identity signal, not just status. Pass the exact persona ids/codes to retire as an allowlist argument (or filter on a `legacy`/`origin` field if one exists), and assert the resolved set matches the expected count before any write:
```js
const EXPECTED_LEGACY_CODES = ['...']; // explicit allowlist
const weukerPersonas = (await pb.collection('personas').getFullList({
  filter: 'status = "inactive"', requestKey: null,
})).filter(p => EXPECTED_LEGACY_CODES.includes(p.persona_code));
if (weukerPersonas.length !== EXPECTED_LEGACY_CODES.length) {
  throw new Error(`Refusing to run: expected ${EXPECTED_LEGACY_CODES.length} legacy personas, resolved ${weukerPersonas.length}`);
}
```
At minimum, require `--confirm` and print the resolved persona names for human approval before writing (the dry-run helps but does not enforce a count check).

### CR-02: regen-pool.js Phase 3 retires legacy on a dry-run-assumed floor gate + collides on weak dedup keys

**File:** `deploy/migration/regen-pool.js:217-220,392-394,486-491,499-525` (and outfit/speech equivalents)
**Issue:** Two compounding data-integrity defects in the destructive Phase 3:
1. **Floor gate is faked in dry-run, masking failures.** In dry-run, `floorsMet[archetype].scenarios = true` is set unconditionally (lines 220, 308, 394) with a comment "assume success in dry-run". A dry-run therefore always reports "ALL MET — can retire legacy" (lines 488-491) even when a real run would fail to reach floors. The dry-run preview of Phase 3 is thus misleading: it shows legacy *will* be retired regardless of whether generation could actually succeed, so the human approving the dry-run cannot trust the retirement preview.
2. **Legacy selection by empty-string filter is the same unproven-identity risk as CR-01.** Phase 3 inactivates every scenario with `archetype = "" && persona_id = "" && status = "active"` (line 502) and every outfit with `archetype = "" && status = "active"` (line 531). Any active record that merely lacks an archetype — including ones a user is mid-editing or that were never meant to be Weuker legacy — is deactivated. There is no allowlist or count assertion.
3. **Weak dedup keys cause silent loss/skips.** Generated records use `scenario_code: s.scenario_code || \`${archetype.slice(0,3).toUpperCase()}-S${count + 1}\`` (line 251). Across rounds and archetypes whose first 3 letters collide, `count+1`-derived codes can duplicate existing codes; if the collection has a unique constraint the `create` throws (caught, counted as error, item lost); if not, duplicates accumulate. Dedup context is passed as `existingNames`/`existingTexts` to the API but uniqueness is never enforced on write.
**Fix:** (1) Do not fake the floor gate in dry-run — instead simulate the *current* counts and report "WOULD retire only if floors met (current: X/floor)" so the preview is honest. (2) Apply the CR-01 allowlist/count-assertion pattern to Phase 3 legacy selection, or add an explicit `legacy=true`/`origin` predicate. (3) Use a stable unique key (e.g. fetch max existing code per archetype once, or use PB-generated ids) and check for collision before create.

## Warnings

### WR-01: PocketBase filters built by string interpolation of ids/codes/archetypes

**File:** `deploy/migration/cleanup-legacy.js:80`, `deploy/migration/regen-pool.js:137-138,206-207,294,380`
**Issue:** Filters are assembled with template literals: `persona_id = "${id}"` (cleanup:80), `persona_code = "${personaCode}" && status = "active"` (regen:137), `archetype = "${archetype}" && status = "active"` (regen:206). If any interpolated value contained a `"` or filter operators it would break or rewrite the query. Exploitability is low because these values are code-controlled constants (`PERSONA_ARCHETYPES`, PB-generated ids), but it is a latent injection footgun — the moment one of these becomes data-derived, it silently widens the result set of a destructive query.
**Fix:** Use parameterized filters everywhere: `pb.filter('persona_id = {:id}', { id })`, `pb.filter('archetype = {:a} && status = "active"', { a: archetype })`.

### WR-02: distill-style-guide.js sends unbounded competitor text to OpenAI — token/cost blowout

**File:** `deploy/migration/distill-style-guide.js:143-147`
**Issue:** The user prompt joins *all* descriptions and transcriptions, each truncated to 800 chars but with **no cap on the number of refs or total length**. With 373 refs that is up to ~300KB of input (~75k tokens) in a single `gpt-4o-mini` call. If the collection grows, this silently exceeds the model context window (hard failure) or balloons cost. The per-item 800-char truncation also splits multi-byte UTF-8 with `.substring`, which is fine for JS string indices but can cut mid-grapheme.
**Fix:** Cap total input (e.g. sample/limit to N refs or a max combined char budget) and assert the estimated token count is within budget before the call; log a warning if refs are dropped. The estimate on line 151 exists but is not enforced as a guard.

### WR-03: Non-atomic multi-collection writes with no rollback on partial failure

**File:** `deploy/migration/cleanup-legacy.js:108-149`, `deploy/migration/regen-pool.js:511-595`
**Issue:** Both destructive paths update records one-by-one in a loop. If the process dies (network, timeout — the SUMMARY notes a real mid-run timeout in 10-06) after scenarios are updated but before outfits, the system is left half-migrated. cleanup-legacy unlinks scenarios then outfits separately; regen-pool retires scenarios, then outfits, then speeches sequentially. There is no transaction and no resume token beyond the (good) idempotent re-query. For cleanup, the half-state is recoverable on re-run; for regen Phase 3 the floor gate is re-evaluated from scratch on resume, which is correct, but a partially-retired collection is briefly inconsistent.
**Fix:** Accept the per-item idempotency model but make it explicit: persist a checkpoint/cursor in the audit log so a resumed run reports what was already done, and document that re-running is the recovery procedure. PocketBase has no multi-record transaction over REST, so batching guarantees are limited — at minimum order operations so the most destructive step is last.

### WR-04: add_archetype down-migration aborts the loop on first failure — partial schema revert

**File:** `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js:52-60`
**Issue:** The down path wraps each collection in its own try/catch (good), but `1700000003`'s down does **not** (see WR-05). For `1700000002` the per-collection try/catch is correct, but note the up path (lines 36-44) has *no* try/catch: if `app.save(col)` fails on collection 3 of 4, the migration throws with the field already added to collections 1-2, leaving schema and migration-applied state inconsistent (PB marks the migration as not applied, but two collections already have the field — a re-run will attempt to add a duplicate field).
**Fix:** Make the up path idempotent: check `col.fields.getByName('archetype')` before adding, skip if present. This makes re-application after a partial failure safe.

### WR-05: owner_optional down-migration has no per-collection guard — one failure aborts revert

**File:** `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js:21-35`
**Issue:** The **up** path (lines 24-34) has no try/catch around the loop; if `app.save(col)` throws on `outfits`, `speeches` is never processed and the migration is left half-applied. The down path (lines 40-52) does guard each iteration, but the up path does not. Inconsistent with `1700000002` which at least guards the down path. Also, making `owner` optional is non-reversible in practice if any ownerless records were created in between (reverting to `required=true` will then fail validation against existing ownerless rows), so the down migration will throw on `app.save` — exactly the case its try/catch swallows silently, leaving the operator thinking the revert succeeded.
**Fix:** Add idempotency/guard to the up loop. For the down path, detect ownerless records before flipping `required=true` and fail loudly (or refuse) rather than silently swallowing the save error — a swallowed revert failure hides a real schema-vs-data mismatch.

### WR-06: distill-style-guide JSON extraction trusts first `{...}` regex match

**File:** `deploy/migration/distill-style-guide.js:163-168`
**Issue:** `rawContent.match(/\{[\s\S]*\}/)` is greedy and grabs from the first `{` to the last `}` in the entire response. If the model emits any prose containing braces before/after the JSON (despite the prompt forbidding fences), this captures too much and `JSON.parse` fails — or worse, captures a partial object that parses but is wrong. The required-keys check (lines 179-183) mitigates a wrong-shape parse, but a model that wraps JSON in an explanatory object would slip through.
**Fix:** Prefer `response_format: { type: 'json_object' }` on the OpenAI call (supported by gpt-4o-mini) and `JSON.parse(rawContent)` directly, eliminating the regex. Keep the required-keys validation.

### WR-07: regen-pool floor gate is all-or-nothing across archetypes, blocking partial progress incorrectly

**File:** `deploy/migration/regen-pool.js:486-496`
**Issue:** `collectionFloorOk.scenarios = allArchetypes.every(a => floorsMet[a]?.scenarios)`. If a single archetype's generation endpoint fails (API down for one call), `every` is false and **no** legacy scenarios are retired for *any* archetype — even the 10 archetypes that did meet their floor. Combined with CR-02's faked dry-run gate, the operator gets an over-optimistic dry-run preview and an over-conservative real run. The Pitfall-4 intent (don't retire before floors met) is correct, but the granularity is wrong: it should be per-archetype, not global.
**Fix:** Either accept the conservative global gate as intentional (document it), or retire legacy per-archetype only for archetypes that met their floor. Given the destructive nature, conservative-global is defensible — but then the dry-run must not fake `floorsMet=true` (CR-02), or the preview lies about what will happen.

## Info

### IN-01: Inconsistent PB URL defaults / env var names across scripts

**File:** `cleanup-legacy.js:30`, `distill-style-guide.js:29`, `regen-pool.js:35`
**Issue:** All three default `PB_URL` to `https://pb.institutosintonia.com.br` inline and read the same env names independently — copy-pasted. Drift risk if the prod URL changes.
**Fix:** Centralize PB/APP URL + auth into a small shared `lib/pb.js` imported by all three scripts.

### IN-02: `BATCH_SIZE` comments reference "PLAN.md interfaces" — stale doc pointer

**File:** `regen-pool.js:66-70`
**Issue:** Magic numbers are named (good), but the justifying comments point at planning docs not shipped with the code. A future reader has no in-repo source for why scenarios=8/outfits=5/speeches=10.
**Fix:** Inline a one-line rationale (e.g. "OpenAI request stays under N tokens") rather than a doc cross-reference.

### IN-03: estimated_cost parsing assumes a string and a specific response shape

**File:** `regen-pool.js:239-241,327-329,418-420`
**Issue:** `parseFloat(data.usage.estimated_cost)` assumes the app endpoint returns `usage.estimated_cost` as a parseable string. If the endpoint omits it or returns a number, `parseFloat(number)` works but `parseFloat(undefined)` is `NaN` and `stats.estimated_cost_usd += NaN` poisons the total to `NaN` for the rest of the run. The `if (data.usage?.estimated_cost)` guard prevents the undefined case, but a `0` cost is falsy and would be skipped (minor undercount).
**Fix:** `const c = Number(data.usage?.estimated_cost); if (Number.isFinite(c)) stats.estimated_cost_usd += c;`

### IN-04: speech AI-protection relies on `speech_code.startsWith('AI')` string prefix

**File:** `regen-pool.js:566-570`
**Issue:** Phase 9 speeches are protected by `!s.speech_code.startsWith('AI')`. This is a string-prefix heuristic; a future legitimate non-AI code that happens to start with "AI" would be wrongly preserved, and a Phase-9 record with a null code is treated as retire-able legacy (line 568 `if (!s.speech_code) return true`). For a destructive retirement, prefix-matching identity is fragile.
**Fix:** If a stable flag exists (e.g. a `source`/`generation` field), match on that instead of a code prefix. Otherwise document the assumption that all and only Phase-9 speeches carry an `AI`-prefixed code.

### IN-05: package.json scripts reference migrate.js, not the phase-10 scripts

**File:** `deploy/migration/package.json:6-9`
**Issue:** `scripts.dry-run`/`scripts.migrate` invoke `migrate.js` (a pre-existing localStorage→PB script), not the three new phase-10 scripts, which must be run by full path. Minor discoverability gap; the new scripts document their own usage in header comments.
**Fix:** Optionally add `cleanup`, `regen`, `distill` npm scripts so the entry points are discoverable from `package.json`.

---

_Reviewed: 2026-06-01T01:31:18Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
