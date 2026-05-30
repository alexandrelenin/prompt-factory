---
phase: 07-backup-automation-restore-drill
plan: "02"
subsystem: backup
tags: [pocketbase, backup, restore-drill, shell-scripts, ops, sqlite3]
dependency_graph:
  requires: [07-01]
  provides: [OPS-04]
  affects: [deploy/backup]
tech_stack:
  added: []
  patterns:
    - PocketBase backup restore via POST /api/backups/upload + /restore
    - Scratch container lifecycle (ephemeral, name-anchored detection)
    - PRAGMA integrity_check via docker exec sqlite3
    - Idempotent drill script with safety guards
key_files:
  created:
    - deploy/backup/drill-restore.sh
  modified: []
decisions:
  - "Backup restore key is the local filename (drill-restore-test.zip), not the prod key — PB uses the uploaded filename, not the original"
  - "sqlite3 must be explicitly installed in the scratch container via apk — not present in base layer despite research claiming it was"
  - "After restore, the temp superuser is wiped (prod DB replaces it) — must re-bootstrap before data check"
metrics:
  duration: "6 minutes"
  completed: "2026-05-30"
  tasks_completed: 1
  files_created_modified: 1
---

# Phase 07 Plan 02: Restore Drill Summary

**One-liner:** Restore drill script committed and executed twice on druska — backup ZIP from prod uploaded to scratch PocketBase container, PRAGMA integrity_check = ok, personas.totalItems = 10, full cleanup confirmed, prod unaffected.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create drill-restore.sh and execute the restore drill | f32921f | deploy/backup/drill-restore.sh |

## What Was Built

### Task 1: drill-restore.sh — Automated Restore Drill

**Script features:**
- Shebang: `#!/usr/bin/env bash`, `set -euo pipefail`
- Safety guard at top: `[[ "${SCRATCH_URL}" != *"localhost"* ]]` → exits 1 with "ABORT" message
- Idempotent pre-cleanup: `docker rm -f pb-scratch + docker volume rm pb-scratch-restore` (ignore errors)
- Name-anchored prod container detection with Coolify UUID fallback (`s85n1n1l759rw79ochoq813f`)
- Guard: `[[ -n "$PROD_CONTAINER" && "$PROD_CONTAINER" != "pb-scratch" ]]` with abort
- apk installs sqlite3 if not present in scratch image layer
- Re-bootstraps scratch superuser after restore (prod DB replaces temp superuser — pitfall discovered during execution)
- PRAGMA integrity_check via `docker exec pb-scratch sqlite3 /app/pb_data/data.db`
- Data check: GET /api/collections/personas/records → asserts totalItems > 0
- Full cleanup: `docker rm -f pb-scratch`, `docker volume rm pb-scratch-restore`, `rm -f /tmp/drill-restore-test.zip`
- Prod health check at end: `GET /api/health → 200`

**Drill executed twice on druska — both runs PASS:**

```
=== PocketBase Restore Drill ===
Prod:    https://pb.institutosintonia.com.br
Scratch: http://localhost:8091

--- Pre-cleanup (removing any leftover pb-scratch) ---

--- Step A: Authenticate to prod and get latest backup key ---
Prod auth: OK (token acquired, not printed)
Using backup: pb_daily_20260530_024902.zip

--- Step B: Copy backup ZIP from prod container ---
Prod container: s85n1n1l759rw79ochoq813f-200759143250
Backup copied: /tmp/drill-restore-test.zip (2.2M)

--- Step C: Spin scratch container (pb-scratch on port 8091) ---
pb-scratch-restore
536edd3cfdef61d9ad3ab2f731387456a0655552b0c624482d437bc90347f978
Waiting for scratch container to become healthy...
Scratch container healthy at http://localhost:8091
Installing sqlite3 in scratch container...
sqlite3 installed: 3.51.2 2026-01-09 17:27:48 b270f8339eb13b504d0b2ba154ebca966b7dde08e40c3ed7d559749818cb2075 (64-bit)

--- Step D: Bootstrap scratch superuser ---
Successfully saved superuser "restore-test@example.com"!
Scratch superuser created: restore-test@example.com

--- Step E: Authenticate to scratch ---
Scratch auth: OK

--- Step F: Upload backup ZIP to scratch ---
Upload: OK (204) — stored as drill-restore-test.zip

--- Step G: Restore backup on scratch ---
Restore triggered (goroutine — waiting 8s for completion)
Waiting for scratch to become healthy after restore...
Restore: OK — scratch healthy after restore

--- Step H: PRAGMA integrity_check ---
PRAGMA integrity_check: ok

--- Step I: Data check (re-auth + verify Alex's personas) ---
Re-bootstrapping scratch superuser (prod DB replaced our temp superuser)...
Successfully saved superuser "restore-test@example.com"!
Re-auth: OK
personas.totalItems: 10 — PASS

--- Step J: Cleanup ---
pb-scratch
pb-scratch-restore
pb-scratch container removed
pb-scratch-restore volume removed
/tmp/drill-restore-test.zip removed

--- Final: Prod health check ---
Prod health: OK (https://pb.institutosintonia.com.br/api/health → 200)

=== DRILL COMPLETE: PASS ===
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] grep pipe with `set -euo pipefail` aborts on empty container name filter**
- **Found during:** Task 1, Step B — first drill run
- **Issue:** `docker ps --filter "name=pocketbase" --format '{{.Names}}' | grep -v pb-scratch | head -1` — when filter returns no output, `grep -v pb-scratch` exits 1 on empty input, and `set -e` aborts the script
- **Fix:** Added `|| true` after the grep and head pipeline to prevent exit-on-empty from aborting the script
- **Files modified:** deploy/backup/drill-restore.sh
- **Commit:** f32921f

**2. [Rule 1 - Bug] Upload stores file under local filename, not prod backup key**
- **Found during:** Task 1, Step G — first drill run
- **Issue:** `POST /api/backups/upload` stores the file as `drill-restore-test.zip` (the local `/tmp/` filename), not as `pb_daily_20260530_024902.zip` (the prod key). Using the prod key in `/restore` returned HTTP 400.
- **Fix:** Set `SCRATCH_BACKUP_KEY="drill-restore-test.zip"` explicitly; use this for the restore call. Added comment explaining PB uses the uploaded filename.
- **Files modified:** deploy/backup/drill-restore.sh
- **Commit:** f32921f

**3. [Rule 3 - Blocking] sqlite3 not present in scratch container base layer**
- **Found during:** Task 1, Step H — second drill run
- **Issue:** Research (07-RESEARCH.md) stated sqlite3 3.51.2 was installed in the coollabsio/pocketbase:0.38.2 Alpine image. In practice, the scratch container had no sqlite3 (exit 127). The prod container has it because it was installed interactively during research. The base image layer does not include it.
- **Fix:** Added `apk add --no-cache sqlite` step after container health check, conditional on `sqlite3 --version` failing. Idempotent — if already present, skips install.
- **Files modified:** deploy/backup/drill-restore.sh
- **Commit:** f32921f

**4. [Rule 1 - Bug] Scratch superuser wiped by restore — re-auth fails**
- **Found during:** Task 1, Step I — third drill run
- **Issue:** After restore, the scratch container's DB is replaced with the prod DB. The temp superuser `restore-test@example.com` that was bootstrapped in Step D no longer exists. Re-authentication for the data check returned 401 on all 5 attempts.
- **Fix:** Added `docker exec pb-scratch /app/pocketbase superuser upsert` before the re-auth loop in Step I. This re-creates the scratch superuser in the now-restored (prod) DB.
- **Files modified:** deploy/backup/drill-restore.sh
- **Commit:** f32921f

## Known Stubs

None — the drill is fully functional end-to-end.

## Threat Flags

None — no new network endpoints introduced. Scratch container runs on localhost:8091 only, destroyed at end of drill. Prod DB not modified.

## Self-Check: PASSED

- deploy/backup/drill-restore.sh: EXISTS (confirmed `test -f`)
- Script executable: CONFIRMED (`test -x`)
- Safety guard present: 4 occurrences of "localhost" (confirmed `grep -c`)
- Name-anchored detection: 1 occurrence of `filter.*name=` (confirmed `grep -c`)
- pb-scratch guard: 26 occurrences (confirmed `grep -c`)
- No hard-coded prod password: only `PB_PASSWORD_FILE` reference (confirmed `grep -v`)
- Commit f32921f: confirmed in git log
- Drill PRAGMA integrity_check: ok (in captured output above)
- Drill personas.totalItems: 10 > 0 (in captured output above)
- Drill ends with "=== DRILL COMPLETE: PASS ===" (confirmed in captured output)
- Idempotency: drill run twice on druska, both PASS
- Prod unaffected: GET /api/health → 200 confirmed
- pb-scratch cleanup: `docker ps | grep pb-scratch` returns empty (confirmed)
