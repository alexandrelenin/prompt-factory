# Roadmap: prompt-factory-db

**Defined:** 2026-05-24
**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Milestones

- ✅ **v1.0 — Migração para banco real** — Phases 1–10 (shipped 2026-06-03)
- ✅ **v2.0 — Motor de coerência + catálogo** — Phases 11–16 (shipped 2026-06-05)
- ✅ **v3.0 — Fluxo de produção solo + variação de geração** — Phases 17–25 (shipped 2026-06-13)
- ✅ **v4.0 — Gestão de Inteligência Artificial** — Phases 26–30 (shipped 2026-06-14)

Full details for v1/v2/v3 archived in `.planning/milestones/`.


## Phases

_Nenhum milestone ativo — **v4.0 foi entregue (2026-06-14)**. Inicie o próximo com `/gsd-new-milestone`._

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 26. Schema Foundation | v4.0 | 2/2 | Complete   | 2026-06-13 |
| 27. Gestão de Prompts | v4.0 | 2/2 | Complete    | 2026-06-13 |
| 28. Gestão de Modelos | v4.0 | 3/3 | Complete    | 2026-06-13 |
| 29. Templates de Exportação | v4.0 | 3/3 | Complete    | 2026-06-13 |
| 30. IA Revisora | v4.0 | 5/5 | Complete    | 2026-06-13 |

## Historical Phases

<details>
<summary>✅ v4.0 — Gestão de Inteligência Artificial (Phases 26–30) — SHIPPED 2026-06-14</summary>

**Goal:** Dar ao Alex controle sobre a camada de IA do app — editar prompts internos, trocar de modelo/provedor, revisar automaticamente itens gerados, e configurar templates de exportação.

- [x] Phase 26: Schema Foundation (2/2 plans) — 4 collections PB + campos reviewer em generated_prompts
- [x] Phase 27: Gestão de Prompts (2/2 plans) — /ai-prompts edita os 5 prompts; Express lê via getSystemPrompt (cache 60s, fallback *_FACTORY)
- [x] Phase 28: Gestão de Modelos (3/3 plans) — /ai-providers OpenAI-compat (key só no env), getActiveProvider(type) + degradação json_object; spike CLI OAuth = NO-GO
- [x] Phase 29: Templates de Exportação (3/3 plans) — /export-templates CRUD + renderTemplate() (paridade EXPORT-07); dropdown em /queue e /history
- [x] Phase 30: IA Revisora (5/5 plans) — /ai-reviewer (toggle/threshold/palavras proibidas/provider); POST /api/review-pending (1ª escrita Express→PB, LLM temp:0); badges; publicado staging+prod

**UAT pendente:** MODEL-04 (degradação json_object com provider real não-OpenAI) bloqueado por falta de 2ª key. Code-review follow-ups: `29-export-review-followups`, `30-reviewer-followups`.

Archive: [v4.0-ROADMAP.md](./milestones/v4.0-ROADMAP.md) · [v4.0-REQUIREMENTS.md](./milestones/v4.0-REQUIREMENTS.md)

</details>


<details>
<summary>✅ v1.0 — Migração para banco real (Phases 1–10) — SHIPPED 2026-06-03</summary>

- [x] Phase 1: PocketBase Deploy + Schema + First Superuser (4/4 plans) — 2026-05-26
- [x] Phase 2: Frontend Auth (3/3 plans) — 2026-05-26
- [x] Phase 3: Data Layer Refactor (7/7 plans) — 2026-05-28
- [x] Phase 4: One-Shot Migration (4/4 plans) — 2026-05-29
- [x] Phase 5: Roles + API Rule Hardening (3/3 plans) — 2026-06-02
- [x] Phase 6: Realtime on ProductionQueue (2/3 plans; RT-02 prod-sync → B-05) — 2026-06-03
- [x] Phase 7: Backup Automation + Restore Drill (3/3 plans) — 2026-05-30
- [x] Phase 8: Cloudflare Access Cleanup (4/4 plans) — 2026-06-03
- [x] Phase 9: Motor de geração ancorada em concorrente (3/3 plans) — 2026-05-29
- [x] Phase 10: Des-Weukerização + Engine Competitor-Informed (6/6 plans) — 2026-05-31

Archive: [v1.0-ROADMAP.md](./milestones/v1.0-ROADMAP.md) · [v1.0-REQUIREMENTS.md](./milestones/v1.0-REQUIREMENTS.md)

</details>

<details>
<summary>✅ v2.0 — Motor de coerência + catálogo (Phases 11–16) — SHIPPED 2026-06-05</summary>

- [x] Phase 11: Flow Characters (A–D) (deploy-only) — 2026-06-05
- [x] Phase 12: Engine Cleanup (3/3 plans) — 2026-06-04
- [x] Phase 13: Configurable Slots (CRUD) (3/3 plans) — 2026-06-04
- [x] Phase 14: Time-of-day Coherence (scene ↔ slot) (2/2 plans) — 2026-06-05
- [x] Phase 15: Catalog Expansion (5/5 plans) — 2026-06-05
- [x] Phase 16: Deep Coherence (outfit + emotion) (4/4 plans) — 2026-06-05

Archive: [v2.0-ROADMAP.md](./milestones/v2.0-ROADMAP.md) · [v2.0-REQUIREMENTS.md](./milestones/v2.0-REQUIREMENTS.md) · [v2.0-MILESTONE-AUDIT.md](./milestones/v2.0-MILESTONE-AUDIT.md)

</details>

<details>
<summary>✅ v3.0 — Fluxo de produção solo + variação de geração (Phases 17–25) — SHIPPED 2026-06-13</summary>

- [x] Phase 17: Schema v3 + Status Canônico (3/3 plans) — 2026-06-11
- [x] Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) (4/4 plans) — 2026-06-12
- [x] Phase 19: Falas: Tracking de Uso + CTA (5/5 plans) — 2026-06-12
- [x] Phase 20: Variação de Geração (scenario_type / camera_type / quota) (5/5 plans) — 2026-06-12
- [x] Phase 21: Motor Unificado (ENG-04..06 + legenda separada) (2/2 plans) — 2026-06-12
- [x] Phase 22: Infra + API Hardening (OPS-03/05, RT-02, REF-01; OPS-06→v4) (5/5 plans) — 2026-06-12
- [x] Phase 23: Import Weuker (REF-02 — nada importado) (2/2 plans) — 2026-06-12
- [x] Phase 24: Hardening Restante (FIX cross-tela) (4/4 plans) — 2026-06-12
- [x] Phase 25: Fechar gaps auditoria v3.0 (F1–F4) (3/3 plans) — 2026-06-12

**Coverage:** 35/35 v3 requirements satisfeitos (OPS-06 deferido v4 por D-13). Audit `gaps_found` (F1–F4) point-in-time, resolvido pela Phase 25 e verificado em prod.

Archive: [v3.0-ROADMAP.md](./milestones/v3.0-ROADMAP.md) · [v3.0-REQUIREMENTS.md](./milestones/v3.0-REQUIREMENTS.md) · [v3.0-MILESTONE-AUDIT.md](./milestones/v3.0-MILESTONE-AUDIT.md)

</details>

---
*Roadmap defined: 2026-05-24*
*Last updated: 2026-06-13 — Phase 30 planned (5 plans: wave 1 ×2, wave 2 ×2, wave 3 ×1 checkpoint)*
