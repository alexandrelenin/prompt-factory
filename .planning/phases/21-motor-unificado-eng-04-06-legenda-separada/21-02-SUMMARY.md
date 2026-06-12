---
phase: 21-motor-unificado-eng-04-06-legenda-separada
plan: "02"
subsystem: PromptGenerator UI
tags: [ui, caption, toggle-ia, two-textareas, ENG-04, ENG-05, ENG-06, VAR-06]
dependency_graph:
  requires: [21-01-engine-unificado]
  provides: [prompt-caption-separate-ui, legenda-ia-toggle, caption-saved-to-pb]
  affects: [PromptGenerator.jsx]
tech_stack:
  added: []
  patterns:
    - Two stacked textareas — Prompt above, Legenda below, each with own Copy button
    - useAiCaption toggle calls /api/generate-captions with template fallback on error
    - handleSave/handleMarkUsed populate final_prompt and caption as distinct PB fields
key_files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
decisions:
  - D-03: dois textareas empilhados com Copiar independentes
  - D-04: handleSave e handleMarkUsed incluem caption como campo distinto
  - D-05: toggle desativado usa caption template imediato de buildPrompt
  - D-06: toggle ativado faz POST /api/generate-captions sem Bearer (residual Phase 22); fallback em try/catch com finally garantindo setCaptionLoading(false)
  - D-07: handleRandomGenerate sempre usa caption template (resultado.caption), nunca chama endpoint IA
  - D-08: toggle "Legenda IA" posicionado junto ao título Legenda
  - D-11: useEffect de checkAlerts já tinha selectedSlot nas dependências — nenhuma mudança necessária
metrics:
  duration: "3m 12s"
  completed: "2026-06-12"
  tasks_completed: 2
  tasks_total: 2
  files_modified: 1
---

# Phase 21 Plan 02: PromptGenerator UI — dois textareas separados + toggle Legenda IA

PromptGenerator atualizado para exibir Prompt e Legenda como campos distintos com botões Copiar independentes; toggle "Legenda IA" chama `/api/generate-captions` com fallback; save grava ambos os campos no PocketBase.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Estado, handleGenerate, handleRandomGenerate — absorver {prompt,caption} | f74963f | PromptGenerator.jsx |
| 2 | JSX — dois textareas + toggle Legenda IA + botões Copiar independentes | e8090af | PromptGenerator.jsx |

## What Was Built

- **Estados adicionados:** `generatedCaption`, `useAiCaption`, `captionLoading`, `copiedCaption` e `API_URL` constant.
- **handleGenerate:** desestrutura `{ prompt, caption }` de `buildPrompt`; seta caption template imediatamente; quando `useAiCaption` ativo faz fetch para `/api/generate-captions`, atualiza com resultado IA ou exibe alert `type:'error'` mantendo template; `setCaptionLoading(false)` sempre no `finally`.
- **handleRandomGenerate:** passa `effectiveSlots` como segundo argumento para `generateRandomPrompt`; usa `result.prompt` e `result.caption` diretamente; nunca chama endpoint IA.
- **handleSave e handleMarkUsed:** ambos incluem `caption: generatedCaption` no `promptData` gravado em `generated_prompts`.
- **handleCopyCaption:** função dedicada que copia `generatedCaption` com feedback visual `copiedCaption`.
- **JSX Output Panel:** dois cards empilhados — Prompt (com Copiar, Exportar, Salvar) + Legenda (com toggle checkbox "Legenda IA", Loader2 quando `captionLoading`, Copiar); action bar com `Copy Prompt`, `Copy Legenda`, `Mark as Used`, `.md`.
- **useEffect de checkAlerts:** `selectedSlot` já estava nas dependências (D-11 já implementado no código anterior).

## Verification Results

| Check | Result |
|-------|--------|
| `grep -c "generatedCaption"` | 7 (≥6) |
| `grep "Legenda IA"` | 2 ocorrências (label + fallback alert) |
| `grep -c "caption: generatedCaption"` | 2 (handleSave + handleMarkUsed) |
| `grep -c "dangerouslySetInnerHTML"` | 0 |
| `grep "generateRandomPrompt(selectedPageId, effectiveSlots)"` | 1 |
| `grep "generate-captions"` | 1 (dentro de handleGenerate) |
| `grep -c "finally"` | 3 (≥1 junto ao bloco IA) |
| `npx vite build` | ✓ 3.28s sem erros |

## Deviations from Plan

None — plano executado exatamente como escrito.

## Known Stubs

Nenhum stub. `caption` é gerado por `generateCaption(speech)` (template real) via `buildPrompt` e opcionalmente substituído por resposta IA real do endpoint `/api/generate-captions`. Ambos os campos são gravados no PocketBase.

## Threat Surface Scan

| Flag | File | Description |
|------|------|-------------|
| accept | PromptGenerator.jsx | POST /api/generate-captions sem Bearer token — residual documentado (OPS-05, Phase 22) |

Sem novos endpoints, sem dangerouslySetInnerHTML, sem injeção HTML. Conteúdo IA renderizado via value binding React (seguro por padrão).

## Self-Check: PASSED

- `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` — FOUND (modificado)
- Commit f74963f — Task 1
- Commit e8090af — Task 2
- Build limpo confirmado
