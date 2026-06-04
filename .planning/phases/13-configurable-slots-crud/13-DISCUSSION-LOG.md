# Phase 13: Configurable Slots (CRUD) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-04
**Phase:** 13-configurable-slots-crud
**Areas discussed:** Escopo do schema, getSlotConfig async + fallback, Seed & idempotência, Página Slots (UX/acesso)

---

## Escopo do schema

| Option | Description | Selected |
|--------|-------------|----------|
| 6 campos forward-looking | Criar o schema completo do SLOT-01 (horario, label, intensities, time_bucket, emotion_categories, environment, formality); os de 14/16 opcionais. Evita re-migration. | ✓ |
| Mínimo de hoje | Só horario, label, intensities, emotion_categories; bucket/environment/formality via migration nas Phases 14/16. | |

**User's choice:** 6 campos forward-looking
**Notes:** Cumpre SLOT-01 à letra; campos de Phase 14/16 criados opcionais com tipo flexível (text/json), refinados para select quando os valores canônicos existirem.

---

## getSlotConfig async + fallback

| Option | Description | Selected |
|--------|-------------|----------|
| Fallback p/ defaults hardcoded | Banco é fonte primária; collection vazia / fetch falho → usa os 5 slots embutidos + loga aviso. Geração nunca quebra. | ✓ |
| Estado vazio explícito | Sem defaults; vazio/falha → sem geração, pede pra popular. | |

**User's choice:** Fallback p/ defaults hardcoded
**Notes:** Estratégia de carga = hook useCollection nas páginas (padrão do projeto). getSlotConfig mapeia DB→shape atual pra minimizar diff nos 2 consumidores.

---

## Seed & idempotência

| Option | Description | Selected |
|--------|-------------|----------|
| Migration idempotente, insert-only | Seed via pb_migration (precedente competitor_refs); dedup por horario; insere só o que falta, nunca sobrescreve slot editado. | ✓ |
| Script de seed separado | Standalone manual, mesma lógica insert-only. | |

**User's choice:** Migration idempotente, insert-only
**Notes:** Dados iniciais = 5 slots atuais incl. 20:00=[3,4] (D-02 da Phase 12). Próximo arquivo: 1700000006_*.

---

## Página Slots (UX/acesso)

| Option | Description | Selected |
|--------|-------------|----------|
| Padrão Scenarios + soft-delete | Reusar useCollection+storage+modal+Loading/Error/Empty, admin-only, soft-delete status:'active', validações HH:MM + intensidade 1-5 + sem horário dup. | ✓ |
| Mesmo padrão, hard-delete | Igual mas delete remove de vez (sem reativar). | |

**User's choice:** Padrão Scenarios + soft-delete
**Notes:** getSlotConfig filtra status:'active'. Gating admin via API rules da collection.

---

## Claude's Discretion

- Tipos exatos dos campos forward-looking (time_bucket/environment/formality) — text/json flexível agora.
- API rules da posting_slots (list/view autenticado; CUD admin-only) seguindo 1700000004_api_rules.js.
- Shape do mapeamento DB→getSlotConfig e caching.
- Posição da página "Slots" na navegação.

## Deferred Ideas

- Consumo de time_bucket (cena↔horário) — Phase 14.
- Consumo de environment/formality + normalização emotion_category 22→7 — Phase 16.
- select com opções canônicas pros campos forward-looking — quando os valores existirem (14/16).
