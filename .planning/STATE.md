---
gsd_state_version: 1.0
milestone: v4.0
milestone_name: — Gestão de Inteligência Artificial
status: Awaiting next milestone
stopped_at: Phase 30 context gathered
last_updated: "2026-06-14T04:40:51.303Z"
last_activity: 2026-06-15 — Quick task 260615-r6n: ProductionQueue + AIPrompts fixes
progress:
  total_phases: 5
  completed_phases: 5
  total_plans: 15
  completed_plans: 15
  percent: 100
---

# State: prompt-factory-db

**Last updated:** 2026-06-13 — Phase 28 Plan 02 complete: getActiveProvider() + dynamic routing + json_object degradation.

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-13)

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** Milestone complete

## Current Position

Phase: Milestone v4.0 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-06-16 — Quick task 260616-fxb: falas pool específicas-primeiro + genéricas top-up

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260615-r6n | ProductionQueue + AIPrompts fixes pós-uso (combo página, reset template, contagem redundante, card VEO3 morto) | 2026-06-15 | 32a46e7, 024ed60, 34bca75 | [260615-r6n-productionqueue-aiprompts-fixes-pos-uso-](./quick/260615-r6n-productionqueue-aiprompts-fixes-pos-uso-/) |
| 260616-fxb | Falas: pool específicas-primeiro com genéricas como top-up (parar de descartar ~1770 falas genéricas) | 2026-06-16 | 6f0fb32, 37ac678, f36043d | [260616-fxb-falas-pool-especificas-primeiro-com-gene](./quick/260616-fxb-falas-pool-especificas-primeiro-com-gene/) |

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
| Seed stores ONLY static SYSTEM_PROMPT* text, guideSection excluded | Phase 27 re-injects guideSection at runtime; keeps seed deterministic (26-01 A1) |
| veo3_template seeded as empty string | D-07/A2: Alex fills via PB admin UI in Phase 27; static block ambiguous in current code |
| reviewer_pass as BoolField(required:false) | D-12/A3: false = not-reviewed OR rejected; Phase 30 refines null semantics if needed |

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
| uat | MODEL-04 (degradação json_object com provider real não-OpenAI) | BLOCKED — espera 2ª API key não-OpenAI (acknowledged no fecho v4.0) |
| todo | 29-export-review-followups (WR-02..05 export) | deferred — code-review follow-up |
| todo | 30-reviewer-followups (WR-04 + Info revisor) | deferred — code-review follow-up |
| stale | 6 quick_tasks v1–v3 (260529.../260601.../260605.../260608...) | status `missing` — ruído de milestones antigos; acknowledged no fecho v4.0 |

## Session Continuity

Last session: 2026-06-13T22:44:08.789Z
Stopped at: Phase 30 context gathered
Resume file: None
Next action: Execute Phase 26 Plan 02 (deploy migration to production)

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
