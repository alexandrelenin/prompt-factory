---
gsd_state_version: 1.0
milestone: v4.0
milestone_name: Gestão de Inteligência Artificial
status: executing
stopped_at: Phase 26 Plan 01 complete
last_updated: "2026-06-13T15:00:00.000Z"
last_activity: 2026-06-13
progress:
  total_phases: 5
  completed_phases: 0
  total_plans: 2
  completed_plans: 1
  percent: 50
---

# State: prompt-factory-db

**Last updated:** 2026-06-13 — Phase 26 Plan 01 complete: v4 schema foundation migration authored.

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-13)

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** Phase 26 — schema-foundation (Plan 02: deploy)

## Current Position

Phase: 26 (schema-foundation) — EXECUTING
Plan: 2 of 2
Status: Plan 01 complete; Plan 02 (deploy) awaiting
Last activity: 2026-06-13 — Plan 01 executed, migration file authored

Progress: [█████░░░░░] 50%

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

## Session Continuity

Last session: 2026-06-13T15:00:00.000Z
Stopped at: Phase 26 Plan 01 complete
Resume file: .planning/phases/26-schema-foundation/26-01-SUMMARY.md
Next action: Execute Phase 26 Plan 02 (deploy migration to production)
