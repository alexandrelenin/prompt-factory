---
gsd_state_version: 1.0
milestone: v3.0
milestone_name: Fluxo de produção solo + variação de geração
status: Awaiting next milestone
last_updated: "2026-06-13T00:43:17.162Z"
last_activity: 2026-06-13 — Milestone v3.0 completed and archived
progress:
  total_phases: 9
  completed_phases: 9
  total_plans: 33
  completed_plans: 33
  percent: 100
---

# State: prompt-factory-db

**Last updated:** 2026-06-12 — Phase 24 plan 04 completo. Personas + Slots endurecidas: payload explícito (sem 404 de owner), guard/loading, useConfirm, EmptyState não-bloqueante. FIX-08 em Slots: validação 1-4, botão reativar (RotateCcw), sort por horário (localeCompare), alerta emotion vazio. FIX-02 Personas confirmado não-gap. Commits: 99e8e97, c0ab82e (prompt-factory repo).

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-11)

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** v3.0 fechada e arquivada (2026-06-13). Planejando próxima milestone — rodar /gsd-new-milestone.

## Current Position

Phase: Milestone v3.0 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-06-13 — Milestone v3.0 completed and archived

## v3 Phase Map

| Phase | Name | Requirements | Depends on | Parallel-safe com |
|-------|------|--------------|------------|-------------------|
| 17 | Schema v3 + Status Canônico | PROD-02, PROD-04, SPK-01(campos), SPK-02, SPK-05(cta_type), VAR-01, VAR-05, VAR-06(campo), PROD-02 | PB em prod | 22, 23, 24 |
| 18 | Fluxo de Produção | PROD-01,03,05,06,07,08,09 | 17 | 19, 20, 21, 22, 23 |
| 19 | Falas: Tracking de Uso + CTA | SPK-01,03,04,05,06,07 + FIX-05(partial) | 17 | 18, 22, 23 |
| 20 | Variação de Geração | VAR-01,02,03,04,05 + FIX-02(Scenarios), FIX-05(Scenarios) | 17, 19 | 18, 22, 23, 24 |
| 21 | Motor Unificado | ENG-04,05,06, VAR-06(engine) | 17, 20 | 18, 22, 23, 24 |
| 22 | Infra + API Hardening | OPS-03, RT-02, OPS-05, REF-01, OPS-06 | 17 | 18, 19, 20, 21, 23, 24 |
| 23 | Import Weuker | REF-02 | Nenhum | Todas |
| 24 | Hardening Restante | FIX-01(restante),02(Personas/Outfits),03,04,05(Outfits),06,07,08,09,10(misc) | 17, 18 | 22, 23 |

**Cadeia sequencial obrigatória:** 17 → 19 → 20 → 21 (promptEngine.js)
**Paralelo seguro após 17:** 18 com 19; 22 e 23 com qualquer fase; 24 após 18

## Deferred Items

Itens deferidos ao fechar v2.0 (2026-06-05) — todos reconciliados em 2026-06-08:

| Category | Item | Status |
|----------|------|--------|
| uat_gap | Phase 16 — 16-HUMAN-UAT.md (live BULK COH-05 observable) | RESOLVED — UAT complete, 2/2 passed (08/06) |
| verification_gap | Phase 16 — 16-VERIFICATION.md | RESOLVED — status passed, human_verified 08/06 |
| verification_gap | Phase 10 — 10-VERIFICATION.md | RESOLVED — status passed, human_verified 08/06 |
| quick_task | 260529-jiv-fix-saveall-autocancel | RESOLVED — complete + pushed (a178219, 98b70cc) |
| quick_task | 260601-wrl-fix-caption-regression-restaurar-generat | RESOLVED — complete + pushed (eb3387d) |

Tech debt da Phase 16 (WR-01..04) resolvido via quick 260608-jdw. Tech debt remanescente: PromptGenerator single-prompt path sem coerência v2 — resolvido em Phase 21 (ENG-04).

Itens reconhecidos e deferidos ao fechar v3.0 (2026-06-13):

| Category | Item | Status |
|----------|------|--------|
| requirement | OPS-06 (.planning move) | DEFERIDO v4 — spike atrito ALTO (D-13); nada bloqueado |
| quick_task | 260529-jiv-fix-saveall-autocancel | RESOLVED — histórico; ver "Quick Tasks Completed" (a178219) |
| quick_task | 260601-wrl-fix-caption-regression-restaurar-generat | RESOLVED — histórico; ver "Quick Tasks Completed" (eb3387d) |
| quick_task | 260605-iuu-close-v2-0-audit-gap-coh-04-slot-formali | RESOLVED — histórico; ver "Quick Tasks Completed" (60ae79d) |
| quick_task | 260608-jdw-phase16-tech-debt | RESOLVED — histórico; ver "Quick Tasks Completed" (ec91bc4+) |
| quick_task | 260609-nsq-export-md-ordem-slot-instrucao | RESOLVED — histórico; ver "Quick Tasks Completed" (f6386cd+) |
| quick_task | 260610-jg5-importar-melhorias-do-weuker-4-technical | RESOLVED — histórico; ver "Quick Tasks Completed" (ba9c279+) |

Os 6 quick_tasks acima aparecem como "missing" no `audit-open` apenas porque o scanner não encontra o marker file — todos estão concluídos e listados na tabela "Quick Tasks Completed" abaixo. Os 3 UAT files flagados estão todos `passed`.

## Decisions Made

| Decision | Rationale | Fase |
|----------|-----------|------|
| Phase 17 concentra todas as migrations PB | Schema serializado evita conflitos de migration entre fases paralelas | v3 Roadmap |
| Sequência obrigatória 19→20→21 para promptEngine.js | As 3 fases tocam o mesmo arquivo; merge conflict em worktrees seria custoso | v3 Roadmap |
| FIX-* distribuídos entre fases de feature quando há overlap de arquivo | Granularity coarse — melhor absorver do que ter fase de fix por feature | v3 Roadmap |
| Phase 22 (infra) paralela com todas as fases de feature | server.js e druska são disjuntos das telas React | v3 Roadmap |
| Phase 23 (REF-02) totalmente independente | Opera no repo irmão prompt-factory e em repo do Weuker — sem overlap | v3 Roadmap |
| VAR-06 (caption) split: campo em Phase 17, uso no engine em Phase 21 | Schema deve existir antes do engine poder escrever o campo | v3 Roadmap |
| Deploy sem remote origin: docker cp + docker restart | Repo prompt-factory-db não tem remote; mecanismo equivalente ao git push → Coolify documentado no README | Phase 17-03 |
| Backfill aplicou 206 speeches de 2177 totais | 780 generated_prompts referenciam 206 speeches distintas — reuso de falas confirmado | Phase 17-03 |
| OPS-06 spike: atrito ALTO — deferir para v4 | 155 paths absolutos, SDK não resolve repos irmãos, MEMORY.md perderia contexto v3; D-13 aplicado | Phase 22-05 |

## Accumulated Context

### Engine Architecture (carry-forward v2)

- Pool ativo por archetype: ~30 cenas / ~15 roupas / ~2000 falas (após quick 260610-jg5)
- `generateSlotPrompt` é o caminho unificado (v2); `generateRandomPrompt` ainda não delega (→ ENG-04, Phase 21)
- Legenda hoje misturada com o prompt (→ VAR-06 + ENG-06, Phases 17+21)
- `scenario_match` removido (Phase 12); campo `scenario_type` ainda não existe (→ VAR-01, Phase 17+20)

### PocketBase (carry-forward v1/v2)

- Image: `ghcr.io/coollabsio/pocketbase:0.38.2` em prod no druska/Coolify
- Volume: `/app/pb_data` (não `/pb/pb_data`)
- Admin UI: `pb.institutosintonia.com.br/_/`
- API: `@request.auth.role` (não `.record.role`) para non-superuser auth
- JSVM hooks: `new Collection({fields:[]})` com plain objects; `.fields.add(new XField(...))` em collection existente

### Key Files (prompt-factory repo — /home/alex/projects/prompt-factory/)

- `src/lib/promptEngine.js` — hot cluster (Phases 19, 20, 21 — sequenciar)
- `src/components/BulkGenerator.jsx` — (Phases 19, 20)
- `src/components/PromptGenerator.jsx` — (Phase 21)
- `src/components/ProductionQueue.jsx` + `src/lib/exportUtils.js` — (Phase 18)
- `src/components/ProductionCalendar.jsx` + `src/components/Dashboard.jsx` — (Phase 18)
- `src/components/Speeches.jsx` + `src/components/GeneratedPrompts.jsx` — (Phase 19)
- `src/components/Scenarios.jsx` + `src/components/TechnicalSpecs.jsx` — (Phase 20)
- `src/components/Outfits.jsx` + `src/components/Pages.jsx` + `src/components/Personas.jsx` + `src/components/Slots.jsx` — (Phase 24)
- `api/server.js` — (Phase 22)

### Todos

- [ ] `/gsd:plan-phase 17` — Phase 17: Schema v3 + Status Canônico (migrations PB)
- [ ] Após 17: iniciar Phase 18 (Fluxo de Produção) e Phase 22 (Infra) em paralelo
- [ ] Após 18 em prod + Phase 17: iniciar Phase 24 (Hardening) em paralelo com 19
- [ ] Cadeia engine: 19 → 20 → 21 (sequencial; não paralelizar)
- [ ] Phase 23 pode iniciar a qualquer momento independente

### Blockers

None.

### Quick Tasks Completed (v1+v2+v3 pré-roadmap)

| # | Description | Date | Commit |
|---|-------------|------|--------|
| 260529-jiv | Fix "Salvar Todos" auto-cancellation | 2026-05-29 | a178219 |
| 260530-0u0 | Export dia Queue → agente Veo3 | 2026-05-30 | 0c52cf3 |
| 260530-mic | Modal "Importar Concorrente" em Speeches | 2026-05-30 | 351334b |
| 260530-b01 | B-01 Personas próprias (11) em prod PB | 2026-05-30 | — |
| 260530-b02 | B-02 Scenarios com IA por arquétipo | 2026-05-30 | 219757c |
| 260530-fcp | Fluxo de geração usa cenários da própria persona | 2026-05-30 | 924d007 |
| 260601-wrl | Fix caption regression | 2026-06-02 | eb3387d |
| 260605-iuu | Close v2.0 audit gap COH-04 (slot formality) | 2026-06-05 | 60ae79d |
| 260608-jdw | Phase 16 tech debt WR-01..04 | 2026-06-08 | ec91bc4+ |
| 260609-nsq | Export MD: ordem cronológica + slot header + instrução a cada 5 | 2026-06-09 | f6386cd+ |
| 260610-jg5 | Import melhorias Weuker (specs, 913 speeches, 121 scenarios, 20 outfits) | 2026-06-10 | ba9c279+ |

## Session Continuity

**Next action (2026-06-12):** **Milestone audit v3.0 rodado → gaps_found.** Phases 17–24 completas, mas a auditoria (`.planning/v3.0-MILESTONE-AUDIT.md` + gsd-integration-checker) achou 2 features mortas na costura write/display: **F2/VAR-04** (`scenarios.speaker` lido pelo engine mas escrito por ninguém → companion speaker é código morto) e **F1/VAR-06** (caption salvo como campo separado mas nenhuma tela lê de volta — Queue ainda parseia `final_prompt`). Parciais: **F3/PROD-04** (status legado `used` em PromptGenerator+GeneratedPrompts) e **F4/FIX-04** (GeneratedPrompts ainda usa `confirm()` nativo). **Decisão Alex 2026-06-12: inserir Phase 25 para fechar F1–F4 antes do complete-milestone.** Próximo: `/gsd:plan-phase 25`.

### Roadmap Evolution

- Phase 25 added (2026-06-12): Fechar gaps auditoria v3.0 (F1–F4) — VAR-06 caption display, VAR-04 scenarios.speaker writer, PROD-04 status canônico restante, FIX-04 ConfirmModal no GeneratedPrompts. Files no repo irmão prompt-factory: ProductionQueue.jsx, GeneratedPrompts.jsx, PromptGenerator.jsx, Scenarios.jsx, api/server.js. Ref: v3.0-MILESTONE-AUDIT.md.

**OPS-06 status:** Spike DONE (66d3923) — **DECISÃO ALEX 2026-06-12: DEFERIDO para v4** (D-13). Atrito ALTO (155 paths absolutos, SDK não resolve repos irmãos, MEMORY.md perderia contexto v3). Nenhum arquivo movido.

**Engine sequence lock:** promptEngine.js é tocado pelas Phases 19, 20 e 21 — NÃO paralelizar essas três. Sequenciar: 19 → 20 → 21.

**Parallelism opportunities:**

- Phase 22 planos 01/02/04 disponíveis sem bloqueio do 22-05
- Phase 23 a qualquer momento (repo irmão)
- Phase 24 após Phase 18 em prod

---
*State initialized: 2026-05-24 — last updated 2026-06-12 (22-01 executado: OPS-03 script+units prontos, pendente pubkey artur-1; OPS-06 deferido v4; 23-02 pendente aprovação Alex)*

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
