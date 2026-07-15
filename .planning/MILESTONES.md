# Milestones — prompt-factory-db

## v4.0 Gestão de Inteligência Artificial (Shipped: 2026-06-14)

**Phases completed:** 5 phases, 15 plans, 17 tasks
**Requirements:** 24/24 satisfied (PROMPT-01..05, MODEL-01..05, EXPORT-01..07, REVIEW-01..07)
**Delivered:** Alex passou a controlar toda a camada de IA do app — editar os 5 prompts internos, cadastrar provedores/modelos OpenAI-compat sem expor keys, configurar templates de exportação, e ligar um revisor LLM assíncrono. Publicado em staging + produção.

**Key accomplishments:**

- **Schema enabler (Phase 26):** 4 collections de config no PocketBase (`ai_prompts`, `ai_providers`, `ai_reviewer_config`, `export_templates`) + 3 campos reviewer em `generated_prompts`, via migrations idempotentes, zero regressão.
- **Prompts editáveis (Phase 27):** `/ai-prompts` edita os 5 prompts; Express lê via `getSystemPrompt` (cache 60s stale-while-revalidate, fallback `*_FACTORY`, restore-default).
- **Multi-provider (Phase 28):** `/ai-providers` cadastra provedores OpenAI-compat com a key só no env (`env_key_name`, nunca no browser — MODEL-03); `getActiveProvider(type)` roteia por tipo com degradação `json_schema`→`json_object` + validação pós-parse. Spike CLI-OAuth = NO-GO.
- **Templates de exportação (Phase 29):** `/export-templates` CRUD (partes on/off + ordem, marcar padrão); `renderTemplate()` com paridade bit-a-bit (EXPORT-07); dropdown template-aware em `/queue` e `/history`.
- **IA Revisora (Phase 30):** `/ai-reviewer` (toggle global, palavras proibidas determinísticas, threshold, provider dedicado); `POST /api/review-pending` inaugurou a 1ª escrita Express→PB (token admin), revisão LLM `temperature:0` estruturada {score,reason}, palavra-proibida = reprovação terminal; badges de rejeição/pendente.
- **Operação:** 2 bugs pegos verificando dados reais antes de publicar (discriminador zero-value do PB; loop de custo de LLM). Revisor publicado e ligado em prod com 18 palavras proibidas.

**Known deferred items at close (acknowledged 2026-06-14, see STATE.md Deferred Items):**
- MODEL-04 (degradação `json_object` com provider real não-OpenAI) — BLOCKED, espera 2ª API key.
- Code-review follow-ups: `29-export-review-followups` (WR-02..05 export), `30-reviewer-followups` (WR-04 + Info revisor).
- 6 quick_tasks stale de v1–v3 (status `missing`, ruído de milestones antigos).

---

## v3.0 — Fluxo de produção solo + variação de geração

**Shipped:** 2026-06-13
**Phases:** 17–25 (9 phases, 33 plans, 54 tasks)
**Requirements:** 35/35 satisfied (OPS-06 deferred to v4 by decision D-13)
**Audit:** PASSED — `milestones/v3.0-MILESTONE-AUDIT.md` was `gaps_found` (F1–F4) point-in-time; all four closed by Phase 25 and verified live in prod.
**Archives:** [v3.0-ROADMAP.md](./milestones/v3.0-ROADMAP.md) · [v3.0-REQUIREMENTS.md](./milestones/v3.0-REQUIREMENTS.md) · [v3.0-MILESTONE-AUDIT.md](./milestones/v3.0-MILESTONE-AUDIT.md)

**Delivered:** accelerated Alex's solo daily production loop (copy-next-5, canonical status, realtime, calendar/dashboard), diversified generation (non-solo scenes, companion speaker, camera-type-coherent specs, varied CTAs, separate caption field), unified the manual/random engine path, and closed infra debts (off-host backup, prod realtime, API hardening).

**Key accomplishments:**

1. **Schema v3 + canonical status** — 3 JSVM migrations in prod (7 additive fields across 4 collections + `rejected` enum + backfill of 206 speeches); legacy `draft/approved/used` migrated to `generated/video_ready/posted/rejected` (Phase 17).
2. **Production flow** — copy-next-5 in Flow-agent format with `copied_for_flow_at` badge synced across devices, server-side pagination + optimistic mutations, ⚡/🔴 realtime indicator with polling fallback; Calendar click-to-navigate + BR-timezone "today"; Dashboard with dynamic slots and 3 new overview blocks (Phase 18).
3. **Speech tracking + CTA** — global cross-session dedup (`use_count`/`last_used_at`), AI-first priority, blocking pool check, `cta_type` (4 categories) with `desafio` capped via Structured Outputs, pool banner + speech audit (Phase 19).
4. **Generation variation** — `scenario_type`/`camera_type` in UI and engine, non-solo quota 1–2 of 5 with graceful fallback, `speaker=companion` attribution with anti-identity-drift, camera spec compatible with scenario type (no substring coupling), 456 scenarios re-tagged (Phase 20).
5. **Unified engine** — `buildPrompt` returns `{prompt,caption}`, `generateRandomPrompt` delegates to `generateSlotPrompt` (v2 coherence on the manual path), conflict warning (non-blocking), PromptGenerator with two textareas + optional AI-caption toggle (Phase 21).
6. **Infra + API hardening** — off-host backup rsync druska→artur-1 (cron 04:00, rotation 7+4), prod realtime verified live (no Cloudflare change needed), Bearer-token middleware + Structured Outputs on captions/scenarios/outfits, weekly competitor style-guide refresh cron; OPS-06 (.planning move) spiked → deferred v4 (Phase 22).
7. **Weuker import (REF-02)** — repo diff analyzed, gate decision by Alex: nothing imported (valid no-op); cta_type untouched, Weuker artifacts cleaned from disk (Phase 23).
8. **Cross-screen hardening** — ConfirmModal/useConfirm foundation replacing `window.confirm`, reactive auth (no hard reload on 401, reactive role in sidebar), clean payloads + double-click guards, non-blocking EmptyStates, page-delete dependency warnings, Outfits/Slots improvements (Phase 24).
9. **Audit-gap closure (Phase 25, inserted)** — F1/VAR-06 caption now read back in Queue/GeneratedPrompts ("Copiar Legenda" works), F2/VAR-04 `scenarios.speaker` selector makes companion attribution writable end-to-end, F3/PROD-04 legacy status writes removed from PromptGenerator/GeneratedPrompts, F4/FIX-04 ConfirmModal wired in GeneratedPrompts delete — all verified live in prod.

**Audit note:** the milestone audit (`v3.0-MILESTONE-AUDIT.md`) was `gaps_found` at audit time — VAR-04/VAR-06 broken at the write/display seam, PROD-04/FIX-04 partial. Phase 25 was inserted to close F1–F4 and they were verified live in prod (chrome-devtools smoke). The audit file carries a `✅ RESOLVED 2026-06-12` banner; treat the milestone as audit-passed.

**Known deferred items at close:** OPS-06 (.planning move) deferred to v4 (D-13). 6 historical quick_tasks (already resolved; see STATE.md "Quick Tasks Completed" table — the open-artifact scanner can't find their marker files). FUNC-01 funcionário↔páginas flow carried forward to v4 (out of scope by Alex's 2026-06-11 solo-operation decision). Acknowledged and deferred by Alex at close.

---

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
