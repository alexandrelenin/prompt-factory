# Phase 24: Hardening Restante - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-12
**Phase:** 24-Hardening Restante (FIX não absorvidos)
**Areas discussed:** ConfirmModal (FIX-04), Feedback de erro (FIX-04), Escopo FIX-03

---

## FIX-04 — Modal de confirmação estilizado

| Option | Description | Selected |
|--------|-------------|----------|
| ConfirmModal reutilizável + hook | <ConfirmModal> + useConfirm compartilhado | ✓ |
| Modal inline por tela | Cada tela seu próprio modal | |

**User's choice:** ConfirmModal reutilizável + hook
**Notes:** Segue padrão do ImportCompetitorModal.jsx; elimina window.confirm em Outfits/Pages/Personas/Slots.

---

## FIX-04 — Feedback de erro inline

| Option | Description | Selected |
|--------|-------------|----------|
| Reusar ErrorState inline | Erro inline via ErrorState.jsx, some no dismiss/timeout/reabrir | ✓ |
| ErrorState inline + toast transitório | Inline + toast novo para transitório | |

**User's choice:** Reusar ErrorState inline
**Notes:** Sem componente de toast novo nesta fase.

---

## FIX-03 — Payload limpo + guard duplo-clique + loading

| Option | Description | Selected |
|--------|-------------|----------|
| Todas as telas CRUD da fase | Outfits, Pages, Personas, Slots — cobertura completa | ✓ |
| Só onde há bug conhecido | Cobertura parcial | |

**User's choice:** Todas as telas CRUD da fase
**Notes:** Trio payload-limpo/guard/loading uniforme; atenção ao gotcha do PB (não injetar owner no update).

---

## Claude's Discretion

- Estrutura interna do ConfirmModal/useConfirm.
- Mecânica do interceptor 401 → React Router.
- Layout do badge/filtro de arquétipo em Outfits.

## Deferred Ideas

- Toast/notificação transitória global → v4.

## Open unknowns flagged for research

- Bridge router↔SDK para o navigate fora de componente no interceptor 401 (pb.js).
