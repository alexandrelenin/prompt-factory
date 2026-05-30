---
phase: 07-backup-automation-restore-drill
reviewed: 2026-05-29T00:00:00Z
depth: standard
files_reviewed: 4
files_reviewed_list:
  - deploy/backup/cron-backup.sh
  - deploy/pocketbase/checks/06-backup-exists.sh
  - deploy/pocketbase/checks/run-all.sh
  - deploy/backup/drill-restore.sh
findings:
  critical: 2
  warning: 3
  info: 1
  total: 6
status: issues_found
---

# Phase 07: Code Review Report

**Reviewed:** 2026-05-29T00:00:00Z
**Depth:** standard
**Files Reviewed:** 4
**Status:** issues_found

## Summary

Four shell scripts reviewed: host cron backup trigger, backup-age smoke check, run-all.sh harness (modified), and restore drill. Credential hygiene is sound — no passwords or tokens are hardcoded or echoed to logs. The `set -euo pipefail` setup is correct on the two top-level scripts (`cron-backup.sh`, `drill-restore.sh`); the two harness scripts (`06-backup-exists.sh`, `run-all.sh`) intentionally omit `-e` following the project's existing pattern. Safety guards (localhost check, name-anchored prod container detection, abort guard) are all present and correctly wired.

Two blockers found: one silent-failure in the cron backup verification path (exit 0 on a MISSING event masks real failures from cron's mail mechanism), and one fragile python3 string interpolation that would crash the drill if any persona name contains three consecutive single-quotes. Three warnings: no cleanup trap on drill failures, an unvalidated variable interpolated into a python3 inline expression, and prod password visible in `ps aux` during the curl auth call.

## Critical Issues

### CR-01: cron-backup.sh exits 0 when backup verification reports MISSING

**File:** `deploy/backup/cron-backup.sh:81-91`
**Issue:** After a successful `POST /api/backups` (HTTP 204), the script re-fetches the backup list and checks whether `$BACKUP_NAME` appears. If it does not, it logs `MISSING` — but then falls through to `exit 0`. Cron daemons only send mail on non-zero exit; an exit 0 means the operator is never alerted. The script has already logged `PASS backup created` before reaching the verify block, so the log file shows a contradictory `PASS … MISSING` pair with no actionable signal. A MISSING result indicates the 204 was bogus, the API list is broken, or the 2-second sleep was insufficient.

**Fix:**
```bash
if printf '%s' "$BACKUP_LIST" | grep -q "\"${BACKUP_NAME}\""; then
  echo "${TIMESTAMP} VERIFIED backup visible in GET /api/backups: ${BACKUP_NAME}" | tee -a "${LOG_DIR}/backup-pb.log"
else
  echo "${TIMESTAMP} MISSING backup ${BACKUP_NAME} not found in GET /api/backups after creation" | tee -a "${LOG_DIR}/backup-pb.log"
  exit 1   # <-- add this; cron sends mail; operator is alerted
fi
```

### CR-02: drill-restore.sh injects API response body into python3 via triple-quoted string literals — breaks on user-controlled data containing `'''`

**File:** `deploy/backup/drill-restore.sh:90-99` and `327-331`
**Issue:** `PERSONAS_RESP` (from `GET /api/collections/personas/records`) is shell-interpolated into a python3 `-c` script that wraps it in triple single-quotes:
```python
data = json.loads('''${PERSONAS_RESP}''')
```
If any persona name or other field stored in the database contains three consecutive single-quote characters (`'''`), the string literal closes prematurely, causing a `SyntaxError` in python3. `TOTAL_ITEMS` then becomes `"0"` (via the `|| echo "0"` fallback), and the drill exits 1 with `FAIL: personas.totalItems = 0 — restored DB appears empty`. The real data is present but the drill reports a false failure. This is less critical for `BACKUP_LIST` (line 92) because backup keys are system-generated (`pb_daily_*.zip`) and will never contain `'''`; however the same pattern is used there and sets a fragile precedent.

**Fix:** Pipe via stdin instead of interpolating into the script body:
```bash
# Step A — replace triple-quote interpolation
BACKUP_KEY=$(printf '%s' "$BACKUP_LIST" | python3 -c "
import sys, json
data = json.load(sys.stdin)
if not data:
    sys.exit(1)
data.sort(key=lambda x: x.get('modified',''), reverse=True)
print(data[0]['key'], end='')
")

# Step I — same pattern for PERSONAS_RESP
TOTAL_ITEMS=$(printf '%s' "$PERSONAS_RESP" | python3 -c "
import sys, json
data = json.load(sys.stdin)
print(data.get('totalItems', 0), end='')
" 2>/dev/null || echo "0")
```
`json.load(sys.stdin)` is immune to any content in the JSON values.

## Warnings

### WR-01: drill-restore.sh leaves scratch container and volume running on any failure after Step C

**File:** `deploy/backup/drill-restore.sh:149-348`
**Issue:** The script uses `set -euo pipefail` without an `EXIT` trap. If any step from C onward fails (e.g., Step D superuser upsert fails, Step E auth fails, Step G restore returns non-204), the script exits 1 immediately — leaving `pb-scratch` container running, `pb-scratch-restore` volume present, and `/tmp/drill-restore-test.zip` on disk. The plan acknowledges this and relies on the idempotent pre-cleanup on re-run, but the leftover container consumes port 8091 and the leftover ZIP contains a copy of prod data.

**Fix:** Add an EXIT trap immediately after the safety guard:
```bash
cleanup() {
  docker rm -f pb-scratch 2>/dev/null || true
  docker volume rm pb-scratch-restore 2>/dev/null || true
  rm -f /tmp/drill-restore-test.zip
}
trap cleanup EXIT
```
With this trap in place, Step J's explicit cleanup becomes redundant but harmless. The pre-cleanup at the top can remain for the "start fresh" guarantee.

### WR-02: 06-backup-exists.sh interpolates `$AGE_DAYS` and `$MAX_AGE_DAYS` directly into a python3 inline expression

**File:** `deploy/pocketbase/checks/06-backup-exists.sh:117`
**Issue:**
```bash
if python3 -c "import sys; sys.exit(0 if float('${AGE_DAYS}') < ${MAX_AGE_DAYS} else 1)"; then
```
`AGE_DAYS` comes from `grep` parsing the python3 output (a decimal like `"0.12"`) and is low-risk in practice. `MAX_AGE_DAYS` comes from the `MAX_BACKUP_AGE_DAYS` environment variable, which the operator controls. A value like `MAX_BACKUP_AGE_DAYS='2) or (1'` would produce valid python3 that always exits 0 (bypassing the age check). In this single-operator context the risk is low but the pattern is fragile.

**Fix:** Pass both as sys.argv rather than interpolating into code:
```bash
if python3 -c "import sys; sys.exit(0 if float(sys.argv[1]) < float(sys.argv[2]) else 1)" \
   "${AGE_DAYS}" "${MAX_AGE_DAYS}"; then
```

### WR-03: Prod superuser password transiently visible in `ps aux` output during curl authentication

**File:** `deploy/backup/cron-backup.sh:53-56` and `deploy/backup/drill-restore.sh:74-77` and `deploy/pocketbase/checks/06-backup-exists.sh:44-46`
**Issue:** The password is shell-expanded into the `curl -d` argument body before curl forks. For a brief window, any process on druska with read access to `/proc` can see the full JSON body (including the password) in the argument list via `/proc/<pid>/cmdline`. On a single-user VPS with root-only `docker` access this risk is low, but it is worth noting given the threat model (T-07-01) explicitly marks credential hygiene as mitigated.

A clean mitigation is to write the JSON body to a temp file and pass `--data @tmpfile`, then `rm` it. The alternative with `--data @-` and a pipe is also fine:

```bash
# cron-backup.sh example
PB_PASS=$(cat "${PB_PASSWORD_FILE}")
TOKEN=$(printf '{"identity":"%s","password":"%s"}' "${PB_EMAIL}" "${PB_PASS}" \
  | curl -sf -X POST "${PB_URL}/api/collections/_superusers/auth-with-password" \
      -H 'Content-Type: application/json' \
      --data @- \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)
unset PB_PASS
```
With `--data @-`, curl reads the body from stdin; the argument list seen by `ps` shows only `--data @-`, not the password.

## Info

### IN-01: run-all.sh treats SKIP as FAIL in the overall verdict

**File:** `deploy/pocketbase/checks/run-all.sh:82-86`
**Issue:** The overall verdict loop checks `if [ "${results[$i]}" != "PASS" ]` which fires for both `FAIL` and `SKIP`. Running `run-all.sh` without `PB_SUPERUSER_EMAIL`/`PB_SUPERUSER_PASSWORD` set causes `OVERALL: FAIL` even though checks were deliberately skipped, not broken. This is pre-existing behavior inherited from before phase 07; the phase did not introduce it. However, phase 07 added check 06 to the harness, making this observable more frequently (any CI run without full env will fail with a misleading summary).

**Fix:** Treat SKIP as neutral, not as FAIL:
```bash
if [ "${results[$i]}" = "FAIL" ]; then
  overall="FAIL"
fi
```

---

_Reviewed: 2026-05-29T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
