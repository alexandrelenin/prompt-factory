# PocketBase Backup + Restore Runbook

**Scope:** prompt-factory PocketBase on druska (`pb.institutosintonia.com.br`)
**Last updated:** 2026-05-30

---

## Overview

This runbook covers daily backup automation, retention, manual backup/restore procedures,
and how to re-run the restore drill. It is self-contained — no need to read research docs.

**§6.5 decision (2026-05-29):** On-host daily backup only. Off-host transfer to the artur
server is deferred (B-04 — next milestone). Backups currently live on the same host as the DB.

**What is automated:**
- PocketBase native cron triggers a daily backup at 03:00 UTC (7-day auto-rotation)
- Host cron script at 03:30 UTC creates a named backup and logs PASS/FAIL

**What is NOT automated (deferred):**
- Off-host transfer — see §"Deferred: Off-Host Transfer (B-04)" below

---

## Backup Schedule and Location

### Schedule

| Trigger | Time (UTC) | Backup name pattern | Retention |
|---------|-----------|---------------------|-----------|
| PB native cron | `0 3 * * *` | `@auto_pb_backup_*.zip` | 7 files (auto-rotated by `cronMaxKeep=7`) |
| Host cron script | `30 3 * * *` | `pb_daily_YYYYMMDD_HHMMSS.zip` | Accumulates on volume (not auto-rotated in v1) |

The 30-minute gap prevents HTTP 400 collisions — PB serializes backup operations.

### Backup location

| Path | Description |
|------|-------------|
| Inside container | `/app/pb_data/backups/` |
| On host (direct) | `/var/lib/docker/volumes/s85n1n1l759rw79ochoq813f-pb-promptfactory-data/_data/backups/` |

Volume name: `s85n1n1l759rw79ochoq813f-pb-promptfactory-data`

### List backups

```bash
# Via Docker (druska):
docker exec <container-id> ls -lh /app/pb_data/backups/

# Via API (requires superuser token):
curl -sf https://pb.institutosintonia.com.br/api/backups \
  -H "Authorization: <superuser-token>"
```

---

## Retention

| Type | Count | Rotation |
|------|-------|----------|
| `@auto_pb_backup_*` | 7 | PB auto-prunes when count exceeds `cronMaxKeep` |
| `pb_daily_*` (host script) | Accumulates | Not auto-rotated in v1; each backup ≈ 8–17 MB |

**To increase auto-retention** (no restart needed):
```bash
PATCH https://pb.institutosintonia.com.br/api/settings
Authorization: <superuser-token>
Content-Type: application/json

{"backups": {"cronMaxKeep": 14}}
```

---

## Verify Backups Are Healthy

Run the automated check (requires env vars — not stored in git):

```bash
PB_URL=https://pb.institutosintonia.com.br \
PB_SUPERUSER_EMAIL=<email> \
PB_SUPERUSER_PASSWORD=<password-from-secrets-file> \
bash deploy/pocketbase/checks/06-backup-exists.sh
```

Expected output: `PASS: backup found — key=... age=...h`

Full suite: `bash deploy/pocketbase/checks/run-all.sh` (with all env vars set).

---

## Triggering a Manual Backup

1. Authenticate (get superuser token):
```bash
curl -sf -X POST https://pb.institutosintonia.com.br/api/collections/_superusers/auth-with-password \
  -H 'Content-Type: application/json' \
  -d '{"identity":"<email>","password":"<password>"}'
# → {"token":"<jwt>", ...}
```

2. Create backup:
```bash
curl -sf -X POST https://pb.institutosintonia.com.br/api/backups \
  -H "Authorization: <token>" \
  -H 'Content-Type: application/json' \
  -d '{"name":"manual_YYYYMMDD.zip"}'
# → HTTP 204 on success; 400 if a backup is already in progress
```

See `deploy/backup/cron-backup.sh` for a working implementation of the auth + trigger pattern.

---

## Restore Procedure (Scratch Container — for Drill or Emergency)

> **NEVER run `/api/backups/{key}/restore` against `pb.institutosintonia.com.br`.**
> That restarts the live process and replaces ALL prod data. Use the scratch procedure below.

### Automated (recommended):

```bash
bash deploy/backup/drill-restore.sh
```

Script handles everything: copies backup from prod container, spins scratch on `localhost:8091`,
uploads ZIP, restores, runs PRAGMA, verifies Alex's data, then tears down. Ends with
`=== DRILL COMPLETE: PASS ===`.

### Manual steps (condensed reference):

1. Copy latest backup ZIP from prod container to `/tmp/`:
   ```bash
   docker cp <prod-container>:/app/pb_data/backups/<key>.zip /tmp/restore-test.zip
   ```

2. Create scratch volume + container on port 8091:
   ```bash
   docker volume create pb-scratch-restore
   docker run -d --name pb-scratch -v pb-scratch-restore:/app/pb_data \
     -p 8091:8080 ghcr.io/coollabsio/pocketbase:0.38.2
   ```

3. Bootstrap scratch superuser:
   ```bash
   docker exec pb-scratch /app/pocketbase superuser upsert <email> <temp-password>
   ```

4. Authenticate to scratch, upload ZIP, trigger restore:
   ```bash
   # Upload (PB stores file under the local filename, not the original key)
   curl -sf -X POST http://localhost:8091/api/backups/upload \
     -H "Authorization: <scratch-token>" -F "file=@/tmp/restore-test.zip"

   # Restore (fire-and-forget goroutine — wait 8s before PRAGMA)
   curl -sf -X POST http://localhost:8091/api/backups/restore-test.zip/restore \
     -H "Authorization: <scratch-token>"
   sleep 8
   ```

5. PRAGMA integrity_check (must return `ok`):
   ```bash
   docker exec pb-scratch sqlite3 /app/pb_data/data.db "PRAGMA integrity_check;"
   ```

6. Re-bootstrap scratch superuser (prod DB replaced the temp one after restore), then verify data:
   ```bash
   docker exec pb-scratch /app/pocketbase superuser upsert <email> <temp-password>
   curl -sf http://localhost:8091/api/collections/personas/records \
     -H "Authorization: <new-scratch-token>"
   # → totalItems > 0
   ```

7. Cleanup:
   ```bash
   docker rm -f pb-scratch && docker volume rm pb-scratch-restore
   ```

---

## Re-Running the Restore Drill

**When:** Before each production milestone release (pre-launch gate #3).

**How:**
```bash
bash deploy/backup/drill-restore.sh
```

Script is idempotent — cleans up before and after. Requires `docker` access on druska and
the prod superuser password at `~/.secrets/pb-promptfactory-superuser`.

Full output must end with `=== DRILL COMPLETE: PASS ===`.

**Pre-launch gate criteria (all must be true):**
- `PRAGMA integrity_check` → `ok`
- App boots against restored DB (scratch health: `GET /api/health` → 200)
- Lists return Alex's data (`personas.totalItems > 0`)

---

## Restore to Production (Emergency Only)

Use only when the live `data.db` is corrupt or unrecoverable.

1. **First:** run the drill on the same backup ZIP to confirm it is valid.

2. Get a superuser token (see §"Triggering a Manual Backup" step 1).

3. Trigger prod restore:
   ```bash
   curl -sf -X POST https://pb.institutosintonia.com.br/api/backups/<key>/restore \
     -H "Authorization: <superuser-token>"
   # → 204; PB process restarts; live data is replaced
   ```

4. Monitor: `GET /api/health` will return 200 once PB is back up (typically within 10s).

> This is irreversible. Confirm the backup key is correct before sending the request.

---

## Deferred: Off-Host Transfer (B-04 — next milestone)

Off-host backup transfer was not implemented in this milestone (v0.38). Backups currently
exist on-host only, on the same volume as the database. A host disk failure on druska would
lose both the live DB and the backups.

**Resume checklist:**
- [ ] Determine artur host/IP and SSH user
- [ ] Confirm transfer direction (push from druska vs pull from artur)
- [ ] Set up passwordless SSH druska → artur (or artur → druska)
- [ ] Agree on target path on artur
- [ ] Extend `deploy/backup/cron-backup.sh` to rsync after verifying backup

Reference: `BACKLOG.md` B-04.

---

## Common Pitfalls

**Pitfall 1 — Two triggers at the same minute → HTTP 400**
PB native cron fires at 03:00 UTC; host script fires at 03:30 UTC. If both are scheduled
at the same minute, the second call returns `400 backup already in progress`. The 30-minute
gap is intentional and must be preserved when adjusting the schedule.

**Pitfall 2 — Restore fires against prod instead of scratch**
`drill-restore.sh` hardcodes `localhost:8091` and has a guard that aborts if `SCRATCH_URL`
does not contain `localhost`. Never copy the restore `curl` command and point it at the prod
URL manually.

**Pitfall 4 — PRAGMA runs too soon after restore → checks empty DB**
`POST /api/backups/{key}/restore` returns 204 immediately but completes asynchronously.
The `drill-restore.sh` script waits 8 seconds and polls `/api/health` before running PRAGMA.
If running manually, wait at least 8s after the 204 before executing `PRAGMA integrity_check`.
