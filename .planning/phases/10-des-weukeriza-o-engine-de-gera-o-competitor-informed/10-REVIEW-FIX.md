---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
fixed_at: 2026-06-01T00:00:00Z
review_path: .planning/phases/10-des-weukeriza-o-engine-de-gera-o-competitor-informed/10-REVIEW.md
iteration: 1
findings_in_scope: 9
fixed: 9
skipped: 0
status: all_fixed
---

# Phase 10: Code Review Fix Report

**Fixed at:** 2026-06-01
**Source review:** .planning/phases/10-des-weukeriza-o-engine-de-gera-o-competitor-informed/10-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 9 (CR-01, CR-02, WR-01..WR-07 — Info excluded)
- Fixed: 9
- Skipped: 0

## Fixed Issues

### CR-01: cleanup-legacy.js identifies destructive targets only by `status="inactive"`

**Files modified:** `deploy/migration/cleanup-legacy.js`
**Commit:** 235abb6
**Status:** fixed: requires human verification
**Applied fix:** Made the destructive run safe-by-default rather than inventing a fabricated allowlist (the real legacy persona codes are not available). Added: (a) an explicit `--confirm` flag, separate from `--dry-run`, required before any write; (b) an `EXPECTED_LEGACY_COUNT` env count-assertion — a real run refuses to write unless the operator declares the expected number of legacy personas and the resolved set matches; (c) printing of the resolved persona codes/names for human review before writing. Left a `TODO(alex): set the explicit legacy persona allowlist` where the real identity predicate belongs. Existing dry-run guards were not weakened. Human verification needed: operator must supply the real allowlist/count.

### CR-02: regen-pool.js Phase 3 retires legacy on a dry-run-assumed floor gate + collides on weak dedup keys

**Files modified:** `deploy/migration/regen-pool.js`
**Commit:** 07f77df
**Status:** fixed: requires human verification
**Applied fix:** Three sub-issues addressed:
1. **Honest dry-run floor gate** — removed the unconditional `floorsMet[archetype].X = true` in all three dry-run branches (scenarios/outfits/speeches). Dry-run now reports the simulated target with a "floor unproven until real run" caveat and the Phase 3 floor gate honestly reflects current counts, so the preview no longer guarantees retirement that a real run might not achieve.
2. **Safe-by-default legacy selection** — Phase 3 retirement now requires `--confirm` plus per-collection count assertions (`EXPECTED_LEGACY_SCENARIOS/OUTFITS/SPEECHES` via a new `assertExpectedLegacy()` helper). A real run refuses to retire a collection unless the resolved count matches the declared expectation. Added `TODO(alex)` markers where the real origin/allowlist predicate belongs (the empty-archetype filter is not proof of legacy identity).
3. **Collision-free dedup keys** — added a `nextFreeCode()` helper seeded from a Set of all existing codes per collection; generated fallback codes (`PREFIX-S/O/SP<n>`) now skip any already-used code instead of the colliding `count+1` scheme, and provided model codes are checked for collision before create.
Human verification needed: operator must set the expected counts and confirm the legacy predicate before running.

### WR-01: PocketBase filters built by string interpolation

**Files modified:** `deploy/migration/cleanup-legacy.js`, `deploy/migration/regen-pool.js`
**Commit:** dd20445
**Applied fix:** Converted interpolated filters to parameterized `pb.filter(...)` form. cleanup-legacy: `persona_id = {:id}` per id. regen-pool: `persona_code = {:code} && status = "active"` and the three `archetype = {:a} && status = "active"` filters.

### WR-02: distill-style-guide.js sends unbounded competitor text to OpenAI

**Files modified:** `deploy/migration/distill-style-guide.js`
**Commit:** 30b3c20
**Applied fix:** Enforced hard input caps before the OpenAI call: `MAX_REFS_PER_TYPE` (default 120), per-ref 800-char truncation retained, and a `MAX_TOTAL_INPUT_CHARS` combined-character budget (default 60000) that trims the larger list until under budget. Dropped refs are logged. The existing per-prompt token estimate is now enforced as a hard guard against `MAX_PROMPT_TOKENS` (default 90000) — the call throws if exceeded instead of silently ballooning cost / overflowing context.

### WR-03: Non-atomic multi-collection writes with no rollback

**Files modified:** `deploy/migration/cleanup-legacy.js`, `deploy/migration/regen-pool.js`
**Commit:** e53653f
**Applied fix:** Judgment call — PocketBase has no multi-record transaction over REST, and the review itself accepts the per-item idempotency model. Documented the decision in code comments in both destructive paths: the idempotent re-query (idFilter / re-resolved legacy set + re-checked floor gate) makes re-running the documented recovery procedure, and the most destructive precondition (floor gate) is evaluated first. Behavior unchanged.

### WR-04: add_archetype up-migration aborts on partial failure

**Files modified:** `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js`
**Commit:** e759c55
**Applied fix:** Made the up loop idempotent — checks `col.fields.getByName("archetype")` before adding and skips collections that already have the field, so re-application after a partial failure is safe and never adds a duplicate.

### WR-05: owner_optional down-migration silently swallows save errors

**Files modified:** `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js`
**Commit:** 9185f61
**Status:** fixed: requires human verification
**Applied fix:** Up loop now skips collections where `owner.required` is already false (idempotent). Down loop now detects ownerless records via `app.findRecordsByFilter(name, 'owner = "" || owner = null', ...)` and throws loudly before flipping `required=true`, instead of swallowing the save error in a try/catch — a swallowed revert failure previously hid a real schema-vs-data mismatch. Human verification needed: confirm the `findRecordsByFilter` signature and the ownerless filter behave as expected against the deployed PocketBase 0.38.x JSVM API.

### WR-06: distill-style-guide JSON extraction trusts first `{...}` regex match

**Files modified:** `deploy/migration/distill-style-guide.js`
**Commit:** 13c2ecc
**Applied fix:** Added `response_format: { type: 'json_object' }` to the gpt-4o-mini call and parse `rawContent` directly with `JSON.parse`, removing the greedy `/\{[\s\S]*\}/` regex. The required-keys validation is retained. The prompt already contains the word "JSON object", satisfying json_object-mode's requirement.

### WR-07: regen-pool floor gate is all-or-nothing across archetypes

**Files modified:** `deploy/migration/regen-pool.js`
**Commit:** e53653f (committed alongside WR-03 — both are documentation-only edits in the same file)
**Applied fix:** Judgment call — kept the conservative global-per-collection gate as intentional and documented the decision at the `collectionFloorOk` computation. Against a destructive retirement, global-conservative is the safer default (one failed archetype blocks retirement for all rather than partially retiring while some archetypes are under-stocked). This is now paired with the honest dry-run reporting from CR-02 item 1, so the preview no longer over-promises. Behavior unchanged.

---

_Fixed: 2026-06-01_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
