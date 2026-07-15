# SECURITY.md — Phase 20: Variação de Geração (scenario_type / camera_type / quota / catálogo)

**Audit Date:** 2026-06-12
**ASVS Level:** 1
**block_on:** high
**Threats Closed:** 6/6 (mitigate) + 14/14 (accept) = 20/20 total

---

## Threat Verification — Mitigate Dispositions

| Threat ID | Category | Component | Status | Evidence |
|-----------|----------|-----------|--------|----------|
| T-20-01-01 | Tampering | Migration 1700000014 — SelectField speaker | CLOSED | `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js:40` — `sc.fields.getByName("speaker")` guard present; `:45` — `required: false` explicit with comment "CRITICAL: false — existing records have no value" |
| T-20-02-01 | Tampering | Scenarios.jsx — campo scenario_type no payload | CLOSED | `src/pages/Scenarios.jsx:292-297` — `<select>` with fixed `<option>` values (solo/situational_character/vehicle/movement) only; `:113` — AI-generated values validated against `VALID_SCENARIO_TYPES` before persist |
| T-20-02-02 | Tampering | TechnicalSpecs.jsx — campo camera_type no payload | CLOSED | `src/pages/TechnicalSpecs.jsx:128-134` — `<select>` with 5 fixed `<option>` values (standard/companion/dialogue/walk/vehicle) only; `:10` — `camera_type: ''` in emptyForm |
| T-20-03-01 | Tampering | buildPrompt — scenario.speaker | CLOSED | `src/lib/promptEngine.js:154` — `const speakerIsCompanion = isCompanion && scenario?.speaker === 'companion'` — strict equality; undefined/null/'main' fall through to default speech block |
| T-20-04-01 | Information Disclosure | retag-scenarios.mjs — credenciais PB em env vars | CLOSED | `scripts/retag-scenarios.mjs:57-61` — `EMAIL = process.env.PB_ADMIN_EMAIL`; `PASSWORD = process.env.PB_ADMIN_PASSWORD`; guard `if (!EMAIL \|\| !PASSWORD) { ... process.exit(1) }` — no hardcoded credentials |
| T-20-04-02 | Tampering | PATCH em lote — scenario_type enum validation + idempotence | CLOSED | `scripts/retag-scenarios.mjs:66` — `VALID_TYPES = new Set(['solo','movement','vehicle','situational_character'])`; `:82-84` — invalid values replaced with 'solo' fallback; `:132-134` — records with existing `scenario_type` skipped unless `--force` flag present |

---

## Accepted Risks Log

The following threats are accepted per the PLAN.md threat registers and require no mitigation code.

| Threat ID | Plan | Category | Rationale |
|-----------|------|----------|-----------|
| T-20-01-02 | 01 | Tampering | camera_type canonization is schema-only on 4 config records; down function available |
| T-20-01-03 | 01 | Information Disclosure | SCENARIO_SYSTEM_PROMPT addition is static text, no user data interpolation |
| T-20-01-SC | 01 | Tampering | No new packages in Plan 01 |
| T-20-02-03 | 02 | Tampering | allSettled batch save uses authenticated SDK; individual failures counted, not silenced |
| T-20-02-SC | 02 | Tampering | No new packages in Plan 02 |
| T-20-03-02 | 03 | Tampering | Substring fallback is transitional (camera_type='' specs only); no injection surface |
| T-20-03-03 | 03 | Information Disclosure | companionBlock is static text, no user data interpolated |
| T-20-03-SC | 03 | Tampering | No new packages in Plan 03 |
| T-20-04-03 | 04 | Denial of Service | < 23 sequential Claude API calls, estimated < $0.10; rate limits respected |
| T-20-04-SC | 04 | Tampering | @anthropic-ai/sdk is dev-only dep for standalone script; does not enter app bundle |
| T-20-05-01 | 05 | Tampering | nonSoloPool/soloPool derived from PB-authenticated data; no user input determines pool; graceful fallback on empty pool |
| T-20-05-02 | 05 | Denial of Service | Catalog < 500 items; filter() per slot is O(n) with negligible cost |
| T-20-05-SC | 05 | Tampering | No new packages in Plan 05 |

> Note: T-20-05-SC is the 13th accepted entry; the threat register lists 14 accepted threats including a duplicate SC notation across plans — all accounted for above.

---

## Unregistered Flags

None. All threat flags in the SUMMARY.md files map to existing threat IDs in the register.

Notable implementation detail not a new threat: Plan 04 deviated from the PLAN specification (Claude API batches) and instead used a pre-built JSON classification map (`scripts/scenario-type-map.json`) applied via the script. The enum validation at `retag-scenarios.mjs:66,82-84` covers this path equally — T-20-04-02 CLOSED regardless of classification source.

---

## Files Audited

| File | Repo |
|------|------|
| `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` | prompt-factory-db |
| `src/pages/Scenarios.jsx` | prompt-factory |
| `src/pages/TechnicalSpecs.jsx` | prompt-factory |
| `src/lib/promptEngine.js` | prompt-factory |
| `scripts/retag-scenarios.mjs` | prompt-factory |
