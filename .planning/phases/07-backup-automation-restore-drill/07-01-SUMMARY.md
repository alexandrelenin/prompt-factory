---
phase: 07-backup-automation-restore-drill
plan: "01"
subsystem: backup
tags: [pocketbase, backup, cron, shell-scripts, ops]
dependency_graph:
  requires: [01-04]
  provides: [OPS-01, OPS-02]
  affects: [deploy/backup, deploy/pocketbase/checks]
tech_stack:
  added: []
  patterns:
    - PocketBase native backup cron via PATCH /api/settings
    - Host cron script (druska propostaspdf pattern)
    - Credential read from host filesystem at runtime (never in git)
key_files:
  created:
    - deploy/backup/cron-backup.sh
    - deploy/pocketbase/checks/06-backup-exists.sh
  modified:
    - deploy/pocketbase/checks/run-all.sh
decisions:
  - "OPS-01 resolved: daily on-host backup via PB native cron (0 3 * * *) + host cron script at 03:30 UTC (30-min gap per Pitfall 1)"
  - "cronMaxKeep=7: 7-day retention for @auto_pb_backup_* files; manual pb_daily_* accumulate on volume (acceptable at ~17 MB/backup)"
  - "Secrets: superuser password in ~/.secrets/pb-promptfactory-superuser on druska (chmod 600, not in git)"
  - "Host script path: ~/pb-promptfactory/bin/cron-backup.sh (repo not cloned on druska; copied via scp)"
metrics:
  duration: "7 minutes"
  completed: "2026-05-30"
  tasks_completed: 2
  files_created_modified: 3
---

# Phase 07 Plan 01: Backup Cron Configuration + Check 06 Summary

**One-liner:** PocketBase native daily backup cron (03:00 UTC, 7-day retention) configured live via PATCH /api/settings; host cron script at 03:30 UTC creates named zips with PASS/FAIL log; check 06 verifies backup freshness against threshold.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Configure PB native backup cron + host cron script | c93249c | deploy/backup/cron-backup.sh |
| 2 | Create check 06-backup-exists.sh | 0a50d26 | deploy/pocketbase/checks/06-backup-exists.sh, deploy/pocketbase/checks/run-all.sh |

## What Was Built

### Task 1: PB Native Cron + Host Cron Script

**PB native cron configured (live on pb.institutosintonia.com.br):**
- `PATCH /api/settings` → `backups.cron = "0 3 * * *"`, `backups.cronMaxKeep = 7`
- Verified via `GET /api/settings` — confirmed live
- Triggered initial provisioning backup: `pb_initial_07_provisioning.zip` (2.24 MB, on volume)

**Host cron script `deploy/backup/cron-backup.sh`:**
- Reads superuser password from `~/.secrets/pb-promptfactory-superuser` at runtime
- Authenticates → `POST /api/backups {"name":"pb_daily_YYYYMMDD_HHMMSS.zip"}` → verifies entry in `GET /api/backups`
- Logs UTC-timestamped PASS/FAIL to `~/pb-promptfactory/backups/backup-pb.log`
- Exits 1 on failure (cron mail trigger)

**Cron entry installed on druska:**
```
30 3 * * * /home/alex/pb-promptfactory/bin/cron-backup.sh >> ~/pb-promptfactory/backups/backup-pb.log 2>&1
```
(30-min gap after PB native cron at 03:00 — avoids HTTP 400 "backup in progress" collision)

**Live test run on druska:**
```
2026-05-30T02:49:02Z PASS backup created: pb_daily_20260530_024902.zip
2026-05-30T02:49:02Z VERIFIED backup visible in GET /api/backups: pb_daily_20260530_024902.zip
```

### Task 2: Check 06-backup-exists.sh

- Auth → `GET /api/backups` → find newest entry by `modified` timestamp → compare age vs `MAX_BACKUP_AGE_DAYS` (default 2)
- SKIP when `PB_SUPERUSER_EMAIL` or `PB_SUPERUSER_PASSWORD` unset (consistent with run-all.sh convention)
- Uses python3 for timestamp parsing (no jq dependency — consistent with existing checks)
- Inserted in run-all.sh after check 05 (schema), before check 02 (SSE)

**Live verification:**
```
PASS: backup found — key=pb_daily_20260530_024902.zip age=0.0h at https://pb.institutosintonia.com.br
```

## Verification Results

| Check | Result |
|-------|--------|
| GET /api/settings → backups.cron = "0 3 * * *" | PASS |
| GET /api/settings → backups.cronMaxKeep = 7 | PASS |
| GET /api/backups → 2 entries (provisioning + daily) | PASS |
| bash cron-backup.sh on druska → PASS + VERIFIED | PASS |
| bash 06-backup-exists.sh (no env) → SKIP (exit 0) | PASS |
| bash 06-backup-exists.sh (with env) → PASS | PASS |
| run-all.sh includes 06-backup-exists.sh | PASS |
| git diff --stat: only 3 expected files modified | PASS |
| Credential gate: no literal passwords in committed files | PASS |

## Deviations from Plan

### Auto-fixed Issues

None.

### Infrastructure Notes

**Repo not cloned on druska:** `prompt-factory-db` has no git remote (commits local only per STATE.md). The cron script was deployed to druska by `scp` → `~/pb-promptfactory/bin/cron-backup.sh`. The script in the repo (`deploy/backup/cron-backup.sh`) is the canonical source; updates require a manual re-scp.

**Secrets file created:** `~/.secrets/pb-promptfactory-superuser` on druska (chmod 600, created in this session). The PLAN implied it already existed; it did not. Created as part of Task 1 provisioning (Rule 3 auto-fix: blocking issue).

## Known Stubs

None — the backup pipeline is fully wired end-to-end.

## Threat Flags

None — no new network endpoints or auth paths introduced beyond what the plan's threat model covers.

## Self-Check: PASSED

- deploy/backup/cron-backup.sh: EXISTS
- deploy/pocketbase/checks/06-backup-exists.sh: EXISTS
- deploy/pocketbase/checks/run-all.sh: includes 06-backup-exists.sh (grep confirmed)
- Commits c93249c and 0a50d26: confirmed in git log
- No literal credentials in committed files (grep gate clean)
