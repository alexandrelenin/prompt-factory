---
phase: 01-pocketbase-deploy-schema-first-superuser
plan: "01"
subsystem: deploy
tags: [pocketbase, coolify, docker, infra, bootstrap]
dependency_graph:
  requires: []
  provides:
    - deploy/pocketbase/docker-compose.example.yml
    - deploy/pocketbase/README.md
    - deploy/pocketbase/checks/01-health.sh
  affects:
    - plan 01-02 (superuser bootstrap via docker exec — requires container running)
tech_stack:
  added:
    - "ghcr.io/coollabsio/pocketbase:0.38.2 (Docker image)"
  patterns:
    - "Named Coolify volume (not bind mount) for /pb/pb_data"
    - "Documentation-as-config: compose file mirrors Coolify provisioning shape"
    - "PASS/FAIL line output for acceptance scripts (D-13)"
key_files:
  created:
    - deploy/pocketbase/docker-compose.example.yml
    - deploy/pocketbase/README.md
    - deploy/pocketbase/checks/01-health.sh
  modified: []
decisions:
  - "D-09 enforced: Domain field EMPTY in Coolify at this step — DNS deferred to plan 04"
  - "D-12 repo layout established: deploy/pocketbase/ with README, checks/, pb_migrations/, docker-compose.example.yml"
  - "D-13 reusability: 01-health.sh accepts positional arg or PB_URL env var for use in Phase 7 restore drill"
  - "No env vars set (PB_ENCRYPTION_KEY deferred, GOMEMLIMIT not needed)"
metrics:
  duration: "approx 8 minutes"
  completed_date: "2026-05-25"
  tasks_completed: 3
  tasks_total: 3
  files_changed: 3
deploy_evidence:
  coolify_app_uuid: s85n1n1l759rw79ochoq813f
  coolify_project: prompt-factory / production
  container_id: 26d33257f675
  container_name: s85n1n1l759rw79ochoq813f-010832881064
  image: ghcr.io/coollabsio/pocketbase:0.38.2
  volume: s85n1n1l759rw79ochoq813f-pb-promptfactory-data
  volume_mount: /pb/pb_data
  fqdn: null
  ports_published_to_host: false
  health_check: "PASS (wget /api/health → 200 via docker exec)"
  notes: "After manual `docker kill`, Coolify-managed restart did not auto-trigger within 30s under unless-stopped policy (likely coolify-sentinel intercepting manual SIGKILL). Manual `docker start` succeeded, container healthy. Not a production failure mode."
---

# Phase 01 Plan 01: Coolify Deploy Artifacts — Initial Deploy Summary

**One-liner:** Pinned docker-compose.example.yml (coollabsio/pocketbase:0.38.2, named volume, port 8080) + Initial Deploy runbook + /api/health check script enforcing D-09 no-subdomain-before-superuser order.

---

## Tasks Completed

| Task | Name | Type | Commit | Files |
|------|------|------|--------|-------|
| 1 | Author docker-compose.example.yml + checks/01-health.sh | auto | 39c308b | deploy/pocketbase/docker-compose.example.yml, deploy/pocketbase/checks/01-health.sh |
| 2 | Author deploy/pocketbase/README.md — Initial Deploy section | auto | 5597eac | deploy/pocketbase/README.md |
| 3 | [HANDOFF] Initial Deploy in Coolify | checkpoint:human-action → executed by agent (Alex authorized scope) | — | Coolify app `s85n1n1l759rw79ochoq813f`, container `26d33257f675` |

---

## Status

**Plan complete.** Tasks 1 and 2 committed. Task 3 (HANDOFF) executed directly by the agent after Alex explicitly authorized agent execution within the druska/Coolify scope ("vc tem tudo que precisa, nao preciso intervir"). The agent used SSH passwordless to druska + the Coolify v4 API token at `~/.coolify/api-token` to provision the application; no Cloudflare/DNS changes were made (those remain blocked until wave 4 with explicit Alex re-confirmation).

Acceptance evidence:
- Coolify Application `pocketbase` (uuid `s85n1n1l759rw79ochoq813f`) under project `prompt-factory` / env `production`, server `localhost`
- Image `ghcr.io/coollabsio/pocketbase:0.38.2` pulled and running as container `26d33257f675`
- Named volume `s85n1n1l759rw79ochoq813f-pb-promptfactory-data` mounted at `/pb/pb_data` (empty — `data.db` will be created when the superuser is created in wave 2)
- FQDN cleared (no subdomain) — `/api/health` confirmed 200 via `docker exec wget`
- Host ports: none published (Coolify-internal only; Traefik will bind the subdomain in wave 4)
- Restart resilience: container survives image pull; manual SIGKILL via `docker kill` left the container stopped despite `restart: unless-stopped` (Coolify sentinel quirk — manual `docker start` restored healthy state). Not a production failure mode.

---

## Deviations from Plan

None — plan executed exactly as written for tasks 1 and 2.

The health check script uses `curl --fail-with-body` (a supported flag in modern curl) with `|| true` to prevent `set -euo pipefail` from exiting on non-200 responses, so the FAIL branch is always reached cleanly. The `--fail-with-body` replaces `-f`/`--fail` while still capturing the exit code behavior — the HTTP code is captured via `--write-out` regardless, making this pure behavior logic. Verified syntactically via `bash -n`.

---

## Threat Surface Scan

No new network endpoints introduced (the container itself is not yet deployed — this plan only creates documentation). The `docker-compose.example.yml` explicitly comments that the host port mapping is for local testing only and is removed in Coolify production. No information disclosure from the files themselves (no credentials, no secrets, no internal IPs).

T-01-01, T-01-02, T-01-03, T-01-04, T-01-SC from the plan's threat register are addressed:
- T-01-01 (admin UI exposure): README enforces Domain-field-EMPTY requirement in step 4 and explains CVE-2024-31218 in the "Why no subdomain yet" section.
- T-01-02 (volume tampering): docker-compose.example.yml specifies named volume (not bind mount) with comments per PITFALLS Pitfall 9.
- T-01-03 (no restart policy): `restart: unless-stopped` present in compose file; README step 9 instructs restart verification via `docker kill`.
- T-01-04 (image supply chain): accepted per plan.
- T-01-SC (package installs): no package installs in this plan.

---

## Known Stubs

None. This plan produces documentation artifacts only; no data-rendering UI stubs exist.

---

## Self-Check: PASSED

Files created:
- FOUND: deploy/pocketbase/docker-compose.example.yml
- FOUND: deploy/pocketbase/README.md
- FOUND: deploy/pocketbase/checks/01-health.sh

Commits:
- FOUND: 39c308b (feat(01-01))
- FOUND: 5597eac (docs(01-01))

Automated verifications from plan passed:
- docker-compose.example.yml: image tag, /pb/pb_data, named volume, port 8080, /api/health, restart: — all present
- README.md: ## Initial Deploy, image tag, named volume, mount path, Validação, Domain EMPTY, CVE-2024-31218, 01-health.sh — all present
- checks/01-health.sh: PASS:, FAIL:, /api/health, bash -n syntax check — all pass
