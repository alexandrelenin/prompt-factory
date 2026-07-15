---
phase: 30-ia-revisora
plan: 03
subsystem: api
tags: [express, pocketbase, openai, structured-output, reviewer, llm-as-judge]

# Dependency graph
requires:
  - phase: 28-gestao-modelos
    provides: getActiveProvider('review') + VALID_GENERATION_TYPES already includes 'review'
provides:
  - "POST /api/review-pending endpoint — batch LLM reviewer for generated_prompts"
  - "getReviewerConfig() — cached fetch of ai_reviewer_config singleton (TTL 60s)"
  - "getPbAdminToken() — cached admin token for PB write-back (TTL 30min, invalidates on 401)"
  - "patchReviewerFields() — PATCH reviewer_pass/score/reason via Bearer token + User-Agent"
  - "checkForbiddenWordsServer() — accent-insensitive word-boundary match (D-08)"
  - "reviewItem() — single structured-output LLM call per item, temperature:0 (D-10)"
affects:
  - "30-04 (AIReviewer.jsx UI calls this endpoint)"
  - "30-05 (deploy configures PB_REVIEWER_EMAIL/PB_REVIEWER_PASSWORD in Coolify)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Express→PB write-back via fetch with Bearer adminToken (first write from Express in this project)"
    - "Admin token cache (module-scope let, TTL 30min, invalidate on 401)"
    - "reviewer_score=null filter (not reviewer_pass=null — BoolField zero-value pitfall)"
    - "Forbidden-word double-check before LLM call (D-06: terminal rejection, saves LLM cost)"
    - "reviewer_pass = score >= threshold (>= not >, D-04)"
    - "P-NEW-3: 401 retry loop for expired adminToken in PATCH"

key-files:
  created: []
  modified:
    - "/home/alex/projects/prompt-factory/api/server.js"

key-decisions:
  - "PB_REVIEWER_EMAIL/PB_REVIEWER_PASSWORD use users collection (not _superusers) — exercises same API rules as UI; owner match satisfies existing update rule"
  - "perPage=20 hard cap per review call (P-NEW-5) — prevents reviewing full backlog in one shot"
  - "generation_types filter before LLM call — skips items not in config.generation_types"
  - "reviewItem receives recentSpeeches per persona_id fetched upfront — one bulk query per distinct persona"

patterns-established:
  - "Express→PB write-back: fetch PATCH with Authorization: Bearer <adminToken> + User-Agent: 'prompt-factory-api/1.0'"
  - "Admin token cache pattern: module-scope let + TTL + invalidate on 401 + retry once"

requirements-completed:
  - REVIEW-02
  - REVIEW-04
  - REVIEW-05
  - REVIEW-06
  - REVIEW-07

# Metrics
duration: 25min
completed: 2026-06-13
---

# Phase 30 Plan 03: Reviewer Helpers + POST /api/review-pending Summary

**Express→PB write-back inaugurado: helpers getReviewerConfig/getPbAdminToken/reviewItem + endpoint POST /api/review-pending com forbidden-word double-check determinístico, LLM structured output temperature:0 e PATCH de reviewer_pass/score/reason**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-06-13T22:45:00Z
- **Completed:** 2026-06-13T23:10:00Z
- **Tasks:** 2 (combinados em 1 commit — mesmo arquivo)
- **Files modified:** 1

## Accomplishments

- Primeira escrita Express→PB do projeto: endpoint `POST /api/review-pending` com helpers de auth e PATCH
- Filtro correto `reviewer_score = null` (não `reviewer_pass = null` — BoolField zero-value pitfall documentado)
- Forbidden-word double-check antes do LLM: reprovação terminal sem custo de chamada (D-06)
- `reviewer_pass = score >= score_threshold` com `>=` conforme D-04 (score=7 com threshold=7 aprova)
- Token 401 retry loop: se PATCH retorna 401, invalida cache e renova token antes de re-tentar

## Task Commits

1. **Task 1+2: reviewer helpers + POST /api/review-pending** — `f1d5610` (feat) — `/home/alex/projects/prompt-factory/api/server.js`

## Files Created/Modified

- `/home/alex/projects/prompt-factory/api/server.js` — +335 linhas: `getReviewerConfig`, `getPbAdminToken`, `patchReviewerFields`, `stripDiacriticsReviewer`, `checkForbiddenWordsServer`, `reviewItem`, `POST /api/review-pending`

## Decisions Made

- Helpers inseridos como bloco coeso com comentário `=== Reviewer (Phase 30 / REVIEW-*) ===` antes de `generate-outfits`, seguindo o padrão visual do código existente
- `reviewItem` recebe `recentSpeeches` como parâmetro (não busca internamente) — separação de concerns limpa; o endpoint faz uma única query PB por persona_id distinto antes do loop
- json_object hint adicionado no userPrompt quando `!provider.supportsStructuredOutput` — mesmo padrão dos outros endpoints mas localizado no userPrompt para o revisor (systemPrompt já instrui o formato)
- Itens cujo tipo não está em `generation_types` são silenciosamente pulados (sem rejected++) — não são falhas, são exclusões de escopo (D-01)

## Deviations from Plan

Nenhum — plano executado exatamente como especificado.

## Issues Encountered

Nenhum — todas as peças (getActiveProvider, supportsStructuredOutput, padrão de cache, requireAuth) já existiam e foram reusadas diretamente.

## User Setup Required

**Variáveis de ambiente necessárias no container Express (Coolify) antes de usar o endpoint:**
- `PB_REVIEWER_EMAIL` — e-mail do usuário admin do PB (alexandre.lenin@gmail.com ou equivalente com role=admin)
- `PB_REVIEWER_PASSWORD` — senha correspondente

Sem essas vars, `getPbAdminToken()` lança erro e o endpoint retorna 500. A adição dessas vars está no escopo do **Plan 30-05** (deploy).

## Threat Flags

Nenhum — todas as ameaças estão no `<threat_model>` do plano (T-30-06..T-30-11). Sem nova superfície não mapeada.

## Known Stubs

Nenhum — o endpoint é funcional. Depende de `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD` (configurados no Plan 30-05) e de um registro `ai_reviewer_config` com `enabled=true` (semeado pela migration do Plan 30-01).

## Next Phase Readiness

- Plan 30-04 (AIReviewer.jsx): botão "Revisar pendentes" pode chamar `POST /api/review-pending` passando `Authorization: Bearer pb.authStore.token`
- Plan 30-05 (deploy): adicionar `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD` no Coolify; verificar que `reviewer_score = null` retorna itens reais; verificar que PATCH satisfaz update rule do `generated_prompts`

## Self-Check

- [x] `f1d5610` existe: `git log --oneline | grep f1d5610` ✓
- [x] `api/server.js` contém `getReviewerConfig`, `getPbAdminToken`, `reviewItem`, `/api/review-pending`
- [x] Filtro `reviewer_score = null` presente
- [x] `score_threshold` com `>=` presente
- [x] `palavra proibida` presente
- [x] `perPage=20` presente
- [x] `expand=speech_id` presente
- [x] `generation_types` verificado no loop

## Self-Check: PASSED

---
*Phase: 30-ia-revisora*
*Completed: 2026-06-13*
