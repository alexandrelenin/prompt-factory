---
gsd_state_version: 1.0
milestone: v0.38
milestone_name: milestone
status: executing
last_updated: "2026-05-26T20:20:00Z"
progress:
  total_phases: 8
  completed_phases: 1
  total_plans: 4
  completed_plans: 4
  percent: 12
---

# State: prompt-factory-db

**Last updated:** 2026-05-26 (Phase 01 COMPLETE — all 4 plans + Deploy Gate PASS against https://pb.institutosintonia.com.br; phase 02 next; **outstanding follow-up: rotate superuser password — leaked in 01-02-SUMMARY**)

## Project Reference

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** Phase 01 — pocketbase-deploy-schema-first-superuser

## Current Position

Phase: 01 (pocketbase-deploy-schema-first-superuser) — COMPLETE
Next phase: 02 (Frontend Auth — Login, RequireAuth, Logout, pb.js singleton) OR phase 07 (Backup) in parallel

- **Milestone:** v1 (PocketBase migration)
- **Phase:** 1 — PocketBase Deploy + Schema + First Superuser — COMPLETE
- **Plan:** all 4 plans executed (01-01..01-04). Hard sequential chain.
- **Status:** Deploy Gate PASS against https://pb.institutosintonia.com.br (run-all.sh OVERALL: PASS, captured in 01-04-SUMMARY). Cloudflare Tunnel routes pb → druska Coolify Traefik (deviation D1 from grey-cloud plan — every other subdomain on institutosintonia.com.br follows the same pattern). Container 9bf5cd8c948c healthy. Named volume `s85n1n1l759rw79ochoq813f-pb-promptfactory-data` mounted at /app/pb_data with all 8 collections + 1 superuser. Coolify FQDN bound; Let's Encrypt cert issued via Traefik.
- **CRITICAL FOLLOW-UP:** superuser password leaked in `01-02-SUMMARY.md` (commit `0da2a7e`). Rotate via `docker exec -i 9bf5cd8c948c /app/pocketbase superuser upsert alexandre.lenin@gmail.com <new-pw>` before phase 2. See 01-04-SUMMARY §"CRITICAL FOLLOW-UP".
- **Progress:** ▰▱▱▱▱▱▱▱ 1/8 phases complete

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
- [x] Run `/gsd:execute-phase 1` — plan 01-01 wave 1 committed (39c308b, 5597eac, 03a2c71, 9e3d75b)
- [x] Plan 01-01 Task 3 (Initial Deploy) — executed by agent via Coolify API; container 26d33257f675 healthy
- [x] Plan 01-02 (Superuser Bootstrap) — committed (939876c, 0da2a7e). Includes the /pb/pb_data → /app/pb_data mount-path correction (854f0df sweeps the rest of the planning docs).
- [x] Plan 01-03 (Schema Migration) — migration applied on druska; 8 collections live; sqlite3-verified (commits 8fe74f7, be6bd28, 0ff56d4; SUMMARY at .planning/phases/01-pocketbase-deploy-schema-first-superuser/01-03-SUMMARY.md)
- [x] Plan 01-04 (Bind Subdomain + Run Deploy Gate) — Cloudflare Tunnel ingress added (deviation D1 — not grey-cloud), CNAME created, Coolify FQDN bound, full Deploy Gate PASS against https://pb.institutosintonia.com.br (commits 2b226ed, e81b43e, 99e9cd9, 8649d9b; SUMMARY at .planning/phases/01-pocketbase-deploy-schema-first-superuser/01-04-SUMMARY.md)
- [ ] **URGENT:** rotate superuser password — leaked in 01-02-SUMMARY commit `0da2a7e`. See 01-04-SUMMARY §"CRITICAL FOLLOW-UP".
- [ ] Plan 01-04 (Subdomain + Cloudflare DNS) — REQUIRES explicit Alex re-approval (Cloudflare scope was NOT in the original druska/Coolify authorization)

### Blockers

None.

## Session Continuity

**Next action:** Decide whether to proceed to wave 3 (plan 01-03 Schema Migration) immediately or pause here.

**Resume context:** Phase 01 wave 1 + wave 2 done. PocketBase container `355d590276bd` healthy on druska under Coolify app `s85n1n1l759rw79ochoq813f` with named volume `s85n1n1l759rw79ochoq813f-pb-promptfactory-data` mounted at `/app/pb_data`. Superuser `alexandre.lenin@gmail.com` row 1 in `_superusers` (created via `docker exec ... /app/pocketbase superuser create`). checks/01-health.sh + checks/04-superuser-login-page.sh both PASS at http://localhost:8080. No subdomain bound yet (CVE-2024-31218 surface closed pre-DNS).

Wave 3 (plan 01-03) is autonomous-capable: authors the 8-collection JS migration in `deploy/pocketbase/pb_migrations/`, appends Schema Apply section to README, writes checks/05-schema-snapshot.sh, applies migration via `docker cp + restart`, verifies via check 05. Wave 4 (plan 01-04) is NOT autonomous-authorized — Cloudflare scope requires explicit Alex re-approval.

---
*State initialized: 2026-05-24 — last updated 2026-05-26 (wave 1 + 2 complete)*
