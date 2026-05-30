---
phase: 07-backup-automation-restore-drill
plan: "03"
subsystem: backup
tags: [pocketbase, backup, runbook, ops, documentation]
dependency_graph:
  requires: [07-01, 07-02]
  provides: [OPS-01, OPS-05]
  affects: [deploy/backup, BACKLOG.md]
tech_stack:
  added: []
  patterns:
    - Self-contained ops runbook (markdown, no external references required)
    - BACKLOG.md for tracking deferred technical debt items
key_files:
  created:
    - deploy/backup/RUNBOOK.md
    - BACKLOG.md
  modified: []
decisions:
  - "OPS-01 closed: §6.5 decision documented explicitly in RUNBOOK.md Overview section — on-host daily backup, off-host deferred to B-04"
  - "OPS-05 closed: RUNBOOK.md at deploy/backup/RUNBOOK.md with all required sections"
  - "BACKLOG.md created: B-04 entry tracks OPS-03 (off-host rsync to artur) with resume checklist"
metrics:
  duration: "4 minutes"
  completed: "2026-05-30"
  tasks_completed: 1
  files_created_modified: 2
---

# Phase 07 Plan 03: Runbook Summary

**One-liner:** Self-contained ops runbook at deploy/backup/RUNBOOK.md documents §6.5 decision (on-host daily, B-04 deferred), both backup schedules, retention, manual trigger, automated and manual restore procedures, drill re-run gate, and three critical pitfalls; BACKLOG.md created with B-04 resume checklist.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Write deploy/backup/RUNBOOK.md | 44ee3e1 | deploy/backup/RUNBOOK.md, BACKLOG.md |

## What Was Built

### Task 1: RUNBOOK.md + BACKLOG.md

**deploy/backup/RUNBOOK.md** (256 lines) — self-contained operations reference:

Sections:
- **Overview** — §6.5 decision stated explicitly; what is automated vs deferred
- **Backup Schedule and Location** — two-trigger table (native cron 03:00 / host 03:30 UTC), volume path, `docker exec` + API list commands
- **Retention** — `cronMaxKeep=7` for auto files; one-PATCH upgrade path for increasing N
- **Verify Backups Are Healthy** — `06-backup-exists.sh` invocation with env vars
- **Triggering a Manual Backup** — auth + `POST /api/backups` curl pattern; cross-reference to `cron-backup.sh`
- **Restore Procedure (Scratch)** — automated (`drill-restore.sh`) + 7-step manual reference; PRAGMA note; prod URL warning
- **Re-Running the Restore Drill** — pre-launch gate #3 criteria; idempotency note
- **Restore to Production (Emergency Only)** — prod restore API pattern; drill-first recommendation
- **Deferred: Off-Host Transfer (B-04 — next milestone)** — gap stated clearly with resume checklist
- **Common Pitfalls** — Pitfall 1 (two triggers at same minute), Pitfall 2 (restore vs prod URL), Pitfall 4 (PRAGMA too soon)

**BACKLOG.md** — created (did not exist on disk despite plan context referencing B-04 as "logged in BACKLOG.md"). Contains B-04 entry with full resume checklist.

## Verification Results

| Check | Result |
|-------|--------|
| `test -f deploy/backup/RUNBOOK.md` | PASS |
| `grep -c "## Deferred.*Off-Host.*B-04"` → 1 | PASS |
| `grep -c "PRAGMA integrity_check"` → 4 | PASS |
| `grep -c "drill-restore.sh"` → 4 | PASS |
| `grep -c "cronMaxKeep"` → 3 | PASS |
| `grep -c "0 3 \* \* \*"` → 2 | PASS |
| 30-minute gap documented | PASS |
| §6.5 on-host/deferred stated | PASS |
| No credential literals (grep → 0 matches) | PASS |
| `test -f deploy/backup/cron-backup.sh` | PASS |
| `test -f deploy/backup/drill-restore.sh` | PASS |
| `grep -c "B-04" BACKLOG.md` → 2 | PASS |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical Functionality] BACKLOG.md did not exist**
- **Found during:** Task 1 pre-flight (environment notes check)
- **Issue:** Plan's `<interfaces>` section states B-04 is "logged in BACKLOG.md" and environment notes say "if a BACKLOG.md exists, confirm B-04 is present." BACKLOG.md was absent from the repo. RUNBOOK.md's deferred section references it (`Reference: BACKLOG.md B-04`), so a missing BACKLOG.md would leave a dangling reference.
- **Fix:** Created `BACKLOG.md` with a B-04 entry including full context, resume checklist, and cross-references to RUNBOOK.md and REQUIREMENTS.md OPS-03.
- **Files modified:** BACKLOG.md (new file)
- **Commit:** 44ee3e1 (same commit as RUNBOOK.md — single atomic task)

## Known Stubs

None — runbook is fully self-contained; all referenced scripts (`cron-backup.sh`, `drill-restore.sh`, `06-backup-exists.sh`) exist on disk and were verified wave-1/wave-2.

## Threat Flags

None — RUNBOOK.md contains command patterns with `<placeholder>` variables only. No credential literals. Grep gate clean (0 matches for actual password strings).

## Self-Check: PASSED

- deploy/backup/RUNBOOK.md: EXISTS (test -f confirmed)
- BACKLOG.md: EXISTS (test -f confirmed)
- Commit 44ee3e1: confirmed in git log (`git rev-parse --short HEAD`)
- All 12 verification checks: PASS (see table above)
- Credential gate: 0 literal password matches
