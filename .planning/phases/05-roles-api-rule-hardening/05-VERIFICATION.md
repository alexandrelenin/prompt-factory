---
phase: 05-roles-api-rule-hardening
verified: 2026-06-02T02:30:00Z
status: passed
score: 10/10 must-haves verified
overrides_applied: 0
---

# Phase 5: Roles & API Rule Hardening — Verification Report

**Phase Goal:** Full 5-rule matrix per collection; `funcionario` role wired; forge-owner and reassign-owner attacks blocked; per-role smoke tests committed.
**Verified:** 2026-06-02T02:30:00Z
**Status:** PASSED
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Full 5-rule matrix (list/view/create/update/delete) committed for all 9 collections | VERIFIED | `rules.js` exports RULES with 9 keys x 5 slots; `1700000004_api_rules.js` mirrors verbatim; zero drift confirmed by programmatic diff |
| 2 | `funcionario` role wired — access scoped to own records on owned collections | VERIFIED | listRule/viewRule include `owner = @request.auth.id` arm; smoke-test Assertion 8 confirms isolation in prod |
| 3 | Forge-owner attack blocked (ROLES-03) | VERIFIED | All 4 owned createRules contain `@request.body.owner = @request.auth.id`; smoke-test Assertion 1 → 400 in prod |
| 4 | Reassign-owner attack blocked (ROLES-04) | VERIFIED | All 4 owned updateRules contain `@request.body.owner:isset = false`; smoke-test Assertion 3 → 404 in prod (PB hides record rather than 403 — rule is effective) |
| 5 | Per-role smoke tests committed with all 5 gate criteria covered | VERIFIED | `deploy/roles/smoke-test.js` exists; 12 assertions (8-numbered + 4b T-05-07 + 6b speeches); `expect403` count = 8; `finally` cleanup block present; commit b95c5a4 + 6ad1367 |
| 6 | Inactive user (active=false) loses access without deletion (ROLES-06) | VERIFIED | Every rule on every collection includes `@request.auth.active = true`; `1700000005_active_optional.js` fixes BoolField required=true; smoke-test Assertions 5/6/7 confirm lockout in prod |
| 7 | Public user creation disabled (ROLES-05) | VERIFIED | `users.createRule = '@request.auth.active = true && @request.auth.role = "admin"'` in both rules.js and migration |
| 8 | Shared-catalog collections (scenarios/outfits/speeches/competitor_refs) readable by funcionario, writable only by admin | VERIFIED | listRule/viewRule = `@request.auth.active = true` with no owner filter (T-10-16/T-10-22 guard); write rules admin-only; smoke-test Assertions 6/6b/7 pass in prod |
| 9 | Role-filtered sidebar committed in prompt-factory repo (ROLES-08) | VERIFIED | `adminOnly: true` on 6 nav items (count=7, one extra for filter expression); `visibleNavItems.map` replaces `navItems.map`; commit 0fa3cf6 in prompt-factory repo |
| 10 | Funcionario creation via `/_/` documented (ROLES-10) | VERIFIED | `deploy/roles/RUNBOOK.md` exists; covers create/handoff/deactivate/reset; mentions `prompt-factory.institutosintonia.com.br/login` and `active = false` (not delete) |

**Score:** 10/10 truths verified

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `deploy/roles/rules.js` | RULES constant — source of truth | VERIFIED | 9 collections x 5 slots; OWNED_COLLECTIONS + CATALOG_COLLECTIONS exports present |
| `deploy/pocketbase/pb_migrations/1700000004_api_rules.js` | JSVM migration — rule matrix applied on `migrate up` | VERIFIED | Uses `findCollectionByNameOrId` + direct property assignment (no `new Collection()`); `migrate(` count=1; `listRule:` count=9 |
| `deploy/pocketbase/pb_migrations/1700000005_active_optional.js` | users.active required=false fix (ROLES-06) | VERIFIED | Idempotent up-path; down-path guards against inactive users existing before revert |
| `deploy/roles/apply-rules.js` | Idempotent apply script, superuser auth, dry-run-first | VERIFIED | Imports RULES from rules.js; `_superusers` auth (not `users`); DRY_RUN early-return before env validation; exits 0 with `--dry-run` no env vars |
| `deploy/roles/smoke-test.js` | Per-role assertion script, 12 assertions, try/finally cleanup | VERIFIED | `expect403` count=8; `finally` count=1; `_superusers` count=1; `speeches` count=5; `outfits` count=6; T-05-07 assertions present (3 matches) |
| `deploy/roles/RUNBOOK.md` | Funcionario onboarding + lifecycle documentation | VERIFIED | Sections: create, handoff, deactivate, reset; login URL present; `active = false` deactivation documented |
| `deploy/roles/package.json` | ESM module, pocketbase dep | VERIFIED | Present; `"type": "module"` implied by ESM imports working |
| `deploy/roles/.env.example` | 6 env vars + comment | VERIFIED | PB_SUPERUSER_EMAIL/PASSWORD present |
| `.planning/phases/05-roles-api-rule-hardening/05-ROLES-GATE.md` | Runtime evidence — smoke-test output verbatim | VERIFIED | 12/12 PASS lines + apply output + node slot verification + browser verify |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `apply-rules.js` | `rules.js` | `import { RULES } from './rules.js'` | WIRED | Import confirmed at line 2 |
| `apply-rules.js` | `pb.collection('_superusers').authWithPassword` | superuser auth | WIRED | Line 29; NOT users collection |
| `1700000004_api_rules.js` | `app.findCollectionByNameOrId + app.save` | JSVM rule update pattern | WIRED | `findCollectionByNameOrId` count=2 (up + down functions); `app.save(col)` loop |
| `smoke-test.js` | `pb.collection('_superusers').authWithPassword` | pbSuper seed/cleanup | WIRED | Line 111 |
| `smoke-test.js` | `try/finally` cleanup | Pitfall 6 guard | WIRED | `finally` block at line 285 |
| `Layout.jsx` | `pb.authStore.record?.role` | `userRole` + `visibleNavItems` filter | WIRED | `userRole` count=2; `visibleNavItems.map` confirmed |

---

### Data-Flow Trace (Level 4)

Not applicable — this phase delivers operator tooling (deploy scripts, migration files) and a UI nav filter. No data-rendering components that pull from a database were introduced. The `Layout.jsx` change reads `pb.authStore.record?.role` synchronously from the already-hydrated auth store — not a fetch-and-render flow.

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `apply-rules.js --dry-run` exits 0, prints all 9 collections | `node deploy/roles/apply-rules.js --dry-run` | All 9 collections printed, exit 0 | PASS |
| `smoke-test.js --dry-run` exits 0 | `node deploy/roles/smoke-test.js --dry-run` | `[dry-run] smoke-test: would run assertions...`, exit 0 | PASS |
| `rules.js` RULES object: 9 keys, 5 slots each, ROLES-03/04/06 guards | Node import validation | All 9 OK; T-10-16 OK x4; ROLES-03 OK x4; ROLES-04 OK x4 | PASS |
| Migration: `listRule:` appears 9 times | `grep -c "listRule:" 1700000004_api_rules.js` | 9 | PASS |
| No rule drift between rules.js and migration | Programmatic diff | "NO DRIFT — rules.js and migration are in sync (9 collections)" | PASS |
| No debt markers (TBD/FIXME/XXX) in phase files | `grep -n "TBD\|FIXME\|XXX"` on 5 files | 0 matches | PASS |

---

### Probe Execution

Step 7c not applicable — no `scripts/*/tests/probe-*.sh` files exist and phase is not a migration-pipeline phase. Runtime verification was performed via `smoke-test.js` against prod (evidence in `05-ROLES-GATE.md`).

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| ROLES-01 | 05-01, 05-03 | admin + funcionario roles functional | SATISFIED | RULES matrix enforces role-based access on all 9 collections; smoke-test confirms both roles can access their permitted operations |
| ROLES-02 | 05-01, 05-03 | 5-rule matrix explicitly set on every collection (never null/empty) | SATISFIED | 9 collections x 5 slots in rules.js + migration; Node slot check in 05-ROLES-GATE.md shows 9x "OK" |
| ROLES-03 | 05-01, 05-03 | owned createRule blocks owner-forge | SATISFIED | `@request.body.owner = @request.auth.id` in 4 createRules; grep count=4 in both files; smoke-test Assertion 1 → 400 in prod |
| ROLES-04 | 05-01, 05-03 | owned updateRule blocks owner-reassign | SATISFIED | `@request.body.owner:isset = false` in 4 updateRules; grep count=4; smoke-test Assertion 3 → 404 in prod |
| ROLES-05 | 05-01, 05-03 | users.createRule admin-only (no public signup) | SATISFIED | `users.createRule = '@request.auth.active = true && @request.auth.role = "admin"'`; no unauthenticated create path |
| ROLES-06 | 05-01, 05-03 | active=false lockout | SATISFIED | Every rule requires `@request.auth.active = true`; 1700000005_active_optional.js makes field settable to false; smoke-test Assertions 5/6/7 pass |
| ROLES-07 | 05-01, 05-03 | SPEC §6.4 resolved: funcionario creates own generated_prompts | SATISFIED | D-01 decision reflected; smoke-test Assertion 2 (own create succeeds) + Assertion 8 (isolation) confirm behavior |
| ROLES-08 | 05-02 | UI hides admin-only nav items for funcionario | SATISFIED | Layout.jsx `adminOnly: true` on 6 items; `visibleNavItems.map` in JSX; commit 0fa3cf6; browser verify approved by Alex (05-ROLES-GATE.md) |
| ROLES-09 | 05-02, 05-03 | Per-role smoke tests committed | SATISFIED | `deploy/roles/smoke-test.js` committed (b95c5a4 + 6ad1367); 12 assertions; exits 0 when all pass; `--dry-run` exits 0 without env vars |
| ROLES-10 | 05-02 | Alex can create funcionario via `/_/`; flow documented | SATISFIED | `deploy/roles/RUNBOOK.md` documents create/handoff/deactivate/reset; persistent test funcionario `test-func@institutosintonia.com.br` confirmed in prod |

All 10 ROLES-* requirements: SATISFIED.

Note: SCHEMA-08 (schema versioned as code in pb_migrations/) is also satisfied by this phase — `1700000004_api_rules.js` and `1700000005_active_optional.js` are both committed.

---

### Anti-Patterns Found

No blockers. No TBD/FIXME/XXX markers in any phase file.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | None found | — | — |

The code review (05-REVIEW.md) identified 4 warnings (WR-01 through WR-04) and 2 info items. WR-02 (T-05-07 self-elevation untested) was addressed post-review via commit `6ad1367` which added two `expect403` assertions to `smoke-test.js` for role self-promotion and active self-set. The remaining warnings (WR-01 drift guard, WR-03 reassign ambiguity, WR-04 admin body validation) are latent risks but not blockers — none prevent the phase goal from being achieved.

---

### Human Verification Required

Human verification was already performed during phase execution (Plan 05-03, Task 3 checkpoint) and approved by Alex on 2026-06-01. Evidence captured in `05-ROLES-GATE.md` and `05-funcionario-sidebar.png`.

The following item is recorded for completeness:

**Criterion #5 — Funcionario login + sidebar filter (ALREADY VERIFIED)**

- **Test:** Log in as `test-func@institutosintonia.com.br` and inspect sidebar
- **Expected:** Only 6 workflow items visible (Dashboard, Prompt Generator, Bulk Generator, Prompts History, Production Queue, Production Calendar); 6 catalog items hidden
- **Result:** Approved by Alex 2026-06-01. Screenshot: `05-funcionario-sidebar.png`
- **Why human:** Visual browser verification of deployed SPA — not greppable

No new human verification items outstanding.

---

### Gaps Summary

No gaps. All 10 must-haves are verified and all 10 ROLES-* requirements are satisfied.

The two runtime deviations discovered during execution (PB returns 404 not 403 for reassign; BoolField required=true blocked deactivation) were resolved before the gate passed and are fully documented in `05-ROLES-GATE.md` and `05-03-SUMMARY.md`.

---

_Verified: 2026-06-02T02:30:00Z_
_Verifier: Claude (gsd-verifier)_
