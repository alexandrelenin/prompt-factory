---
gsd_state_version: 1.0
milestone: v0.38
milestone_name: milestone
status: executing
last_updated: "2026-05-25T00:47:10Z"
progress:
  total_phases: 8
  completed_phases: 0
  total_plans: 4
  completed_plans: 0
  percent: 0
---

# State: prompt-factory-db

**Last updated:** 2026-05-25 (Plan 01-01 executed — stopped at checkpoint:human-action Task 3)

## Project Reference

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** Phase 01 — pocketbase-deploy-schema-first-superuser

## Current Position

Phase: 01 (pocketbase-deploy-schema-first-superuser) — EXECUTING
Plan: 1 of 4 — WAITING ON HANDOFF (checkpoint:human-action Task 3)

- **Milestone:** v1 (PocketBase migration)
- **Phase:** 1 — PocketBase Deploy + Schema + First Superuser
- **Plan:** 4 plans drafted (01-01..01-04), wave 1→2→3→4 hard sequential chain
- **Status:** Executing Phase 01 — Plan 01-01 stopped at checkpoint:human-action (Task 3: Alex must deploy in Coolify)
- **Progress:** ▱▱▱▱▱▱▱▱ 0/8 phases complete

## Performance Metrics

- Phases completed: 0/8
- Requirements implemented: 0/55
- Pre-launch gates passed: 0/3 (Deploy gate, Roles gate, Restore drill)

## Accumulated Context

### Decisions Made

| Decision | Rationale | Phase |
|----------|-----------|-------|
| Granularity = coarse, 8 phases | Hard sequential chain (PB deploy → schema → auth → data layer → migration → roles → realtime → backup → CF cleanup) — vertical MVP slicing does not fit | Roadmap |
| Horizontal layers (standard mode) | Each phase depends on the previous layer existing; cannot deliver "auth + data + realtime" without first deploying PB | Roadmap |
| Phase 7 (backup) parallelizable from end of Phase 1 | Depends only on `/pb_data` volume + admin token, not on any frontend work | Roadmap |

### Pending Decisions (SPEC §6 — block specific phases)

| Decision | Blocks | Recommendation |
|----------|--------|----------------|
| §6.4 Funcionario create rights on `generated_prompts` | Phase 5 | Allow create with `owner = @request.auth.id` (funcionario operates own pipeline) |
| §6.5 Backup destination + frequency | Phase 7 | Daily off-host rsync to laptop + hourly on-host via PB `/api/backups` |
| §6.6 Cloudflare Access on app post-auth | Phase 8 | Decide at Phase 8 (recommend remove from app, keep on `/_/*` of PB) |

### Phase 1 Decisions Locked During Planning

| Decision | Resolution |
|----------|------------|
| §6.1 Subdomain | `pb.institutosintonia.com.br` (D-01, generic) |
| §6.2 CF Access on PB | None (grey-cloud DNS + strong superuser password, MFA deferred per D-10) |
| §6.3 Seeds | Shared, `scenarios` has no `owner` (D-08) |
| D-02 (revised) | Initial migration hand-authored; subsequent edits use admin-UI → `migrate collections` |
| D-03 (revised) | `scenarios.persona_id`: `cascadeDelete: false` only — orphaned refs tolerated (operational discipline) |
| D-06 (revised) | `owner`: `cascadeDelete: false` only — restrict is operational discipline, not DB-enforced |
| D-14 (new) | `pb_migrations/` not on volume — recovery via `docker cp` on container recreation |

### Todos

- [x] Resolve SPEC §6.1, §6.2, §6.3 — done during Phase 1 discuss/plan
- [ ] Capture Alex's localStorage snapshot (JSON dump via DevTools) before any cache-clear — gate for Phase 4
- [x] Run `/gsd:plan-phase 1` — 4 plans drafted + verified (one revision pass)
- [x] Run `/gsd:execute-phase 1` — plan 01-01 tasks 1+2 committed; waiting on Alex handoff for Task 3
- [ ] Alex executes Initial Deploy in Coolify (Task 3 of plan 01-01) — reply with container ID + "approved — container healthy, no subdomain bound"

### Blockers

None.

## Session Continuity

**Next action:** Alex executes Initial Deploy in Coolify (plan 01-01 Task 3 handoff)

**Resume context:** Plan 01-01 tasks 1 and 2 are committed (commits 39c308b + 5597eac). Three artifacts exist: docker-compose.example.yml (reference), README.md (Initial Deploy runbook), checks/01-health.sh (PASS/FAIL probe). The plan stopped at Task 3 (checkpoint:human-action, gate=blocking) — Alex must create the PocketBase Application in Coolify on druska with image ghcr.io/coollabsio/pocketbase:0.38.2, named volume pb-promptfactory-data at /pb/pb_data, port 8080, and Domain field EMPTY. After verification he replies with container ID + confirmation. Plan 01-02 cannot start until that handoff is received.

---
*State initialized: 2026-05-24 — last updated 2026-05-24 (Phase 1 planned)*
