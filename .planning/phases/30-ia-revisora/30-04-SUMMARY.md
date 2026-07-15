---
phase: 30-ia-revisora
plan: "04"
subsystem: ui
tags: [react, pocketbase, reviewer, forbidden-words, badges, lucide-react]

# Dependency graph
requires:
  - phase: 30-ia-revisora/30-02
    provides: migration com reviewer_pass/reviewer_score/reviewer_reason em generated_prompts + ai_reviewer_config singleton

provides:
  - checkForbiddenWords utility (NFD+diacríticos+word-boundary, accent-insensitive, regex-escaped)
  - Integração do forbidden-word check no save handler de BulkGenerator e PromptGenerator
  - Badges de revisão (getReviewerBadge) em GeneratedPrompts.jsx com distinção de 4 estados
  - Badge compacto (getReviewerIcon) em ProductionQueue.jsx com tooltip e detalhe no modal

affects:
  - 30-05 (verificação final / deploy)
  - qualquer fase futura que leia reviewer_pass/reviewer_score em generated_prompts

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "checkForbiddenWords: NFD+\\p{Diacritic}+\\b regex pattern para match accent-insensitive sem LLM"
    - "Reviewer badge ortogonal ao STATUS_FLOW/STATUS_COLORS — helper separado, não extende maps existentes"
    - "Graceful degradation REVIEW-07: reviewer fields só adicionados ao payload quando reviewerConfig?.enabled && forbidden_words?.length"

key-files:
  created:
    - /home/alex/projects/prompt-factory/src/lib/reviewerUtils.js
  modified:
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx
    - /home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx

key-decisions:
  - "Forbidden-word check em BulkGenerator feito dentro do .map() do Promise.allSettled — enriquece cada payload individualmente antes do addItem, sem bloquear o save"
  - "PromptGenerator usa applyForbiddenWordCheck() helper local reutilizado em handleSave e handleMarkUsed"
  - "getReviewerBadge retorna null para itens não-revisados; caller renderiza ícone Clock sutil separado — evita poluir o badge com estado default"
  - "ProductionQueue usa ícone-apenas (w-3.5 h-3.5) com title como tooltip; detalhes completos no modal viewPrompt existente"
  - "STATUS_FLOW e STATUS_COLORS não foram modificados — reviewer é ortogonal à progressão de produção"

patterns-established:
  - "Reviewer badge pattern: getReviewerBadge()/getReviewerIcon() como helpers puros fora do componente, não dentro do map do JSX"
  - "Graceful degradation de config: reviewerConfig?.enabled && reviewerConfig?.forbidden_words?.length como guard duplo"

requirements-completed:
  - REVIEW-02
  - REVIEW-03
  - REVIEW-07

# Metrics
duration: 25min
completed: 2026-06-13
---

# Phase 30 Plan 04: Client-Side Forbidden-Word Check + Reviewer Badges Summary

**checkForbiddenWords utility com NFD+diacríticos+word-boundary integrado no save de BulkGenerator/PromptGenerator; badges rejeitado/aprovado/pendente em GeneratedPrompts e ProductionQueue sem tocar STATUS_FLOW**

## Performance

- **Duration:** 25 min
- **Started:** 2026-06-13T00:00:00Z
- **Completed:** 2026-06-13T00:25:00Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- `reviewerUtils.js` criado com `checkForbiddenWords` usando o mesmo padrão NFD+`\p{Diacritic}`+`\b` de `normalizeEmotion` em server.js, com regex-escape de caracteres especiais (T-30-12)
- BulkGenerator e PromptGenerator integram o check antes do `addItem` — payload enriquecido com `reviewer_pass=false`/`reviewer_reason` quando há hit, sem bloquear o save (D-06, REVIEW-07)
- `getReviewerBadge` em GeneratedPrompts distingue 4 estados: palavra proibida (vermelho sem score), rejeitado por LLM (vermelho + score), aprovado (verde + score), não-revisado (ícone Clock sutil); badge exibido no card e no modal com `reviewer_reason` completo
- `getReviewerIcon` em ProductionQueue renderiza ícone compacto `XCircle`/`CheckCircle` com tooltip; modal viewPrompt mostra detalhe completo (pass/score/reason)

## Task Commits

1. **Task 1: reviewerUtils.js + integração BulkGenerator/PromptGenerator** — `19b5b0d` (feat)
2. **Task 2: Badges GeneratedPrompts + ProductionQueue** — `77ca30d` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/reviewerUtils.js` — exporta `checkForbiddenWords` (NFD+word-boundary+regex-escape)
- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — import + hook `ai_reviewer_config` + enrichment no `saveAll()`
- `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` — import + hook + `applyForbiddenWordCheck()` em `handleSave`/`handleMarkUsed`
- `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` — `getReviewerBadge()` + badge no card + detalhe no modal
- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` — `getReviewerIcon()` + badge compacto no row + detalhe no modal

## Decisions Made

- `checkForbiddenWords` concatena `final_prompt + caption` em vez de checar campos separados — D-09 especifica lista única aplicada a falas e captions; a concatenação cobre os dois com uma chamada.
- Graceful degradation: guard duplo `reviewerConfig?.enabled && reviewerConfig?.forbidden_words?.length` — sem config ou lista vazia, zero campos reviewer no payload.
- Modal de ReviewerReason em vermelho só aparece quando `reviewer_reason` existe — aprovados não exibem nada extra no modal.

## Deviations from Plan

None — plano executado exatamente como escrito.

## Issues Encountered

None.

## Next Phase Readiness

- Checagem client-side e badges completos; pronto para smoke test de ponta a ponta (BulkGenerator salva item proibido → badge vermelho em GeneratedPrompts → badge compacto na Queue).
- Fase 30-05 pode fazer o deploy e verificação final.

---
*Phase: 30-ia-revisora*
*Completed: 2026-06-13*
