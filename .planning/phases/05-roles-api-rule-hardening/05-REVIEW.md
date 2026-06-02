---
phase: 05-roles-api-rule-hardening
reviewed: 2026-06-02T01:46:54Z
depth: standard
files_reviewed: 5
files_reviewed_list:
  - deploy/roles/rules.js
  - deploy/roles/apply-rules.js
  - deploy/roles/smoke-test.js
  - deploy/pocketbase/pb_migrations/1700000004_api_rules.js
  - deploy/pocketbase/pb_migrations/1700000005_active_optional.js
findings:
  critical: 0
  warning: 4
  info: 2
  total: 6
status: issues_found
---

# Phase 5: Code Review Report

**Reviewed:** 2026-06-02T01:46:54Z
**Depth:** standard
**Files Reviewed:** 5
**Status:** issues_found

## Summary

Reviewed the Phase 5 rule-hardening surface: the `rules.js` source of truth, the
`apply-rules.js` Node applier, the `smoke-test.js` per-role assertion script, the
`1700000004_api_rules.js` migration, and the `1700000005_active_optional.js` schema
relaxation.

**Verified correct (the load-bearing claims hold):**
- Rule strings in `rules.js` and `1700000004_api_rules.js` match **verbatim** across all
  9 collections × 5 slots (programmatically diffed — zero mismatches).
- All 9 collections are covered (`pages, personas, technical_specs, generated_prompts,
  scenarios, outfits, speeches, competitor_refs, users`).
- Owner-forge prevention (`@request.body.owner = @request.auth.id` on create) and
  owner-reassign prevention (`@request.body.owner:isset = false` on update) are present on
  every owned collection.
- Catalog list/view rules carry **no** owner filter (T-10-16 / T-10-22 guard intact), and
  the now-optional `owner` on `outfits`/`speeches` (migration `1700000003`) means the
  admin-only catalog `createRule` won't fail on a missing owner. The catalog model is
  internally consistent.
- `active = true` is gated on **every** rule on every collection, so the fail-closed
  default (a user with `active` unset gets no access) holds after `1700000005` made the
  field optional.
- Both migrations have idempotent up-paths and loud, non-swallowing down-paths.

No BLOCKER-level defects found. The concerns below are real risks to the security surface's
**durability and verifiability**, not active exploits in the current matrix.

## Warnings

### WR-01: Rule matrix is duplicated by hand with no drift guard

**File:** `deploy/pocketbase/pb_migrations/1700000004_api_rules.js:26-95` (and `deploy/roles/rules.js:9-78`)
**Issue:** The migration hardcodes its own copy of the `RULES` object instead of importing
from `rules.js`. This is unavoidable (PocketBase JSVM can't import the ESM source), and the
two copies match **today** — I diffed them. But "source of truth" is enforced only by the
header comment and human discipline. The rule matrix is the entire security surface; a
future edit to one file but not the other silently diverges the *applied* rules (via
`apply-rules.js`) from the *migrated* rules (on a fresh `pocketbase migrate up`), and
nothing fails loudly. Given two separate code paths can establish the rules, drift here is a
latent authorization bug.
**Fix:** Add a CI/test assertion that fails when the two diverge — e.g. a small script that
imports `RULES` from `rules.js`, extracts every rule string, and greps the migration for
each, exiting non-zero on any miss (the same check used to verify this review). Wire it into
`deploy/roles` package scripts so it runs before any apply:
```js
// deploy/roles/check-sync.js
import { RULES } from './rules.js'
import { readFileSync } from 'fs'
const mig = readFileSync('../pocketbase/pb_migrations/1700000004_api_rules.js', 'utf8')
let bad = 0
for (const [c, r] of Object.entries(RULES))
  for (const [k, v] of Object.entries(r))
    if (!mig.includes(v)) { console.error(`DRIFT: ${c}.${k}\n  ${v}`); bad++ }
process.exit(bad ? 1 : 0)
```

### WR-02: Self-elevation guard (T-05-07) is the most security-critical rule and is untested

**File:** `deploy/roles/smoke-test.js:143-261`
**Issue:** The smoke test asserts owner-forge (#2), owner-reassign (#3), lockout (#4),
list isolation (#5), and catalog read (#6) — but it never exercises the
`users.updateRule` self-elevation guard
(`@request.body.role:isset = false && @request.body.active:isset = false`,
`rules.js:75`). That clause is the defense against a funcionário PATCHing their own user
record to `{role:"admin"}` (full privilege escalation) or `{active:true}` (self-reactivation
after lockout). The migration header explicitly claims this closes T-05-07, yet the gate's
own assertion script provides zero proof it works. A regression that drops the `:isset`
clauses would pass the smoke test cleanly.
**Fix:** Add two assertions using the already-authed `pbFunc` client against its own record
(`funcId`):
```js
// funcionário cannot self-promote to admin
await expect403(
  () => pbFunc.collection('users').update(funcId, { role: 'admin' }, { requestKey: null }),
  'funcionário cannot self-elevate role (criterion: T-05-07)', [403, 400, 404])
// funcionário cannot self-reactivate
await expect403(
  () => pbFunc.collection('users').update(funcId, { active: true }, { requestKey: null }),
  'funcionário cannot self-set active (criterion: T-05-07)', [403, 400, 404])
```

### WR-03: Reassign assertion accepts a bare 404 — can mask a regression

**File:** `deploy/roles/smoke-test.js:170-176`
**Issue:** Assertion 3 (owner-reassign prevention) accepts `[403, 400, 404]`. A 404 is also
returned for a deleted record, a typo'd ID, a wrong collection, or a record the filter never
matched — so a regression where the update silently no-ops, mis-targets, or where the record
was never created could still print `PASS`. The test confirms "the request was rejected" but
not "the owner was *not* reassigned." For the single rule whose failure mode is silent data
takeover, that's too weak.
**Fix:** After the rejected PATCH, re-fetch the record as superuser and assert the owner is
unchanged — turning an ambiguous 404 into a positive proof:
```js
const after = await pbSuper.collection('generated_prompts').getOne(funcRecordId, { requestKey: null })
if (after.owner !== funcId)
  throw new Error(`owner reassigned to ${after.owner} despite rejection — T-05-02 FAILED`)
```

### WR-04: `users.createRule` applies zero body validation on admin-created users

**File:** `deploy/roles/rules.js:74` (mirror: `1700000004_api_rules.js:91`)
**Issue:** `createRule` is `@request.auth.active = true && @request.auth.role = "admin"` with
no `@request.body` constraints. An admin can therefore create another `role:"admin"` user, or
create a user with whatever `active`/`role` body they choose. This is *arguably* intended
(admin is trusted to onboard), but it means the onboarding path has no server-side guard that
new funcionários are actually created as `funcionario` — it relies entirely on the RUNBOOK /
client sending the right body. Combined with WR-02, there is no test asserting the *shape* of
admin-created users either. If the threat model includes "a compromised admin session
creating a hidden second admin," this rule offers no defense in depth.
**Fix (if the constraint is desired):** Pin the role on create, e.g.
`@request.auth.role = "admin" && @request.body.role = "funcionario"` — then handle the
legitimate "admin creates another admin" case through the admin UI / superuser path instead
of the API rule. If unconstrained admin creation is intentional, document that decision
explicitly next to the rule so a future reviewer doesn't mistake it for an oversight.

## Info

### IN-01: Deactivate/reactivate use different clients (asymmetric)

**File:** `deploy/roles/smoke-test.js:188-190` vs `223-225`
**Issue:** The lockout test deactivates the throwaway funcionário via `pbAdmin` (proving
admin can deactivate) but re-activates via `pbSuper` (superuser bypass). The asymmetry is
harmless for the test's pass/fail, but it means "admin can re-activate a user" is never
demonstrated, and a reader may assume the reactivation is also exercising an API rule when
it is bypassing all of them.
**Fix:** Re-activate via `pbAdmin` for symmetry (and incidental coverage of the admin
update path), or add a one-line comment noting the deliberate superuser use for cleanup
robustness.

### IN-02: `down` migration re-opens `users` creation to any authenticated user

**File:** `deploy/pocketbase/pb_migrations/1700000004_api_rules.js:112-126`
**Issue:** The revert sets every rule on every collection — including `users.createRule` —
to `@request.auth.id != ""` (permissive Phase-3 state). After a `migrate down`, any
authenticated user could create `users` records, and all owner/role/active hardening is
gone. This is documented as the intended Phase-3 restoration, but a revert leaves the system
materially *less* secure than the hardened state, with no warning logged about the dropped
authorization guarantees.
**Fix:** Add a prominent `console.warn` in the down-path stating that role/owner/active
enforcement has been removed and the deployment is now permissive, so an operator reverting
in an incident understands the security posture they just rolled back to.

---

_Reviewed: 2026-06-02T01:46:54Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
