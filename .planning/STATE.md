---
gsd_state_version: 1.0
milestone: v0.38
milestone_name: milestone
status: complete
last_updated: 2026-06-03T00:21:49.408Z
progress:
  total_phases: 10
  completed_phases: 10
  total_plans: 43
  completed_plans: 43
  percent: 100
stopped_at: All 10 phases complete — remaining work is backlog (B-01/B-02 product; B-04/B-05 infra debt)
---

# State: prompt-factory-db

**Last updated:** 2026-05-27 (Phase 03 plan 06 — PromptGenerator and BulkGenerator refactored to async useCollection + async promptEngine; Promise.all bulk write for 30-60 generated_prompts; 2 atomic commits; build green. DATA-04 complete — all 13 pages on async storage.)

## Project Reference

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** Todas as 10 fases concluídas (migração PB completa). Trabalho restante = backlog: B-01 personas próprias, B-02 import concorrente + scenarios (produto); B-04 backup off-host, B-05 realtime no browser via Cloudflare (débito de infra).

## Current Position

Phase: ALL COMPLETE (1–10) — milestone v1 (PocketBase migration) done
Plan: —
Next: backlog items (ver BACKLOG.md) — B-01/B-02 produto, B-04/B-05 infra

- **Milestone:** v1 (PocketBase migration) — COMPLETE
- **Phase:** — (10/10 concluídas)
- **Status:** Milestone complete
- **Deferred (não bloqueiam):** B-05 realtime browser (Phase 6 → Cloudflare Tunnel SSE); B-04 backup off-host (Phase 7 → rsync artur).
- **Resolved 2026-05-26 (Phase 8):** the Cloudflare Access layer on `prompt-factory.institutosintonia.com.br` is removed — single PB native auth gate going forward. See 08-CFA-REMOVAL-LOG.md for the curl diff and snapshots/ for the rollback artifact (API JSON capture per deviation D-A).
- **Progress:** [██████████] 100%

## Performance Metrics

- Phases completed: 10/10
- Requirements implemented: 55/55
- Pre-launch gates passed: 3/3 (Deploy gate, Roles gate, Restore drill)

## Accumulated Context

### Roadmap Evolution

- Phase 9 added: Motor de geração ancorada em concorrente + variedade de personas (escopo novo, pós-migração — porta o melhor do app do Weuker para o nosso prompt-factory PocketBase gerando conteúdo próprio/original)

### Decisions Made

| Decision | Rationale | Phase |
|----------|-----------|-------|
| Granularity = coarse, 8 phases | Hard sequential chain (PB deploy → schema → auth → data layer → migration → roles → realtime → backup → CF cleanup) — vertical MVP slicing does not fit | Roadmap |
| Horizontal layers (standard mode) | Each phase depends on the previous layer existing; cannot deliver "auth + data + realtime" without first deploying PB | Roadmap |
| Phase 7 (backup) parallelizable from end of Phase 1 | Depends only on `/pb_data` volume + admin token, not on any frontend work | Roadmap |
| Phase 03 P01 | 4min | 3 tasks | 7 files |

- [Phase ?]: useCollection uses unique requestKey + cancelled flag, NOT AbortController — SDK overwrites user-supplied abort signal whenever auto-cancel is on (Pitfall 1)
- [Phase ?]: ErrorBoundary inside Layout wrapping Outlet (not at App root) so sidebar persists on render throw and RequireAuth stays outside the boundary
- [Phase ?]: Single seam mapPbError(err) owns the six locked Portuguese error strings; pages MUST NOT compose error copy

| Phase 04 P02 | 20min | 2 tasks | 5 files |
| Phase 04 P03 | 3m | 1 tasks | 1 files |

- [Phase ?]: D-09 complete: generateId/isSeeded/markSeeded removed from storage.js after grep-confirmed zero callers
- [Phase ?]: API rule @request.auth.role (not .record.role) for PB 0.38.x non-superuser auth context

### Pending Decisions (SPEC §6 — block specific phases)

| Decision | Blocks | Recommendation |
|----------|--------|----------------|
| §6.4 Funcionario create rights on `generated_prompts` | Phase 5 | Allow create with `owner = @request.auth.id` (funcionario operates own pipeline). ⚠ UAT Phase 5: regra implementada, mas funcionário não tem `pages` próprias (owned+isolated+nav escondida) → não consegue gerar. Falta decidir fluxo de atribuição de páginas. |
| §6.5 Backup destination + frequency | Phase 7 | Daily off-host rsync to laptop + hourly on-host via PB `/api/backups` |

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
- [ ] Convention going forward: keep credentials out of new SUMMARY/planning files (no incident, just a note — see 01-04-SUMMARY §"Note").
- [ ] Plan 01-04 (Subdomain + Cloudflare DNS) — REQUIRES explicit Alex re-approval (Cloudflare scope was NOT in the original druska/Coolify authorization)

### Blockers

None.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260529-jiv | Fix "Salvar Todos" only saving ~3 of N records (PB SDK auto-cancellation) | 2026-05-29 | a178219 | [260529-jiv-fix-saveall-autocancel](./quick/260529-jiv-fix-saveall-autocancel/) |
| 260530-0u0 | Export dia da Production Queue formatado para o agente Veo3 (instrução no topo, marcador por página, # Prompt N, sem legenda) — repo prompt-factory | 2026-05-30 | 0c52cf3 | [20260530-export-dia-veo3](./quick/20260530-export-dia-veo3/) |
| 260530-mic | Modal "Importar Concorrente" na tela Speeches — competitor_refs manual via SDK (dedup por text_hash, sem script) — repo prompt-factory | 2026-05-30 | 351334b | [20260530-modal-importar-concorrente](./quick/20260530-modal-importar-concorrente/) |
| 260530-b01 | B-01 Personas próprias: 11 personas originais (1/página, silver-fox variados), páginas reatribuídas, 10 do Weuker desativadas — prod PB via seed idempotente | 2026-05-30 | (este commit) | [20260530-personas-proprias-b01](./quick/20260530-personas-proprias-b01/) |
| 260530-b02 | B-02 Scenarios com IA por arquétipo: endpoint /api/generate-scenarios + botão "Gerar com IA" na tela Scenarios (salva com persona_id) — repo prompt-factory | 2026-05-30 | 219757c | [20260530-scenarios-ia-b02](./quick/20260530-scenarios-ia-b02/) |
| 260530-fcp | Fluxo de geração usa cenários da própria persona (genérico só fallback) — corrige rancheiro caindo em Ferrari; BulkGenerator + promptEngine — repo prompt-factory | 2026-05-30 | 924d007 | [20260530-fluxo-cenarios-por-persona](./quick/20260530-fluxo-cenarios-por-persona/) |
| 260601-wrl | Fix caption regression: restaura generateCaption (piso de template) + IA default-on; placeholder nunca mais — repo prompt-factory (commit eb3387d). Dados de hoje já corrigidos à parte. NÃO deployado ainda. | 2026-06-02 | eb3387d | [260601-wrl-fix-caption-regression-restaurar-generat](./quick/260601-wrl-fix-caption-regression-restaurar-generat/) |

## Session Continuity

**Next action (2026-06-02):** Phase 05 (Roles + API Rule Hardening) UAT COMPLETE — 7/7 passed (cold-start restart via Coolify API + smoke-test 14/14, funcionário sidebar filtrado, isolamento, forge/reassign/lockout bloqueados, admin full access). Security gate verde (threats_open: 0). Phase 05 marcada completa no ROADMAP/STATE. **Open item surfaced:** funcionário não consegue gerar prompts (zero `pages` próprias — owned+isolated+nav escondida); decidir fluxo de atribuição de páginas antes de onboarding real (ver PROJECT.md Active + §6.4). Próxima fase = **07 backup-automation-restore-drill** (`/gsd:discuss-phase 07`).

**Next action (2026-05-29):** Phase 9 COMPLETE & verified in prod. Next suggested phase = **personas próprias distintas** (3–10, nomes/aparências diferentes do Weuker) — fixes "repete personagem", barato (só dados). Create via `/gsd-phase add` → `/gsd-mvp-phase`. Also deferred: modal "Importar Concorrente" + geração de Scenarios (+ criar endpoint `/api/generate-scenarios`).

**Resume context (Phase 9, 2026-05-29):** Motor de geração de falas ancorada em concorrente — DONE. Collection `competitor_refs` live in prod PB (373 refs: 327 desc PT + 46 transc ES). Feature "Gerar com IA com contexto de concorrente" live on Speeches.jsx (app pushed to alexandrelenin/prompt-factory, deployed druska). Verified end-to-end: generated speeches are NEW Spanish, 0 verbatim copies vs 373 refs. 7 test speeches kept in prod (AI593-597/AI700-701). Weuker side: separate repo YesMonetize/prompt-factory, his work preserved at commit c83c249; reference snapshot + LEVANTAMENTO at /home/alex/projects/_weuker-snapshot-20260529/; weuker clone at /home/alex/projects/prompt-factory-weuker. Deploy tip: hard-refresh (Ctrl+Shift+R) after Coolify deploys (index.html cache). **prompt-factory-db has NO git remote — commits local only.**

---
**[STALE — Phase 3 history below]**
**Next action:** Dispatch Phase 3 plan 03-07 — Final smoke gate: grep checks + 13-page CRUD smoke checkpoint.

**Resume context (2026-05-27):** Phase 3 plan 06 complete. PromptGenerator refactored to 6 useCollection hooks + async promptEngine callers (await generateRandomPrompt, async checkAlerts via useEffect). BulkGenerator refactored to 7 useCollection hooks (6 dropdown/generation + 1 non-blocking generated_prompts for dedup), Promise.all(addItem) for both AI speech bulk-add and generated_prompts bulk write (~30-60 records). Both pages: Salvando… / Loader2 idiom, mapPbError error display. No setCollection anywhere in src/. Build green (345kB, 1607 modules). Commits: ea7482d (PromptGenerator), 74c6a2e (BulkGenerator) in prompt-factory. See `03-06-SUMMARY.md` for details.

Pre-Phase-5 carry-over: **7 base collections now have permissive `@request.auth.id != ""` rules installed via API** (not in `pb_migrations/`; live-instance-only). Phase 5 inherits and hardens. If PB is rebuilt before Phase 5, replay the rule install script from the SUMMARY.

Seed data created for canary: 1 Canary Persona, 1 Canary Page, 1 Canary Scenario, 3 `generated_prompts` (one per status). After D-09 mutations the prompt that was `generated` is now `video_ready` (stats: 0 generated / 2 video_ready / 1 posted). Phase 4 (localStorage → PB migration) will replace these with real data; the canary seeds can be deleted then or left as-is.

Deviation D-09-03 noted for plans 03-03..03-06: `production_date` rendering as `Invalid Date` — the SDK returns dates in PB's `2026-05-27 00:00:00.000Z` string format. Each page touching dates needs a small parsing fix during its refactor.

---
*State initialized: 2026-05-24 — last updated 2026-05-27 (Phase 3 plan 02 D-09 approved)*
