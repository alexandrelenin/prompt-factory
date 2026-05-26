# Project Research Summary

**Project:** prompt-factory-db (PocketBase migration for prompt-factory)
**Domain:** Self-hosted BaaS (PocketBase + SQLite) backing a React+Vite SPA, single-tenant multi-user (Alex + 1-4 funcionarios), deployed on Coolify behind Cloudflare
**Researched:** 2026-05-24
**Confidence:** HIGH

## Executive Summary

This is a persistence migration of an already-shipped React+Vite SPA from browser `localStorage` to a real backend. The four researchers converged decisively on PocketBase v0.38.x + JS SDK v0.27.x deployed via Coolify's `ghcr.io/coollabsio/pocketbase` image with a named volume at `/app/pb_data`, leaving the existing Express OpenAI proxy untouched. The SPA talks to PocketBase directly for data and to Express only for OpenAI — there is no BFF, no data proxy. The single load-bearing frontend decision is to preserve the public signature of `src/lib/storage.js` (`getCollection / addItem / updateItem / deleteItem`) and swap the implementation to async PB SDK calls, so the ~15 page diff stays mechanical (add `async`/`await` + loading/error states) rather than structural.

Authorization lives in PocketBase API rules (filter expressions per collection x per operation), NOT in the SPA. The role model is binary (`admin`, `funcionario`) on the built-in `users` collection, with an `owner` relation on every owned collection and an `active` boolean for soft-disable. Realtime is SSE (not WebSocket — a common misconception) and v1 only subscribes on `ProductionQueue` via a `useRealtimeCollection` hook; everything else stays fetch-on-mount. The migration of Alex's existing localStorage (~10 prompts, 160 scenarios, personas, pages) is a strictly one-shot operation that must be idempotent via stable `legacy_id` keys — and is safer as a server-side Node script than as an in-app `/admin/migrate` page.

The risk profile is dominated by five well-documented PocketBase footguns: (1) clients forging `owner` on create because the rule didn't pin it to `@request.body.owner = @request.auth.id`; (2) the five-rule matrix (list/view/create/update/delete) being filled inconsistently, producing 404-vs-empty-list confusion; (3) Cloudflare buffering PocketBase's SSE realtime stream so events appear to "not work" in prod; (4) the `/_/` admin UI being publicly reachable before the first superuser is created (CVE-2024-31218 surface); and (5) naive `cp` backups of SQLite in WAL mode producing corrupted-on-restore archives. Every one of these has a known, cheap prevention — but skipping any of them invalidates v1.

## Key Findings

### Recommended Stack

PocketBase 0.38.2 (single Go binary, SQLite, admin UI at `/_/`, realtime SSE, auth + API rules) on Coolify via the maintained `ghcr.io/coollabsio/pocketbase:0.38.2` image (pinned tag, port 8080, named volume at `/app/pb_data`, baked-in `/api/health`). Frontend adds exactly one runtime dependency: the official `pocketbase` JS SDK v0.27.0. No TanStack Query, no Zustand, no SWR — the SDK's `LocalAuthStore` + `getFullList` + `subscribe` are sufficient for ~15 pages with realtime on one screen.

**Core technologies:**
- **PocketBase 0.38.2 server** — auth + collections + API rules + realtime + admin UI in one binary. Pin the image tag (pre-1.0, minor versions break).
- **pocketbase JS SDK ^0.27.0** — single shared instance in `src/lib/pb.js`; never construct per-component.
- **coollabsio/pocketbase Docker image** — Coolify-maintained, auto-rebuilt daily, alpine, multi-arch, healthcheck on `/api/health` on port 8080.
- **Coolify (existing)** — Traefik terminates TLS; PB serves plain HTTP on 8080; named volume `pb-promptfactory-data` mounted at `/app/pb_data`.
- **Schema-as-code via `pb_migrations/`** — every schema change committed in git; admin UI used to design then export, never as the production source of truth.

Express (`api/server.js`) stays untouched as OpenAI proxy. React 18 / Vite 6 / Tailwind 3 / React Router 6 / lucide-react / date-fns / uuid all remain.

### Expected Features

The CRUD UI for pages/personas/scenarios/outfits/technical_specs/speeches/generated_prompts + Production Queue + Calendar already exists and ports as-is. v1 adds the new layer PocketBase introduces: auth, sessions, roles, multi-device sync, admin ops, data lifecycle.

**Must have (table stakes — broken without these):**
- Login screen (email/senha) + `RequireAuth` route wrapper + Logout button + session persistence (PB SDK default)
- Schema deployed with `owner` on every owned collection + `role`/`active` on users
- API rules per SPEC §5.3 (server-side enforcement — frontend hiding is UX only)
- `storage.js` rewritten as PB SDK wrapper preserving the public API; loading + error states on all ~15 pages
- 401 handler → redirect to `/login`
- Migration script (one-shot, idempotent via stable `legacy_id`)
- PocketBase admin UI documented for Alex (create funcionarios, reset passwords, edit data)
- Automated backup of `/pb_data` (PB `/api/backups` or `sqlite3 .backup`, off-host)
- Active/inactive flag enforced in rules
- Role-aware UI (hide buttons funcionario can't use)

**Should have (cheap differentiators, fold into v1 if slack):**
- Realtime subscription on ProductionQueue (`generated_prompts`) via `useRealtimeCollection` — THE differentiator vs localStorage
- WS connection indicator in header
- Self-service password change page
- `owner.name` shown on lists when admin views funcionario data

**Defer (v2+, explicitly excluded per SPEC §4):**
- OAuth / 2FA / email-based password reset / self-service signup
- Audit UI / multi-tenancy / public API / PWA / offline / optimistic UI everywhere

### Architecture Approach

Two-container topology, one frontend: Container A (existing Express) serves the SPA build and proxies OpenAI; Container B (new PocketBase) owns auth + data + realtime + admin UI. They never talk to each other. The SPA hits PocketBase directly for data (over HTTPS REST + SSE) and Express only for OpenAI calls.

**Major components:**
1. **PocketBase container** — auth, all CRUD, API rule enforcement, realtime SSE, admin UI at `/_/`, backup source. SQLite at `/app/pb_data/data.db`.
2. **Express container (unchanged)** — serves `dist/` + `/api/generate-speeches` + `/api/generate-captions` + `/api/health`. Anonymous OpenAI relay. Does NOT touch PocketBase.
3. **`src/lib/pb.js`** (new) — singleton `PocketBase` client + `authStore.onChange` + boot-time `authRefresh()`.
4. **`src/lib/storage.js`** (refactored) — same public API, async PB SDK calls inside, auto-injects `owner` on writes.
5. **`src/lib/auth.js`** (new) — login/logout/`RequireAuth` route guard with `?next=` preservation.
6. **`src/lib/realtime.js`** (new) — `useRealtimeCollection(name, {filter})` hook with proper cleanup (cancelled flag + unsub Promise).
7. **`pages/Login.jsx` + `pages/admin/Migrate.jsx`** (new) + 15 existing pages modified to be async.
8. **`deploy/pocketbase/pb_migrations/`** (new) — schema-as-code, one migration per collection.

### Critical Pitfalls

1. **Client forges `owner` on create.** Default-feeling create rule `@request.auth.id != ""` lets a funcionario POST `{owner: "<admin_id>", ...}` and escalate. Fix: every owned collection's create rule must include `@request.body.owner = @request.auth.id`; update rule must include `@request.body.owner:isset = false`. Add a per-role smoke test.
2. **List vs view rule mismatch.** Five separate rules per collection; empty = admin-only (NOT public). Asymmetric responses (list returns `[]`, view returns 404) hide the cause. Fix: fill all five rules explicitly per collection; export collections JSON and diff.
3. **Cloudflare buffers PocketBase SSE realtime.** PB realtime is Server-Sent Events, not WebSocket. CF proxies buffer `text/event-stream` (~100KB threshold, 100s idle). Fix: set `X-Accel-Buffering: no`, enable CF's "WebSockets" toggle (also affects SSE), disable caching on `/api/realtime`; verify with `curl -N` showing chunks within 2s; fallback is grey-clouding the PB subdomain.
4. **`/_/` publicly reachable before first superuser exists.** PB shows a "create first superuser" form to anyone — CVE-2024-31218 surface. Fix: create superuser via container shell BEFORE attaching DNS; gate `/_/*` behind Cloudflare Access in prod; enable v0.38 superuser IP allowlist + MFA.
5. **SQLite WAL backup via raw `cp` corrupts.** WAL means writes live in `data.db-wal` until checkpoint. Naive `cp` produces torn reads / inconsistent restores. Fix: use PB's `POST /api/backups` (SQLite online backup API) or `sqlite3 .backup`; off-host the resulting zip; restore drill is mandatory before declaring backup done.

Additional high-severity pitfalls carried forward into roadmap: localStorage XSS exposure of admin token (short admin TTL + CSP), schema renames breaking the cached SPA (migrations-only policy + two-phase renames), migration script duplicates (idempotency via `legacy_id` + per-collection `migration_log`), realtime subscription leak under React Strict Mode + HMR (canonical `useEffect` cleanup pattern), Coolify volume permission mismatch (mount directory not file, write-healthcheck), Cloudflare Access redirect loop (scope Access to `/_/*` only), PB rate limiter blocking SPA burst (set "User IP proxy headers" to `CF-Connecting-IP`), async refactor races (`AbortController` + ErrorBoundary + slow-3G testing, ProductionQueue first as canary).

## Implications for Roadmap

The four researchers converged on a strict build order. This is not negotiable for the hard chain (Phases 1→2→3→4); subsequent phases have more flexibility.

### Mandatory Build Order

**PB up → schema → auth (admin first) → storage.js wrapper → migration script → roles + rules → realtime → backup → CF Access cleanup.**

Each phase has hard prerequisites; deviating produces debugging hell (e.g., enabling realtime before roles means misconfigured API rules silently drop WS frames; adding funcionario role before migration means rules tested against empty data).

### Suggested Phases

#### Phase 1: PocketBase deploy + schema + first superuser
**Rationale:** Nothing downstream works without a reachable PB and collections to talk to. Establish schema-as-code (`pb_migrations/`) from day one to prevent dev/prod drift. Create first superuser BEFORE attaching DNS — closes the public account creation window.
**Delivers:** PB container running on druska/Coolify with named volume; all 8 collections (users, pages, personas, scenarios, outfits, technical_specs, speeches, generated_prompts) with `owner` + `role` + `active` fields; first superuser; pinned image tag; `pb_migrations/` committed.
**Avoids:** Pitfalls #3 (CF SSE buffering — validate with `curl -N`), #4 (public admin UI — superuser created pre-DNS, Access on `/_/*`), #6 (schema drift — migrations-only from day one), #9 (Coolify volume perms — write-healthcheck), #12 (rate limiter — set CF-Connecting-IP proxy header).
**Pre-launch gate:** Deploy gate — `curl -N /api/realtime` flushes within 2s; unauth curl to `/_/` returns CF Access challenge not the create-superuser form; write-healthcheck passes; data survives container restart.
**Blocking decisions:** SPEC §6.2 (Cloudflare Access scope — hybrid `/_/*` only recommended) and SPEC §6.3 (scenarios shared vs per-user — affects whether scenarios collection has `owner`).

#### Phase 2: Frontend auth (Login, RequireAuth, Logout, pb.js singleton)
**Rationale:** Auth is dependency for every subsequent frontend phase. Must precede data refactor so `storage.js` can rely on `pb.authStore.record.id`. Smoke-test API rules end-to-end via curl/admin UI before any frontend work to catch rule typos cheaply.
**Delivers:** `src/lib/pb.js` singleton; `src/lib/auth.js`; `Login.jsx`; `RequireAuth.jsx`; logout button in Layout; CSP header from Express; short admin token TTL (≤1h) with auto-refresh.
**Avoids:** Pitfall #5 (localStorage XSS — short TTL + CSP).

#### Phase 3: Data layer refactor (storage.js wrapper + page-by-page async)
**Rationale:** Biggest mechanical refactor. Must precede migration script so the script uses the same write path as the app. ProductionQueue.jsx is the canary — refactor it first, document the pattern, then apply mechanically to 14 other pages.
**Delivers:** `storage.js` rewritten as PB SDK wrapper preserving public API; all ~15 pages async with loading + error states; AbortController + ErrorBoundary; `setCollection` callers refactored to specific add/update/delete calls; `generateId` deprecated.
**Avoids:** Pitfall #13 (async refactor races — slow-3G testing on ProductionQueue first).

#### Phase 4: One-shot migration script (Alex's localStorage → PB)
**Rationale:** Must happen after Phase 3 (uses `storage.addItem`) but before roles harden (Phase 5) so rules are tested against real data, and before any real use so we don't double-enter. Recommend server-side Node script reading a JSON export of Alex's localStorage rather than in-app `/admin/migrate` page — removes "which browser do I run it from" question.
**Delivers:** Migration script with stable `legacy_id` idempotency keys; per-collection `migration_log`; dry-run mode; PB v0.22+ `/api/batch` enabled for transactional batches; Alex's ~10 prompts + 160 scenarios + personas + pages imported with `owner = alex`.
**Avoids:** Pitfall #7 (duplicate import — idempotency keys + migration_log).

#### Phase 5: Roles (funcionario) + API rule hardening
**Rationale:** Rules tightened after the happy path works as admin. Trying to write rules for two roles before the single-role path works is debugging hell. Need real data in PB to test rules against.
**Delivers:** Full API rule matrix per SPEC §5.3 on all collections (list/view/create/update/delete each filled explicitly); `@request.body.owner = @request.auth.id` on create; `:isset = false` on update; `users.create` rule locked to admin (disable public signup); `active = true` checked in rules; role-aware UI hiding; per-role smoke tests committed.
**Avoids:** Pitfalls #1 (forged owner), #2 (rule matrix mismatch).
**Pre-launch gate:** Roles gate — automated test: funcionario POST with foreign `owner` returns 403; exported collections JSON shows all 5 rules per collection explicitly set; funcionario list+view round-trip works on own records, 403s on others.
**Blocking decision:** SPEC §6.4 (funcionario can create prompts — determines whether `generated_prompts` create rule for funcionario is `@request.auth.id != ""` (yes) or `@request.auth.role = "admin"` (no, only operate)).

#### Phase 6: Realtime on ProductionQueue
**Rationale:** Pure additive enhancement. Must come after Phase 5 because WS frames are filtered server-side by the same API rules — misconfigured rule silently drops legitimate events, masking the bug.
**Delivers:** `src/lib/realtime.js` with `useRealtimeCollection` hook (canonical async cleanup pattern); ProductionQueue subscribes to `generated_prompts` with `filter` (so PB sends only relevant events, not whole-collection broadcast); React Strict Mode tested.
**Avoids:** Pitfall #8 (subscription leak — DevTools shows exactly 1 `/api/realtime` per tab after navigating).

#### Phase 7: Backup automation + ops
**Rationale:** Independent of frontend work but should not ship to production use until backups exist. Can start as early as Phase 1 finishes and run in parallel.
**Delivers:** Cron calling `POST /api/backups` (PB's SQLite online backup) with stored admin token; resulting zip rsynced off-host (Alex's laptop or S3-compatible bucket); RPO ≤24h, RTO ≤1h; documented runbook.
**Avoids:** Pitfall #10 (WAL corruption — use PB's backup API, never raw `cp`).
**Pre-launch gate:** Restore drill — at least one backup file restored to a scratch container, `PRAGMA integrity_check` returns `ok`, app boots and lists data. Untested backup = no backup.
**Blocking decision:** SPEC §6.5 (backup destination + frequency — recommend daily off-host, hourly on-host snapshot).

#### Phase 8: Cloudflare Access cleanup (SPEC §6.6)
**Rationale:** Decided last to avoid lockout. Once PB auth gates the app, Access on the app subdomain becomes redundant; Access on `/_/*` of PB subdomain stays.
**Delivers:** Documented decision on whether app subdomain keeps CF Access or drops it; CF config screenshots; redirect chain verified with `curl -v -L` terminating in ≤3 redirects.
**Avoids:** Pitfall #11 (redirect loop — Access scoped to `/_/*` only).

### Phase Ordering Rationale

- Phases 1→2→3→4 are a hard chain. Each strictly depends on the previous (PB existing → user to log in as → authStore for storage → migrated data).
- Phase 5 (roles) intentionally after Phase 4 (migration) so rules are tested against real data, and a funcionario login reveals correctness against actual seeded scenarios + Alex's prompts.
- Phase 6 (realtime) after Phase 5 (rules) because realtime is filtered by API rules — testing realtime against broken rules produces silent drops and false debugging trails.
- Phase 7 (backup) is parallelizable from Phase 1's completion onward.
- Phase 8 (CF Access) last — flipping Access off before PB auth works = lockout; flipping it off after = clean redundancy removal.

### Pre-Launch Gates

Three mandatory gates that must pass before declaring v1 done:

1. **Deploy gate (end of Phase 1):** SSE flushes within 2s via `curl -N`; admin UI not publicly reachable; first superuser exists; write-healthcheck passes; data survives container restart.
2. **Roles gate (end of Phase 5):** Funcionario cannot forge `owner` on create; cannot reassign `owner` on update; all 5 rules explicitly set per collection; per-role smoke tests pass.
3. **Restore drill (end of Phase 7):** Backup restored to scratch container; `PRAGMA integrity_check` ok; app boots; lists return data.

### SPEC §6 Open Decisions (block specific phases)

| Decision | Blocks | Recommendation |
|----------|--------|----------------|
| §6.2 Cloudflare Access scope | Phase 1 (deploy) | Hybrid: Access on `/_/*` only; `/api/*` open for SPA. Avoids redirect loops and SDK breakage. |
| §6.3 Seeds shared vs per-user fork | Phase 1 (schema) | Shared (no `owner` on scenarios) is simpler for v1 with 1-2 funcionarios; per-user fork is correct long-term but adds bulk-import-on-user-creation feature. |
| §6.4 Funcionario create rights on `generated_prompts` | Phase 5 (roles) | Allow create with `owner = @request.auth.id` (funcionario operates own pipeline) — cleaner UX, no in-app role-shaped exception paths. |
| §6.5 Backup destination + frequency | Phase 7 (backup) | Daily off-host (rsync to Alex's laptop) + hourly on-host snapshot via PB `/api/backups`. |

Also pending but lower-priority: §6.1 (subdomain naming — recommend `pb-promptfactory.institutosintonia.com.br` project-scoped to avoid forced multi-tenancy later), §6.6 (Access on app post-auth — decided in Phase 8).

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1 (deploy):** Cloudflare SSE buffering specifics on Coolify+Traefik combo; coollabsio image's exact env var surface vs official PB image; whether v0.38 superuser IP allowlist plays well with druska's dynamic IP for cron.
- **Phase 5 (roles):** Exact rule expressions for the §6.3 / §6.4 chosen options; whether PB has per-collection token TTL.
- **Phase 7 (backup):** Specific cron-via-Coolify pattern + secret storage for admin token used by backup cron.

Phases with standard patterns (skip extra research-phase): 2, 3, 4, 6, 8.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | PB releases page, Coolify image repo, official docs, SDK README all cross-verified. Pre-1.0 nature flagged via explicit tag pinning. |
| Features | HIGH | SPEC §3/§4 explicitly bound the scope; PB capabilities verified against official docs; no speculative features in v1. |
| Architecture | HIGH | Context7 + PocketBase docs + actual source code reviewed. Two-container topology directly from SPEC. |
| Pitfalls | HIGH for PB rules / SQLite WAL / SSE behavior / CVE surface; MEDIUM for specific Coolify volume quirks and exact Cloudflare Access loop modes. All HIGH-impact pitfalls cite official docs or maintainer responses. |

**Overall confidence:** HIGH

### Gaps to Address

- SPEC §6.2 / §6.3 / §6.4 / §6.5 decisions outstanding — recommendations made above but Alex must confirm before respective phases ship. Flag for REQUIREMENTS.md.
- Migration source-of-truth window — Alex's localStorage must be exported (JSON dump via DevTools) before any new browser cache-clear or device migration. Recommend a one-line "snapshot now" step at start of Phase 4.
- Funcionario onboarding workflow — PB admin UI handles user creation, but the password-handoff mechanism (in-person? Signal? temp password + force change on first login?) is undocumented. Decide at Phase 5.
- Two-tab session behavior — default `LocalAuthStore` syncs across tabs. Document for Alex so he doesn't think it's a bug.
- PB version upgrade policy post-launch — pre-1.0 minor versions have broken APIs. Decide cadence.

## Sources

### Primary (HIGH confidence)
- Context7 `/pocketbase/pocketbase` and `/pocketbase/js-sdk` — API surface, versions, auth store, subscribe semantics
- Context7 `/websites/pocketbase_io` — API rules syntax verbatim
- https://pocketbase.io/docs/ — API rules, auth, realtime (SSE), going-to-production, JS migrations
- https://github.com/pocketbase/pocketbase/releases — v0.38.2 latest stable
- https://github.com/pocketbase/js-sdk/releases — v0.27.0 latest SDK
- https://github.com/coollabsio/pocketbase + Dockerfile — port 8080, alpine, healthcheck
- https://coolify.io/docs/services/pocketbase + persistent-storage docs
- PocketBase GitHub discussions #248, #488, #1720, #2481, #2702, #3162, #3297, #3701, #4805, #5814, #6838
- SQLite docs: WAL, "how to corrupt a database"
- Cloudflare docs: HTTP+SSE, SSE buffering thread, SSL/TLS too-many-redirects
- Coolify issue #5337
- /home/alex/projects/prompt-factory/src/lib/storage.js and api/server.js
- /home/alex/projects/prompt-factory-db/SPEC.md §3/§4/§5/§6, PROJECT.md

### Secondary (MEDIUM confidence)
- coolify.io stub page on PB service template (cross-verified via coollabsio repo)
- DEV community / blog posts on PB API rules and SQLite backup strategies
- pocketbase-typegen and pocketbase-import community tools
- JWT storage best-practices articles

### Tertiary (LOW confidence)
- Industry-pattern knowledge for small internal-tool SaaS conventions

---
*Research completed: 2026-05-24*
*Ready for roadmap: yes*
