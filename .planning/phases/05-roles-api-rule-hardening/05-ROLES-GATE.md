---
status: passed
phase: 05-roles-api-rule-hardening
gate: Roles gate (ROADMAP §Pre-Launch Gates #2)
applied: 2026-06-01
verified: 2026-06-01
target: https://pb.institutosintonia.com.br
---

# Roles Gate — Evidence Record

Hardened API rule matrix (5 slots × 9 collections) applied to **production** PocketBase
(`https://pb.institutosintonia.com.br`) on **2026-06-01** via `deploy/roles/apply-rules.js`
(authenticated as `_superusers`). Dry-run reviewed and approved by Alex ("aprovado") per D-11
before the real apply.

## Status

**Roles gate: PASSED** — all 6 criteria verified (1–4 + 6 via smoke-test, 5 via browser).
Criterion #5 confirmed 2026-06-01 against the deployed SPA (build `0fa3cf6`): funcionário
`test-func@institutosintonia.com.br` logs in and sees only the 6 workflow nav items
(Dashboard, Prompt Generator, Bulk Generator, Prompts History, Production Queue, Production
Calendar); the 6 catalog items (Pages, Personas, Scenarios, Speeches, Outfits, Technical
Specs) are hidden; Production Queue loads empty with no console errors. Screenshot:
`05-funcionario-sidebar.png`.

## Deviations during apply (resolved)

Two issues were discovered by the smoke-test and fixed before the gate passed:

1. **Reassign assertion expected 403/400, prod returns 404.** When a funcionário PATCHes a
   record with `owner` in the body, the `@request.body.owner:isset = false` clause makes the
   record fail the update-rule filter; PocketBase returns **404** (hides existence) rather than
   403. The rule is correct — the protection works. Fixed `smoke-test.js` to accept 404 for the
   reassign assertion. (No rule change.)

2. **`users.active` was `required: true` → deactivation impossible.** A PocketBase `BoolField`
   with `required: true` rejects `active=false` ("Cannot be blank"), which made ROLES-06
   (inactive user loses access) unachievable. Fixed by setting `users.active.required = false`
   in prod (approved by Alex) and captured as migration
   `deploy/pocketbase/pb_migrations/1700000005_active_optional.js`. Creation still always sets
   `active=true` explicitly and every rule requires `@request.auth.active = true`, so the
   fail-closed default is safe.

## apply-rules.js output (real run, verbatim)

```
[apply-rules] applied to pages
[apply-rules] applied to personas
[apply-rules] applied to technical_specs
[apply-rules] applied to generated_prompts
[apply-rules] applied to scenarios
[apply-rules] applied to outfits
[apply-rules] applied to speeches
[apply-rules] applied to competitor_refs
[apply-rules] applied to users
[apply-rules] all done.
```

## Node verification — no null/empty rule slots (verbatim)

```
OK: users
OK: personas
OK: pages
OK: scenarios
OK: outfits
OK: technical_specs
OK: speeches
OK: generated_prompts
OK: competitor_refs
All 9 collections: rules fully set
```

## smoke-test.js output (verbatim — all assertions PASS)

```
[smoke-test] authenticating clients...
[smoke-test] superuser auth OK
[smoke-test] admin auth OK (id=p8ozl48ehimuhqh)
[smoke-test] throwaway funcionário created (id=c3pwknklbrle34n, email=smoke-test-func-1780361651598@example.com)
[smoke-test] funcionário auth OK (id=c3pwknklbrle34n)
[smoke-test] admin seed record created (id=bjdf8jxz58mb00a)

[smoke-test] running assertions...

PASS: funcionário forge owner on generated_prompts.create (criterion #2) → 400
PASS: funcionário creates own generated_prompts record (criterion #2b)
PASS: funcionário reassign owner via PATCH (criterion #3) → 404
PASS: funcionário updates own record (no owner change) — must succeed (criterion #3b)
[smoke-test] deactivated throwaway funcionário for lockout test
PASS: deactivated funcionário blocked on write (criterion #4) → 400
PASS: deactivated funcionário cannot read own record (criterion #4) → 404
PASS: deactivated funcionário list returns empty (criterion #4)
[smoke-test] re-activated throwaway funcionário for cleanup
PASS: funcionário can list outfits full catalog (criterion #6 / T-10-16 guard)
PASS: funcionário can list speeches full catalog (criterion #6 / T-10-22 guard)
PASS: funcionário cannot create outfit (admin-only catalog write, criterion #6) → 400
PASS: funcionário list isolation — admin record not visible (criterion #5)

[smoke-test] ALL ASSERTIONS PASSED — Roles gate: OK

[smoke-test] running cleanup...
[smoke-test] cleanup done
```

## Roles gate criteria coverage

| # | Criterion | Evidence | Status |
|---|-----------|----------|--------|
| 1 | All 9 collections have 5 rules explicitly set (none null/empty) | Node verification — 9× OK | ✓ |
| 2 | Funcionário forge owner on create → blocked | Assertion 1 → 400 | ✓ |
| 3 | Funcionário reassign owner on update → blocked | Assertion 3 → 404 | ✓ |
| 4 | active=false → subsequent API calls fail | Assertions 5–7 (write 400, read 404, list empty) | ✓ |
| 5 | Funcionário sees only workflow screens (browser) | Task 3 human-verify — 6 workflow items, catalog hidden, queue empty, no console errors | ✓ |
| 6 | Funcionário lists outfits/speeches catalog (T-10-16/T-10-22) | Assertions 8–9 non-empty; 10 write blocked | ✓ |

## Test funcionário account (for criterion #5 browser verify)

- **Email:** `test-func@institutosintonia.com.br`
- **Password:** `TestFunc2026!`
- **Role:** funcionario · **Active:** true · **ID:** `y8m3fu757kf23c1`
- Real documented test account (like `smoke@example.com`); deactivate via `/_/` when no
  longer needed (T-05-16).
