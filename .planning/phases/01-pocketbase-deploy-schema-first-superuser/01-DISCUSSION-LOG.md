# Phase 1: PocketBase Deploy + Schema + First Superuser - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-24
**Phase:** 1-pocketbase-deploy-schema-first-superuser
**Areas discussed:** Subdomain naming, Schema authoring workflow + collection details, Superuser bootstrap + credential handoff, Repo layout + acceptance verification

---

## Subdomain naming (SPEC §6.1)

| Option | Description | Selected |
|--------|-------------|----------|
| `pb-promptfactory.institutosintonia.com.br` (Recommended) | Project-scoped. Isolamento total entre projetos PB futuros. | |
| `pb.institutosintonia.com.br` | Genérico. Reutilizável para outros projetos PB com prefixo de collection. | ✓ |

**User's choice:** `pb.institutosintonia.com.br`
**Notes:** User opted for the generic, reusable subdomain. Implies collection-prefix convention if a second project ever shares the PB instance — not a v1 concern.

---

## Schema authoring workflow

| Option | Description | Selected |
|--------|-------------|----------|
| UI design + export snapshot (Recommended) | Desenha no admin UI, exporta `pocketbase migrate collections`. Snapshot único commitado. | ✓ |
| Híbrido: UI agora + JS migrations para mudanças futuras | Snapshot inicial via UI + migrations JS para mudanças incrementais. | |
| Hand-write JS migrations desde o começo | Controle total, cada campo é commit. Custo alto, sem feedback visual. | |

**User's choice:** UI design + export snapshot
**Notes:** Future incremental migrations as JS are deferred; v1 ships as one snapshot.

---

## Schema details — `scenarios.persona_id`

| Option | Description | Selected |
|--------|-------------|----------|
| relation para personas, onDelete=set null (Recommended) | Integridade referencial + scenarios sobrevivem se persona for deletada. | ✓ |
| text (legacy_id da persona) | Migração trivial 1:1. Sem integridade. Junções viram client-side. | |
| relation com onDelete=cascade | Deletar persona apaga seus scenarios. Risco de perda de dados acidental. | |

**User's choice:** relation, onDelete=set null
**Notes:** Phase 4 migration script must import personas before scenarios so the relation resolves.

---

## Schema details — batch (status, legacy_id unique, owner cascade, indexes)

| Option | Description | Selected |
|--------|-------------|----------|
| Aceitar tudo (Recommended) | select enum em status, unique em legacy_id, onDelete=restrict em owner, índices em owner+legacy_id+status. | ✓ |
| Aceitar mas trocar owner para onDelete=set null | Permite deletar user mesmo com dados; órfãos sem owner. | |
| Quero ajustar individualmente | (pergunta item por item) | |

**User's choice:** Aceitar tudo
**Notes:** Implication of `onDelete=restrict` on `owner`: to delete a funcionario, admin must first transfer or delete their data. Intentional protection.

---

## Credential storage for superuser

| Option | Description | Selected |
|--------|-------------|----------|
| 1Password (senha + TOTP) + recovery codes em papel (Recommended) | Belt-and-suspenders, MFA via 1P + paper recovery. | |
| Apenas 1Password (senha + TOTP) | Mais simples; sem papel. | |
| 1Password + TOTP redundante em authenticator separado | Redundância digital. | |

**User's choice:** (rejected all — wanted simpler) "quero muito mais simples. é um app muito simples, que roda localmente e só eu acesso por enquanto, depois poucos funcionarios. nao vamos complicar tanto com papel, se perder o papel pode piorar mais"
**Notes:** User pushed back on complexity. Led to the follow-up question on whether to keep MFA at all.

---

## MFA on superuser

| Option | Description | Selected |
|--------|-------------|----------|
| MFA TOTP no 1Password — sem papel (Recommended) | Senha + TOTP no campo OTP do 1Password. INFRA-08 cumprido. | |
| Sem MFA — só senha forte no 1Password | Mais simples. Reescreve INFRA-08. Risco: leak da senha = invasão do admin UI. | ✓ |

**User's choice:** Sem MFA — só senha forte no 1Password
**Notes:** ⚠ Explicit override of INFRA-08 and the MFA portion of SPEC §6.2. Justified by small internal audience, grey-cloud + Coolify-only host access, and SSH-based recovery path on druska. Captured in CONTEXT.md D-10.

---

## Repo layout + acceptance verification

| Option | Description | Selected |
|--------|-------------|----------|
| README + pb_migrations + checks/ scripts (Recommended) | Runbook + schema + scripts bash dos 5 success criteria. Reusable na Phase 7. | ✓ |
| README + pb_migrations — checks manuais no PR | Mínimo. Acceptance vira checklist humano. | |
| Só pb_migrations — Coolify UI é fonte de verdade | Sem runbook commitado. Tribal knowledge alta. | |

**User's choice:** README + pb_migrations + checks/ scripts
**Notes:** Justified by reuse in Phase 7 restore drill — without that reuse, the scripts would be over-engineering.

---

## Claude's Discretion

- Exact field names within each collection — mirror current `localStorage` shapes (researcher will read `prompt-factory/src/lib/storage.js`).
- Coolify project naming inside the Coolify UI (Alex's preference; does not affect deploy artifacts).
- Specific curl/bash idioms inside the `checks/` scripts.

## Deferred Ideas

- **MFA TOTP on superuser** — deferred per D-10; re-evaluate if attack surface grows.
- **Multi-project PocketBase sharing the `pb.*` subdomain** — only relevant if a second project ever shares this instance; collection-prefix convention is the chosen path if so.
- **Hand-written incremental JS migrations** for post-v1 schema changes — v1 ships as a single snapshot.
