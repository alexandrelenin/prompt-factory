---
status: complete
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
source: [10-01-SUMMARY.md, 10-02-SUMMARY.md, 10-03-SUMMARY.md, 10-04-SUMMARY.md, 10-05-SUMMARY.md, 10-06-SUMMARY.md]
mode: read-only (Claude-driven via chrome-devtools + prod PB queries; no writes, no OpenAI spend)
app_url: https://prompt-factory.institutosintonia.com.br
pb_url: https://pb.institutosintonia.com.br
started: 2026-06-01T15:18:25Z
updated: 2026-06-01T15:18:25Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: App loads at deployed URL, login succeeds, shell renders, no console errors; PB /api/health green
result: pass
evidence: PB /api/health returns {"message":"API is healthy."}; app loaded at /prompt-factory/ already authenticated as smoke@example.com; Dashboard rendered (110 prompts hoje, 11 páginas ativas); zero console errors/warnings

### 2. Archetype schema live in prod
expected: PB collections personas/scenarios/outfits/speeches expose an `archetype` field with 11 values; archetype selects in the app are populated with the 11 slugs
result: pass
evidence: archetype field queryable on all 4 collections; Scenarios + Outfits "Gerar com IA" modals list exactly 11 slugs (rancheiro, magnata, capitao, medico, vinhateiro, escritor, bombeiro, chef, musico, carpinteiro, arquiteto)

### 3. Scenarios page — archetype AI modal
expected: Scenarios page loads; "Gerar com IA" modal opens with an archetype select (11 slugs) + quantity input; existing scenarios are shared-catalog (no persona link). (modal opened only — no generation triggered)
result: pass
evidence: 275 scenarios listed; modal "Gerar Cenários com IA" has 11-slug archetype select, qty spinbutton (default 8, max 20), helper "salva no catálogo compartilhado (sem persona_id)", "Gerar" disabled until archetype chosen; no generation triggered

### 4. Outfits page — new AI generation modal
expected: Outfits page loads; new AI generation modal (added in 10-05) opens with archetype select + qty + spinner state. (modal opened only — no generation triggered)
result: pass
evidence: 100 outfits listed (active = competitor-informed PT across all 11 archetype codes, legacy English O01–O45 inactive); modal "Gerar Outfits com IA" has 11-slug select + qty (default 6) + shared-catalog helper; no generation triggered

### 5. Speeches page — no breakage after competitor_refs removal
expected: Speeches page loads and lists speeches normally; no errors from the removed competitor_refs fetch
result: pass
evidence: 873 falas listed (Spanish "Corazones que Conectan"-style captions, conexão emocional/curiosidade categories); category + intensity filters present; zero console errors

### 6. Pool de-Weukerized & competitor-informed (prod PB counts)
expected: competitor-informed active pool (~110 scenarios, ~55 outfits, ~275 speeches), Weuker legacy retired to inactive (~150/28/150), 447 AI* speeches active, American persona assets unlinked
result: pass
evidence: prod PB — scenarios: 110 active w/ archetype + 5 persona-linked kept (160 inactive); outfits: 55 active w/ archetype (45 inactive = 28 Weuker + 17 American); speeches: 275 active w/ archetype + 448 AI* active (150 inactive); 270/275 scenarios have empty persona_id. Counts match 10-06 SUMMARY claims.

### 7. Personas archetype backfill
expected: 11 personas carry correct archetype slugs (P01=rancheiro … P11=arquiteto)
result: pass
evidence: prod PB — 11 active personas P01→P11 map exactly: rancheiro, magnata, capitao, medico, vinhateiro, escritor, bombeiro, chef, musico, carpinteiro, arquiteto; 10 American personas preserved as inactive

### 8. Shared-catalog ownerless records (owner.required=false)
expected: scenarios/outfits include records with empty `owner`, confirming the owner_optional migration
result: pass
evidence: prod PB — outfits: 55 ownerless; speeches: 276 ownerless. (scenarios collection has no `owner` field at all — never owner-scoped.) owner.required=false confirmed in effect for the shared-catalog collections.

## Summary

total: 8
passed: 8
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

[none — all tests passed]
