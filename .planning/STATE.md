---
gsd_state_version: 1.0
milestone: v4.0
milestone_name: Gestão de Inteligência Artificial
status: planning
stopped_at: Phase 26 context gathered
last_updated: "2026-06-13T13:53:33.654Z"
last_activity: "2026-06-13 — Roadmap v4.0 criado; próximo passo `/gsd:plan-phase 26`"
progress:
  total_phases: 5
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
  percent: 0
---

# State: prompt-factory-db

**Last updated:** 2026-06-13 — Roadmap v4.0 criado (Phases 26–30, 24 requirements mapeados).

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-13)

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** v4.0 — Gestão de Inteligência Artificial (Phase 26 ready to plan)

## Current Position

Phase: 26 of 30 (Schema Foundation)
Plan: — (not started)
Status: Ready to plan
Last activity: 2026-06-13 — Roadmap v4.0 criado; próximo passo `/gsd:plan-phase 26`

Progress: [░░░░░░░░░░] 0%

## v4 Phase Map

| Phase | Name | Requirements | Depends on |
|-------|------|--------------|------------|
| 26 | Schema Foundation | (enabler — 4 collections + generated_prompts fields) | PB em prod |
| 27 | Gestão de Prompts | PROMPT-01..05 | 26 |
| 28 | Gestão de Modelos | MODEL-01..05 | 26 |
| 29 | Templates de Exportação | EXPORT-01..07 | 26 |
| 30 | IA Revisora | REVIEW-01..07 | 28 |

**Sequência obrigatória:** 26 → {27, 28, 29 paralelos} → 30
**Atenção:** Phase 29 (Export) é independente de 27/28 — pode iniciar logo após 26.
**Bloqueio:** Phase 30 (Revisor) exige Phase 28 (provider configurável para o revisor).

## Decisions Made (v4 roadmap)

| Decision | Rationale |
|----------|-----------|
| Schema em Phase separada (26) | Todas as features dependem das collections; migrations aditivas precisam existir antes de qualquer leitura |
| MODEL-05 (spike CLI OAuth) mapeado na Phase 28 | Não bloqueia nada; output é um doc GO/NO-GO; natural agrupar com Modelos |
| Phase 29 (Export) paralela com 27/28 | Puramente client-side; zero overlap com server.js; pode iniciar após Phase 26 |
| API keys em env do Express; PB guarda só `env_key_name` | Chaves nunca cruzam a fronteira browser — padrão de segurança decidido na pesquisa |
| Revisora assíncrona + não-bloqueante | Pitfall 5 da pesquisa: revisora síncrona cria dependência de LLM no path crítico de save |
| Palavras proibidas via matching determinístico, não LLM | Pitfall 6: non-determinismo do LLM-as-judge corrói confiança do usuário |

## Accumulated Context

### Arquivos-chave a modificar (v4)

- `api/server.js` — substituir 4 constantes SYSTEM_PROMPT por fetch+cache PB; `getActiveProvider()`; `reviewBatch()` assíncrono
- `src/lib/promptEngine.js` — `buildPrompt()` aceita templateStr opcional (VEO3 content do PB)
- `src/lib/exportUtils.js` — adicionar `renderTemplate(prompt, template)`
- `src/pages/ProductionQueue.jsx` — dropdown de template + badge de revisão
- `src/pages/GeneratedPrompts.jsx` — badge de revisão + export com template

### Arquivos novos (v4)

- `src/pages/AIPrompts.jsx` — gestão de 5 prompts editáveis
- `src/pages/AIProviders.jsx` — CRUD de provedores (sem campo de key)
- `src/pages/AIReviewer.jsx` — toggle, palavras proibidas, provedor dedicado
- `src/pages/ExportTemplates.jsx` — CRUD de templates de exportação

### PocketBase (carry-forward)

- Image: `ghcr.io/coollabsio/pocketbase:0.38.2` em prod no druska/Coolify
- Volume: `/app/pb_data`
- API rules para novas collections: List/View = `''` (pública — dados não-sensíveis), Create/Update/Delete = `@request.auth.role = 'admin'`
- Deploy: docker cp + docker restart (sem remote git)

## Deferred Items

| Category | Item | Status |
|----------|------|--------|
| requirement | OPS-06 (.planning move) | DEFERIDO v4 — spike atrito ALTO (D-13); nada bloqueado |
| carry-forward | FUNC-01 (atribuição páginas→funcionário) | Fora de v4 por decisão Alex 2026-06-11 |

## Session Continuity

Last session: 2026-06-13T13:53:33.642Z
Stopped at: Phase 26 context gathered
Resume file: .planning/phases/26-schema-foundation/26-CONTEXT.md
Next action: `/gsd:plan-phase 26`
