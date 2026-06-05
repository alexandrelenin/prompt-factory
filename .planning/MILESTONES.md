# Milestones — prompt-factory-db

Historical record of shipped versions. Full archives in `.planning/milestones/`.

---

## v2.0 — Motor de coerência + catálogo

**Shipped:** 2026-06-05
**Phases:** 11–16 (6 phases, 17 plans)
**Requirements:** 25/25 satisfied
**Audit:** PASSED (`milestones/v2.0-MILESTONE-AUDIT.md`)
**Archives:** [v2.0-ROADMAP.md](./milestones/v2.0-ROADMAP.md) · [v2.0-REQUIREMENTS.md](./milestones/v2.0-REQUIREMENTS.md)

**Delivered:** generation made coherent (time-of-day, outfit formality, emotion) and varied (broad per-archetype catalog), with dead engine logic removed and posting slots made configurable.

**Key accomplishments:**
1. **Configurable slots (CRUD)** — `posting_slots` collection + admin "Slots" page; `getSlotConfig` reads from DB (SLOT-01..04).
2. **Time-of-day coherence** — engine matches scene to the slot's time bucket (morning/afternoon/dusk/night) with layered fallback; ends "everything in daylight" on Veo3 (TIME-01..03).
3. **Catalog expansion** — ~30 scenes / ~15 outfits per archetype (330 scenes, 165 outfits in prod), distributed across buckets, with `dress_code` (CAT-01..05).
4. **Deep coherence** — `emotion_category` normalized 22→7, AI output locked to the 7 via OpenAI Structured Outputs; slot filters speech by emotion+intensity and outfit by formality; anti-repetition of consecutive scene+outfit pairs (COH-01..05).
5. **Flow Characters** — "Personagem Flow" button, `@handle` mode, English `**wardrobe:**` line, lean prompt + Flow Agent Instructions export, deployed (FLOW-01..05).
6. **Engine cleanup** — dead `scenario_match` removed, `generateSlotPrompt` unified path (ENG-01..03).

**Audit note:** the v2.0 audit found COH-04 (slot-filters-outfit-by-formality) dead-wired in prod — the engine was correct but slots had no formality value and the CRUD had no field. Closed before milestone close by **quick task 260605-iuu** (migration 1700000010 backfilled formality on all 5 slots; Slots.jsx formality select added; prod-verified end-to-end).

**Known deferred items at close:** COH-05 cross-session outfit cap (within-session only); PromptGenerator single-prompt path lacks v2 coherence (by design); Phase 16 residual human UAT (live BULK COH-05 observable); 2 open quick tasks (260529-jiv, 260601-wrl); Phase 10/16 VERIFICATION human_needed checks. Acknowledged and deferred by Alex at close.

---

## v1.0 — Migração para banco real

**Shipped:** 2026-06-03 (archived retroactively 2026-06-05)
**Phases:** 1–10 (10 phases, 40 plans)
**Requirements:** 56 formal — 53 Validated, 1 N/A, 2 Deferred (+ phases 9–10 delivered without formal REQ-IDs)
**Archives:** [v1.0-ROADMAP.md](./milestones/v1.0-ROADMAP.md) · [v1.0-REQUIREMENTS.md](./milestones/v1.0-REQUIREMENTS.md)

**Delivered:** migrated prompt-factory's persistence layer from browser localStorage to PocketBase (real DB, cross-device sync, multi-user with role-gated funcionário access), then built the competitor-informed generation engine on top.

**Key accomplishments:**
1. **PocketBase on Coolify/druska** — pinned image, named volume, pre-DNS superuser + MFA, schema-as-code for 8 collections (INFRA, SCHEMA).
2. **Frontend auth** — `/login`, RequireAuth, logout, `pb.js` singleton, CSP (AUTH).
3. **Async data layer** — `storage.js` rewritten as a PB SDK wrapper preserving the public API across ~15 pages with loading/error states + ErrorBoundary (DATA).
4. **One-shot migration** — idempotent server-side import of Alex's localStorage snapshot via `legacy_id` (MIGR).
5. **Roles + API rule hardening** — admin/funcionário, 5-rule matrix per collection, owner-forge/reassign blocked, per-role smoke tests (ROLES).
6. **Realtime, backup, CF Access cleanup** — leak-proof ProductionQueue subscription (RT), on-host backup + restore drill + runbook (OPS), Cloudflare Access removed from app subdomain (CFA).
7. **Competitor-informed engine (Phases 9–10)** — 373 `competitor_refs` imported + distilled to a style-guide JSON, archetype-filtered shared catalog, des-Weukerização of legacy assets.

**Known deferred items at close:** OPS-03 off-host backup → BACKLOG B-04; RT-02 in-browser cross-device sync → BACKLOG B-05 (Cloudflare Tunnel SSE); RT-04 WS status indicator (optional, dropped); plan 06-03 prod-verification (Phase 6 closed 2/3).

---
