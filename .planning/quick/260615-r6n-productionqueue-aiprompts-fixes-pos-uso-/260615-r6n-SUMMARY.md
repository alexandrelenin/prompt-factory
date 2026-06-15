---
quick_id: 260615-r6n
slug: productionqueue-aiprompts-fixes-pos-uso
date: 2026-06-15
status: complete
code_repo: /home/alex/projects/prompt-factory
commits:
  - 32a46e7  # fix(queue): page filter + template reset + redundant count
  - 024ed60  # fix(ai-prompts): hide veo3_template card
---

# Quick Task 260615-r6n — Summary

Quatro correções pós-uso aplicadas no repo `prompt-factory`. Build Vite OK
(1620 módulos, sem erros). Commitado em `main` (branch de staging).

## O que mudou

| # | Fix | Arquivo | Commit |
|---|-----|---------|--------|
| 1 | Combo de página deriva de `pages` (não do `prompts` filtrado) — não colapsa mais | `src/pages/ProductionQueue.jsx` | 32a46e7 |
| 2 | "Limpar filtros" reseta o template ao padrão + aparece quando o template difere | `src/pages/ProductionQueue.jsx` | 32a46e7 |
| 3 | Removida contagem redundante `{filtered.length} prompts` da barra de filtros | `src/pages/ProductionQueue.jsx` | 32a46e7 |
| 4 | Card `veo3_template` ("Instrução VEO3 — Agente Flow") oculto do editor (código não lê) | `src/pages/AIPrompts.jsx` | 024ed60 |

## Verificação
- **Build:** `vite build` ✓ (3.17s, 0 erros).
- **Item 2 (travamento do template):** pendente de verificação ao vivo em staging —
  o mecanismo de troca do `<select>` já era funcional; o fix adiciona o caminho de
  reset. Confirmar comportamento real após deploy.

## Dúvidas respondidas (sem código)
- **Línguas (item 5):** speeches/captions/scenarios em ES (output é ES, correto),
  outfits em PT; campos visuais já forçados a EN. Mistura é histórica; reescrever
  p/ inglês é micro-otimização sem ganho relevante.
- **Rotação de cenários no bulk (item 6):** existe — pool por arquétipo → bucket
  de horário → teto de 2 usos/dia por cenário → escolha aleatória.

## Pendência
- Deploy staging + verificação ao vivo do item 2 (não feito automaticamente —
  push para `main` dispara deploy no Coolify/druska, ação outward-facing).
