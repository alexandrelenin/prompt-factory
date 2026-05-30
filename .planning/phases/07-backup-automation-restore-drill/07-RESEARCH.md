# Phase 7: Backup Automation + Restore Drill — Research

**Researched:** 2026-05-29
**Domain:** PocketBase backup API, SQLite online backup, host cron, restore drill mechanics
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **Destination (this milestone):** on-host only — PB writes backup zips to the `pb_data` volume
  (`/app/pb_data/backups/`) via `POST /api/backups`. NEVER raw `cp`/`sqlite3 .backup` of a live `data.db`.
- **Off-host copy:** DEFERRED to next milestone as tech debt. Intended target when resumed: rsync to the **artur**
  server (connection details + direction TBD at that time).
- **Frequency:** daily automated backup.
- **Method:** PocketBase native `POST /api/backups` (SQLite online backup API).
- **Restore drill:** scratch PocketBase container + `PRAGMA integrity_check` + app boots + lists return Alex's data.
- **Runbook:** `deploy/backup/RUNBOOK.md` documenting where backups live, how to restore, schedule, retention,
  how to re-run the drill, AND the deferred off-host gap.

### Claude's Discretion

- Exact retention count, runbook file location/format, scratch-container restore mechanics
  (docker cp vs fresh container + admin-UI restore), and whether to use PB's built-in
  backups cron vs an external scheduler — pending research. **Research recommends below.**

### Deferred Ideas (OUT OF SCOPE)

- OPS-03 — off-host transfer (rsync to artur server). Deferred to next milestone.
- S3 backup destination.
- Backup encryption.
- Alerting on backup failure (note as future hardening if cheap, else out).
- Any multi-destination redundancy.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OPS-01 | SPEC §6.5 (destino + frequência) resolvida e documentada | Already locked in CONTEXT.md; plan task is documentation only |
| OPS-02 | Backup automatizado via `POST /api/backups` com retenção definida | PB native cron + cronMaxKeep covers this fully; PATCH /api/settings once |
| OPS-04 | Restore drill executado: backup restaurado em container scratch, `PRAGMA integrity_check` ok, app boota e lista dados | Restore approach documented; sqlite3 confirmed in image |
| OPS-05 | Runbook escrito: restaurar, onde estão backups, frequência, como rodar drill | File at `deploy/backup/RUNBOOK.md` |
</phase_requirements>

---

## Summary

Phase 7 delivers on-host automated PocketBase backups, defined retention, a proven restore drill, and a runbook.
The scope is fully achievable with two mechanisms: (1) PocketBase's own native backup cron, configured once via
`PATCH /api/settings`, and (2) a host-level cron script on druska that acts as a secondary trigger for naming
control and verifiability. Research confirms the simpler path: use PB's native scheduler (`backups.cron` +
`backups.cronMaxKeep`) for automation; use a host cron script only if named/timestamped backups or alerting are
needed — and they are worth having for a working system.

The restore drill path is clean: copy the latest backup ZIP from the volume, spin a fresh Docker container with a
new empty volume, upload the ZIP via `POST /api/backups/upload`, then call `POST /api/backups/{key}/restore`.
`sqlite3` v3.51.2 is already installed in the coollabsio/pocketbase:0.38.2 Alpine image — `PRAGMA integrity_check`
runs inside the container with no additional packages. The existing `checks/03-write-restart-read.sh` is designed
for reuse in Phase 7 (D-13 decision from Phase 1).

Current pb_data size is 16.9 MB — far from the 2 GB threshold mentioned in PocketBase production docs. Daily
backups with 7-day retention will consume at most ~120 MB on-volume, negligible against 827 GB free.

**Primary recommendation:** Configure PB native backup cron (`0 3 * * *` / `cronMaxKeep: 7`) via `PATCH /api/settings`.
Back that up with a host cron script (consistent with the druska propostaspdf pattern) that verifies the backup
landed and logs success/failure.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Backup scheduling | PocketBase server (native cron) | Druska host cron (secondary trigger) | PB's built-in scheduler owns the actual SQLite-safe backup; host cron owns verification and logging |
| Backup storage | Volume (`/app/pb_data/backups/`) | — | Backups land on the same named volume as `data.db`; entire volume is the recovery surface |
| Token management | Druska host filesystem | — | Superuser password stored in a file not committed to git; read by the cron script at runtime |
| Restore drill execution | Druska host shell | Scratch Docker container | Docker exec from host shell; scratch container is ephemeral |
| Integrity verification | Scratch container (`sqlite3` PRAGMA) | — | `sqlite3` is already in the coollabsio Alpine image; no additional tooling needed |
| Runbook | Git repo (`deploy/backup/RUNBOOK.md`) | — | Committed to repo; plain markdown; authoritative procedure reference |

---

## Standard Stack

### Core (no new packages — this phase is shell scripts + configuration only)

| Tool | Version | Purpose | Why Standard |
|------|---------|---------|--------------|
| PocketBase native backup cron | built-in (v0.38.x) | Scheduled daily backup + auto-rotation | Zero extra tooling; uses online backup API internally; configured once |
| `curl` | host `curl` on druska | Trigger `POST /api/backups`, PATCH settings, health checks | Already available on druska host |
| `sqlite3` | 3.51.2 (in container) | `PRAGMA integrity_check` on restored DB | Already installed in the coollabsio/pocketbase:0.38.2 Alpine image |
| `docker` | host Docker on druska | Launch scratch container, `docker cp`, inspect | Already available |
| Host `crontab` | druska system cron | Secondary schedule / verification hook | Established pattern on druska (see propostaspdf backup script) |

[VERIFIED: live container inspection — `sqlite3 --version` in container 9bf5cd8c948c returns `3.51.2 2026-01-09`]
[VERIFIED: live container inspection — `apk list --installed | grep sqlite` shows `sqlite-3.51.2-r0 x86_64 {sqlite}`]
[VERIFIED: live druska — `du -sh /app/pb_data/` = 16.9 MB; volume mounted at `/app/pb_data`]

### No New Package Installs

This phase installs zero new npm/pip/Go packages. It is shell scripts, a cron entry, and a `PATCH /api/settings`
call. No Package Legitimacy Audit section needed.

---

## Architecture Patterns

### System Architecture Diagram

```
[host cron on druska @ 03:00 UTC]
         |
         v
[cron-backup.sh on druska host]
         |
         +-- curl POST /api/backups (with superuser token)
         |        |
         |        v
         |   [PocketBase server (container 9bf5cd8c948c)]
         |        |  runs SQLite online backup API:
         |        |  1. WAL checkpoint (TRUNCATE) on data.db + auxiliary.db
         |        |  2. ZIP: entire pb_data/ excl. backups/, autocert, .pb_temp_to_delete
         |        |  3. writes ZIP to /app/pb_data/backups/@auto_pb_backup_*.zip
         |        v
         |   [/app/pb_data/backups/ on named volume]
         |        |  ← named volume s85n1n1l759rw79ochoq813f-pb-promptfactory-data
         |
         +-- verify: GET /api/backups, check newest backup age < 5min
         |
         +-- log PASS/FAIL to /home/alex/pb-promptfactory/backups/backup.log

PB native cron (via PATCH /api/settings backups.cron):
  [PocketBase internal cron @ "0 3 * * *" UTC]
         |
         v
  same ZIP pipeline above
  auto-rotation: keeps last cronMaxKeep=7 files prefixed "@auto_pb_backup_"
```

### Recommended Project Structure

```
deploy/
├── pocketbase/
│   ├── checks/            # existing Phase 1 checks (reused in restore drill)
│   └── README.md          # existing; will gain "Backup" + "Restore Drill" sections
└── backup/
    ├── RUNBOOK.md          # OPS-05 deliverable
    └── cron-backup.sh      # host cron script (secondary trigger + verification)
```

### Pattern 1: Configure PB Native Backup Cron via Settings API

**What:** One-time `PATCH /api/settings` sets `backups.cron` and `backups.cronMaxKeep`. PB's internal
cron engine then fires automatically at the configured schedule without any external trigger.

**When to use:** Always for the primary schedule. Native cron uses the same internal code path as manual
backup, is timezone-aware (UTC), and auto-rotates.

**Example:**
```bash
# Source: https://pocketbase.io/docs/api-settings/
# Run once from druska (or include in plan as a one-shot provisioning step)
TOKEN=$(curl -s -X POST https://pb.institutosintonia.com.br/api/collections/_superusers/auth-with-password \
  -H 'Content-Type: application/json' \
  -d '{"identity":"alexandre.lenin@gmail.com","password":"<PB_SUPERUSER_PASSWORD>"}' \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

curl -s -X PATCH https://pb.institutosintonia.com.br/api/settings \
  -H "Authorization: $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"backups":{"cron":"0 3 * * *","cronMaxKeep":7}}'
```

**Verification:** `GET /api/settings` returns `backups.cron = "0 3 * * *"` and `backups.cronMaxKeep = 7`.
Auto-generated backups are prefixed `@auto_pb_backup_` and land in `/app/pb_data/backups/`.

### Pattern 2: Host Cron Script (Secondary Trigger + Log)

**What:** A shell script on druska that authenticates to PB, calls `POST /api/backups` with a custom name,
verifies the backup appeared, and logs PASS/FAIL. Follows the existing propostaspdf pattern (`backup-druska.sh`).

**When to use:** For auditability and named backups. The host cron runs at a different minute from PB's native
cron (e.g., PB native at 03:00, host script at 03:30) to avoid collision (PB returns 400 if a backup is in
progress).

**Key design decisions for the script:**
- Store PB superuser password in a file on druska at `~/.secrets/pb-promptfactory-superuser` (not in git)
- Script reads password at runtime from that file (same approach can read `PB_SUPERUSER_PASSWORD` env var)
- Custom backup name: `pb_daily_YYYYMMDD_HHMMSS.zip` (human-readable, distinct from `@auto_pb_backup_*`)
- Verify: after POST (204), call `GET /api/backups` and confirm the new file is listed
- Log with timestamp; rotate log with `logrotate` or keep last 1000 lines

**Example:**
```bash
# Source: https://pocketbase.io/docs/api-backups/ + established propostaspdf pattern
#!/usr/bin/env bash
set -euo pipefail
PB_URL="https://pb.institutosintonia.com.br"
PB_EMAIL="alexandre.lenin@gmail.com"
PB_PASSWORD_FILE="${HOME}/.secrets/pb-promptfactory-superuser"
BACKUP_NAME="pb_daily_$(date -u +%Y%m%d_%H%M%S).zip"

TOKEN=$(curl -sf -X POST "${PB_URL}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${PB_EMAIL}\",\"password\":\"$(cat ${PB_PASSWORD_FILE})\"}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${PB_URL}/api/backups" \
  -H "Authorization: ${TOKEN}" \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"${BACKUP_NAME}\"}")

if [ "$HTTP" = "204" ]; then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) PASS backup created: ${BACKUP_NAME}"
else
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) FAIL POST /api/backups returned HTTP ${HTTP}"
  exit 1
fi
```

**Crontab entry:**
```
30 3 * * * /home/alex/pb-promptfactory/bin/backup-pb.sh >> /home/alex/pb-promptfactory/backups/backup-pb.log 2>&1
```

### Pattern 3: Restore Drill into a Scratch Container

**What:** Spin a fresh coollabsio/pocketbase:0.38.2 container with a new empty volume, upload the backup
ZIP, call `/api/backups/{key}/restore`, verify with `PRAGMA integrity_check`, reuse `checks/03-write-restart-read.sh`.

**When to use:** Once per release cycle (pre-launch gate). Script is re-runnable.

**Step-by-step:**

```bash
# Source: https://pocketbase.io/docs/api-backups/ + live environment verification
# 1. Pick the backup to test
BACKUP_ZIP="/var/lib/docker/volumes/s85n1n1l759rw79ochoq813f-pb-promptfactory-data/_data/backups/pb_daily_YYYYMMDD_*.zip"
# or: docker cp 9bf5cd8c948c:/app/pb_data/backups/<name>.zip /tmp/restore-test.zip

# 2. Create a scratch volume + container (different port to avoid collision)
docker volume create pb-scratch-restore
docker run -d --name pb-scratch \
  -v pb-scratch-restore:/app/pb_data \
  -p 8091:8080 \
  ghcr.io/coollabsio/pocketbase:0.38.2

# 3. Bootstrap a scratch superuser (required before any API calls)
docker exec pb-scratch /app/pocketbase superuser upsert restore-test@example.com TempRestore2026!

# 4. Upload the backup ZIP
SCRATCH_TOKEN=$(curl -sf -X POST http://localhost:8091/api/collections/_superusers/auth-with-password \
  -H 'Content-Type: application/json' \
  -d '{"identity":"restore-test@example.com","password":"TempRestore2026!"}' \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)

curl -sf -X POST http://localhost:8091/api/backups/upload \
  -H "Authorization: ${SCRATCH_TOKEN}" \
  -F "file=@/tmp/restore-test.zip"

# 5. Restore
BACKUP_KEY=$(basename /tmp/restore-test.zip)
curl -sf -X POST "http://localhost:8091/api/backups/${BACKUP_KEY}/restore" \
  -H "Authorization: ${SCRATCH_TOKEN}"
# Returns 204; PB restarts internally — wait ~5s

# 6. PRAGMA integrity_check (sqlite3 is in the image)
sleep 5
docker exec pb-scratch sqlite3 /app/pb_data/data.db "PRAGMA integrity_check;"
# Expected output: ok

# 7. Re-use checks/03-write-restart-read.sh against the scratch container
PB_URL=http://localhost:8091 \
  PB_SUPERUSER_EMAIL=restore-test@example.com \
  PB_SUPERUSER_PASSWORD=TempRestore2026! \
  PB_CONTAINER_ID=pb-scratch \
  bash deploy/pocketbase/checks/03-write-restart-read.sh

# 8. Manual check: GET /api/collections/personas/records returns Alex's data
curl -sf http://localhost:8091/api/collections/personas/records \
  -H "Authorization: ${SCRATCH_TOKEN}" | python3 -c "import sys,json; d=json.load(sys.stdin); print('personas:', d['totalItems'])"

# 9. Cleanup
docker rm -f pb-scratch
docker volume rm pb-scratch-restore
```

**Important caveat about `POST /api/backups/{key}/restore`:** The restore fires in a fire-and-forget goroutine —
the API returns 204 before the restore completes. Wait at least 5 seconds before running `PRAGMA integrity_check`.
After restore, PB restarts internally; the scratch container stays running (only the PB process restarts within it).

### Anti-Patterns to Avoid

- **Raw `cp` or `rsync` of live `data.db`:** SQLite WAL mode means `data.db` alone is not a consistent snapshot.
  PB's backup API runs WAL checkpoint first — mandatory.
- **`docker cp data.db` while PB is running:** Same issue as above. Use the API only.
- **Two backup triggers at the same minute:** PB returns HTTP 400 if a backup/restore is already running.
  Schedule PB native cron (03:00) and host script (03:30) with a 30-minute gap.
- **Storing the superuser password in the cron script or in git:** Write it to `~/.secrets/pb-promptfactory-superuser`
  on druska (not in repo). The cron script reads it at runtime via `cat`.
- **Using `latest` Docker tag for the scratch container:** Pin to `ghcr.io/coollabsio/pocketbase:0.38.2`
  so the restore drill uses the same image as production.
- **Forgetting the scratch superuser bootstrap:** A fresh PB container has no superusers and the API will
  refuse all authenticated requests until one is created.
- **`POST /api/backups/{key}/restore` on production:** This restores and restarts the live instance.
  Only call this on the scratch container during the drill.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| WAL-safe DB backup | `cp data.db`, `sqlite3 .backup` of running DB | `POST /api/backups` | PB checkpoints WAL before zipping; raw copy can include partial WAL writes |
| Backup scheduling | External cron daemon, systemd timer, Coolify scheduled task | PB native `backups.cron` in Settings | Native cron is already registered in PB's job scheduler; no extra infrastructure |
| Backup rotation | Manual find+delete loop in cron script | `backups.cronMaxKeep` | PB auto-prunes `@auto_pb_backup_*` files when count exceeds maxKeep |
| PRAGMA verification tooling | Custom Go/Python integrity check | `sqlite3` (already in image) | `sqlite3` 3.51.2 is installed in the coollabsio Alpine image; one `docker exec` |
| Token storage | Coolify env var (visible in UI), committed `.env` | Host file at `~/.secrets/pb-promptfactory-superuser` | Keeps credentials off git, off Coolify UI, readable only to the cron user |

**Key insight:** PocketBase's native backup cron + cronMaxKeep handles 90% of this phase's requirements with a
single PATCH. The rest is a shell script, a cron entry, and a runbook — all following the established druska/propostaspdf pattern.

---

## Backup API Reference (Verified)

### Authentication

All backup endpoints require a **superuser token**. [VERIFIED: pocketbase.io/docs/api-backups/]

```bash
# Get superuser token (TTL: default PB token TTL, typically 30 days for superusers)
POST https://pb.institutosintonia.com.br/api/collections/_superusers/auth-with-password
Content-Type: application/json
{"identity":"alexandre.lenin@gmail.com","password":"<password>"}

# Response: {"token":"<jwt>","record":{...}}
# Use token in: Authorization: <token>  (no "Bearer" prefix — PB uses token directly)
```

[VERIFIED: checks/03-write-restart-read.sh line 100 — `Authorization: $TOKEN` header format confirmed in production]

### Backup Endpoints

| Method | Endpoint | Auth | Body | Response | Notes |
|--------|----------|------|------|----------|-------|
| `GET` | `/api/backups` | superuser | — | `[{key, modified, size}]` | List all backup files |
| `POST` | `/api/backups` | superuser | `{"name":"<optional>.zip"}` | 204 | Create backup; 400 if another in progress |
| `POST` | `/api/backups/upload` | superuser | `multipart/form-data; file=@<zip>` | 204 | Upload external backup ZIP |
| `POST` | `/api/backups/{key}/restore` | superuser | — | 204 | Restore + restart PB (fire-and-forget) |
| `DELETE` | `/api/backups/{key}` | superuser | — | 204 | Delete one backup |
| `GET` | `/api/backups/{key}` | file token | `?token=<filetoken>` | binary | Download |

[CITED: pocketbase.io/docs/api-backups/]

### Backup ZIP Contents

The ZIP is a full snapshot of `pb_data/` excluding:
- `backups/` directory (avoids recursion)
- `.pb_temp_to_delete/`
- `autocert/` (Let's Encrypt cache)
- `lost+found/`

Contents include: `data.db`, `auxiliary.db`, `storage/`, `types.d.ts`.
WAL files (`-shm`, `-wal`) are NOT included — WAL checkpoint runs first, so the main DB file is complete.

[CITED: deepwiki.com/pocketbase/pocketbase/6.3-backup-and-restore]

### Native Backup Cron Configuration

```bash
# PATCH /api/settings — set daily backup cron + 7-day retention
# Source: https://pocketbase.io/docs/api-settings/
PATCH https://pb.institutosintonia.com.br/api/settings
Authorization: <superuser-token>
Content-Type: application/json

{
  "backups": {
    "cron": "0 3 * * *",
    "cronMaxKeep": 7
  }
}
```

- `cron`: standard cron expression; timezone is **UTC**; empty string = disabled.
- `cronMaxKeep`: max auto-generated backup files to keep. Only applies to `@auto_pb_backup_*` files.
  Manual backups (via `POST /api/backups` or upload) are NOT auto-rotated.
- Auto-generated backup name pattern: `@auto_pb_backup_<appname>_<timestamp>.zip`
- Manual backup name pattern: `pb_backup_<appname>_<timestamp>.zip` (or custom name if `name` is supplied)

[CITED: pocketbase.io/jsvm/interfaces/core.BackupsConfig.html + pocketbase.io/docs/api-settings/]

---

## Scheduling Decision

**Recommendation: PB native cron as primary + host cron for secondary verification.**

| Mechanism | Pros | Cons | Decision |
|-----------|------|------|----------|
| PB native `backups.cron` | Zero external deps; uses same API path as manual backup; auto-rotation via cronMaxKeep; always fires as long as PB is running | No external log/alert; if PB crashes before 03:00, backup doesn't fire | **PRIMARY — configure via PATCH /api/settings** |
| Druska host crontab | Independent of PB health; produces named backup with human-readable timestamp; PASS/FAIL log; follows established druska pattern | Needs superuser token stored on host; two triggers risk collision if scheduled at same time | **SECONDARY — schedule at 03:30, 30min after native cron** |
| Coolify scheduled task | Coolify UI, no SSH needed | Coolify's backup feature is for managed DB services only (PostgreSQL/MySQL); generic scheduled tasks only apply to application containers and require curl in the container; not a clean fit | **NOT USED** |

[CITED: coolify.io/docs/databases/backups — Coolify backups are PostgreSQL/MySQL only]
[CITED: github.com/coollabsio/coolify/discussions/4837 — host-level scheduled tasks not natively supported]

---

## Retention Decision

**Recommendation: `cronMaxKeep: 7` (7 daily auto-backups) + keep all manually-named host-cron backups for 7 days.**

Rationale:
- pb_data is currently 16.9 MB. A backup ZIP will be ≤16.9 MB compressed (SQLite pages compress well, often 30-50%).
  7 backups ≈ 60-120 MB on the 827 GB volume — negligible.
- 7 days covers a full week of mistakes (accidental data deletion, bad migration, schema error).
- Manual host-script backups are NOT auto-rotated by `cronMaxKeep`. Add a `find` rotation in the script:
  `find /home/alex/pb-promptfactory/backups -name 'pb_daily_*.zip' -mtime +7 -delete`
  (or use the same `mtime +7` pattern from propostaspdf's `backup-druska.sh`).

[ASSUMED: 7-day retention is sufficient for a single-user app with daily backups; no SLA requirement documented]

---

## Common Pitfalls

### Pitfall 1: Two triggers firing simultaneously

**What goes wrong:** PB native cron at 03:00 and host script at 03:00 both call `POST /api/backups`.
PB returns HTTP 400 on the second call: "another backup/restore is already executing."

**Why it happens:** PB serializes backup operations; it does not queue them.

**How to avoid:** Schedule host cron at 03:30 UTC — 30 minutes after PB native cron. The native backup
typically completes in under 1 minute for a sub-100 MB dataset.

**Warning signs:** Host cron script logs `FAIL HTTP 400`.

### Pitfall 2: Restore fires on production instead of scratch

**What goes wrong:** Operator runs `POST /api/backups/{key}/restore` against `pb.institutosintonia.com.br`
instead of `localhost:8091`. Prod restarts with the backup data, replacing live data.

**Why it happens:** Copy-paste error when running the restore drill.

**How to avoid:** The drill script hardcodes `localhost:8091` (the scratch container port). Never point
the restore command at the production URL. Add a comment in RUNBOOK.md + an explicit `[[ "$PB_URL" == *"localhost"* ]]`
guard at the top of the drill script.

**Warning signs:** Prod `/api/health` goes down briefly; admin UI shows the wrong record counts.

### Pitfall 3: Scratch container has no superuser → all API calls return 401/403

**What goes wrong:** A fresh coollabsio/pocketbase:0.38.2 container starts with an empty `pb_data`.
No `_superusers` collection records exist. `POST /api/backups/upload` returns 401.

**Why it happens:** PB requires a superuser to be created before the API is accessible for admin operations.
The `POST /api/backups/upload` endpoint requires superuser auth.

**How to avoid:** Always run `docker exec pb-scratch /app/pocketbase superuser upsert <email> <pw>` before
any API calls against the scratch container.

**Warning signs:** Every API call to the scratch container returns 401.

### Pitfall 4: Restore completes asynchronously — PRAGMA runs too soon

**What goes wrong:** `POST /api/backups/{key}/restore` returns 204 immediately, but the restore runs in a
goroutine. Running `PRAGMA integrity_check` immediately after the 204 response checks the OLD data (empty DB).

**Why it happens:** PocketBase restore is fire-and-forget; 204 means "restore started", not "restore complete".

**How to avoid:** After the 204, wait 5-10 seconds (or poll `/api/health` until it returns 200 again after
the internal PB restart), then run `PRAGMA integrity_check`.

**Warning signs:** `sqlite3 data.db "PRAGMA integrity_check"` returns `ok` but the database is empty.

### Pitfall 5: `backups/` directory not excluded from the ZIP → recursive inclusion

**What goes wrong:** If PB ever didn't exclude `pb_data/backups/` from its ZIP, the backup file would include
all previous backups, growing exponentially.

**Why it happens:** N/A — PocketBase explicitly excludes `backups/` from the ZIP. Documented in source code.
This is included as a "don't worry about this" confirmation.

**How to avoid:** N/A — PB handles this correctly.

**Confirmation:** The backup ZIP excludes `backups/`, `.pb_temp_to_delete`, `autocert`, `lost+found`.

[CITED: deepwiki.com/pocketbase/pocketbase/6.3-backup-and-restore]

### Pitfall 6: Token in committed files or Coolify env vars

**What goes wrong:** Superuser password or auth token appears in a shell script committed to git, or entered
as a Coolify environment variable (visible to anyone with Coolify UI access).

**Why it happens:** Convenience. The 01-04-SUMMARY.md credential-leak incident is documented as a precedent.

**How to avoid:** Store the superuser password in `~/.secrets/pb-promptfactory-superuser` on druska (chmod 600,
owned by alex). The cron script reads it at runtime. Do NOT commit this file. Do NOT put it in Coolify env vars.

### Pitfall 7: Container restart after restore clears non-volume files (D-14)

**What goes wrong:** The `POST /api/backups/{key}/restore` endpoint restarts the PocketBase process inside
the container. On the scratch container this is fine. On a production container that was recreated by Coolify
after a redeploy, `pb_migrations/` in the ephemeral layer would be cleared — but restoration does not involve
container recreation.

**Why it happens:** PocketBase's restore does a directory replacement and restarts the PB process; it does NOT
recreate the Docker container. The container filesystem is unchanged; only `pb_data/` contents are swapped.

**How to avoid:** N/A for this phase. Just confirm the scratch container is still running after the restore
(it will be) and proceed with `docker exec`.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `ssh druska` | All drill steps | ✓ | passwordless | — |
| `docker` on druska | Scratch container | ✓ | running | — |
| `sqlite3` in container | PRAGMA check | ✓ | 3.51.2 (alpine package) | docker cp data.db + local sqlite3 |
| `curl` on druska host | backup script | ✓ (assumed standard Ubuntu) | — | — |
| PocketBase at `pb.institutosintonia.com.br` | Backup trigger | ✓ | 0.38.2, healthy | — |
| `ghcr.io/coollabsio/pocketbase:0.38.2` | Scratch container pull | ✓ (already pulled locally) | 0.38.2 | — |
| `/app/pb_data/backups/` directory | Backup destination | ✗ (does not exist yet — created by PB on first backup) | — | PB auto-creates on first backup |
| Superuser credentials | Auth for all API calls | ✓ (exist — see memory prod_pb_admin_credentials) | — | — |

[VERIFIED: live druska — container 9bf5cd8c948c healthy; volume at /app/pb_data; 827 GB free]
[VERIFIED: live container inspection — sqlite3 present as alpine package sqlite-3.51.2-r0]

**Missing dependencies with no fallback:** None.
**Missing dependencies with fallback:** None.

---

## Validation Architecture

> `workflow.nyquist_validation` not explicitly false in config — including section.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Bash scripts (existing `checks/` pattern from Phase 1) |
| Config file | `deploy/pocketbase/checks/run-all.sh` (runs full suite) |
| Quick run command | `bash deploy/pocketbase/checks/01-health.sh` |
| Full suite command | `PB_URL=... PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... PB_CONTAINER_ID=... bash deploy/pocketbase/checks/run-all.sh` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| OPS-02 | Backup file appears in `/api/backups` after trigger | smoke | `GET /api/backups` returns entry < 5min old | ❌ Wave 0 — add to drill script |
| OPS-02 | cronMaxKeep=7 — after 8 auto-backups only 7 remain | manual/inspection | `GET /api/backups \| jq '[.[] \| select(.key \| startswith("@auto"))] \| length'` | ❌ manual check only |
| OPS-04 | `PRAGMA integrity_check` on restored DB returns `ok` | smoke | `docker exec pb-scratch sqlite3 /app/pb_data/data.db "PRAGMA integrity_check;"` | ❌ Wave 0 |
| OPS-04 | App boots + lists return Alex's data on scratch container | smoke | `checks/03-write-restart-read.sh` + GET /collections/personas/records | ✅ (03-write-restart-read.sh exists, reused) |
| OPS-05 | Runbook exists at expected path | file presence | `test -f deploy/backup/RUNBOOK.md` | ❌ Wave 0 |

### Wave 0 Gaps

- [ ] `deploy/backup/cron-backup.sh` — host cron script (new file)
- [ ] `deploy/backup/RUNBOOK.md` — OPS-05 deliverable (new file)
- [ ] `deploy/backup/drill-restore.sh` — restore drill automation script (new file, or inline in RUNBOOK)
- [ ] `deploy/pocketbase/checks/06-backup-exists.sh` — verifies newest backup < threshold age (new check file)

---

## Security Domain

> `security_enforcement` not set to false — including section.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes — backup endpoints are superuser-only | Superuser token; password in host file (chmod 600), not in git |
| V3 Session Management | partial — cron script re-auths on each run | Short-lived token per run; no persistent session |
| V4 Access Control | yes | Only superuser can call `/api/backups`; API rules enforced by PB |
| V5 Input Validation | no — no user input in this phase | — |
| V6 Cryptography | no — backups are plaintext ZIP; encryption deferred | v1: skip; encryption deferred per CONTEXT.md scope fence |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Superuser password in git | Information Disclosure | Store in `~/.secrets/pb-promptfactory-superuser` (chmod 600); read at runtime by cron script |
| Restoring prod instead of scratch | Tampering | Hardcode `localhost:8091` in drill script; add URL guard check |
| Backup zip read by unauthorized user | Information Disclosure | Backup dir is inside named Docker volume; accessible only to root/docker on druska |
| Token intercepted in transit | Spoofing | Traffic goes through Cloudflare Tunnel + TLS (existing infrastructure); no additional hardening needed |

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manual `sqlite3 .backup` / `cp` | `POST /api/backups` (WAL checkpoint + ZIP) | PB v0.16+ | Safe for live DBs; no read-only mode needed externally |
| Separate cron daemon | PB native `backups.cron` setting in admin UI | PB v0.16+ | Zero extra infrastructure for scheduling + rotation |
| Upload ZIP and manually unzip into pb_data | `POST /api/backups/upload` + `POST /api/backups/{key}/restore` | PB v0.18+ | Fully API-driven restore; no shell access to volume needed |

**Deprecated/outdated:**
- Manual `cp pb_data/` to backup: unsafe for live databases (WAL state). Use the API.
- Litestream (streaming SQLite replication): valid alternative for RPO < 5min; overkill for this use case
  where daily backups on-host satisfy the stated requirement.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | 7-day retention is sufficient for the project's operational needs | Retention Decision | If Alex needs to restore data older than 7 days, it won't be available. Recommend confirming during plan review. |
| A2 | Host cron on druska runs as user `alex` with access to `~/.secrets/` | Scheduling Pattern 2 | If druska's cron runs as root or different user, the password file path needs adjustment |
| A3 | PB's internal process restart after `restore` does not require a full container restart | Pitfall 7 | If the restore causes the container to become unhealthy, drill procedure needs a `docker restart pb-scratch` step |

---

## Open Questions (RESOLVED)

1. **Retention count: 7 days confirmed?**
   - What we know: 7 backups at ≤17 MB each = ≤120 MB; 827 GB free on the volume.
   - What's unclear: Whether Alex wants a longer window (14 or 30 days) given the small size.
   - Recommendation: Default to 7; mention in RUNBOOK.md that increasing `cronMaxKeep` is a one-PATCH change.
   - **RESOLVED: cronMaxKeep=7** — implemented in 07-01 via PATCH /api/settings. RUNBOOK.md documents the one-PATCH upgrade path.

2. **Secondary host cron: required or optional?**
   - What we know: PB native cron handles scheduling + rotation. Host script adds named backups + log.
   - What's unclear: Whether the added complexity of a host script is worth it given a single-user personal-tools deploy.
   - Recommendation: Include the host script — it follows the established druska pattern and provides auditable PASS/FAIL logs. If Alex prefers simplicity, PB native cron alone satisfies OPS-02.
   - **RESOLVED: host cron included as secondary trigger** — deploy/backup/cron-backup.sh created in 07-01; crontab entry installed at 03:30 UTC.

3. **Drill script: standalone file or RUNBOOK inline?**
   - What we know: `checks/03-write-restart-read.sh` is already designed for Phase 7 reuse (D-13).
   - What's unclear: Whether a dedicated `drill-restore.sh` is cleaner than RUNBOOK.md procedure steps.
   - Recommendation: Dedicated `deploy/backup/drill-restore.sh` — RUNBOOK.md references it; re-runnable without reading the whole runbook.
   - **RESOLVED: standalone drill-restore.sh** — deploy/backup/drill-restore.sh created in 07-02; RUNBOOK.md references it by path.

---

## Sources

### Primary (HIGH confidence)

- `https://pocketbase.io/docs/api-backups/` — full backup REST API; auth requirements; all 5 endpoints; verified
- `https://pocketbase.io/docs/api-settings/` — PATCH /api/settings with `backups.cron` + `backups.cronMaxKeep`; verified
- `https://pocketbase.io/jsvm/interfaces/core.BackupsConfig.html` — BackupsConfig interface: `cron`, `cronMaxKeep`, `s3` fields
- `https://deepwiki.com/pocketbase/pocketbase/6.3-backup-and-restore` — backup ZIP contents; restore goroutine fire-and-forget; WAL checkpoint mechanics
- Live druska container inspection — sqlite3 3.51.2 confirmed in image; pb_data 16.9 MB; volume mount confirmed

### Secondary (MEDIUM confidence)

- `https://github.com/pocketbase/pocketbase/discussions/2755` — maintainer confirms v0.16+ native backup cron; UTC timezone; writes queue during backup
- `https://coolify.io/docs/databases/backups` — Coolify backup feature scope: PostgreSQL/MySQL only (not PocketBase as an "application")
- `https://github.com/coollabsio/coolify/discussions/4837` — host-level scheduled tasks not natively supported in Coolify
- Existing `deploy/pocketbase/checks/03-write-restart-read.sh` — D-13 design decision confirmed: already built for Phase 7 reuse
- Existing `propostaspdf/bin/backup-druska.sh` on druska — established host cron script pattern with 7-day rotation

### Tertiary (LOW confidence)

- `https://deepwiki.com/pocketbase/site/6.2-backup-and-restore-procedures` — general restore procedures; not official docs

---

## Metadata

**Confidence breakdown:**

- Backup API endpoints: HIGH — verified against official pocketbase.io/docs/api-backups/ and JSVM reference
- Native cron configuration: HIGH — verified against pocketbase.io/docs/api-settings/ + BackupsConfig interface
- sqlite3 in image: HIGH — verified by live `docker exec` on production container
- Restore drill mechanics: MEDIUM-HIGH — API verified; goroutine behavior cited from deepwiki (matches official behavior per discussion #2755)
- Scheduling recommendation (host cron): MEDIUM — based on established druska pattern + Coolify limitations confirmed
- Retention count (7 days): ASSUMED — reasonable default, not a documented requirement

**Research date:** 2026-05-29
**Valid until:** 2026-08-29 (PocketBase pre-1.0; re-verify if upgrading past v0.38.x)
