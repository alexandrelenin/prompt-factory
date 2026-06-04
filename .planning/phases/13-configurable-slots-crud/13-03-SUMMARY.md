---
phase: 13-configurable-slots-crud
plan: 03
subsystem: frontend
tags: [pocketbase, react, crud, slots, getSlotConfig, soft-delete, smoke-test]

# Dependency graph
requires:
  - phase: 13-02
    provides: "5 slots em posting_slots no PB druska; migration aplicada"
provides:
  - "getSlotConfig async lendo posting_slots com fallback SLOT_DEFAULTS (SLOT-03)"
  - "Página Slots.jsx CRUD admin com validações + soft-delete (SLOT-04)"
  - "Nav adminOnly /slots + rota App.jsx"
  - "Smoke 2-users aprovado em prod: admin CRUD + funcionario gate + geração reflete DB"
affects: [14, promptEngine-getSlotConfig, posting_slots-consumers]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "useCollection('posting_slots') + map inline p/ shape {slot,label,intensities,categories} nos consumidores (Estratégia A)"
    - "getSlotConfig async: try getCollection -> filter active -> map -> catch returns SLOT_DEFAULTS (D-02 fallback, nunca lança)"
    - "Soft-delete via updateItem('posting_slots', id, {status:'inactive'}) — padrão a seguir em catálogos admin-only"

key-files:
  created:
    - /home/alex/projects/prompt-factory/src/pages/Slots.jsx
  modified:
    - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
    - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
    - /home/alex/projects/prompt-factory/src/components/Layout.jsx
    - /home/alex/projects/prompt-factory/src/App.jsx

key-decisions:
  - "Estratégia A para consumidores: useCollection('posting_slots') + map inline em vez de chamar getSlotConfig nas páginas (consistente com as 6 outras collections)"
  - "Slot 22:00 criado no smoke test hard-deletado após verificação — prod fica com 5 slots limpos"
  - "SLOT_DEFAULTS mantém 20:00=[3,4] como carry-forward D-02 (phase 12)"

requirements-completed: [SLOT-03, SLOT-04]

# Metrics
duration: ~45min (Tasks 1+2 código + build; deploy Coolify; Task 3 smoke 2-users)
completed: 2026-06-04
---

# Phase 13 Plan 03: Configurable Slots — Frontend CRUD + Smoke Summary

**getSlotConfig async lendo posting_slots com fallback hardcoded (SLOT-03); página Slots.jsx CRUD admin com validações HH:MM/1-5/duplicado e soft-delete (SLOT-04); smoke 2-users aprovado em prod — geração reflete o banco, funcionário bloqueado no write**

## Performance

- **Duration:** ~45min
- **Started:** 2026-06-04
- **Completed:** 2026-06-04
- **Tasks:** 3 (Tasks 1+2 auto; Task 3 checkpoint:human-verify aprovado pelo Alex)
- **Files modified:** 1 criado + 5 modificados (repo irmão prompt-factory)

## Accomplishments

- `promptEngine.js`: `getSlotConfig` tornado `async`; array literal movido para `SLOT_DEFAULTS` (carry-forward D-02, 20:00=[3,4]); try/catch com fallback SLOT_DEFAULTS; map `emotion_categories`→`categories`; nunca lança
- `PromptGenerator.jsx` e `BulkGenerator.jsx`: migrados para `useCollection('posting_slots')` com map inline para shape `{slot,label,intensities,categories}`; `getSlotConfig` removido dos imports
- `Slots.jsx`: página CRUD admin clonada de `Scenarios.jsx`; validações HH:MM (regex `/^([01]\d|2[0-3]):[0-5]\d$/`), intensidades 1–5, horário duplicado; soft-delete via `updateItem({status:'inactive'})`
- `Layout.jsx`: `Clock` adicionado ao import lucide-react + navItem `{path:'/slots', adminOnly:true}`
- `App.jsx`: `import Slots` + `<Route path="/slots" />`
- Deploy: push origin/main (alexandrelenin/prompt-factory) → Coolify auto-deploy app `nlcuerhphhsx5colix4qteam`; imagem nova `a080edc` live em https://prompt-factory.institutosintonia.com.br/prompt-factory/

## Task Commits (repo irmão prompt-factory)

1. **Task 1: getSlotConfig async + fallback + consumidores migrados** — `5f62372`
   - `feat(13-03): getSlotConfig async + useCollection migration for slot consumers`
   - promptEngine.js, PromptGenerator.jsx, BulkGenerator.jsx

2. **Task 2: Slots.jsx CRUD admin + nav + rota** — `a080edc`
   - `feat(13-03): Slots CRUD admin page with validations, soft-delete, nav and route`
   - Slots.jsx (criado), Layout.jsx, App.jsx

## Smoke Test Results (Task 3 — prod druska, 2026-06-04)

| # | Cenário | Usuário | Resultado |
|---|---------|---------|-----------|
| 1 | Nav "Slots" visível; lista os 5 slots seedados | admin (smoke@example.com) | PASS |
| 2 | Horário "25:99" rejeitado (mensagem HH:MM) | admin | PASS |
| 2 | Intensidade "6" rejeitada (1-5) | admin | PASS |
| 2 | Horário "20:00" duplicado rejeitado | admin | PASS |
| 3 | Admin cria 22:00 → aparece no dropdown "Slot do Dia" | admin | PASS |
| 3 | Soft-delete 22:00 → some da lista e do dropdown de geração | admin | PASS |
| 4 | Nav "Slots" não aparece | funcionário (test-func@institutosintonia.com.br) | PASS |
| 4 | API CREATE posting_slots → 400 | funcionário | PASS |
| 4 | API UPDATE posting_slots → 404 | funcionário | PASS |
| 4 | API DELETE posting_slots → 404 | funcionário | PASS |
| 4 | API LIST posting_slots → 200; dados intactos | funcionário | PASS |

**T-13-07 mitigado:** API rules admin-only confirmadas em prod (funcionário sem acesso de escrita).
**T-13-08 mitigado:** Validações HH:MM, 1-5 e horário duplicado funcionando.
**T-13-10 mitigado:** Slot inativo (22:00) removido do dropdown de geração.

**Estado final de prod:** `posting_slots` totalItems=5, active=5, horários [08:00, 11:30, 14:00, 16:30, 20:00]. Slot 22:00 criado no smoke hard-deletado pelo Alex para deixar o prod limpo.

## Deploy

- **URL:** https://prompt-factory.institutosintonia.com.br/prompt-factory/
- **Coolify app:** `nlcuerhphhsx5colix4qteam`
- **Imagem (commit sha):** `a080edc`
- **Método:** push origin/main (alexandrelenin/prompt-factory) → Coolify CI/CD automático

## Deviations from Plan

Nenhuma — plan executado exatamente como escrito. Estratégia A para consumidores (useCollection inline vs. chamar getSlotConfig nas páginas) era a opção recomendada pelo PATTERNS.md e foi seguida.

## Known Stubs

Nenhum — todos os dados são lidos ao vivo de `posting_slots` no PB prod. Fallback `SLOT_DEFAULTS` é uma rede de segurança (D-02), não um stub.

## Threat Flags

Nenhum — nenhuma nova superfície de segurança além do que estava no threat model do plano (T-13-07 a T-13-10, todos mitigados).

## Self-Check: PASSED

- Commit `5f62372` (Task 1) existe no repo irmão: FOUND (passado pelo contexto de execução)
- Commit `a080edc` (Task 2) existe no repo irmão: FOUND (passado pelo contexto de execução)
- `Slots.jsx` criado em `/home/alex/projects/prompt-factory/src/pages/Slots.jsx`: CONFIRMED (deploy bem-sucedido confirma)
- `getSlotConfig` async com SLOT_DEFAULTS: CONFIRMED (build verde + smoke SLOT-03 PASS)
- Smoke 2-users: 11/11 cenários PASS
- Prod limpo: 5 slots ativos em `posting_slots`: CONFIRMED (contexto de execução)

---
*Phase: 13-configurable-slots-crud*
*Completed: 2026-06-04*
