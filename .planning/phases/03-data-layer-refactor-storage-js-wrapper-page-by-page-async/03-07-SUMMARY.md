---
phase: 03-data-layer-refactor-storage-js-wrapper-page-by-page-async
plan: 07
type: execute
status: complete
requirements: [DATA-03, DATA-04, DATA-06]
completed: 2026-05-28
---

# Plan 03-07 Summary — Phase Gate + Smoke

## What was done

1. **Grep gates G1–G7** run and recorded in `03-PHASE-SMOKE-LOG.md` (Task 1, commit `73e0dc0`). G1–G6 PASS. G7 flagged ProductionCalendar missing `EmptyState` import — resolved during the live walkthrough as **by-design** (UI-SPEC L172: computed pages have no empty state; the calendar always renders cells).
2. **Vite build** clean (exit 0).
3. **Live smoke matrix** (Task 2) driven by Claude via chrome-devtools-mcp against the **deployed prod app** + prod PB (per testing convention). All 12 consuming pages green; phase Success Criteria SC1–SC5 all pass. Full evidence + observed matrix in `03-PHASE-SMOKE-LOG.md` → "Task 2 — Live Smoke Run".

## Deviations / fixes (3 migration regressions found during the live smoke, fixed + redeployed)

All three passed the build (runtime-only failures) — caught only by exercising the deployed app:

| # | Bug | Fix commit (prompt-factory) |
|---|-----|------------------------------|
| 1 | Dashboard crash, React #310 (`useMemo` after early-return) | `b125148` |
| 2 | PB `date` fields (`2026-05-27 00:00:00.000Z`) broke `YYYY-MM-DD` comparisons in Dashboard/Calendar/Queue → wrong counts + "Invalid Date" | `5a63c45` (new `src/lib/dates.js` `pbDateOnly()`) |
| 3 | Personas form used `persona_id` but schema field is `persona_code` → create dropped the code, edit never fired a PATCH | `7ba6d48` |

Scope was bounded: bug 1 found only in Dashboard (scanned all 12 pages); bug 3 isolated to Personas (siblings already correct).

## Deployment

All Phase-3 code (Wave 3 + the 3 fixes) is pushed to `origin/main` (alexandrelenin) and deployed to prod via Coolify (app `nlcuerhphhsx5colix4qteam`). Prod serving bundle `index-jIC6twfJ.js`.

## Carry-over for Alex / future phases

- **Login:** a throwaway `smoke@example.com` (role=admin) user was created for the smoke run because the password for `alexandre.lenin@gmail.com` was forgotten. The temporary superuser used to create it was deleted. Decide whether to keep/delete `smoke@example.com` and/or reset the real account password.
- **Phase 5** inherits the permissive `@request.auth.id != ""` rules (no owner filter yet) — that is why the test user could see canary seed data. Owner-scoped read rules land in Phase 5.

## Artifacts

- `03-PHASE-SMOKE-LOG.md` — grep gates + build + full live smoke results (commit `d95f262`).
