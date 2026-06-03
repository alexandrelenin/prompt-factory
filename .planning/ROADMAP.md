# Roadmap: prompt-factory-db

**Defined:** 2026-05-24
**Granularity:** coarse (8 phases — upper edge; do not split further)
**Mode:** standard (horizontal layers — hard sequential chain, vertical MVP slicing does not fit)
**Coverage:** 55/55 v1 requirements mapped

## Project Reference

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Build order (from research SUMMARY.md):** PB up → schema → auth (admin first) → storage.js wrapper → migration script → roles + rules → realtime → backup → CF Access cleanup. Phases 1→2→3→4 are a hard chain; Phase 7 (backup) can run in parallel from end of Phase 1.

## Phases

- [x] **Phase 1: PocketBase Deploy + Schema + First Superuser** — Reachable PB on Coolify with all 8 collections, pinned image, named volume, superuser created pre-DNS, schema-as-code in `pb_migrations/`. (completed 2026-05-26)
- [x] **Phase 2: Frontend Auth** — Login screen, RequireAuth route guard, logout, pb.js singleton, CSP header. (Commits in prompt-factory: a016b1e, 44a5467, be2f0b7. See 02-0{1,2,3}-SUMMARY.md. Visual e2e deferred to Alex.)
- [x] **Phase 3: Data Layer Refactor** — `storage.js` rewritten as async PB SDK wrapper preserving public API; all ~15 pages migrated to async with loading + error states; ProductionQueue as canary. (completed 2026-05-28)
- [x] **Phase 4: One-Shot Migration** — Server-side Node script imports Alex's localStorage snapshot to PB using stable `legacy_id` idempotency keys; dry-run mode; per-collection migration_log. (completed 2026-05-29)
- [x] **Phase 5: Roles + API Rule Hardening** — Full 5-rule matrix per collection; `funcionario` role wired; forge-owner and reassign-owner attacks blocked; per-role smoke tests committed. (completed 2026-06-02)
- [x] **Phase 6: Realtime on ProductionQueue** — `useRealtimeCollection` hook with canonical cleanup; `ProductionQueue.jsx` subscribed with `owner` filter; exactly 1 `/api/realtime` per tab verified. (completed 2026-06-03 — RT-02 in-browser sync deferred to infra: BACKLOG B-05, Cloudflare Tunnel SSE)
- [x] **Phase 7: Backup Automation + Restore Drill** — Cron calling `POST /api/backups`; off-host transfer; restore drill executed; runbook written. Can run parallel from end of Phase 1. (completed 2026-05-30)
- [x] **Phase 8: Cloudflare Access Cleanup** — SPEC §6.6 decided and implemented; redirect chain verified with `curl -v -L` terminating in ≤3 redirects. (completed 2026-06-03; removal executed 2026-05-26, see 08-VERIFICATION.md)

## Phase Details

### Phase 1: PocketBase Deploy + Schema + First Superuser

**Goal:** PocketBase reachable on druska with hardened deploy, all 8 collections (users + 7 data collections) defined as schema-as-code, and the public superuser-creation window closed.

**Depends on:** Nothing (first phase).

**Requirements:** INFRA-01, INFRA-02, INFRA-03, INFRA-04, INFRA-05, INFRA-06, INFRA-07, SCHEMA-01, SCHEMA-02, SCHEMA-03, SCHEMA-04, SCHEMA-05, SCHEMA-06, SCHEMA-07, SCHEMA-08

**Resolved decisions:**

- SPEC §6.2 — **No Cloudflare Access** on PB subdomain. Cloudflare DNS only (**grey-cloud**), Traefik termina TLS. `/_/` protegido por senha forte do superuser + **MFA TOTP** (PB v0.38). Sem buffering de SSE como bônus.
- SPEC §6.3 — **Scenarios shared** (sem `owner`). Catálogo único curado pelo admin; funcionario tem read-only nos scenarios.

**Success Criteria** (what must be TRUE):

  1. `curl https://pb-…/api/health` returns 200 from outside; container restarts automatically when killed.
  2. Unauthenticated `curl https://pb-…/_/` retorna a tela de login do superuser (NUNCA a tela "create first superuser"). MFA habilitado para o superuser.
  3. `curl -N -H "Authorization: $TOKEN" https://pb-…/api/realtime` flushes `id:`/`event:`/`data:` chunks within 2 seconds (Deploy gate — grey-cloud bypassa buffering).
  4. All 8 collections exist with `owner` where applicable (NOT on `scenarios`), `legacy_id`, `role`/`active` on users — visible via admin UI and matching files committed in `deploy/pocketbase/pb_migrations/`.
  5. Write-healthcheck: writing a record, restarting the container, and reading the record back succeeds (volume permissions correct, data persists).

**Plans:** 4 plans

- [x] 01-01-PLAN.md — Coolify deploy config (docker-compose.example.yml, README Initial Deploy, checks/01-health.sh) + [HANDOFF] container creation
- [x] 01-02-PLAN.md — Superuser bootstrap docs + checks/04-superuser-login-page.sh + [HANDOFF] docker exec superuser create
- [x] 01-03-PLAN.md — pb_migrations/1700000000_initial_schema.js (all 8 collections) + checks/05-schema-snapshot.sh + [HANDOFF] docker cp + restart — schema live, sqlite3-verified (see 01-03-SUMMARY)
- [x] 01-04-PLAN.md — checks/02-sse-flush.sh + checks/03-write-restart-read.sh + checks/run-all.sh + [HANDOFF] Cloudflare Tunnel route (deviation D1 — not grey-cloud) + Coolify Domain bind — Deploy Gate PASS against https://pb.institutosintonia.com.br (see 01-04-SUMMARY)

**Phase 1 status: COMPLETE.**

**UI hint:** no

---

### Phase 2: Frontend Auth (Login, RequireAuth, Logout, pb.js Singleton)

**Goal:** Users cannot reach any app route without authenticating against PocketBase; session survives refresh; expired tokens redirect cleanly; admin token blast radius is minimized.

**Depends on:** Phase 1 (need a reachable PB with a `users` collection and at least one user to log in as).

**Requirements:** AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, AUTH-07

**Success Criteria** (what must be TRUE):

  1. Unauthenticated user visiting any app route is redirected to `/login?next=<route>`; submitting valid email/password navigates to the original route.
  2. After login, hard-refreshing the browser keeps the user logged in (LocalAuthStore persists token); opening a second tab inherits the session.
  3. Logout button (in Layout) clears `pb.authStore` and redirects to `/login`; subsequent navigation requires re-login.
  4. Token expiry mid-session (e.g., admin TTL ≤1h elapsed) → next API call returns 401 → user is redirected to `/login?next=<current>` without a crash or blank screen.
  5. `src/lib/pb.js` is the single source of the PB client (grep confirms no `new PocketBase()` in components); Express response includes a `Content-Security-Policy` header that restricts script sources.

**Plans:**

- [x] 02-01-PLAN.md — pb.js singleton + helmet CSP foundation (a016b1e in prompt-factory)
- [x] 02-02-PLAN.md — Login.jsx + RequireAuth.jsx + App.jsx routing (44a5467)
- [x] 02-03-PLAN.md — Layout sidebar footer (Sair + email) + e2e verification (be2f0b7) — visual confirmation deferred to Alex

**Phase 2 status: COMPLETE** (visual e2e deferred per 02-03-SUMMARY D1).

**UI hint:** yes

---

### Phase 3: Data Layer Refactor (`storage.js` Wrapper + Page-by-Page Async)

**Goal:** The app reads and writes through PocketBase instead of localStorage; the public `storage.js` API is preserved; every page renders explicit loading and error states instead of crashing on undefined data.

**Depends on:** Phase 2 (storage relies on `pb.authStore.record.id` for owner injection; pages need `RequireAuth` to guarantee an authenticated session before fetching).

**Requirements:** DATA-01, DATA-02, DATA-03, DATA-04, DATA-05, DATA-06

**Success Criteria** (what must be TRUE):

  1. `src/lib/storage.js` exports the same names (`getCollection`, `addItem`, `updateItem`, `deleteItem`, `getById`) but all return Promises backed by the PB SDK; `setCollection` is no longer exported and all former callers have been refactored.
  2. All ~15 pages that consumed storage now show a loading indicator while fetching and a recoverable error state on failure (no "cannot read property of undefined" crashes under slow-3G throttling).
  3. `ProductionQueue.jsx` (the canary) renders correctly under React Strict Mode + slow-3G + navigation churn without stale-state warnings; the pattern used there is documented and applied mechanically across the other pages.
  4. `addItem`/`updateItem` for owned collections automatically inject `owner = pb.authStore.record.id` server-side without the page passing it explicitly; admin user can create+read+update+delete records end-to-end across all 7 data collections.
  5. An intentional throw inside any page is caught by a global `ErrorBoundary` and renders a fallback instead of a white screen; in-flight fetches abort cleanly on unmount via `AbortController`.

**Plans:** 7/7 plans complete

- [x] 03-01-PLAN.md — Foundation: pbError + useCollection + 4 state components + ErrorBoundary wrapped in Layout
- [x] 03-02-PLAN.md — Atomic flip: storage.js async rewrite + promptEngine async + delete seedData/expandData + App.jsx cleanup + ProductionQueue canary (D-09 smoke checkpoint)
- [x] 03-03-PLAN.md — List pages wave A: Personas, Pages, Outfits, TechnicalSpecs
- [x] 03-04-PLAN.md — List pages wave B: Scenarios, Speeches (AI bulk-add via Promise.all), GeneratedPrompts
- [x] 03-05-PLAN.md — Computed pages: Dashboard, ProductionCalendar
- [x] 03-06-PLAN.md — Form pages: PromptGenerator, BulkGenerator (Promise.all bulk write)
- [x] 03-07-PLAN.md — Phase smoke gate: final grep gates + 13-page CRUD smoke checkpoint

**UI hint:** yes

---

### Phase 4: One-Shot Migration Script (Alex's localStorage → PB)

**Goal:** Alex's existing localStorage data (~10 prompts, 160 scenarios, personas, pages) lives in PocketBase under his admin account, importable safely and re-runnable without producing duplicates.

**Depends on:** Phase 3 (script reuses `storage.js` write path / PB SDK with the same auth + owner-injection semantics, so the import behaves identically to in-app writes).

**Requirements:** MIGR-01, MIGR-02, MIGR-03, MIGR-04, MIGR-05

**Success Criteria** (what must be TRUE):

  1. Alex's localStorage snapshot is captured as a JSON file via DevTools BEFORE any cache-clear or device migration; the snapshot is stored in the repo or a known location.
  2. Running the migration script with `--dry-run` prints exactly the counts that would be created/skipped per collection and writes nothing to PB.
  3. Running the script for real imports the snapshot; admin sees ~10 prompts, 160 scenarios, all personas, all pages in PB with `owner = alex` and `legacy_id` populated.
  4. Re-running the script (or running it from a second device after it succeeded once) is a no-op — counts unchanged, no duplicates, log shows skipped items.
  5. The `migration_log` collection (or equivalent) records each completed run with collection, source_count, imported_count, completed_at — auditable after the fact.

**Plans:** 4/4 plans complete

- [x] 04-01-PLAN.md — Snapshot capture (checkpoint:human-action — DevTools JSON dump committed to deploy/migration/snapshot-alex.json)
- [x] 04-02-PLAN.md — Migration script: migrate.js + package.json + README.md (auto — all landmine guards, dry-run, orphan handling, audit log)
- [x] 04-03-PLAN.md — D-09 cleanup: remove generateId/isSeeded/markSeeded from storage.js (auto — sibling repo, atomic commit)
- [x] 04-04-PLAN.md — Execute: dry-run review + real run + idempotency verify (autonomous: false — gated on Alex approval)

**UI hint:** no

---

### Phase 5: Roles + API Rule Hardening

**Goal:** The two-role model (admin / funcionario) is enforced server-side by API rules; clients cannot forge or reassign `owner`; inactive users lose access without being deleted.

**Depends on:** Phase 4 (rules must be tested against real data — empty PB hides correctness; funcionario login against Alex's seeded prompts is the real test).

**Blocking decision:**

- SPEC §6.4 — Funcionario create rights on `generated_prompts` (recommended: allow create with `owner = @request.auth.id`)

**Requirements:** ROLES-01, ROLES-02, ROLES-03, ROLES-04, ROLES-05, ROLES-06, ROLES-07, ROLES-08, ROLES-09, ROLES-10

**Success Criteria** (what must be TRUE — Roles gate):

  1. Exported collections JSON shows all 5 rules (list/view/create/update/delete) explicitly set on every collection — no rule is silently empty/admin-only by accident.
  2. Automated smoke test: a funcionario token POSTing a record with `{owner: "<admin_id>", ...}` returns 403; same record with `{owner: "<funcionario_id>", ...}` (or no owner — auto-injected) succeeds.
  3. Automated smoke test: a funcionario token PATCHing one of its own records to set `owner` to another id returns 403; the same PATCH without changing owner succeeds.
  4. Setting a user's `active = false` via admin UI causes that user's subsequent API calls to fail (rules check `@request.auth.active = true`), without the user being deleted.
  5. Alex can create a new funcionario via PocketBase admin UI (`/_/`); the documented password-handoff flow works end-to-end; the new funcionario can log in and only sees the records they are entitled to (no admin's prompts leaking via list, view, or realtime).
  6. The shared, ownerless catalog (`outfits`, `speeches`) is access-controlled by role: a funcionario token's list/view of `outfits`/`speeches` returns only what their role/operation is entitled to — closing the Phase 10 carried-in gaps below.

**Carried-in security gaps (accepted in Phase 10, must close here):**

- **T-10-18** (Tampering) — `outfits` generated without `owner` (shared catalog) could leak across operations once a second login exists. Accepted in Phase 10 because the app is single-user today.
- **T-10-22** (Elevation of Privilege) — `speeches`/`outfits` generated without `owner` are visible to any authenticated user. Accepted in Phase 10 (roles not implemented; single-user today).
- **Root cause:** D-02 made `outfits`/`speeches` an ownerless shared catalog (`owner.required=false`); with no role scoping, a funcionario would see the whole catalog. **Trigger:** the moment the first funcionario login is created.
- **Fix path:** role-based API rules on `outfits`/`speeches` (or an operation/visibility field) so the shared catalog is scoped per role. Source: `.planning/phases/10-des-weukeriza-o-engine-de-gera-o-competitor-informed/10-SECURITY.md`.

**Plans:** 3/3 plans complete

- [x] 05-01-PLAN.md — Rules migration (1700000004_api_rules.js) + deploy/roles/ scaffold (rules.js, apply-rules.js, package.json, .env.example)
- [x] 05-02-PLAN.md — smoke-test.js (per-role Roles-gate assertions) + RUNBOOK.md + Layout.jsx role-based sidebar filter
- [x] 05-03-PLAN.md — Apply rules to prod (dry-run checkpoint → apply → smoke-test → evidence capture)

**UI hint:** yes

---

### Phase 6: Realtime on ProductionQueue

**Goal:** Status changes to `generated_prompts` made on one device appear on another device's ProductionQueue without refresh; the subscription is leak-proof under React Strict Mode and navigation churn.

**Depends on:** Phase 5 (realtime frames are filtered by the same API rules — testing realtime against unhardened rules produces silent drops and false debugging trails).

**Requirements:** RT-01, RT-02, RT-03, RT-04

**Success Criteria** (what must be TRUE):

  1. `src/lib/realtime.js` exports `useRealtimeCollection(name, {filter})` using the canonical cleanup pattern (cancelled flag + unsub Promise) that survives React Strict Mode double-invocation and Vite HMR.
  2. `ProductionQueue.jsx` subscribes to `generated_prompts` with `filter` scoped to the current user's owner — changing a prompt's status on Device A (logged in as Alex) appears on Device B (same Alex session) within ~2 seconds.
  3. Opening DevTools → Network → EventStream after navigating ProductionQueue → Calendar → ProductionQueue five times shows exactly 1 `/api/realtime` connection per tab (no subscription leak).
  4. A funcionario subscribed to `generated_prompts` does NOT receive events for records they cannot list (server-side filter by API rule, not just client-side filter).

**Plans:** 2/3 plans executed
Plans:
**Wave 1**

- [x] 06-01-PLAN.md — useRealtimeCollection hook (src/lib/realtime.js) — RT-01

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 06-02-PLAN.md — ProductionQueue.jsx wiring + deploy/realtime/smoke-test.js — RT-02, RT-03

**Wave 3** *(blocked on Wave 2 completion)*

- [ ] 06-03-PLAN.md — Prod verification: smoke-test run + DevTools RT-03 checkpoint — RT-01, RT-02, RT-03

**UI hint:** yes

---

### Phase 7: Backup Automation + Restore Drill

**Goal:** `/pb_data` is automatically backed up using SQLite's online backup API (never raw `cp`), the backup file lives off-host, and a tested restore procedure exists so backups are real, not theoretical.

**Depends on:** Phase 1 (needs `/pb_data` volume + admin token). **Can run in parallel from end of Phase 1** — does not block any frontend phase.

**Blocking decision:**

- SPEC §6.5 — Backup destination + frequency (recommended: daily off-host rsync to Alex's laptop + hourly on-host snapshot via PB `/api/backups`)

**Requirements:** OPS-01, OPS-02, OPS-04, OPS-05 (OPS-03 off-host transfer DEFERRED to next milestone — tech debt B-04)

**Success Criteria** (what must be TRUE — Restore drill gate):

  1. Cron (Coolify or host-level) calls `POST /api/backups` on the documented schedule with a stored admin token; resulting zip lands in the `/pb_data/backups/` directory.
  2. ~~Off-host transfer~~ **DEFERRED to next milestone (§6.5 decision, 2026-05-29 — tech debt B-04).** This milestone delivers **on-host** backups only: the zip lands in `/app/pb_data/backups/` (verified via `GET /api/backups`); no backup mechanism uses raw `cp` of `data.db`. Off-host copy (rsync to the artur server) is documented as a known gap in RUNBOOK.md + BACKLOG.md B-04.
  3. Restore drill executed at least once: a backup file is restored to a scratch PocketBase container, `sqlite3 data.db "PRAGMA integrity_check"` returns `ok`, the app boots against that container, and lists return Alex's data.
  4. A runbook (`deploy/backup/RUNBOOK.md` or equivalent) documents where backups are, how to restore, frequency, retention, and how to re-run the restore drill.

**Plans:** 3/3 plans complete
Plans:

- [x] 07-01-PLAN.md — Configure PB native backup cron (PATCH /api/settings) + host cron script + check 06-backup-exists.sh
- [x] 07-02-PLAN.md — Restore drill: scratch container + PRAGMA integrity_check + data verification
- [x] 07-03-PLAN.md — Runbook (deploy/backup/RUNBOOK.md) + §6.5 decision documented + B-04 deferred gap

**UI hint:** no

---

### Phase 8: Cloudflare Access Cleanup

**Goal:** The legacy Cloudflare Access layer on the app subdomain is either deliberately retained (with documented double-login UX) or cleanly removed (with verified non-looping redirects); the PB admin UI stays gated.

**Depends on:** Phases 1, 2, 5, 7 (PB auth must work end-to-end and backups must exist before relaxing the outer security layer — otherwise a misconfig = lockout or data loss).

**Blocking decision:**

- SPEC §6.6 — Keep Access in front of the app post-auth, or remove

**Requirements:** CFA-01, CFA-02, CFA-03

**Success Criteria** (what must be TRUE):

  1. SPEC §6.6 decision is documented in PROJECT.md Key Decisions with rationale; Cloudflare config screenshots are stored in the repo or planning folder.
  2. If Access is removed from the app: `curl -v -L https://prompt-factory.…/` from a non-authenticated client terminates within ≤3 redirects, lands on `/login`, and no `ERR_TOO_MANY_REDIRECTS` occurs.
  3. If Access is retained: the double-login flow (Access challenge → PB login) is documented for Alex and funcionarios, and Access on `/_/*` of the PB subdomain remains in place.
  4. Admin UI on PB subdomain remains gated by Cloudflare Access on `/_/*` only (unchanged from Phase 1); `/api/*` continues to respond to the SPA without Access intercepting it.

**Plans:** 4 plans

- [x] 08-01-PLAN.md — Pre-change snapshot: snapshots/ directory + 3 CF Access screenshots/UUID (HANDOFF) + BEFORE curl baseline in 08-CFA-REMOVAL-LOG.md
- [x] 08-02-PLAN.md — [HANDOFF] Alex unbinds hostname + deletes CF Access application in Cloudflare Zero Trust; PB subdomain integrity guard
- [x] 08-03-PLAN.md — AFTER curl + PB /api/health + /_/ guard probes appended to 08-CFA-REMOVAL-LOG.md; [HANDOFF] Alex incognito browser login
- [x] 08-04-PLAN.md — Documentation closeout: PROJECT.md §Key Decisions §6.6 + STATE.md Pending Decisions + REQUIREMENTS.md traceability for CFA-01/02/03

**UI hint:** no

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. PocketBase Deploy + Schema + First Superuser | 0/4 | In progress — plan 01-01 waiting on handoff | - |
| 2. Frontend Auth | 0/0 | Not started | - |
| 3. Data Layer Refactor | 7/7 | Complete   | 2026-05-28 |
| 4. One-Shot Migration | 4/4 | Complete   | 2026-05-29 |
| 5. Roles + API Rule Hardening | 3/3 | Complete   | 2026-06-02 |
| 6. Realtime on ProductionQueue | 2/3 | In Progress|  |
| 7. Backup Automation + Restore Drill | 3/3 | Complete   | 2026-05-30 |
| 8. Cloudflare Access Cleanup | 0/0 | Not started | - |
| 9. Motor de geração de falas ancorada em concorrente | 3/3 | Complete   | 2026-05-29 |
| 10. Des-Weukerização + Engine de Geração Competitor-Informed | 6/6 | Complete   | 2026-05-31 |

## Pre-Launch Gates (must pass before declaring v1 done)

1. **Deploy gate (end of Phase 1):** SSE flushes within 2s via `curl -N` (grey-cloud, no buffering); `/_/` retorna tela de login do superuser (não a tela de create); first superuser existe com MFA habilitado; write-healthcheck passa; dados sobrevivem restart do container.
2. **Roles gate (end of Phase 5):** Funcionario cannot forge `owner` on create; cannot reassign `owner` on update; all 5 rules explicitly set per collection; per-role smoke tests pass.
3. **Restore drill (end of Phase 7):** Backup restored to scratch container; `PRAGMA integrity_check` returns `ok`; app boots against the restored DB; lists return data.

## Phase Ordering Rationale

- **Phases 1→2→3→4 are a hard chain.** Each strictly depends on the previous (PB existing → user to log in as → authStore for storage → migrated data).
- **Phase 5 (roles) is intentionally after Phase 4 (migration)** so rules are tested against real data; a funcionario login against an empty PB reveals nothing about rule correctness.
- **Phase 6 (realtime) is after Phase 5 (rules)** because realtime is filtered by API rules — testing realtime against broken rules produces silent drops and false debugging trails.
- **Phase 7 (backup) is parallelizable from end of Phase 1.** It depends only on `/pb_data` existing and an admin token, not on any frontend work.
- **Phase 8 (CF Access) is last** — flipping Access off before PB auth is solid = lockout; flipping it off after backups exist = clean redundancy removal with rollback.

### Phase 9: Motor de geração de falas ancorada em concorrente

**Goal:** As a operador do prompt-factory, I want to gerar falas novas ancoradas em hooks de concorrente que comprovadamente viralizam, so that meus Reels engajem mais sem copiar conteúdo de ninguém.
**Mode:** mvp
**Requirements**: TBD
**Depends on:** Phase 4 (app PocketBase no ar com storage async + dados migrados; fases 5-8 não são pré-requisito). Slice MVP: collection `competitor_refs` + import do dataset pronto (331+48 refs) + feature "Gerar com IA com contexto de concorrente" em Speeches (gera falas NOVAS, não copia). Adiado p/ fases novas: personas próprias; modal "Importar Concorrente" + geração de Scenarios.
**Plans:** 3/3 plans executed

Plans:

- [x] 09-01-PLAN.md — Migration schema competitor_refs + extração dataset JSON (373 refs)
- [x] 09-02-PLAN.md — Script de import idempotente + execução em produção (373 refs)
- [x] 09-03-PLAN.md — Extensão backend /api/generate-speeches + Speeches.jsx com contexto de concorrente

**Phase 9 status: COMPLETE.** (verificado em prod 2026-05-29 — falas geradas novas/espanhol/0 cópias; ver 09-VERIFICATION.md)

---

### Phase 10: Des-Weukerização + Engine de Geração Competitor-Informed

**Goal:** As a operador do prompt-factory, I want toda a geração (cenários, falas, legendas) rodar sobre assets próprios filtrados por arquétipo e ancorados em padrões estruturados do concorrente de sucesso, so that os Reels parem de misturar conteúdo legado do Weuker com personas novas e ganhem qualidade consistente.
**Mode:** standard
**Requirements**: TBD
**Depends on:** Phase 9 (competitor_refs importados + geração AI de speeches já no ar) e B-01/B-02 (11 personas próprias P01–P11 ativas; geração own-first de cenários). Não depende das fases 5/6/8.

**Decisões travadas (sessão 2026-05-30, não reabrir):**

- **Estratégia HÍBRIDA:** apagar legado morto-óbvio já (10 personas americanas `inactive` + revisar destino dos scenarios/outfits ligados a elas), depois subir o engine e regenerar.
- **Modelo CATÁLOGO COMPARTILHADO + FILTRO:** scenarios/outfits/speeches viram pool global tageado por compatibilidade de arquétipo/tom; a geração filtra o pool por persona. `persona_id` passa a opcional/legado.
- **Concorrente: usar os 373 refs atuais + ESTRUTURAR** (1 fonte "Corazones que Conectan"; não coletar mais): extrair padrões (hooks, CTAs, gatilhos de comentário, arco emocional) e injetar sinal estruturado em scenarios + speeches + captions; matar o caminho de captions hardcoded em `promptEngine.js`.

**Escopo (4 frentes):**

1. Limpeza barata: desvincular + inativar ~15 scenarios + ~17 outfits ligados às 10 personas americanas (D-06).
2. Schema: campo archetype (select, 11 valores) em personas/scenarios/outfits/speeches.
3. Engine: destilar 373 refs → style-guide JSON + injetar nos 4 endpoints + remover captionTemplates + filtro por archetype no promptEngine.js + catálogo compartilhado (storage.js).
4. Regeneração do pool competitor-informed até o piso D-09 por arquétipo + inativação do legado Weuker.

**Plans:** 6/6 plans complete

- [x] 10-01-PLAN.md — Migration JSVM archetype (4 collections) + deploy no container prod
- [x] 10-02-PLAN.md — Destilação dos 373 refs → competitor-style-guide.json (script + execução)
- [x] 10-03-PLAN.md — Limpeza legado: cleanup-legacy.js (D-06 — assets das personas americanas)
- [x] 10-04-PLAN.md — Engine backend: server.js (style-guide injection + /api/generate-outfits) + storage.js (OWNED) + promptEngine.js (archetype filter + remove captionTemplates)
- [x] 10-05-PLAN.md — Frontend: Scenarios.jsx (archetype model) + Speeches.jsx (remove refs fetch) + Outfits.jsx (modal AI)
- [x] 10-06-PLAN.md — Backfill personas + regeneração pool por arquétipo + inativação legado Weuker

**Phase 10 status: COMPLETE (6/6 plans executed 2026-05-31 — engine competitor-informed em prod, pool por arquétipo no piso D-09, legado Weuker inativado).**

---
*Roadmap defined: 2026-05-24*
*Last updated: 2026-06-01 — Phase 5 plans drafted (3 plans, 2 waves)*
