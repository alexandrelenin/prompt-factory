---
phase: 26-schema-foundation
plan: "02"
subsystem: pocketbase-deploy
tags: [deploy, pocketbase, migration, staging, prod, contabo, druska, backup]
status: complete
---

# Plan 26-02 Summary — Deploy + Verify Schema Foundation

## What was done

Deployed the `1700000015_v4_schema_foundation.js` migration to **both** PocketBase
environments (staging first, then prod), each preceded by a full `pb_data` backup,
and verified all 5 ROADMAP Phase 26 success criteria on each.

## Critical correction during execution

The plan/research assumed **druska = production PocketBase**. That is **stale**. The
verified 2026-06-13 deploy model ([[deploy-staging-prod-model]]) splits environments:

| Env | Host | PB URL | Container |
|-----|------|--------|-----------|
| **PROD** | Contabo | `prompt-factory-pb.readclarito.com` | `liz97qc5hfu9gnvm12fk4qtd-023235352554` |
| **STAGING** | druska | `staging-prompt-factory-pb.readclarito.com` | `s85n1n1l759rw79ochoq813f-095000000000` |

Prod and staging are **separate SQLite databases** — migrations must run against each.
Alex approved **staging → then prod**. Both were clean (no `ai_prompts`) before deploy.

## Bug found by staging-first validation (and fixed)

First staging deploy **failed** and put the container in a crash-loop:

```
Error: failed to apply migration ...: default_content: cannot be blank.
```

Root cause: `ai_prompts.default_content` is `required: true` (D-05), but the
`veo3_template` seed used `content = ""`, and the seed sets `default_content = content`.
Empty string fails the required-field validation. The migration runs in a transaction,
so every attempt rolled back cleanly (no partial schema) — but PB kept retrying on each
restart, leaving staging DOWN.

Fix (committed `9f06333`, on the 26-01 migration file): replaced the empty `SEED_VEO3`
with a non-blank placeholder:
`"[placeholder — Fase 27: cole aqui o conteúdo das Agent Instructions do Google Flow]"`.
This keeps `default_content` required (strong guarantee for the 4 real prompts) and is
self-documenting. Phase 27 replaces it with the real Agent Instructions via the UI.

This is exactly the failure the staging-first model is designed to catch before prod.
Prod (Contabo) then applied the fixed file cleanly on the first attempt.

## Backups taken (before each deploy)

| Env | Archive (host `/tmp` + off-host `~/backups/prompt-factory-pb/`) | Size | SHA256 |
|-----|------|------|--------|
| staging | `pbbak_staging_20260613.tgz` | 85.9 MB | `d491554612162883deb6fb2a2e85135db1e42c0a4b08d55b7374e707c8f9a679` |
| prod | `pbbak_prod_contabo_20260613.tgz` | 86.2 MB | `bd5dac3ac8f322188aa30b15fd4d66a21c8f5be1269f0d07670d42b933062277` |

Each archive is the full `pb_data` (data.db + WAL + auxiliary.db + storage). SHA256
verified identical between the host copy and the workstation off-host copy.

## Verification — all 5 criteria, BOTH environments

| Criterion | Staging (druska) | Prod (Contabo) |
|-----------|------------------|----------------|
| 1. 4 collections exist, public-read/admin-write | ✓ | ✓ |
| 2. `ai_prompts` = 5 seeded (speeches, captions, scenarios, outfits, veo3_template) | ✓ totalItems=5 | ✓ totalItems=5 |
| 3. `generated_prompts` +3 optional fields (reviewer_pass/score/reason); existing unaffected | ✓ (filters 200; baseline 0→0) | ✓ (filters 200) |
| 4. Idempotent (re-run no error/dup) | ✓ restart → no re-apply, still 5 records | ✓ recorded in `_migrations` |
| 5. Zero regression (additive; app still works) | ✓ container healthy | ✓ app HTTP 200, PB health 200 |

## Deploy mechanism (confirmed working)

`scp <file> <host>:/tmp/` → `docker exec mkdir -p /app/pb_migrations` → `docker cp` into
`/app/pb_migrations/` (NOT `/app/pb_data/migrations/`) → `docker restart` → migration
applies on boot, recorded in `_migrations`. Container IP rotates on restart — re-resolve
via `docker inspect` for internal verification curls.

## Notes / follow-ups for downstream phases

- **Phase 27** must fill `ai_prompts.veo3_template` (currently a placeholder) with the
  real Agent Instructions, and decide how `guideSection` is re-appended at runtime
  (seed intentionally excludes it).
- `reviewer_pass` is a BoolField (`false` = not-reviewed OR rejected) — Phase 30 refines
  null-vs-false semantics if needed.
- Schema now lives in **both** staging and prod PBs; feature phases 27–30 are unblocked.

## Self-Check: PASSED
