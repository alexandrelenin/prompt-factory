# PocketBase deploy — prompt-factory-db

> **Estado atual (2026-09-25) — ler antes do resto.** Este README foi escrito em 2026-05, quando o PB
> de prod morava no **druska** atrás do domínio `pb.institutosintonia.com.br`. Hoje:
> - **Prod:** Contabo, app Coolify `liz97qc5hfu9gnvm12fk4qtd`, `https://prompt-factory-pb.readclarito.com`.
> - **Staging:** druska, `s85n1n1l759rw79ochoq813f`, `https://staging-prompt-factory-pb.readclarito.com`
>   (a aposentar, ver TODO-DEPLOY-01 no `CLAUDE.md`).
> - `pb.institutosintonia.com.br` está **morto (503)**. As seções "Bind Subdomain" e "Why no subdomain
>   yet" abaixo são **histórico** do bootstrap e mantêm o domínio antigo de propósito.
> - Os scripts Node de `deploy/` **exigem `PB_URL` explícito** (sem default desde 2026-09-25). Os
>   `checks/*.sh` usam `http://localhost:8080` como default. Onde o texto abaixo diz "druska", leia
>   "o host onde o PB roda" (hoje, `ssh contabo`).
> - As ferramentas one-off que moravam em `catalog-generation/` e `catalog-triage/` foram para
>   `deploy/_archive/` (ver `deploy/README.md`).

This directory is the deploy + runbook source-of-truth for the PocketBase instance that backs
prompt-factory-db (per D-12). All deploy parameters, bootstrap steps, and acceptance checks
live here, version-controlled alongside the code they describe.

---

## Repo layout

```
deploy/pocketbase/
├── README.md                     # This file — runbook for deploy, bootstrap, restore
├── pb_migrations/                # Schema snapshots (added in plan 03)
├── checks/
│   ├── 01-health.sh              # curl /api/health returns 200           [exists — plan 01]
│   ├── 02-sse-flush.sh           # SSE event arrives within 2s            [added in plan 04]
│   ├── 03-write-restart-read.sh  # write + restart + read survives        [added in plan 04]
│   ├── 04-superuser-login-page.sh  # /_/ returns login page, not setup   [added in plan 04]
│   └── run-all.sh                # orchestrates checks 01–04              [added in plan 04]
└── docker-compose.example.yml    # Reference compose (Coolify is the actual deploy)
```

> Artifacts marked **[added in plan 0N]** do not exist yet. Do not attempt to run them.

---

## Initial Deploy (Step 1 of D-09 bootstrap)

> **This section is executed by Alex against the Coolify UI on druska.**
> Per the prompt-factory-db project constraint _"Validação antes de envio externo"_, no
> automated agent runs these steps. The agent that authored this file stops here and waits
> for Alex's confirmation before plan 02 can proceed.

Before you start: make sure you have the container ID of any prior PocketBase attempt
(if this is a fresh deploy, skip). The goal of this step is to get the container
**running and healthy on druska's localhost** — with **no public subdomain bound yet**.
DNS and the subdomain come in plan 04, after the superuser is created (plan 02). This
order closes CVE-2024-31218 (see "Why no subdomain yet" below).

### Steps

1. **Open Coolify** on druska and create a new **Application**.
   - Type: **Docker Image** (NOT a Compose project — the `docker-compose.example.yml`
     in this repo is reference-only; production goes through Coolify's app type).

2. **Image:** `ghcr.io/coollabsio/pocketbase:0.38.2`
   - Do **NOT** use `latest`. PocketBase is pre-1.0; minor versions have broken the
     API before (v0.23 was a hard break). An unattended `latest` pull can take the app
     down without notice. Pin the tag and upgrade explicitly.

3. **Persistent storage:**
   - Create a named Coolify volume named `pb-promptfactory-data`.
   - Mount path: `/app/pb_data` — this is PocketBase's **default** data dir
     (the binary's `--dir` flag defaults here). The coollabsio image entrypoint
     is `/app/pocketbase serve --http=0.0.0.0:8080` with no `--dir` override,
     so the persistent volume MUST be mounted at `/app/pb_data` or PocketBase
     writes to the container's ephemeral layer and ALL data is lost on container
     recreation. (Earlier drafts of this runbook said `/pb/pb_data` — that path
     applies only to the upstream Dockerfile example, which uses a custom
     `WORKDIR /pb`. The coollabsio image does NOT.)
   - Volume type MUST be a **named Coolify volume** — do NOT use a host bind mount
     (bind mounts cause ownership churn on container recreation and can make the DB
     read-only — PITFALLS Pitfall 9). In Coolify's Persistent Storages tab,
     leave the **Source Path** field empty (empty = named volume; populated =
     bind mount).
   - Mount the **directory**, not the file. Do not point at `/app/pb_data/data.db` —
     Coolify issue #5337 documents that a file-level mount breaks the volume UI.
   - See `docker-compose.example.yml` for the exact shape.

4. **Network / ports:**
   - Container port: `8080`
   - Do **NOT** publish a host port.
   - Leave the **Domain field EMPTY**. Per D-09, the subdomain is bound only in plan 04
     after the superuser has been created. If you bind the domain now, the admin UI
     (`/_/`) will be publicly reachable before the superuser exists, which is the
     CVE-2024-31218 attack surface.

5. **Healthcheck:** leave image defaults (baked at `GET /api/health` on port 8080;
   30s interval, 5s timeout, 5s startup grace, 3 retries). No extra configuration needed.

6. **Environment variables:** none.
   - Do NOT set `PB_ENCRYPTION_KEY` (deferred; adds a failure mode for v1).
   - Do NOT set `GOMEMLIMIT` (druska is not memory-constrained).

7. **Deploy.**

8. **Verify** (from an SSH session on druska — not through any subdomain):

   a. Confirm the container is running and healthy:
   ```bash
   docker ps --filter name=pocketbase --format '{{.ID}} {{.Status}}'
   ```
   Expected: one line showing `Up ... (healthy)`. The `(healthy)` tag confirms
   Coolify's healthcheck wired correctly against `/api/health`.

   b. Verify the health endpoint responds from inside the container:
   ```bash
   docker exec <container-id> wget --spider -q http://localhost:8080/api/health && echo PASS || echo FAIL
   ```
   Expected output: `PASS`

   c. Alternatively, after `git pull` and `chmod +x deploy/pocketbase/checks/*.sh`,
   run the check script via docker exec:
   ```bash
   docker exec <container-id> sh -c \
     "wget -qO- http://localhost:8080/api/health" && echo PASS || echo FAIL
   ```
   Or from the druska host if PB is reachable on a host port (local-test only):
   ```bash
   PB_URL=http://localhost:8080 bash deploy/pocketbase/checks/01-health.sh
   ```
   Expected output: `PASS: /api/health returned 200 at http://localhost:8080`

9. **Verify restart policy** (optional but recommended per D-09 step 8):
   ```bash
   docker kill <container-id>
   ```
   Wait ~10 seconds, then re-run step 8a. A new container ID may appear but
   a healthy container must be running again (Coolify's `restart: unless-stopped`
   semantics).

10. **Report back** to the planning workflow with:
    - The container ID (from step 8a)
    - Confirmation: `"approved — container healthy, no subdomain bound"`
    - Or a description of what failed if any step did not pass

    Plan 02 cannot proceed until this confirmation is received.

---

## What this step does NOT do (yet)

- Does **not** create the superuser (plan 02 — `docker exec ... superuser create`)
- Does **not** define any collections or schema (plan 03 — `pb_migrations/`)
- Does **not** bind the subdomain (`pb.institutosintonia.com.br`) to the container (plan 04)
- Does **not** enable Cloudflare DNS (plan 04 — grey-cloud record added after superuser exists)
- Does **not** configure proxy headers in admin UI Settings → Application (plan 04)

---

## Why no subdomain yet

CVE-2024-31218 is the well-known PocketBase "first superuser" attack surface: if a
PocketBase instance is reachable from the public internet before the first superuser is
created — even for a few minutes — any visitor can navigate to `/_/` and claim superuser
access. This is not a theoretical risk; it has been exploited in the wild against freshly
deployed PB instances.

D-09 closes this window by keeping the container on druska's internal network
(no subdomain, no DNS record) until plan 02 creates the superuser via `docker exec` from
inside druska's shell. Only after the superuser exists and `/_/` requires a login does
plan 04 attach the public subdomain and create the Cloudflare DNS record.

The "Domain field EMPTY" requirement in step 4 above is the concrete enforcement of D-09
in Coolify's UI.

---

## Superuser Bootstrap (Step 2-3 of D-09)

> **This section is the runbook for Step 2 and Step 3 of D-09's bootstrap sequence.**
> Per the prompt-factory-db project constraint _"Validação antes de envio externo"_,
> no automated agent runs `docker exec` against druska on its own initiative. Alex
> (or an agent that Alex has explicitly authorized for the druska/Coolify scope —
> see the project memory note `handoffs_vs_direct_execution.md`) executes the
> commands below from an SSH session to druska. The chosen email + strong password
> live in Alex's 1Password vault per D-11; they are never committed to this repo,
> echoed in logs, or stored in any planning artifact.

### Pre-conditions

- Plan 01's `[HANDOFF]` completed: container running and `(healthy)` on druska, no
  subdomain bound. Re-confirm by running, on druska:
  ```bash
  docker ps --filter ancestor=ghcr.io/coollabsio/pocketbase:0.38.2 \
    --format '{{.ID}} {{.Status}}'
  ```
  Expected: one row with `Up ... (healthy)`.
- The chosen superuser email + strong password are already saved in the 1Password
  vault entry per D-11. If 1Password is not yet available, an equivalent secure
  store is fine — the constraint is that the password is recoverable by Alex and
  is **never** committed, logged, or pasted into a planning artifact.
- Alex has SSH access to druska (`ssh druska`).

### Create the superuser

1. From druska shell, capture the container ID:
   ```bash
   CTR=$(docker ps --filter ancestor=ghcr.io/coollabsio/pocketbase:0.38.2 \
     --format '{{.ID}}' | head -n1)
   echo "$CTR"
   ```

2. Create the first superuser. Replace `<email>` and `<strong-password>` with the
   values stored in 1Password — do NOT paste real credentials anywhere this command
   could be logged or shared:
   ```bash
   docker exec -it "$CTR" /app/pocketbase superuser create <email> <strong-password>
   ```
   Expected output (PB v0.38.x):
   ```
   Successfully created new superuser <email>.
   ```

3. Confirm the record exists inside the container:
   ```bash
   docker exec "$CTR" /app/pocketbase superuser list
   ```
   Must show exactly one entry with the chosen email.

4. Confirm the public superuser-creation window is closed (this is the local
   proof of phase success criterion #2, before any DNS is attached). Two
   equivalent idioms — pick one:

   - From the druska host, after `git pull` and `chmod +x deploy/pocketbase/checks/*.sh`,
     using `docker exec` to reach localhost inside the container's net namespace:
     ```bash
     docker exec "$CTR" sh -c \
       'wget -qO- http://localhost:8080/api/collections/_superusers/records?perPage=1; echo'
     ```
     Expected: an HTTP 403/401 error from `wget`, OR a JSON body with
     `"totalItems":1` (and never `"totalItems":0`).

   - Run the dedicated check script. Easiest path is to pipe it into the
     container's shell so its `curl` reaches localhost inside the netns:
     ```bash
     PB_URL=http://localhost:8080 \
       docker exec -i "$CTR" sh -s < deploy/pocketbase/checks/04-superuser-login-page.sh
     ```
     Expected line:
     ```
     PASS: superuser exists — /_/ would show login page, not create-first-superuser page at http://localhost:8080
     ```

5. Re-run plan 01's health check against the same URL to confirm nothing regressed:
   ```bash
   docker exec "$CTR" sh -c 'wget --spider -q http://localhost:8080/api/health && echo PASS || echo FAIL'
   ```
   Expected: `PASS`.

### Why no MFA (D-10 override of INFRA-08)

INFRA-08 originally called for MFA TOTP on the `_superusers` collection. D-10
explicitly overrides this requirement: **MFA TOTP is NOT enabled in v1.** The
chosen mitigation is a strong password stored in 1Password (or an equivalent
secure vault) only.

Rationale per D-10:

- This is a single-tenant, internal app; expected users are Alex + 2-5 employees
  of his operation. The attacker surface is small.
- Plan 04 places the public hostname behind Cloudflare with a grey-clouded DNS
  record (no orange proxy CDN caching `/_/` admin assets) and Coolify is the
  only gateway — the admin UI is not exposed on the open internet without
  Cloudflare-layer protection.
- The recovery-from-lost-MFA cost (sqlite3 dance from druska, see Superuser
  Recovery below) was deemed worse than the marginal security gain of TOTP
  for this user count and threat model.

Re-evaluate this tradeoff if attack surface grows (public signup, third-party
integration, more than ~10 users) or after any security incident.

---

## Superuser Recovery (D-11)

> If the 1Password entry is ever lost AND no active admin session exists,
> recovery is via direct SQLite manipulation. This is documented here for
> future-Alex; it is intentionally NOT automated and leaves no audit trail.

1. SSH to druska: `ssh druska`.

2. Capture the container ID:
   ```bash
   CTR=$(docker ps --filter ancestor=ghcr.io/coollabsio/pocketbase:0.38.2 \
     --format '{{.ID}}' | head -n1)
   ```

3. (Easiest path) Reset the password in-place using PocketBase's own subcommand,
   which exists in v0.38.x — confirm with `--help` first:
   ```bash
   docker exec "$CTR" /app/pocketbase superuser --help
   docker exec -it "$CTR" /app/pocketbase superuser upsert <email> <new-strong-password>
   ```
   This is preferred to the SQLite path because it goes through PocketBase's own
   password hashing and validation.

4. (SQLite path — only if `superuser upsert` is unavailable or the record is
   corrupted) Open the SQLite REPL directly against the live DB file. The
   coollabsio alpine image does NOT ship `sqlite3` — install it transiently
   inside the container first:
   ```bash
   docker exec "$CTR" apk add --no-cache sqlite
   docker exec -it "$CTR" sqlite3 /app/pb_data/data.db
   ```
   Inside the REPL:
   ```sql
   .tables
   SELECT id, email FROM _superusers;
   DELETE FROM _superusers WHERE id = '<id>';
   .exit
   ```
   Then re-run the `superuser create` command from the Superuser Bootstrap
   section above to create a fresh row.

> **Warning.** This procedure bypasses audit logs and bypasses MFA (n/a in v1).
> Use it only when 1Password is unrecoverable AND no admin session exists. It is
> gated by SSH-to-druska access, which is itself the trust root — guard SSH
> access accordingly.

---

## Schema Apply (D-02)

Per D-02 (revised 2026-05-24), schema lives in `pb_migrations/` as the source of
truth. The **initial** 8-collection schema ships as a hand-authored JS migration
(`1700000000_initial_schema.js`) because every field shape is already known from
the sibling repo's `storage.js` — the admin-UI round-trip adds no signal for the
first migration. **Subsequent** schema changes follow the admin-UI →
export-migration flow (see "How to add a schema change AFTER v1" below).

> This is a `[HANDOFF]` payload. Per the project constraint _"Validação antes de
> envio externo"_, Alex (or an agent that Alex has explicitly authorized for the
> druska/Coolify scope — see project memory `handoffs_vs_direct_execution.md`)
> executes the `docker cp` + restart against druska. The superuser password
> lives in 1Password (or equivalent) per D-11 and is never committed, logged,
> or pasted into a planning artifact.

### Apply the initial migration

1. From a druska shell, capture the container ID:
   ```bash
   CTR=$(docker ps --filter ancestor=ghcr.io/coollabsio/pocketbase:0.38.2 \
     --format '{{.ID}}' | head -n1)
   echo "$CTR"
   ```

2. Copy the migration file into the container's `/app/pb_migrations` directory
   (sibling to `/app/pb_data`, per the coollabsio image conventions — there is
   no `/pb` prefix on this image; the upstream Dockerfile's `WORKDIR /pb`
   convention does NOT apply here):
   ```bash
   # If the repo is checked out on druska:
   docker cp deploy/pocketbase/pb_migrations/1700000000_initial_schema.js \
     "$CTR":/app/pb_migrations/1700000000_initial_schema.js
   # Or, if applying from a workstation that can ssh druska:
   scp deploy/pocketbase/pb_migrations/1700000000_initial_schema.js \
     druska:/tmp/1700000000_initial_schema.js
   ssh druska "docker cp /tmp/1700000000_initial_schema.js \
     ${CTR}:/app/pb_migrations/1700000000_initial_schema.js"
   ```

3. Restart the container so PocketBase's migration runner picks up the new file
   on next boot:
   ```bash
   docker restart "$CTR"
   sleep 10
   ```

4. Confirm the migration applied:
   ```bash
   docker logs "$CTR" --since 30s 2>&1 \
     | grep -E '1700000000_initial_schema|applying initial 8-collection'
   ```
   Expected: at least one line containing
   `[migration 1700000000_initial_schema] applying initial 8-collection schema`.
   Then verify no schema-related errors:
   ```bash
   docker logs "$CTR" --since 30s 2>&1 \
     | grep -iE 'error|panic|fail' \
     | grep -v 'previously applied' || true
   ```
   Must be empty (or contain only unrelated entries).

5. Re-run plan 01's health check:
   ```bash
   docker exec "$CTR" sh -c \
     'wget --spider -q http://localhost:8080/api/health && echo PASS || echo FAIL'
   ```
   Expected: `PASS`.

6. Re-run plan 02's superuser-login-page check:
   ```bash
   PB_URL=http://localhost:8080 \
     docker exec -i "$CTR" sh -s \
     < deploy/pocketbase/checks/04-superuser-login-page.sh
   ```
   Expected: `PASS: superuser exists — /_/ would show login page, ...`.

7. Run THIS plan's schema check (authenticated — requires the superuser
   credentials from 1Password):
   ```bash
   PB_URL=http://localhost:8080 \
     PB_SUPERUSER_EMAIL='<email-from-1Password>' \
     PB_SUPERUSER_PASSWORD='<password-from-1Password>' \
     docker exec -i \
       -e PB_URL \
       -e PB_SUPERUSER_EMAIL \
       -e PB_SUPERUSER_PASSWORD \
       "$CTR" sh -s \
     < deploy/pocketbase/checks/05-schema-snapshot.sh
   ```
   Expected line:
   `PASS: all 8 collections present with required fields and indexes`.

### Schema Trade-offs (v1)

PocketBase v0.38 has no schema-level `restrict` or `setNull` primitive — only
`cascadeDelete: true | false`. v1 accepts the gap and replaces DB enforcement
with operational discipline.

- **D-06 (owner → users):** `owner` is `cascadeDelete: false, required: true`
  on every owned collection. PocketBase does NOT block the parent delete — that
  intent is operational discipline. Concrete rule: **before deleting a `users`
  record via `/_/`, transfer or delete all rows that user owns across pages,
  personas, outfits, technical_specs, speeches, generated_prompts.** The admin
  UI is the only path to user deletion, so this discipline is auditable by
  Alex.
- **D-03 (scenarios.persona_id → personas):** `persona_id` on scenarios is
  `cascadeDelete: false, required: false`. Deleting a persona leaves dependent
  scenarios with a stale `persona_id` value (orphaned reference). v1 tolerates
  this; downstream code (Phase 3 storage wrapper, Phase 6 realtime) must treat
  `persona_id` reads as "may point to a missing record".

Re-evaluate this trade-off if persona or user deletion becomes routine — at
that point, a `pb_hooks/main.pb.js` JSVM hook on `onRecordDeleteRequest` can
enforce restrict/setNull in code.

### How to add a schema change AFTER v1

1. Edit collections in the admin UI at `/_/` on the running container (add a
   field, add an index, change a select enum, …).

2. From a druska shell, export the resulting schema diff as a new migration
   file inside the container:
   ```bash
   docker exec "$CTR" /app/pocketbase migrate collections
   ```
   PocketBase writes a new file inside the container at
   `/app/pb_migrations/<timestamp>_<auto_name>.js`.

3. Copy that new file back to the repo and inspect the diff before committing:
   ```bash
   docker exec "$CTR" sh -c 'ls -t /app/pb_migrations/*.js | head -n1'
   # then docker cp <container>:<path> deploy/pocketbase/pb_migrations/
   ```

4. Commit the new migration file. **Never edit `1700000000_initial_schema.js`
   in place** — the initial seed is immutable from this point forward
   (PITFALLS Pitfall 6).

5. The new file is already applied on the running container. For other
   environments (Phase 7 restore drill, fresh container after recreation),
   re-run the recovery procedure below.

### After container recreation

If Coolify ever recreates the container (image update, app edit), the
`pb_migrations/` directory inside the container is wiped. Migrations remain
applied (the `_migrations` table is on the data volume) so the schema is
intact, BUT `pocketbase migrate down` will fail without the files. Recovery:
re-run the `docker cp` (or `scp` + `docker cp`) of every file in
`deploy/pocketbase/pb_migrations/` into the container's `/app/pb_migrations/`
after every container recreation, then `docker restart "$CTR"`. Per D-14, this
is the documented recovery step.

```bash
# On druska, if the repo is checked out:
docker cp deploy/pocketbase/pb_migrations/. "$CTR":/app/pb_migrations/
docker restart "$CTR"
```

### What you should see in the admin UI

Once the subdomain is bound (plan 04) and you can reach `/_/`:

- Collections list shows 8 entries: `users`, `pages`, `personas`, `scenarios`,
  `outfits`, `technical_specs`, `speeches`, `generated_prompts`.
- `users` shows the extra fields `role` (select admin/funcionario), `active`
  (bool), `legacy_id` (text).
- `scenarios` has NO `owner` field (D-08 — shared catalog).
- `generated_prompts.status` is a select with exactly the values
  `generated`, `video_ready`, `posted` (D-04).
- Every collection has API rules set to default (admin-only). Phase 5 opens
  them with the funcionario/admin matrix.

---

## Bind Subdomain (D-09 step 4 — FINAL bootstrap action)

> **This section is a `[HANDOFF]` payload.** Per the project constraint
> _"Validação antes de envio externo: ... criação de subdomain, mudança de
> Cloudflare Access ou exposição pública precisa de aprovação explícita do
> Alex antes"_, no automated agent touches Cloudflare DNS or Coolify
> routing without explicit Alex approval. Once approved (per session), an
> agent with druska access may execute the steps below.

### Deviation from original plan: Cloudflare Tunnel (not grey-cloud DNS)

Plan 01-04 was authored assuming a Cloudflare **grey-cloud** DNS record
pointing at druska's public IP. Discovery during execution: druska does
not expose its IP directly — every other subdomain on
`institutosintonia.com.br` (smartquote, autoinsta, coolify, jrnetwork,
rotador, smart-tech-relatorios, …) routes through Cloudflare **Tunnel**
(`cloudflared`) instead. The tunnel pattern is what already works on
this host. We follow it.

What this changes vs the plan:
- **PITFALLS Pitfall 3 (SSE buffering) still applies to Cloudflare's
  regular CDN proxy, NOT to Tunnel.** Cloudflare Tunnel does not buffer
  streamed responses; SSE flushes flow through with low latency.
  `checks/02-sse-flush.sh` is still the regression detector.
- The DNS record is a `CNAME pb → <tunnel-uuid>.cfargotunnel.com`,
  proxied (orange-cloud is **mandatory** for Tunnel routes). This is
  different from the orange-cloud risk in PITFALLS Pitfall 3 (Tunnel ≠
  CDN proxy) and is the standard Tunnel pattern.
- TLS is still terminated by Coolify's Traefik on druska; Tunnel forwards
  HTTPS to `https://localhost:443` with `noTLSVerify` + `originServerName`
  set to the public hostname (the same pattern used by every other app on
  this host).
- No Cloudflare Access is configured for the hostname (per CONTEXT and
  SPEC §6.2 resolved — only PocketBase's native auth gates `/_/`).

### Preconditions

- Plan 01 `[HANDOFF]` complete (container running, no subdomain bound).
- Plan 02 `[HANDOFF]` complete (one row in `_superusers`).
- Plan 03 `[HANDOFF]` complete (8 collections, migration committed).
- Running `bash deploy/pocketbase/checks/run-all.sh http://localhost:8080`
  via `docker exec` wrapping (or directly on druska if PB is reachable
  on localhost:8080) prints `OVERALL: PASS` for the localhost-scoped
  checks. This guards against attaching the public hostname to a still-
  broken container.

### Steps

1. **Add a tunnel ingress rule** on druska so Cloudflare Tunnel routes
   `pb.institutosintonia.com.br` to the local Traefik that Coolify uses.
   `cloudflared` config on druska lives at `/etc/cloudflared/config.yml`
   (root-owned; needs sudo). Pattern (matches existing entries):
   ```yaml
   - hostname: pb.institutosintonia.com.br
     service: https://localhost:443
     originRequest:
       noTLSVerify: true
       originServerName: pb.institutosintonia.com.br
   ```
   Add this BEFORE the catch-all `service: http_status:404` entry at the
   bottom. Save a `config.yml.bak_pb-promptfactory_$(date +%Y%m%d_%H%M%S)`
   backup first (the existing config carries similar timestamped backups
   per host convention).

2. **Reload `cloudflared`** so the new ingress takes effect:
   ```bash
   sudo systemctl reload cloudflared    # if running as systemd unit
   # or, if running as a manual long-lived process, restart it:
   sudo systemctl restart cloudflared
   ```

3. **Create the DNS CNAME** for the tunnel route. Easiest path (uses
   `cloudflared`'s own credentials and creates the proxied CNAME
   automatically):
   ```bash
   sudo -u $(stat -c %U ~/.cloudflared) cloudflared tunnel route dns \
     f24f5d99-8da6-4b6e-9163-f41d205915f4 pb.institutosintonia.com.br
   ```
   (Replace `f24f5d99-…` with the tunnel UUID from `~/.cloudflared/config.yml`
   if you've rotated tunnels — verify with `cloudflared tunnel list`.)
   The command creates a proxied (orange-cloud) CNAME pointing to
   `<tunnel-uuid>.cfargotunnel.com`. This is the standard Tunnel route
   record — NOT the grey-cloud pattern the original plan described.

4. **Wait for DNS propagation**:
   ```bash
   dig pb.institutosintonia.com.br +short
   ```
   Must return either Cloudflare's anycast IPs OR a `*.cfargotunnel.com`
   CNAME chain — typically <2 minutes.

5. **Bind the domain in Coolify** to the existing PocketBase Application
   (the one from plan 01 — do NOT create a second app):
   - Coolify → PocketBase app → General → Domains → set
     `pb.institutosintonia.com.br`.
   - Save. Coolify's Traefik auto-issues a Let's Encrypt cert in the
     background.

6. **Wait for Coolify** to report the app as healthy with the new domain
   and the cert to be in place (visible under Coolify's domain settings
   panel; typically <60s for a fresh cert). Verify externally:
   ```bash
   curl -fsS -o /dev/null -w '%{http_code}\n' https://pb.institutosintonia.com.br/api/health
   ```
   Must print `200`.

7. **Spot-check the admin UI** at `https://pb.institutosintonia.com.br/_/`
   in a browser — must show the PocketBase admin LOGIN page. There must
   NEVER be a "create first superuser" form: plans 01-02-03 already
   populated `_superusers`, so an attacker discovering the URL only sees
   the login form.

8. **Confirm no Cloudflare Access** is configured for the hostname
   (Cloudflare → Zero Trust → Access → Applications — `pb.institutosintonia.com.br`
   must not appear). Native PocketBase auth is the only gate per
   CONTEXT and SPEC §6.2.

## Run the Deploy Gate (phase 1 exit criterion)

This is the autonomous closing action. The output is the artifact for
the phase summary.

### Steps

1. From druska (or anywhere with `docker` access to the PB host),
   ensure the check scripts are executable (they are, but in case of a
   fresh clone): `chmod +x deploy/pocketbase/checks/*.sh`.

2. Capture the container ID:
   ```bash
   CTR=$(docker ps --filter ancestor=ghcr.io/coollabsio/pocketbase:0.38.2 \
     --format '{{.ID}}' | head -n1)
   echo "$CTR"
   ```

3. Run the full suite against the public URL:
   ```bash
   PB_URL=https://prompt-factory-pb.readclarito.com \
     PB_SUPERUSER_EMAIL='<email-from-1Password>' \
     PB_SUPERUSER_PASSWORD='<password-from-1Password>' \
     PB_CONTAINER_ID="$CTR" \
     bash deploy/pocketbase/checks/run-all.sh
   ```

4. Expected closing block:
   ```
   === SUMMARY ===
   01-health.sh:                    PASS
   04-superuser-login-page.sh:      PASS
   05-schema-snapshot.sh:           PASS
   02-sse-flush.sh:                 PASS
   03-write-restart-read.sh:        PASS
   ---
   OVERALL: PASS
   ```

5. Paste the SUMMARY block into the plan-04 resume-signal — that's the
   canonical phase exit proof. Phase 7's restore drill reruns the same
   suite against a scratch container (D-13).

### What "OVERALL: PASS" proves

| Check | Phase 1 success criterion | Requirement(s) |
|-------|---------------------------|----------------|
| 01-health.sh | (1) public `/api/health` returns 200 | INFRA-01, INFRA-04, INFRA-05 |
| 04-superuser-login-page.sh | (2) `/_/` shows login, not "create first superuser" | INFRA-03 + D-10 (no MFA) |
| 02-sse-flush.sh | (3) SSE flush ≤2s | INFRA-06 |
| 05-schema-snapshot.sh | (4) 8 collections + owner/legacy_id/status enum | SCHEMA-01..08 |
| 03-write-restart-read.sh | (5) volume persists across restart | INFRA-01 (volume), Pitfall 9 regression |

### Closing remarks for Phase 1

Phase 1 deliberately leaves API rules empty (admin-only) on every
collection. Phase 5 will fill the funcionario/admin matrix per PITFALLS
Pitfall 1 + Pitfall 2 (`@request.auth.id` filters with the role check).
Phase 7 (backups) can begin in parallel from this point — backups depend
only on `/app/pb_data` existing and the superuser token, both of which
are now stable.

---

_Phase 1 complete. Future schema changes: ADD a new file in pb_migrations/, never edit `1700000000_initial_schema.js` (Pitfall 6)._
