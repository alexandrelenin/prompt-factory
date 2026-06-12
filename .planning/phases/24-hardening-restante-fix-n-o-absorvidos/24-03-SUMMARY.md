---
phase: 24-hardening-restante-fix-n-o-absorvidos
plan: "03"
subsystem: frontend
tags: [hardening, outfits, pages, payload-clean, ux, confirm-modal, empty-state, archetype]
dependency_graph:
  requires: ["24-01"]
  provides: ["Outfits.jsx endurecida", "Pages.jsx endurecida"]
  affects: ["src/pages/Outfits.jsx", "src/pages/Pages.jsx", "src/lib/useConfirm.jsx"]
tech_stack:
  added: []
  patterns: ["explicit payload (no spread)", "saving/deleting guard flags", "useConfirm hook", "pb.filter placeholder syntax"]
key_files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Outfits.jsx
    - /home/alex/projects/prompt-factory/src/pages/Pages.jsx
    - /home/alex/projects/prompt-factory/src/lib/useConfirm.jsx
decisions:
  - "useConfirm.js renomeado para .jsx — JSX inline em arquivo .js quebra Rollup/Vite (Rule 1 auto-fix)"
  - "EmptyState movido para dentro do return principal em ambas as telas para não bloquear o header"
  - "Pages: confirmDeletePage consulta generated_prompts antes de mostrar o modal; zero cascade"
metrics:
  duration: "~12 min"
  completed: "2026-06-12"
  tasks_completed: 2
  tasks_total: 2
  files_changed: 3
---

# Phase 24 Plan 03: Outfits + Pages Hardening Summary

Payload limpo + guard/loading + ConfirmModal + EmptyState não-bloqueante + filtro/badge arquétipo em Outfits + delete de página com aviso de dependências em Pages.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Outfits.jsx — payload limpo, guard/loading, useConfirm, EmptyState, filtro+badge | 87f844c | Outfits.jsx, useConfirm.jsx (rename) |
| 2 | Pages.jsx — payload limpo, guard/loading, EmptyState, delete com deps (FIX-06) | c10e4ed | Pages.jsx |

## What Was Built

**Outfits.jsx:**
- Payload explícito com só os campos de `emptyForm` no `save()` — elimina 404 no updateRule (sem `owner`/`id`/`created` no body)
- Flags `saving` (save) e `deleting` (delete por id) com guard de duplo-clique e `Loader2` nos botões
- `useConfirm()` substitui `window.confirm` no delete; `{modal}` renderizado no topo do JSX
- `EmptyState` movido para dentro do return principal — header com "Nova Roupa" sempre visível
- `archFilter` + `shown` array filtrado; select de arquétipo no header; badge `outfit.archetype` no card
- `inlineError` limpa ao abrir e ao cancelar o modal; erro do delete via `mapPbError(err).message`

**Pages.jsx:**
- Payload explícito com só campos de `emptyForm` — `pages` é OWNED, `owner` no body → 404
- Flags `saving` e `deleting` com guard + spinner
- `confirmDeletePage(page)` consulta `pb.collection('generated_prompts').getFullList({ filter: pb.filter('page_id = {:id}', { id: page.id }) })` com placeholder (T-24-05 mitigado)
- Contagem `total` e `naFila` (status === 'generated') exibida no detalhe do ConfirmModal
- Delete NÃO faz cascade — órfãos preservados por design (T-24-07 mitigado)
- `EmptyState` dentro do return principal; header sempre visível

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] useConfirm.js renomeado para useConfirm.jsx**
- **Found during:** Task 1 — build Vite falhou ao tentar processar JSX dentro de arquivo `.js`
- **Issue:** Rollup não processa JSX em extensão `.js` sem plugin adicional; `useConfirm.js` criado no 24-01 tinha JSX inline
- **Fix:** `cp useConfirm.js useConfirm.jsx && rm useConfirm.js`; Vite resolve imports sem extensão automaticamente (imports existentes em Outfits.jsx e Pages.jsx continuam funcionando)
- **Files modified:** `src/lib/useConfirm.jsx` (novo), `src/lib/useConfirm.js` (removido)
- **Commit:** 87f844c

## Threat Surface

Nenhuma superfície nova além das mapeadas no threat_model do plano. T-24-05 (filtro page_id com placeholder) e T-24-06 (payload sem owner) e T-24-07 (sem cascade) todos mitigados conforme planejado.

## Known Stubs

Nenhum stub — ambas as telas consomem dados reais do PocketBase.

## Self-Check

- [x] `src/pages/Outfits.jsx` existe e contém `useConfirm`, `archFilter`, `saving`
- [x] `src/pages/Pages.jsx` existe e contém `pb.filter('page_id`, `na fila`, `useConfirm`, `saving`
- [x] `src/lib/useConfirm.jsx` existe (renomeado de .js)
- [x] Commits 87f844c e c10e4ed existem no repo `prompt-factory`
- [x] Build Vite passa sem erros
- [x] Nenhum `window.confirm` restante nos dois arquivos

## Self-Check: PASSED
