# Phase 7: Backup Automation + Restore Drill - Context

**Gathered:** 2026-05-29
**Status:** Ready for planning
**Source:** Inline decision capture (plan-phase context gate — §6.5 resolved with Alex)

<domain>
## Phase Boundary

Automate on-host PocketBase backups using SQLite's online-backup API (never raw `cp`),
define retention, execute a real restore drill into a scratch container, and write a runbook.

**Off-host transfer (OPS-03) is OUT OF SCOPE for this milestone** — deferred as technical
debt to the next milestone (see Deferred + BACKLOG.md). This phase delivers a working,
scheduled, *on-host* backup + a proven restore procedure. The durability-against-host-loss
guarantee comes later.
</domain>

<decisions>
## Implementation Decisions

### §6.5 — Backup destination + frequency (OPS-01, LOCKED)
- **Destination (this milestone):** on-host only — PB writes backup zips to the `pb_data`
  volume (`/app/pb_data/backups/`) via `POST /api/backups`.
- **Off-host copy:** DEFERRED to next milestone as tech debt. Intended target when resumed:
  rsync to the **artur** server (connection details + direction TBD at that time).
- **Frequency:** daily automated backup.
- **Method:** PocketBase native `POST /api/backups` (SQLite online backup API). NEVER raw
  `cp`/`sqlite3 .backup` of a live `data.db`.

### Scheduling
- Backup is triggered on a daily schedule. Mechanism (Coolify scheduled task vs host cron vs
  PB's own cron setting) to be confirmed by research against this druska/Coolify host.
- Auth: the scheduled trigger authenticates to PB with a stored admin/superuser token
  (keep the token out of committed files — see Phase 1 credential-hygiene convention).

### Retention
- Define an explicit retention window (e.g. keep last N daily backups) so the volume does
  not grow unbounded. Exact N decided during planning/research; PB has a built-in backups
  cron + auto-rotation setting worth using if available.

### Restore drill (OPS-04)
- Restore a backup zip into a **scratch** PocketBase container (not prod).
- `sqlite3 data.db "PRAGMA integrity_check"` must return `ok`.
- App must boot against the restored DB and lists must return Alex's data.

### Runbook (OPS-05)
- `deploy/backup/RUNBOOK.md` (or equivalent) documents: where backups live, how to restore,
  the schedule, retention, how to re-run the drill, AND the deferred off-host gap.

### Claude's Discretion
- Exact retention count, runbook file location/format, scratch-container restore mechanics
  (docker cp vs fresh container + admin-UI restore), and whether to use PB's built-in
  backups cron vs an external scheduler — pending research.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Roadmap + requirements
- `.planning/ROADMAP.md` — Phase 7 section + "Restore drill" pre-launch gate
- `.planning/REQUIREMENTS.md` — OPS-01..OPS-05

### Deploy / infra (this project)
- `CLAUDE.md` (project) — Coolify deploy pattern, `pb_data` volume at `/app/pb_data`,
  coollabsio/pocketbase image, healthcheck on `/api/health`
- Phase 1 SUMMARYs (`.planning/phases/01-*/01-0{1,2,3,4}-SUMMARY.md`) — how PB is deployed
  on druska/Coolify, volume mount path, admin token usage

### External
- https://pocketbase.io/docs/going-to-production/ — backups, volume, online backup API
</canonical_refs>

<specifics>
## Specific Ideas

- Druska access is wired: passwordless SSH + Coolify v4 API token (see memory
  `druska_coolify_access`). Backups can be triggered/inspected directly.
- Prod PB admin/superuser credentials exist (see memory `prod_pb_admin_credentials`).
- Volume mount is `/app/pb_data` (NOT `/pb/pb_data`) — backups subdir lives under it.
</specifics>

<deferred>
## Deferred Ideas

- **OPS-03 — off-host transfer (rsync to artur server).** Deferred to next milestone as
  technical debt. Resume work needs: artur host/IP + SSH user, transfer direction
  (push from druska vs pull from artur), passwordless-SSH setup, target path. Logged in
  BACKLOG.md.
</deferred>

<scope_fence>
## Scope Fence

**IN:** on-host daily PB `/api/backups` automation + retention; restore drill into scratch
container with `PRAGMA integrity_check`; runbook; §6.5 decision documented.

**OUT:** any off-host transfer (rsync/S3/bucket); multi-destination redundancy; encryption
of backup archives; alerting on backup failure (note as future hardening if cheap, else out).
</scope_fence>

---

*Phase: 07-backup-automation-restore-drill*
*Context gathered: 2026-05-29 via plan-phase inline decision capture*
