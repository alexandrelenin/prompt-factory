---
phase: "19"
plan: "02"
subsystem: frontend
tags: [speeches, generated-prompts, pool-visibility, audit, cta-type, chunking]
dependency_graph:
  requires: []
  provides: [pool-banner, pega-category, cta-type-payload, allSettled-chunking, speech-audit, speech-filter]
  affects: [src/pages/Speeches.jsx, src/pages/GeneratedPrompts.jsx]
tech_stack:
  added: []
  patterns: [Promise.allSettled-chunking, local-join, threshold-coloring, aux-useCollection]
key_files:
  created: []
  modified:
    - src/pages/Speeches.jsx
    - src/pages/GeneratedPrompts.jsx
decisions:
  - "Banner de pool usa filtro local (use_count===0 && status===active) sobre useCollection já carregado — sem fetch extra"
  - "availableCount e poolColor calculados antes dos guards de loading/error para evitar conditional hooks"
  - "chunking allSettled de 10 substitui Promise.all; savedCount acumula apenas fulfilled"
  - "speechRecord resolvido por join local no render (speeches já carregado via aux useCollection)"
  - "ctaTypeBadgeClass calculado inline no render de cada prompt (sem função auxiliar — simples o suficiente)"
metrics:
  duration: "15m"
  completed_date: "2026-06-12"
  tasks_completed: 2
  tasks_total: 2
  files_modified: 2
---

# Phase 19 Plan 02: Pool Banner + Speech Audit Summary

**One-liner:** Pool banner com contagem colorida (verde/amarelo/vermelho) em Speeches + linha de auditoria de fala com badge cta_type em GeneratedPrompts.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Speeches.jsx — banner, pega, chunking, cta_type | 9f7ba5c | src/pages/Speeches.jsx |
| 2 | GeneratedPrompts.jsx — speech audit + filtro | 2e4ddd6 | src/pages/GeneratedPrompts.jsx |

## What Was Built

### Task 1 — Speeches.jsx (4 mudanças)

1. **CATEGORIES**: adicionado `'pega'` ao final do array (linha 11).
2. **Pool Banner**: `availableCount` calculado via filtro local (`use_count === 0 && status === 'active'`). Banner inserido acima dos filtros com número colorido (`text-brand-green/yellow/red` por threshold >200/50-200/<50) e botão "Gerar mais com IA" que chama `setShowAiModal(true)`.
3. **cta_type no payload**: `cta_type: s.cta_type || ''` adicionado ao objeto `aiSpeeches.map(...)`.
4. **Chunking allSettled**: `Promise.all` substituído por loop `for i += CHUNK` com `Promise.allSettled`, acumulando `savedCount` dos `fulfilled`. `setAiResult` recebe o count real de salvos.

### Task 2 — GeneratedPrompts.jsx (4 mudanças)

1. **Hook auxiliar**: `const { data: speeches } = useCollection('speeches')` adicionado após personas.
2. **Estado filterSpeech**: `useState('')` adicionado com condição `p.speech_id !== filterSpeech` no filter array.
3. **Join local**: `speechRecord = speeches?.find(s => s.id === prompt.speech_id)` resolvido no render de cada prompt.
4. **Linha de audit**: quando `speechRecord` existe, exibe `<p class="text-xs text-gray-500 font-mono">` com `speech_code` (em `text-brand-primary`), trecho (60 chars) e badge `cta_type` colorido por tipo. Select de filtro `"Todas as falas"` adicionado na filter row, opções ordenadas por `speech_code`.

## Verification

```
grep -c "availableCount" Speeches.jsx    → 3 (cálculo + poolColor + JSX)
grep -c "allSettled" Speeches.jsx        → 1
grep -c "filterSpeech" GeneratedPrompts  → 3 (useState + filter + select)
grep -c "speechRecord" GeneratedPrompts  → 10
npm run build                             → ✓ built in 2.04s (0 errors)
```

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. Todos os campos (`use_count`, `speech_id`, `cta_type`) são preenchidos pelo PocketBase/server.js. Prompts sem `speech_id` simplesmente não exibem a linha de audit — comportamento intencional conforme spec.

## Threat Surface Scan

Nenhuma nova superfície de segurança introduzida. Ambos os arquivos são leitura/display de dados já carregados via `useCollection` (auth-gated). O payload `cta_type` vem do response da API (não de input do usuário).

## Self-Check: PASSED

- [x] `src/pages/Speeches.jsx` modificado — confirmado (28 inserções, 4 deleções)
- [x] `src/pages/GeneratedPrompts.jsx` modificado — confirmado (30 inserções)
- [x] Commit 9f7ba5c existe — confirmado via `git log`
- [x] Commit 2e4ddd6 existe — confirmado via `git log`
- [x] `npm run build` passou sem erros
