---
phase: 05-roles-api-rule-hardening
plan: "03"
status: complete
completed: 2026-06-01
requirements:
  - ROLES-01
  - ROLES-02
  - ROLES-03
  - ROLES-04
  - ROLES-05
  - ROLES-06
  - ROLES-07
  - ROLES-09
  - ROLES-10
---

# Plan 05-03 Summary — Apply rules to prod + verify Roles gate

## What was done

Applied the hardened 5-rule × 9-collection matrix to **production** PocketBase
(`https://pb.institutosintonia.com.br`) and verified the Roles gate end-to-end.

1. **Dry-run review (Task 1, checkpoint).** Populated gitignored `deploy/roles/.env` with
   superuser + admin credentials, ran `apply-rules.js --dry-run`, presented the full diff to
   Alex. Approved ("aprovado") per D-11 before any prod write.
2. **Apply + verify (Task 2).** Ran `apply-rules.js` (real) → 9 collections updated. Node
   verification confirmed no null/empty rule slots. `smoke-test.js` → all 12 assertions PASS
   ("ALL ASSERTIONS PASSED — Roles gate: OK"). Created persistent test funcionário
   `test-func@institutosintonia.com.br`. Captured evidence in `05-ROLES-GATE.md`.
3. **Browser verify (Task 3, checkpoint).** Deployed the `Layout.jsx` role filter (pushed
   prompt-factory → Coolify build `0fa3cf6`), then drove a browser session: funcionário sees
   only the 6 workflow nav items, catalog hidden, Production Queue loads empty, no console
   errors. Approved by Alex.

## Deviations (both resolved during execution)

1. **Reassign assertion: prod returns 404, not 403/400.** PocketBase hides records that fail
   the `@request.body.owner:isset = false` update-rule clause (returns 404 instead of 403).
   The rule is correct — protection works. Fixed `smoke-test.js` to accept 404 for the
   reassign assertion. No rule change.
2. **`users.active` was `required: true` → deactivation impossible (broke ROLES-06).** A
   PocketBase `BoolField` with `required: true` rejects `active=false`. Fixed by setting
   `users.active.required = false` in prod (approved by Alex) and captured as migration
   `1700000005_active_optional.js`. The lockout assertion was also rewritten (a denied list
   returns empty 200, never 403; write→400 and read-by-id→404 are the definitive lockout
   proofs).

## Key files

### created
- `.planning/phases/05-roles-api-rule-hardening/05-ROLES-GATE.md` — Roles gate evidence record (status: passed)
- `.planning/phases/05-roles-api-rule-hardening/05-funcionario-sidebar.png` — browser verify screenshot
- `deploy/pocketbase/pb_migrations/1700000005_active_optional.js` — users.active required=false migration

### modified
- `deploy/roles/smoke-test.js` — reassign assertion accepts 404; lockout assertion rewritten (write 400 + read 404 + empty list)
- `deploy/roles/.env` — populated (gitignored) for script runs

### prod mutations (not files)
- 9 collections (pages, personas, technical_specs, generated_prompts, scenarios, outfits, speeches, competitor_refs, users) — all 5 rule slots set
- `users.active` field — required: true → false
- `users` record `test-func@institutosintonia.com.br` (role=funcionario, active=true) created for criterion #5

## Verification

- `apply-rules.js` (real) → 9 "applied to {collection}" lines, exit 0
- Node slot check → all 9 collections non-null/non-empty, exit 0
- `smoke-test.js` → 12/12 assertions PASS, exit 0
- Browser → funcionário sidebar filtered correctly, queue loads, no console errors
- `05-ROLES-GATE.md` committed; migration `1700000004` (rules) + `1700000005` (active) committed (SCHEMA-08, D-10)

## Self-Check: PASSED

Roles gate closed. Two-role model enforced server-side on all collections in production.
