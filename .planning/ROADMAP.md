# Roadmap: prompt-factory-db

**Defined:** 2026-05-24
**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Milestones

- ✅ **v1.0 — Migração para banco real** — Phases 1–10 (shipped 2026-06-03)
- ✅ **v2.0 — Motor de coerência + catálogo** — Phases 11–16 (shipped 2026-06-05)

Full details archived in `.planning/milestones/`. Next milestone starts via `/gsd-new-milestone` (phase numbering continues at 17).

## Phases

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

## Progress

| Phase | Milestone | Plans | Status | Completed |
|-------|-----------|-------|--------|-----------|
| 1. PocketBase Deploy + Schema + Superuser | v1.0 | 4/4 | Complete | 2026-05-26 |
| 2. Frontend Auth | v1.0 | 3/3 | Complete | 2026-05-26 |
| 3. Data Layer Refactor | v1.0 | 7/7 | Complete | 2026-05-28 |
| 4. One-Shot Migration | v1.0 | 4/4 | Complete | 2026-05-29 |
| 5. Roles + API Rule Hardening | v1.0 | 3/3 | Complete | 2026-06-02 |
| 6. Realtime on ProductionQueue | v1.0 | 2/3 | Complete | 2026-06-03 |
| 7. Backup Automation + Restore Drill | v1.0 | 3/3 | Complete | 2026-05-30 |
| 8. Cloudflare Access Cleanup | v1.0 | 4/4 | Complete | 2026-06-03 |
| 9. Motor de geração ancorada em concorrente | v1.0 | 3/3 | Complete | 2026-05-29 |
| 10. Des-Weukerização + Engine Competitor-Informed | v1.0 | 6/6 | Complete | 2026-05-31 |
| 11. Flow Characters (A–D) | v2.0 | — | Complete | 2026-06-05 |
| 12. Engine Cleanup | v2.0 | 3/3 | Complete | 2026-06-04 |
| 13. Configurable Slots (CRUD) | v2.0 | 3/3 | Complete | 2026-06-04 |
| 14. Time-of-day Coherence | v2.0 | 2/2 | Complete | 2026-06-05 |
| 15. Catalog Expansion | v2.0 | 5/5 | Complete | 2026-06-05 |
| 16. Deep Coherence (outfit + emotion) | v2.0 | 4/4 | Complete | 2026-06-05 |

## Quick Tasks (post-v2 / closure)

- 260605-iuu — Closed v2.0 audit gap COH-04 (slot formality live in prod). See STATE.md Quick Tasks Completed.

---
*Roadmap defined: 2026-05-24*
*Last updated: 2026-06-05 — v1.0 + v2.0 milestones archived; ROADMAP collapsed to milestone groupings. Next milestone (phases 17+) via /gsd-new-milestone.*
