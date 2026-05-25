# PocketBase deploy — prompt-factory-db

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
   - Mount path: `/pb/pb_data`
   - Volume type MUST be a **named Coolify volume** — do NOT use a host bind mount
     (bind mounts cause ownership churn on container recreation and can make the DB
     read-only — PITFALLS Pitfall 9).
   - Mount the **directory**, not the file. Do not point at `/pb/pb_data/data.db` —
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

_This README is appended to by plans 02, 03, and 04 — do not delete prior sections._
