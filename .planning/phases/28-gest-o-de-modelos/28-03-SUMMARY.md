---
phase: 28-gest-o-de-modelos
plan: "03"
subsystem: docs
tags: [pocketbase, oauth, cli, security, spike, feasibility]

# Dependency graph
requires:
  - phase: 28-gest-o-de-modelos (research)
    provides: PITFALLS.md com seção "Risco Específico: CLI-via-OAuth" — material base para o spike
provides:
  - Documento GO/NO-GO de viabilidade de CLI OAuth no servidor (.planning/MODEL-05-CLI-OAUTH.md)
  - Análise estruturada das 5 perguntas de viabilidade para MODEL-05
  - Recomendação ativa: NO-GO para session cookie e scraping; GO condicional para OAuth PKCE OpenRouter
affects: [30-ia-revisora, decisoes-de-infra]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Spike documental puro: análise GO/NO-GO sem nenhum código de produção"
    - "Padrão de avaliação de ToS por provider antes de qualquer implementação de auth alternativa"

key-files:
  created:
    - .planning/MODEL-05-CLI-OAUTH.md
  modified: []

key-decisions:
  - "NO-GO para CLI via sessão OAuth de browser (session cookie): ToS violation Google AI Studio + OpenAI, expiração 1-24h inviável para cron"
  - "NO-GO para CLI Veo3 via scraping: Vertex AI API pública existe desde Q2 2026, scraping é desnecessário"
  - "GO condicional para OAuth PKCE OpenRouter: apenas se feature específica sem API key alternativa — nenhuma condição ativa agora"
  - "Recomendação ativa: status quo (API keys convencionais) cobre 100% dos casos de uso — nenhuma ação necessária"
  - "Alternativa correta para Veo3 futuro: Google Cloud Service Account + Vertex AI (sem expiração, ToS claro)"

patterns-established: []

requirements-completed: [MODEL-05]

# Metrics
duration: 8min
completed: "2026-06-13"
---

# Phase 28 Plan 03: Gestão de Modelos — Spike CLI OAuth Summary

**Análise GO/NO-GO para CLI de IA via OAuth no servidor: NO-GO para session cookie e scraping, GO condicional para OAuth PKCE OpenRouter se houver caso de uso sem alternativa via API key — nenhuma ação necessária agora**

## Performance

- **Duration:** 8 min
- **Started:** 2026-06-13T~17:00Z
- **Completed:** 2026-06-13
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Documento MODEL-05-CLI-OAUTH.md criado com 248 linhas cobrindo as 5 perguntas de viabilidade
- Tabela de ToS por provider (Google AI Studio, Vertex AI, OpenAI, OpenRouter) com veredicto por mecanismo de autenticação
- Consolidação dos 4 Red Flags (A: ToS, B: expiração de token, C: confiabilidade operacional, D: manutenção) com severidade para este projeto
- Recomendação ativa clara: status quo de API keys cobre 100% dos casos de uso atuais

## Task Commits

1. **Task 1: Produzir MODEL-05-CLI-OAUTH.md** - `98af370` (docs)

**Plan metadata:** *(este commit)*

## Files Created/Modified

- `.planning/MODEL-05-CLI-OAUTH.md` — Spike de viabilidade GO/NO-GO: 7 seções, 248 linhas; cobre caso de uso, providers, ToS, renovação de token e API pública equivalente

## Decisions Made

- **NO-GO para session cookie CLI (todos os providers):** ToS violation confirmada para Google AI Studio e OpenAI; expiração 1-24h inviável para cron noturno; sem renovação automática.
- **NO-GO para Veo3 CLI via scraping:** Google Cloud Vertex AI Media API disponível desde Q2 2026; scraping é caminho desnecessário, mais frágil e com ToS violation.
- **GO condicional para OAuth PKCE OpenRouter:** Documentado com 4 condições de GO necessárias — nenhuma se aplica ao projeto agora.
- **Alternativa correta para Veo3 futuro:** Service Account Google Cloud + Vertex AI (sem expiração, ToS para automação headless, healthcheck simples).

## Deviations from Plan

None — plano executado exatamente como especificado. Spike puramente documental.

## Issues Encountered

None.

## User Setup Required

None — documento de análise, nenhuma configuração externa necessária.

## Next Phase Readiness

- MODEL-05 completo — requisito satisfeito com recomendação NO-GO clara
- Phase 28 finalizada: MODEL-01 (cadastro de providers), MODEL-03 (keys no env), MODEL-05 (spike GO/NO-GO) concluídos
- MODEL-02 e MODEL-04 marcados como pendentes/fora do scope atual de execução (ver REQUIREMENTS.md)
- Phase 30 (IA Revisora) pode ser iniciada — depende de Phase 28, que está encerrada

## Self-Check: PASSED

- `.planning/MODEL-05-CLI-OAUTH.md` existe: FOUND
- Commit `98af370` existe: FOUND
- Linhas: 248 (>= 60 exigido)
- Verificação automatizada: 5/5 checks OK

---
*Phase: 28-gest-o-de-modelos*
*Completed: 2026-06-13*
