---
phase: 07-backup-automation-restore-drill
verified: 2026-05-29T14:30:00Z
status: passed
score: 10/10 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 9/10
  gaps_closed:
    - "cron-backup.sh exits 1 (cron mail alert) when backup verification reports MISSING after a successful POST"
  gaps_remaining: []
  regressions: []
deferred:
  - truth: "Off-host transfer — backup zip copied to a second location outside the PB volume"
    addressed_in: "B-04 (next milestone)"
    evidence: "07-CONTEXT.md §6.5 explicit decision; RUNBOOK.md 'Deferred: Off-Host Transfer (B-04)'; BACKLOG.md B-04 entry"
---

# Phase 07: Backup Automation + Restore Drill — Verification Report

**Phase Goal:** Backup Automation + Restore Drill — Cron calling POST /api/backups; off-host transfer (deferred to B-04 per §6.5 — documented, not a gap); restore drill executed; runbook written.
**Verified:** 2026-05-29T14:30:00Z
**Status:** passed
**Re-verification:** Yes — after gap closure (commit 764ab33)

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | PB native cron is configured: backups.cron="0 3 * * *", cronMaxKeep=7 | VERIFIED | 07-01-SUMMARY.md records live PATCH + GET /api/settings confirmation; cron-backup.sh comment documents the 30-min gap rationale |
| 2 | A named backup zip exists in /app/pb_data/backups/ after provisioning trigger | VERIFIED | 07-01-SUMMARY.md: pb_initial_07_provisioning.zip + pb_daily_20260530_024902.zip confirmed via GET /api/backups |
| 3 | Host cron script exists at deploy/backup/cron-backup.sh, reads password from host file, never from git | VERIFIED | File present; PB_EMAIL in script (not secret); password only via `$(cat "${PB_PASSWORD_FILE}")` — no literal password committed |
| 4 | 06-backup-exists.sh confirms a backup file younger than a threshold exists | VERIFIED | File exists, 124 lines, full python3 datetime parsing, wired into run-all.sh line 76 |
| 5 | cron-backup.sh exits 1 (cron alert) when backup verification fails (MISSING) | VERIFIED | Lines 81-86: MISSING branch at line 84 now calls `exit 1` at line 85; unconditional `exit 0` at line 92 is only reachable via the VERIFIED branch. Fix confirmed in 764ab33. |
| 6 | Scratch PB container restores from prod backup; PRAGMA integrity_check = ok | VERIFIED | 07-02-SUMMARY.md drill output verbatim: "PRAGMA integrity_check: ok"; drill run twice; confirmed live on druska |
| 7 | personas.totalItems > 0 against the scratch-restored DB | VERIFIED | Drill output: "personas.totalItems: 10 — PASS" |
| 8 | Scratch container and volume cleaned up after the drill | VERIFIED | Drill output: container + volume removed; prod health 200 confirmed |
| 9 | drill-restore.sh is committed and re-runnable with safety guards | VERIFIED | File present, 373 lines; localhost guard at line 46; name-anchored prod detection at line 119; idempotent pre-cleanup at lines 60-61; executed twice |
| 10 | RUNBOOK.md exists and documents: §6.5 decision, backup locations, restore procedure, deferred off-host gap (B-04), drill re-run gate | VERIFIED | File present (256 lines); grep confirms: PRAGMA(4), drill-restore.sh(4), cronMaxKeep(3), B-04(4), "0 3 * * *"(2); B-04 deferred section with resume checklist |

**Score: 10/10 truths verified**

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Off-host transfer (OPS-03 / B-04) | Next milestone (B-04) | Explicitly deferred per 07-CONTEXT.md §6.5 decision; documented in RUNBOOK.md and BACKLOG.md; not a gap for this phase |

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `deploy/backup/cron-backup.sh` | Host cron script: auth → POST /api/backups → verify → log | VERIFIED | 92 lines; MISSING branch exits 1 (line 85); VERIFIED branch exits 0 (line 92) — both paths correct after 764ab33 |
| `deploy/pocketbase/checks/06-backup-exists.sh` | Smoke check: GET /api/backups, age < threshold | VERIFIED | 124 lines; python3 receives JSON via stdin (no interpolation); threshold passed as sys.argv — CR-02 fixed |
| `deploy/backup/drill-restore.sh` | Full restore drill lifecycle | VERIFIED | 373 lines; BACKUP_KEY (line 92-101) and TOTAL_ITEMS (lines 331-335) both use `json.load(sys.stdin)` — CR-02 fixed; drill passed live |
| `deploy/backup/RUNBOOK.md` | Ops reference | VERIFIED | 256 lines; all required sections confirmed |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| cron-backup.sh | /api/backups (POST) | curl with Authorization header from $PB_PASSWORD_FILE | WIRED | Lines 64-67 |
| cron-backup.sh | /api/backups (GET verify) | curl GET after POST 204; exit 1 on MISSING | WIRED | Lines 77-86 — CR-01 fixed |
| 06-backup-exists.sh | /api/backups (GET) | curl with token from superuser auth | WIRED | Lines 55-56 |
| 06-backup-exists.sh | python3 age check | JSON piped via stdin; threshold via sys.argv | WIRED | Lines 65-100, 117 — CR-02 fixed |
| drill-restore.sh | localhost:8091/api/backups/upload | curl multipart POST | WIRED | Lines 228-231 |
| drill-restore.sh | docker exec pb-scratch sqlite3 | PRAGMA integrity_check | WIRED | Line 284 |
| drill-restore.sh | python3 data check | JSON piped via stdin (no interpolation) | WIRED | Lines 331-335 — CR-02 fixed |
| RUNBOOK.md | drill-restore.sh | section reference | WIRED | Lines 125, 187 |
| RUNBOOK.md | cron-backup.sh | section reference | WIRED | Line 112 |
| run-all.sh | 06-backup-exists.sh | run_check invocation | WIRED | Line 76 |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| OPS-01 | 07-01, 07-03 | §6.5 decision documented (destination + frequency) | SATISFIED | 07-CONTEXT.md §6.5 explicit; RUNBOOK.md Overview states decision; BACKLOG.md B-04 tracks deferred OPS-03 |
| OPS-02 | 07-01 | Automated backup via POST /api/backups, retention defined | SATISFIED | PB native cron (cronMaxKeep=7) + host cron script both wired and alerting-correct after CR-01 fix |
| OPS-04 | 07-02 | Restore drill executed — PRAGMA ok, app boots, lists data | SATISFIED | drill-restore.sh executed twice; PRAGMA=ok; personas.totalItems=10; prod unaffected |
| OPS-05 | 07-03 | Runbook written: restore how-to, backup location, frequency, drill steps | SATISFIED | RUNBOOK.md with all required sections confirmed |

---

## Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| deploy/backup/drill-restore.sh | 39 | SCRATCH_PASSWORD literal in script | INFO | Ephemeral container only — credential is destroyed on cleanup; documented in script header as intentional non-secret. No action required. |
| deploy/backup/cron-backup.sh | 55 | Password briefly in `ps` during curl -d interpolation | WARNING (WR-03, deferred) | Single-operator host; low practical risk. Noted for future polish — use a temp file or --data-raw @ pattern. Not a blocker. |
| deploy/backup/drill-restore.sh | (none) | No EXIT trap for cleanup on unexpected abort | WARNING (WR-01, deferred) | Script uses set -euo pipefail; pre-cleanup at top makes re-runs safe. Trap would harden further but is non-blocking polish. |

No TBD / FIXME / XXX markers found in phase-modified files.

---

## Behavioral Spot-Checks

Cannot execute live API checks in this verification session (requires druska SSH + prod credentials). Evidence from executor's live runs on druska (stated in context, confirmed by code structure) covers all key behaviors.

| Behavior | Evidence | Status |
|----------|----------|--------|
| cron-backup.sh PASS exit 0 on success | Live run on druska confirmed by executor (764ab33 context) | PASS (live) |
| cron-backup.sh MISSING branch exits 1 | Code read: line 85 is `exit 1` inside else-branch; unconditional exit 0 at line 92 is unreachable from MISSING | PASS (code verified) |
| 06-backup-exists.sh PASS exit 0 | 07-01-SUMMARY: "PASS: backup found — key=pb_daily_20260530_024902.zip age=0.0h" + live re-run confirmed by executor | PASS (live) |
| drill ends with DRILL COMPLETE: PASS | 07-02-SUMMARY verbatim; live re-run on druska confirmed by executor | PASS (live) |
| PRAGMA integrity_check = ok | Drill output line; live re-run confirmed | PASS (live) |
| personas.totalItems: 10 | Drill output line; live re-run confirmed | PASS (live) |
| Prod health after drill: 200 | Drill output: "Prod health: OK (... → 200)" | PASS (live) |

---

## Human Verification Required

None — all key behaviors were verified either programmatically or via captured terminal output from live runs. No visual/UX/realtime behavior to check for an ops-only phase.

---

## Gaps Summary

No gaps. The single blocker from initial verification (CR-01: cron-backup.sh silent exit 0 on MISSING) was resolved in commit 764ab33. Code read at line 85 of `deploy/backup/cron-backup.sh` confirms `exit 1` is now inside the MISSING else-branch. The remaining warnings (WR-01, WR-03) were intentionally deferred as non-blocking polish and do not affect the phase goal.

---

_Verified: 2026-05-29T14:30:00Z_
_Verifier: Claude (gsd-verifier) — re-verification after 764ab33_
