# Phase 23: Import Weuker - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-12
**Phase:** 23-Import Weuker (REF-02)
**Areas discussed:** Escopo do import, Estudo de concorrentes do Weuker, Deploy dos aprovados

---

## Escopo do que avaliar para importar (multiSelect)

| Option | Description | Selected |
|--------|-------------|----------|
| Lógica do gerador de prompt | promptEngine/buildPrompt do Weuker | ✓ |
| Conteúdo (personas/scenarios/speeches/outfits) | Dados de conteúdo novos adaptados | ✓ |
| Features de UI/fluxo | Telas/modais/UX novos | ✓ |
| Estudo de concorrentes dele | Competitor study do Weuker | ✓ |

**User's choice:** Todas as quatro categorias.
**Notes:** Avaliação ampla do diff desde quick 260610-jg5; decisão import/adaptar/descartar por item.

---

## Estudo de concorrentes do Weuker

| Option | Description | Selected |
|--------|-------------|----------|
| Só técnica/aprendizado | Metodologia/insights, sem refs crus | |
| Dado cru também, se for de nicho do Alex | Importar refs relevantes ao nicho, descartar resto | ✓ |
| Nada do estudo de concorrentes | Manter fora do escopo | |

**User's choice:** Dado cru também, se for de nicho do Alex
**Notes:** Filtro de nicho (Solange) é o critério; respeita constraint de não misturar operações importando seletivamente.

---

## Deploy dos itens aprovados

| Option | Description | Selected |
|--------|-------------|----------|
| Direto no PB de prod, verificado | Aplicar e verificar no browser | |
| CONTENT-DIFF.md aprova antes | Documentar, Alex aprova item-a-item, então deploy | ✓ |

**User's choice:** CONTENT-DIFF.md aprova antes
**Notes:** Controle antes de velocidade — evita importar lixo da operação do Weuker.

---

## Claude's Discretion

- Método de gerar o diff (git diff/log entre repos, comparação de coleções PB).
- Estrutura interna do CONTENT-DIFF.md.

## Deferred Ideas

None — discussion stayed within phase scope.

## Open unknowns flagged for research

- Path/remote exato do repo do Weuker e o artefato/commit do quick 260610-jg5 (baseline).
