# Backlog: prompt-factory-db

Technical debt and deferred items tracked here for future milestones.

## B-04 — Off-Host Backup Transfer (OPS-03)

**Status:** Deferred (milestone v0.38, Phase 7)
**Priority:** Medium
**Decision date:** 2026-05-29

**Description:**
Off-host backup transfer was not implemented in Phase 7. Backups currently exist
on-host only, on the same named Docker volume as the live database. A host disk
failure on druska would lose both the live DB and all backup ZIPs.

**Intended target:** rsync to the **artur** server (details TBD at resume time).

**Resume checklist:**
- [ ] Determine artur host/IP and SSH user
- [ ] Confirm transfer direction (push from druska vs pull from artur)
- [ ] Set up passwordless SSH (druska → artur, or artur → druska)
- [ ] Agree on target path on artur
- [ ] Extend `deploy/backup/cron-backup.sh` to rsync after verifying backup

**Reference:** See `deploy/backup/RUNBOOK.md` §"Deferred: Off-Host Transfer (B-04)" for full context.
**Requirement:** OPS-03 (deferred from Phase 7 scope fence per 07-CONTEXT.md §6.5 decision).
