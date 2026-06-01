---
phase: "05-roles-api-rule-hardening"
plan: "02"
subsystem: "roles-smoke-test-ux"
tags: [pocketbase, smoke-test, roles, ui, runbook, layout]
dependency_graph:
  requires:
    - deploy/roles/rules.js (Phase 05-01 — RULES constant)
    - deploy/roles/apply-rules.js (Phase 05-01 — apply script)
  provides:
    - deploy/roles/smoke-test.js (per-role Roles-gate assertion script)
    - deploy/roles/RUNBOOK.md (funcionário onboarding runbook)
    - /home/alex/projects/prompt-factory/src/components/Layout.jsx (role-filtered sidebar)
  affects:
    - PocketBase prod (smoke-test runs against live pb.institutosintonia.com.br)
    - prompt-factory sidebar UX (funcionário sees only 6 workflow items)
tech_stack:
  added: []
  patterns:
    - Multi-client PB smoke-test (pbSuper + pbAdmin + pbFunc each with own authStore)
    - expect403/expectOk assertion helpers with process.exit(1) on failure
    - try/finally cleanup (superuser client bypasses rules for guaranteed delete)
    - pb.authStore.record?.role read synchronously in Layout component (no useState needed)
    - navItems.filter with adminOnly flag for role-based sidebar hiding
key_files:
  created:
    - deploy/roles/smoke-test.js
    - deploy/roles/RUNBOOK.md
  modified:
    - /home/alex/projects/prompt-factory/src/components/Layout.jsx
decisions:
  - "D-08: funcionário created via PocketBase admin UI (/_/) — no in-app user-management page this phase"
  - "D-09: password handoff is out-of-band (temp password in /_/, communicated via WhatsApp/1Password)"
  - "D-12: smoke-test is a committed Node script logging in as real users with real tokens"
  - "T-05-11 accepted: Layout.jsx adminOnly is UX only — real enforcement is the API rule (server-side)"
metrics:
  duration: "~8 min"
  completed_date: "2026-06-01"
  tasks_completed: 2
  files_created: 2
  files_modified: 1
---

# Phase 05 Plan 02: Smoke-test, RUNBOOK, Layout Role Filter Summary

**One-liner:** Per-role Node smoke-test covering all 5 Roles-gate criteria (9 assertions, try/finally cleanup) + funcionário onboarding RUNBOOK + role-filtered sidebar hiding 6 catalog-management items.

## What Was Built

Three deliverables:

1. **`deploy/roles/smoke-test.js`** — ESM Node script, 9 assertions covering the full ROADMAP §Success Criteria:
   - Assertion 1: funcionário forge owner on create → 403/400 (criterion #2a)
   - Assertion 2: funcionário creates own record → OK (criterion #2b)
   - Assertion 3: funcionário reassigns owner via PATCH → 403/400 (criterion #3)
   - Assertion 4: funcionário updates own record without owner change → OK (criterion #3b)
   - Assertion 5: deactivated funcionário blocked on next request → 403 (criterion #4)
   - Assertion 6: funcionário lists outfits full catalog → non-empty (criterion #6, T-10-16 guard)
   - Assertion 6b: funcionário lists speeches full catalog → non-empty (criterion #6, T-10-22 guard)
   - Assertion 7: funcionário cannot create outfit → 403/400 (criterion #6, ROLES-05)
   - Assertion 8: funcionário list sees zero admin records → isolation OK (criterion #5)

   Uses three independent PB clients (pbSuper/pbAdmin/pbFunc). Seeded throwaway funcionário uses `smoke-test-func-${Date.now()}@example.com`. Cleanup in `finally` block always runs via pbSuper (bypasses rules). `--dry-run` exits 0 without env vars.

2. **`deploy/roles/RUNBOOK.md`** — Four-section operador runbook:
   - Section 1: create via `/_/` (exact field values, no app code needed)
   - Section 2: password handoff via WhatsApp/1Password + login URL
   - Section 3: deactivate by setting `active = false` (preserve for audit trail)
   - Section 4: reset password via `/_/`

3. **`Layout.jsx` (prompt-factory repo)** — Three surgical changes:
   - `adminOnly: true` on 6 nav items: pages, personas, scenarios, speeches, outfits, technical
   - `const userRole = pb.authStore.record?.role` after the existing `userEmail` line
   - `visibleNavItems` filter + replace `navItems.map` with `visibleNavItems.map`

   No new imports, hooks, or state. Build green (355.95 kB, 1609 modules).

## Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | smoke-test.js | b95c5a4 | deploy/roles/smoke-test.js |
| 2a | RUNBOOK.md | 6e04b01 | deploy/roles/RUNBOOK.md |
| 2b | Layout.jsx (prompt-factory repo) | 0fa3cf6 | src/components/Layout.jsx |

## Deviations from Plan

None — plan executed exactly as written.

## Verification Results

All checks passed:

- `grep -c "expect403" deploy/roles/smoke-test.js` = 5 (≥5 required) — PASSED
- `grep -c "finally" deploy/roles/smoke-test.js` = 1 — PASSED
- `grep -c "_superusers" deploy/roles/smoke-test.js` = 1 — PASSED
- `grep -c "speeches" deploy/roles/smoke-test.js` = 5 (≥2 required, T-10-22) — PASSED
- `grep -c "outfits" deploy/roles/smoke-test.js` = 6 (≥2 required, T-10-16) — PASSED
- `node deploy/roles/smoke-test.js --dry-run` exits 0 — PASSED
- `node deploy/roles/smoke-test.js` (no env) exits 1 with error message — PASSED
- `grep -c "adminOnly: true" Layout.jsx` = 6 (pages, personas, scenarios, speeches, outfits, technical) — PASSED
- `grep "visibleNavItems.map" Layout.jsx` matches — PASSED
- `grep -c "userRole" Layout.jsx` = 2 — PASSED
- `grep -c "active.*false\|desativ" RUNBOOK.md` = 2 — PASSED
- `grep -c "prompt-factory.institutosintonia.com.br/login" RUNBOOK.md` = 1 — PASSED
- `npm run build` in prompt-factory → ✓ built in 2.93s — PASSED
- `git -C /home/alex/projects/prompt-factory log --oneline -1` shows ROLES-08 commit — PASSED

## Known Stubs

None.

## Threat Flags

None — no new network endpoints introduced. smoke-test.js is operator tooling only (not deployed). Layout.jsx change is client-side UX (T-05-11 accepted by design — server-side rules are the real enforcement).

## Self-Check: PASSED

- deploy/roles/smoke-test.js: FOUND
- deploy/roles/RUNBOOK.md: FOUND
- /home/alex/projects/prompt-factory/src/components/Layout.jsx: FOUND (adminOnly=6, visibleNavItems.map)
- commit b95c5a4: FOUND (smoke-test.js)
- commit 6e04b01: FOUND (RUNBOOK.md)
- commit 0fa3cf6 in prompt-factory: FOUND (Layout.jsx ROLES-08)
