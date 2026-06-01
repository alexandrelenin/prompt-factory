---
phase: 10
slug: des-weukeriza-o-engine-de-gera-o-competitor-informed
status: verified
threats_total: 24
threats_closed: 24
threats_open: 0
asvs_level: 1
created: 2026-06-01
audited: 2026-06-01
---

# Phase 10 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Phase: Des-Weukerização + Engine de Geração Competitor-Informed
> Register authored at plan time (`register_authored_at_plan_time: true`) — this audit verifies each declared mitigation exists in implemented code; it does not build a retroactive register.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Operator workstation → PocketBase (prod) | One-shot Node migration/regen scripts authenticate to prod PB with `users` superuser-equivalent credentials from gitignored `.env`; perform destructive updates | Persona/scenario/outfit/speech records (catalog content) |
| Operator workstation → OpenAI API | `distill-style-guide.js` sends competitor_refs text to gpt-4o-mini | 3rd-party-derived competitor descriptions/transcriptions (structural patterns extracted, not redistributed) |
| Browser SPA / regen script → Express API (`/api/generate-*`) | AI generation endpoints behind Coolify + Cloudflare; no per-request auth on the API path | Generation prompts; OpenAI key never crosses (server-side only, container env) |
| Express API → competitor-style-guide.json | Read-only static artifact bundled in image; injected into all AI system prompts as structural reference | Structural engagement patterns (no verbatim 3rd-party text) |
| PocketBase API rules (prod) | Shared-catalog collections (scenarios/outfits/speeches) ownerless; access gated by collection API rules configured in PB admin UI | Catalog reads/writes per authenticated user |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-10-01 | Tampering | add_archetype migration | mitigate | `SelectField` `archetype` declared `required: false` so ~1000 legacy rows are not invalidated — `1700000002_add_archetype.js:46` | closed |
| T-10-02 | DoS | container restart downtime | accept | Brief restart during migration apply; documented, single-user private app | closed |
| T-10-03 | Tampering | docker cp wrong container | mitigate | Operational control (verify container before cp); no in-repo code surface. Scripts target prod via `PB_URL` env, not `docker cp` | closed |
| T-10-04 | Info Disclosure | style-guide = 3rd-party-derived patterns | mitigate | `SYSTEM_PROMPT` extracts STRUCTURAL patterns only with explicit anti-verbatim rule (D-08); temperature 0.3 — `distill-style-guide.js:69-91,221` | closed |
| T-10-05 | Repudiation | OpenAI cost untracked | accept | Usage logged in artifact `_usage` (`distill-style-guide.js:251-257`); cost <$0.01, single-user | closed |
| T-10-06 | Tampering | style-guide non-deterministic | mitigate | `temperature: 0.3` (`distill-style-guide.js:221`); artifact versioned/committed, not auto-redistilled (one-shot script) | closed |
| T-10-07 | Spoofing | OPENAI_API_KEY missing → silent fail | mitigate | Explicit guard `process.exit(1)` if key absent before any call — `distill-style-guide.js:52-56` | closed |
| T-10-08 | Tampering | cleanup updates wrong persona | mitigate | `--confirm` flag + `EXPECTED_LEGACY_COUNT` count assertion + human review print; refuse-by-default — `cleanup-legacy.js:32,39,109-131` (CR-01 fix, commit 235abb6). **Residual: operator must supply real legacy allowlist/count (TODO at :81-85) — safe state is refuse-by-default** | closed |
| T-10-09 | DoS | update loop auto-cancel bug | mitigate | `pb.autoCancellation(false)` + `requestKey: null` on all reads/writes — `cleanup-legacy.js:44,87,144,184,206`; `regen-pool.js:52` + all create/update; `distill-style-guide.js:42,114` | closed |
| T-10-10 | Tampering | script deletes personas instead of unlink | mitigate | Update-only: `{ persona_id: '', status: 'inactive' }`, never `.delete()` — `cleanup-legacy.js:183,205` | closed |
| T-10-11 | Repudiation | no audit trail | mitigate | `writeFileSync` JSON audit log with `ran_at`/`completed_at` timestamps — `cleanup-legacy.js:229-230`; `regen-pool.js:778-781` | closed |
| T-10-12 | DoS | readFileSync fails if style-guide missing → server down | mitigate | `existsSync` check with dev+container path fallback, explicit throw if not found — `prompt-factory/api/server.js:39-46`; artifact bundled into image — `prompt-factory/Dockerfile:16` | closed |
| T-10-13 | Info Disclosure | guideSection via OpenAI prompts | accept | Structural patterns only (D-08); `guideSection` labeled "usar como referência ... NUNCA copiar" — `prompt-factory/api/server.js:47` | closed |
| T-10-14 | Elevation | /api/generate-outfits no auth → key abuse | mitigate | Same auth model as existing `/api/generate-*` endpoints (no per-request auth by design); app private behind Coolify+Cloudflare; `OPENAI_API_KEY` server-side only in container env — `prompt-factory/api/server.js:35,257` | closed |
| T-10-15 | Tampering | removing captionTemplates breaks BulkGenerator useAi=false | mitigate | `useAi` defaults false; AI caption failure falls back to templates — `prompt-factory/src/pages/BulkGenerator.jsx:37,384`; build verified (10-04 SUMMARY) | closed |
| T-10-16 | Tampering | ownerless outfits + owner-filtered API rule → empty list | mitigate | `owner.required=false` migration — `1700000003_owner_optional.js:38`; storage no longer injects owner for outfits/speeches (`OWNED` set excludes them) — `prompt-factory/src/lib/storage.js:47-52`. **API rule `@request.auth.id != ""` lives in PB prod (admin UI), not repo — verification-by-inspection required against deployed instance** | closed |
| T-10-17 | Info Disclosure | speeches lose competitor_refs UI | accept | Improvement, no negative security impact | closed |
| T-10-18 | Tampering | ownerless outfits leak to employees | accept | Phase 5 (roles) concern; single-user today; known documented gap | closed |
| T-10-19 | DoS | mass legacy inactivation before floor met → thin app | mitigate | Phase 3 runs only after per-collection floor gate; honest dry-run (no faked `floorsMet`); `--confirm` + per-collection `EXPECTED_LEGACY_*` assertions — `regen-pool.js:587-616,632-636,645,679,712` (CR-02 fix, commit 07f77df). **Residual: operator must set expected counts + real predicate (TODO at :643,678,730)** | closed |
| T-10-20 | Tampering | regen verbatim competitor content (D-08) | mitigate | Style-guide injects PATTERNS not text (`server.js:47`); `OUTFIT_SYSTEM_PROMPT` "descrições ORIGINAIS ... NUNCA copie nem adapte conteúdo de terceiros" (`server.js:255`), scenario/speech prompts force originality + Spanish; catalog saved with NO owner/persona_id (D-02) — `regen-pool.js:337-338,438` | closed |
| T-10-21 | DoS | infinite regen loop on endpoint failure | mitigate | `MAX_ROUNDS = 3` per archetype per collection; `break` on fetch error + partial audit log written — `regen-pool.js:86,290,313,394,417,495,523,780` | closed |
| T-10-22 | Elevation | ownerless speeches/outfits visible to any authed user | accept | Phase 5 concern; single-user today; known documented gap | closed |
| T-10-23 | Repudiation | no per-archetype OpenAI cost log | mitigate | `stats.estimated_cost_usd` accumulated from endpoint `usage.estimated_cost` into audit log — `regen-pool.js:179,307,411,517,765,780` | closed |
| T-10-SC | Tampering | npm/pip installs | accept | Migration `package.json` adds only `openai` + `dotenv` (pocketbase pre-existing) — `deploy/migration/package.json:10-14`; sibling app added no new deps in phase 10 (helmet/openai/cors/express pre-existing from auth phase, commit a016b1e) | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

> T-10-SC represents the ×6 supply-chain (no-new-install) accept entries collapsed into one register row — verified once across all phase-10 plans.

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-10-01 | T-10-02 | Container restart on migration apply is a brief, expected downtime window for a single-user private app. No HA requirement. | Alex | 2026-06-01 |
| AR-10-02 | T-10-03 | `docker cp`/container-targeting is an operational step performed by the operator; scripts themselves target prod via `PB_URL`, not container copies. Verify-container-before-cp is a runbook control. | Alex | 2026-06-01 |
| AR-10-03 | T-10-05 | OpenAI distillation cost is <$0.01 per run; `_usage` block is logged in the artifact. No billing-abuse exposure for a single-user private tool. | Alex | 2026-06-01 |
| AR-10-04 | T-10-13 | `guideSection` injected into prompts carries only structural engagement patterns (D-08), explicitly labeled "NUNCA copiar". No verbatim 3rd-party content disclosed. | Alex | 2026-06-01 |
| AR-10-05 | T-10-17 | Removing the competitor_refs UI from speeches is a UX improvement with no negative security impact. | Alex | 2026-06-01 |
| AR-10-06 | T-10-18 | Ownerless outfits visible across users is a Phase 5 (roles/multi-user) concern. Today the app is single-user (Alex only). Known, documented gap to be closed when employee logins are introduced. | Alex | 2026-06-01 |
| AR-10-07 | T-10-22 | Ownerless speeches/outfits visible to any authenticated user — same Phase 5 multi-user concern as AR-10-06. Single-user today. | Alex | 2026-06-01 |
| AR-10-08 | T-10-SC | No new third-party installs beyond `openai` + `dotenv` (migration tooling). Supply-chain surface unchanged in the app. | Alex | 2026-06-01 |

---

## Verification-by-Inspection Items (not code gaps)

These mitigations are CLOSED but depend on state outside the repo — confirm against the deployed instance, not the source tree:

- **T-10-16 PocketBase API rules.** The List/View/Create/Update/Delete rules for `outfits`/`speeches` (expected `@request.auth.id != ""`) are configured in the PocketBase admin UI (prod), not in repo migration code. The code-side prerequisites (owner optional + no owner injection) are present and verified; confirm the rule strings on the deployed `pb.institutosintonia.com.br` instance.
- **T-10-08 / T-10-19 operator inputs.** Both destructive scripts are safe-by-default (refuse to write without `--confirm` + an explicit expected-count assertion). The real legacy-identity allowlist / `EXPECTED_LEGACY_*` values are TODO markers the operator must supply at run time (`cleanup-legacy.js:81-85`, `regen-pool.js:643,678,730`). The refuse-by-default posture is the correct closed state; a real run additionally requires human-supplied identity values.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-06-01 | 24 | 24 | 0 | gsd-security-auditor (Claude) |

Prior hardening credited: code review `10-REVIEW.md` (2 critical, 7 warning) fully remediated in `10-REVIEW-FIX.md` (CR-01, CR-02, WR-01..WR-07 — commits 235abb6, 07f77df, dd20445, 30b3c20, e53653f, e759c55, 9185f61, 13c2ecc).

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-06-01
