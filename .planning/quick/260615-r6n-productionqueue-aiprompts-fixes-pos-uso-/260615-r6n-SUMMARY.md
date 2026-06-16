---
quick_id: 260615-r6n
slug: productionqueue-aiprompts-fixes-pos-uso
date: 2026-06-15
status: complete
code_repo: /home/alex/projects/prompt-factory
commits:
  - 32a46e7  # fix(queue): page filter + template reset + redundant count
  - 024ed60  # fix(ai-prompts): hide veo3_template card
  - 34bca75  # fix(queue): keep filter bar when active filter yields zero rows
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
| 5 | **Travamento real (raiz do item 2):** empty-state global escondia a barra de filtros quando um filtro zerava os resultados → usuário preso. Agora a barra fica + mensagem inline; empty-state global só sem filtro ativo | `src/pages/ProductionQueue.jsx` | 34bca75 |

> O 5º fix surgiu da verificação ao vivo: ao testar o fix 1 com uma página de 0
> prompts, a tela inteira virava "Nenhum prompt salvo" e a barra sumia (sem como
> trocar/limpar). Era a causa real do "não consigo escolher outro nem limpar". O
> fix 1 (listar todas as páginas) tornava isso mais fácil de atingir, então foi
> corrigido junto.

## Verificação (ao vivo, staging staging-prompt-factory.readclarito.com, build 34bca75)
- **Build:** `vite build` ✓ (0 erros).
- **Fix 1:** combo de página mantém as 12 opções mesmo com uma página selecionada ✓
- **Fix 5 (travamento):** ao selecionar página com 0 prompts a barra permanece
  (selects=3), aparece "Nenhum prompt para este filtro" e o botão "Limpar filtros" ✓
- **Fix 2:** "Limpar filtros" reseta página→"Todas" e template→"Completo (padrão)",
  e o botão some ✓
- **Fix 3:** sem contagem redundante entre a pílula "ao vivo" e o seletor de template ✓
- **Fix 4:** tela Prompts IA lista só os 4 prompts reais (speeches/captions/scenarios/
  outfits), sem o card VEO3 ✓

## Dúvidas respondidas (sem código)
- **Línguas (item 5):** speeches/captions/scenarios em ES (output é ES, correto),
  outfits em PT; campos visuais já forçados a EN. Mistura é histórica; reescrever
  p/ inglês é micro-otimização sem ganho relevante.
- **Rotação de cenários no bulk (item 6):** existe — pool por arquétipo → bucket
  de horário → teto de 2 usos/dia por cenário → escolha aleatória.

## Pendência
- Deploy staging + verificação ao vivo do item 2 (não feito automaticamente —
  push para `main` dispara deploy no Coolify/druska, ação outward-facing).
