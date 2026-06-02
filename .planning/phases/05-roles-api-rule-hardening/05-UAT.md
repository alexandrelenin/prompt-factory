---
status: complete
phase: 05-roles-api-rule-hardening
source: [05-01-SUMMARY.md, 05-02-SUMMARY.md, 05-03-SUMMARY.md]
started: 2026-06-02T02:10:32Z
updated: 2026-06-02T02:18:00Z
---

## Current Test
<!-- OVERWRITE each test - shows where we are -->

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: Restart the prod PocketBase container. It boots without errors, migrations (1700000004 rules + 1700000005 active-optional) are intact, and `node deploy/roles/smoke-test.js` still passes all 12 assertions against live prod. Rules persist across restart.
result: pass
note: Restarted prod PB via Coolify API (app s85n1n1l759rw79ochoq813f, deployment d2rh05pqh9kyirv09y48obwk). New container -023925269175 booted healthy, old removed, /api/health=200. smoke-test.js → 14/14 assertions PASS. Rules survived restart.

### 2. Funcionário Sidebar Is Filtered
expected: Log into the app as the funcionário (test-func@institutosintonia.com.br / TestFunc2026!). The sidebar shows only the 6 workflow items — the 6 catalog/admin items (pages, personas, scenarios, speeches, outfits, technical) are hidden. No console errors.
result: pass
note: Logged in as test-func. Sidebar showed exactly 6 items (Dashboard, Prompt Generator, Bulk Generator, Prompts History, Production Queue, Production Calendar). All 6 catalog/admin items hidden. Zero console errors/warnings. Screenshot 05-uat-func-sidebar.png.

### 3. Funcionário Cannot Manage Shared Catalog
expected: As the funcionário, attempt to create/edit a catalog item (outfit, speech, scenario). The server rejects it (admin-only create/update/delete). The funcionário can still SEE the full shared catalog (read works), just can't modify it.
result: pass
note: Generator page (funcionário) loaded the Fala/speeches dropdown with 700+ options — shared catalog READ works. No catalog management nav exposed. smoke-test (post-restart) asserted funcionário cannot create outfit → 400. Read OK, write blocked server-side.

### 4. Funcionário Data Isolation
expected: As the funcionário, the owned collections (pages, personas, technical specs, generated prompts) show only the funcionário's own records — Alex's admin-owned records are NOT visible. No cross-operator leakage.
result: pass
note: Funcionário dashboard showed "Nenhuma página cadastrada" and 0 prompts; Generator página dropdown empty — while admin (smoke@) sees 11 páginas ativas / 884 prompts. smoke-test asserted "funcionário list isolation — admin record not visible". Zero cross-operator leakage.

### 5. Owner Forge / Reassign Blocked
expected: A funcionário cannot create a record claiming someone else as owner, nor reassign an existing record's owner via edit. Server blocks both (forge → 400, reassign → 404/blocked). Confirmed by smoke-test.js assertions 1 & 3.
result: pass
note: Post-restart smoke-test: "funcionário forge owner on generated_prompts.create → 400" PASS; "funcionário reassign owner via PATCH → 404" PASS. Also self-elevate role→admin → 404, self-set active → 404 (T-05-07). Server-side enforcement live.

### 6. Deactivated Funcionário Is Locked Out
expected: Setting a funcionário's `active = false` (via admin UI /_/) locks them out on the next request — writes fail (400) and read-by-id returns 404, list returns empty. They can no longer operate. Reactivating restores access.
result: pass
note: Post-restart smoke-test: deactivated funcionário blocked on write → 400 PASS; cannot read own record → 404 PASS; list returns empty PASS. Re-activation restored access (cleanup step). ROLES-06 honored (users.active required=false migration 1700000005).

### 7. Admin (Alex) Retains Full Access
expected: Logging in as admin (alex / smoke@example.com role=admin) shows the full sidebar (all 12 items) and admin can see/manage all collections and all records. Admin enforcement is via API rules, not superuser bypass.
result: pass
note: Observed directly — smoke@example.com (role=admin) showed full sidebar incl. Pages, Personas, Scenarios, Speeches, Outfits, Technical Specs + all workflow items, with 11 páginas / 884 prompts visible. Admin auth via users-role API rules (smoke-test admin client auths as users, not _superusers).

## Summary

total: 7
passed: 7
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

[none — all tests passed]

## Observations (non-blocking, out of Phase 05 scope)

- A freshly-created funcionário has **zero owned pages** and the Pages nav is admin-only,
  so they cannot create a página nor see Alex's (owned + isolated). In the Generator the
  "Página" dropdown is empty → Cenário/Roupa stay disabled → the funcionário cannot actually
  complete a prompt generation. This is the role model working as designed (owned-collection
  isolation), but it surfaces an operational question: how do funcionários get pages to work
  on? Options: (a) admin assigns/creates pages owned by the funcionário, (b) make `pages` a
  shared catalog instead of owned, (c) add an admin "assign página to funcionário" flow.
  Decision deferred to Alex — not a Phase 05 enforcement defect.
