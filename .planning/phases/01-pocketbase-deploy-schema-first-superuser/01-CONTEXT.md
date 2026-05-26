# Phase 1: PocketBase Deploy + Schema + First Superuser - Context

**Gathered:** 2026-05-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Stand up a reachable, hardened PocketBase instance on Coolify (druska) with all 8 collections defined as schema-as-code in `deploy/pocketbase/pb_migrations/`, and close the public superuser-creation window before DNS is attached. Delivers the Deploy gate (curl health 200; `/_/` returns superuser login screen, never the "create first superuser" screen; SSE flushes within 2s; write-restart-read survives container restart).

Out of scope this phase: frontend auth (Phase 2), data layer refactor (Phase 3), data migration (Phase 4), per-collection API rules / roles (Phase 5), realtime (Phase 6), backup automation (Phase 7), Cloudflare Access cleanup on the app (Phase 8).

</domain>

<decisions>
## Implementation Decisions

### Subdomain (resolves SPEC §6.1)
- **D-01:** PocketBase subdomain is `pb.institutosintonia.com.br` (generic, reusable for other PocketBase projects later). ⚠ Implication: if a second project ever shares this PB instance, collection names must use a per-project prefix (e.g., `pf_pages`, `alm_x`). For v1 (only prompt-factory), no prefix is required. If isolation becomes necessary later, separation = downtime + SPA reapontamento.

### Schema Authoring Workflow
- **D-02 (revised 2026-05-24 after plan-check):** The **initial** schema-as-code ships as a **hand-authored JS migration** at `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js`, since all 8 collection shapes are already known from `prompt-factory/src/lib/storage.js` + `seedData.js` — the admin-UI round-trip adds no signal for the first migration. **Subsequent** schema changes follow the original D-02 flow: edit in admin UI → export via `pocketbase migrate collections` → commit. The exported snapshot remains the source of truth in git. The README documents both modes so the team doesn't accidentally hand-edit migrations after v1.

### Schema Details — 8 Collections
- **D-03 (revised 2026-05-24 after plan-check):** `scenarios.persona_id` is a **relation to `personas`** with `cascadeDelete: false` and `required: false`. **PocketBase v0.38 has no schema-level `setNull` primitive — only `cascadeDelete: true|false`.** In v1, deleting a persona leaves dependent scenarios with a stale `persona_id` value (orphaned reference). This is **tolerated** for v1 ("operational discipline replaces technical enforcement" — keeps the schema simple, no JS hooks). The Phase 4 migration script MUST still import `personas` before `scenarios` so the initial relation resolves. **Out of v1 scope:** auto-nulling via `onRecordDeleteRequest` hook — re-evaluate if persona deletion becomes a routine ops action.
- **D-04:** `generated_prompts.status` is a `select` enum with allowed values `generated`, `video_ready`, `posted` (single value). Locks valid values at schema level; UI uses PB's select control.
- **D-05:** `legacy_id` field on every collection (users, pages, personas, scenarios, outfits, technical_specs, speeches, generated_prompts) has a **unique constraint**. Migration script idempotency is enforced at the DB level — duplicate inserts fail loudly, dry-run does not have to carry dedup logic.
- **D-06 (revised 2026-05-24 after plan-check):** `owner` relation (on pages, personas, outfits, technical_specs, speeches, generated_prompts) uses `cascadeDelete: false` and `required: true`. **PocketBase v0.38 has no schema-level `restrict` primitive** — `cascadeDelete: false` only suppresses cascade; it does NOT block the parent delete. In v1, user deletion is admin-only (via `/_/`), low-frequency, and Alex retains the discipline of "transfer or delete the funcionario's records before deleting the funcionario user". The previous "DB enforces restrict" guarantee is **dropped** — restrict becomes operational discipline, documented in `deploy/pocketbase/README.md`. **Out of v1 scope:** `onRecordDeleteRequest` hook on `users` to block delete when owned records exist — re-evaluate if funcionario rotation becomes routine or if the admin UI nudge proves insufficient.
- **D-07:** Indexes: `owner` on every collection that has it, `legacy_id` on every collection, `status` on `generated_prompts`. These cover the high-frequency filters (per-owner list views, migration lookups, queue filtering by status).
- **D-08:** `scenarios` does NOT have an `owner` field (locked by SPEC §6.3 — shared catalog).

### Superuser Bootstrap
- **D-09:** Bootstrap sequence is locked: (1) Coolify creates the PocketBase container with the named volume but **without** the subdomain bound yet; (2) `docker exec -it <container> /app/pocketbase superuser create <email> <password>` from druska shell; (3) verify `/_/` login locally via `curl http://localhost:8080/_/` from the host (or SSH tunnel); (4) ONLY THEN bind the subdomain in Coolify and create the Cloudflare DNS record (grey-cloud). This closes CVE-2024-31218 (the "create first superuser" page is never publicly reachable).
- **D-10:** **No MFA TOTP on the superuser.** Just a strong password stored in 1Password. ⚠ **This overrides INFRA-08 and the MFA portion of SPEC §6.2.** Justification: app is single-tenant, internal, low-traffic; grey-cloud + Coolify-only host access already restrict who can reach `/_/`; recovery from lost MFA was deemed worse than the marginal security gain for this threat model. Researcher/planner must NOT include MFA setup steps. Treat INFRA-08 as: "Superuser uses strong password stored in 1Password; MFA TOTP deferred (re-evaluate if attack surface grows)."
- **D-11:** Credential storage: 1Password vault entry with the superuser email + strong password. No paper backup, no second authenticator. If the 1Password entry is ever lost AND no active admin session exists, recovery path is SSH → druska → `docker exec` into the PB container → `sqlite3 /app/pb_data/data.db` to reset the `_superusers` record. Acceptable because Alex retains SSH access to druska.

### Repo Layout — `deploy/pocketbase/`
- **D-12:** Phase 1 produces the following structure (committed to the repo):
  ```
  deploy/pocketbase/
  ├── README.md                # Runbook: deploy, recreate, restore basics
  ├── pb_migrations/           # Snapshot exported via `pocketbase migrate collections`
  ├── checks/                  # Acceptance verification scripts (bash + curl)
  │   ├── 01-health.sh         # curl /api/health returns 200
  │   ├── 02-sse-flush.sh      # curl -N /api/realtime flushes within 2s
  │   ├── 03-write-restart-read.sh  # write a record, restart container, read it back
  │   ├── 04-superuser-login-page.sh  # /_/ returns login HTML, not "create first superuser"
  │   └── run-all.sh           # orchestrates the 4 checks
  └── docker-compose.example.yml  # Reference compose file (Coolify is the actual deploy)
  ```
- **D-13:** The `checks/` scripts are runnable both at phase completion (validating the 5 success criteria) and at Phase 7's restore drill (validating that the restored container behaves identically). Reuse is the justification — without it, scripts would be over-engineering.

### Migration File Lifecycle (added 2026-05-24 after plan-check)
- **D-14:** `pb_migrations/` lives inside the container at `/app/pb_migrations` and is **NOT** on the named volume. If Coolify recreates the container (image update, app edit, host restart that doesn't preserve the rootfs), the migration files are wiped from the new container. PB sees them as already-applied via the `_migrations` table in the data volume, so no re-run — that's fine. But `pocketbase migrate down` becomes impossible without the files. The README's "After container recreation" subsection MUST instruct operators to re-`docker cp` the migration files from the repo into the new container as a recovery step. This is the v1 trade-off for staying on the stock coollabsio image (no custom Dockerfile).

### Claude's Discretion
- Exact field names within each collection (mirror current `localStorage` shapes from `prompt-factory/src/lib/storage.js` — researcher will read it).
- Optional fields (created/updated timestamps are auto-added by PB; nothing extra needed).
- Coolify project naming inside the Coolify UI (Alex's preference, but does not affect the deploy artifact).
- Specific curl/bash idioms inside the `checks/` scripts.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project specs and requirements
- `SPEC.md` — Original migration spec. §6.1 resolved by D-01; §6.2 partially overridden by D-10 (no MFA); §6.3 already locked (scenarios shared).
- `.planning/PROJECT.md` — Core value, scope, Key Decisions table.
- `.planning/REQUIREMENTS.md` — All 16 Phase 1 requirements (INFRA-01–08, SCHEMA-01–08). ⚠ INFRA-08 is overridden by D-10.
- `.planning/ROADMAP.md` §"Phase 1" — Goal, success criteria (5 items), pre-launch Deploy gate.

### Research artifacts (read before any deploy/schema work)
- `.planning/research/SUMMARY.md` — Convergence summary, build order, key risks.
- `.planning/research/STACK.md` — PocketBase 0.38.2, coollabsio image, port 8080, volume layout, healthcheck specifics.
- `.planning/research/ARCHITECTURE.md` — Deploy topology (Traefik termination, grey-cloud, no CF Access).
- `.planning/research/PITFALLS.md` — CVE-2024-31218, SSE buffering with orange-cloud, common volume permission issues.
- `.planning/research/FEATURES.md` — PocketBase v0.38 feature inventory (rate limiting, IP whitelist, etc.).

### External documentation (PocketBase)
- https://pocketbase.io/docs/going-to-production/ — Official Docker pattern.
- https://github.com/coollabsio/pocketbase — Coolify-maintained image (`ghcr.io/coollabsio/pocketbase:0.38.2`), port 8080, healthcheck on `/api/health`.
- https://pocketbase.io/docs/ — General docs (admin UI workflow, `migrate collections` command).

### Source code to mirror (from sibling repo)
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — Current localStorage shapes; field names for the 8 collections come from here.
- `/home/alex/projects/prompt-factory/src/lib/seedData.js` and `expandData.js` — 160 seeded scenarios; defines the `scenarios` field set canonically.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- No prior PocketBase code in `prompt-factory-db` repo — this phase creates the deploy + schema baseline from scratch.
- Field shapes come from `prompt-factory/src/lib/storage.js` and `seedData.js` (sibling repo, read-only for this phase).

### Established Patterns
- Repo layout convention (from CLAUDE.md): `deploy/<service>/` for deploy artifacts; runbooks live alongside the deploy unit.
- Commits are atomic and small (project constraint).

### Integration Points
- Coolify on druska handles the actual deploy (container + named volume + Traefik routing + Let's Encrypt). Phase 1 produces the artifacts Coolify consumes (image tag, env, volume mount, port mapping).
- Cloudflare DNS for `pb.institutosintonia.com.br` (grey-cloud mode) is set by Alex after the bootstrap completes. The DNS step is the **last** infra action in Phase 1.

</code_context>

<specifics>
## Specific Ideas

- Alex's stated preference during discussion: **keep it simple**. Specifically rejected MFA + paper backup as over-engineering for a small, single-tenant, internal app. Planner should treat "simplicity for a 2–5-user internal tool" as a design heuristic, not just a deferred concern.
- Acceptance scripts in `checks/` should print clear PASS/FAIL lines so a human reading the runbook output knows immediately what failed. Avoid hiding output behind grep pipes.

</specifics>

<deferred>
## Deferred Ideas

- **MFA TOTP on superuser** — explicitly deferred (D-10). Re-evaluate if: (a) the app gains an external attack surface (public signup, third-party integration), or (b) a security incident makes the marginal MFA cost worth it.
- **Multi-project PocketBase sharing the same `pb.*` subdomain** — only relevant if a second project ever wants to share this PB instance. v1 ignores; if/when it happens, collection-prefix convention is the chosen path (D-01).
- **Hand-written incremental JS migrations** for post-v1 schema changes — design surface is still the admin UI for v1 (D-02); migrations as code are a v2 concern when the schema is mutating during ops.

</deferred>

---

*Phase: 1-PocketBase Deploy + Schema + First Superuser*
*Context gathered: 2026-05-24*
