---
phase: 16
slug: deep-coherence-outfit-emotion
status: verified
threats_open: 0
asvs_level: 1
created: 2026-06-08
---

# SECURITY.md — Phase 16 (deep-coherence-outfit-emotion)

**Audit date:** 2026-06-08
**ASVS Level:** L1 (default)
**block_on:** default (open)
**Result:** SECURED — 9/9 threats closed (8 mitigated, 1 accepted)

Verification method: each declared mitigation confirmed present in implemented code by file:line.
Implementation files were NOT modified. Code spans two repos:
`prompt-factory-db` (migration) and `prompt-factory` (Express + React).

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| migração → dados de PROD | A migração 1700000008 reescreve `emotion_category` em registros ao vivo no PB druska | speeches.emotion_category (873 registros) |
| OpenAI → server.js | Saída do modelo é entrada não-confiável, gravada como dado de fala | emotion_category, intensity_level gerados |
| dados de catálogo → motor | outfits/speeches podem ter campos ausentes (dress_code) quando Phase 15 não rodou | dress_code, formality (possivelmente vazios) |
| estado de loop → motor | usedOutfitCount/prevPair acumulados no caller alimentam as restrições do motor | contadores de anti-repetição por dia/página |

---

## Threat Verification

| Threat ID | Category | Disposition | Status | Evidence |
|-----------|----------|-------------|--------|----------|
| T-16-01 | Tampering | mitigate | CLOSED | Idempotency guard `if (current === canonical) continue` + `MAPPING[current] === undefined` skip at `pb_migrations/1700000008_normalize_emotion_category.js:80-88`; `record.set`/`app.save` only on diff (90-91). `down` is documented no-op (102-105). Native PB backup `pb_backup_acme_20260605132959.zip` (3.26 MB) taken before apply (16-01-SUMMARY.md:48). |
| T-16-02 | Repudiation | mitigate | CLOSED | Per-source-value count + total logged with `[migration ${MID}]` prefix at `1700000008...js:97-101`; `countBySource` accumulated at line 93. Prod log captured 138 changes / 735 skipped (16-01-SUMMARY.md:50). |
| T-16-03 | Tampering | mitigate | CLOSED | `response_format: { type: 'json_schema', json_schema: { strict: true } }` at `api/server.js:131-135`; `emotion_category` enum=CANONICAL_EMOTIONS (145), `intensity_level` enum=[1,2,3,4] (146), `additionalProperties:false` + `required` (149). Server-side safety net `normalizeEmotion` (NFD accent strip) at 49-56, applied per item at 172. |
| T-16-04 | Info Disclosure / Integrity | mitigate | CLOSED | `if (choice.message.refusal || choice.finish_reason !== 'stop') throw new Error(...)` at `api/server.js:163-164` — partial/refused batch not persisted, retried by caller. Fragile regex parse removed from generateBatch (the remaining `content.match(/\[` at 249/309/348 are unrelated legacy endpoints, not the json_schema path). |
| T-16-05 | Denial of Service | mitigate | CLOSED | Every outfit restriction is auto-disabling: cap `if (belowCap.length > 0)` (`promptEngine.js:439`), formality `if (exactFormality.length > 0)` (448) / `if (adjacentFormality.length > 0)` (454), consecutive-pair `if (filtered.length > 0)` (469). Speech ladder layers all guarded `if (availableSpeeches.length === 0) = poolSpeeches` (415-417). Final sortition over `availableOutfits` never empty when poolOutfits>0 (474); `return null` only when a base pool/techSpec is empty (347). |
| T-16-06 | Tampering | mitigate | CLOSED | `if (formality)` gate skips whole formality block when falsy (`promptEngine.js:443`); `hasAnyDressCode` guard (444-445) skips proximity when no outfit has dress_code — covers Phase 15 not run. `getAdjacentFormality` returns `[]` for unknown input (248-255). |
| T-16-07 | Tampering | mitigate | CLOSED | `usedOutfitCount`/`prevPair` declared in SAME scope as `usedSpeechIds`/`usedScenarioCount` in BOTH loops: persona-only loop `BulkGenerator.jsx:181-184`, per-page loop `261-271`. Accumulated after `if (!result) continue` in both: 215-216 and 303-304. Per-day/page reset inherited from scope. |
| T-16-08 | Denial of Service | mitigate | CLOSED | Engine restrictions auto-disable (see T-16-05). Threading guarded by `if (!result) continue` (`BulkGenerator.jsx:209, 297`). Smoke harness reported 0/16500 violations and 0 holes (16-04-SUMMARY.md:62). |
| T-16-SC | Tampering | accept | CLOSED (accepted) | No package manifest changes across phase-16 commits: `git diff 0567f41~1 6d10e9a -- package.json package-lock.json` is empty. Migration runs in the PB binary (JSVM); server uses pre-existing `openai` SDK. Accepted risk: no new supply-chain surface introduced. |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-16-SC | T-16-SC | No npm/pip/cargo packages added in any of the four phase-16 plans. Empty diff on `package.json`/`package-lock.json` across the phase commit range. Migration runs inside the PocketBase Go binary's JSVM; the OpenAI Structured Outputs change reuses the already-present `openai` SDK. No new dependency to vet. | Alex | 2026-06-08 |

---

## Unregistered Flags

None. All four SUMMARY.md `## Threat Flags` sections explicitly report "no new surface beyond the plan threat model" (16-01:109, 16-03:101) or contain no new attack surface (16-02, 16-04). No threat flag without a register mapping.

---

## Auditor Notes (non-blocking observations)

These do NOT affect any threat disposition and are recorded for transparency only:

1. `pb_migrations/1700000008...js` MAPPING object literal contains a duplicate JS key `"pregunta direta"` (lines 48-49). In JS the later key wins; both map to the same canonical `"pergunta direta"`, so behavior is unchanged. The SUMMARY correctly documents 15 effective keys (not 16). No security impact.
2. `api/server.js` retains `content.match(/\[[\s\S]*\]/)` regex parsing at lines 249/309/348 — these belong to separate legacy endpoints, NOT the `generateBatch` json_schema path which had its fragile parse removed (T-16-04 path verified clean). Outside phase-16 scope; flagged for awareness only.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-06-08 | 9 | 9 | 0 | gsd-security-auditor |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-06-08
