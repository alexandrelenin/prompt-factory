# Phase 4: One-Shot Migration Script (Alex's localStorage → PB) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-28
**Phase:** 4-one-shot-migration-script-alex-s-localstorage-pb
**Areas discussed:** Snapshot capture, Scenarios source, Orphan refs, Migration log

---

## Snapshot capture & location (MIGR-01)

| Option | Description | Selected |
|--------|-------------|----------|
| DevTools → JSON no repo | Console snippet dumps pf_* keys → `deploy/migration/snapshot-alex.json`, committed (private repo, recoverable) | ✓ |
| DevTools → fora do repo | Same export, file at a known path passed via `--input`, not committed | |
| Botão de export no app | Temporary in-app button that downloads the JSON | |

**User's choice:** DevTools → JSON no repo
**Notes:** Satisfies success-criterion #1 ("snapshot stored in repo or known location"); private repo makes committing real data acceptable.

---

## Scenarios: snapshot vs re-seed

| Option | Description | Selected |
|--------|-------------|----------|
| Do snapshot | Same source as everything else; preserves manual edits to scenarios | ✓ |
| Re-seed do seedData.js | Deterministic, scenarios = source code; ignores manual edits | |
| Você decide | Claude compares seedData.js vs snapshot and chooses | |

**User's choice:** Do snapshot
**Notes:** Single source of truth + preserve edits. seedData.js/expandData.js not used as import source.

---

## Orphan relation handling

| Option | Description | Selected |
|--------|-------------|----------|
| Anula a ref, importa | Import the prompt with the broken relation empty + log warning | |
| Pula o prompt | Skip prompts with broken refs entirely; log skipped for review | ✓ |
| Aborta a run | Halt on first orphan (strict); fix snapshot and re-run | |

**User's choice:** Pula o prompt
**Notes:** More conservative than null-the-ref — flags broken provenance rather than silently degrading. Skipped entries logged with the unresolved ref so the snapshot can be fixed and re-run picks up only the skipped records.

---

## Migration log (MIGR-04)

| Option | Description | Selected |
|--------|-------------|----------|
| Arquivo JSON local | `deploy/migration/migration-log-<timestamp>.json` per run; no schema change | ✓ |
| Collection migration_log no PB | New schema migration + admin-UI-auditable records | |
| Só stdout | Print summary to terminal; audit via legacy_id + counts | |

**User's choice:** Arquivo JSON local
**Notes:** No schema change this phase; MIGR-04 explicitly allows "or equivalent."

---

## Claude's Discretion

User chose "Fechar o contexto" — accepted the following discretion items as described (see CONTEXT.md D-05..D-10):
- Auth/run context: server-side Node from Alex's machine against prod PB, authenticated as the `alex` admin user (not superuser); `--dry-run` first, Alex reviews counts before the real run.
- Import order / relation remapping: parents first, `generated_prompts` last, resolve relations via `legacy_id → new PB id` map.
- `legacy_id` = original localStorage record `id`; idempotency = lookup-by-legacy_id-then-skip.
- Date normalization for PB `date` fields (Phase 3 D-09-03 format).
- Legacy helper cleanup (`generateId`/`isSeeded`/`markSeeded`, seedData/expandData retirement) — the Phase-3-deferred cleanup Phase 4 owns.
- Existing Phase-3 canary seeds: default delete as part of the real run so admin sees only real data.

## Deferred Ideas

- Reusable/generic import framework — not needed; genuine one-shot.
- `migration_log` PB collection with admin-UI auditability — revisit only if migrations recur.
- Per-user scenario forks — out of scope; scenarios stay shared (Phase 1 D-08); v2 multi-tenancy concern.
