---
gsd_state_version: 1.0
milestone: v2
milestone_name: Phases — Motor de coerência + catálogo
status: completed
last_updated: "2026-06-08T00:00:00.000Z"
last_activity: 2026-06-08 -- deferred items reconciled (all 5 resolved); tracking caught up
progress:
  total_phases: 16
  completed_phases: 15
  total_plans: 57
  completed_plans: 58
  percent: 94
---

# State: prompt-factory-db

**Last updated:** 2026-06-05 — **v1.0 + v2.0 milestones CLOSED & ARCHIVED.** v2.0 audit PASSED (25/25) após fechar o gap COH-04 (quick 260605-iuu — slot formality live em prod). Phases 1–16 completas; ROADMAP colapsado em milestone groupings; REQUIREMENTS.md removida (fresh para a próxima milestone); arquivos em `.planning/milestones/`. Tags `v1.0` e `v2.0` criadas. Próxima milestone (phases 17+) via `/gsd-new-milestone`.

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-05)

**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

**Current focus:** Planejar a próxima milestone (v3). Candidatos: off-host backup (B-04), in-browser realtime sync em prod (B-05), fluxo de atribuição de páginas a funcionário (SPEC §6.4), COH-05 cross-session. Ver PROJECT.md "Next Milestone Goals".

## Current Position

Milestone: v2.0 — SHIPPED & ARCHIVED 2026-06-05
Status: Between milestones — ready for /gsd-new-milestone (deferred items all resolved 2026-06-08)
Last activity: 2026-06-10 -- quick 260610-jg5: melhorias do Weuker importadas — tipo/narrador + pegaMode (deployado e smoke-tested) + 4 specs e 1054 itens de conteúdo único no PB prod

**Next actionable:** `/gsd-new-milestone` para iniciar a v3 (questioning → research → requirements → roadmap; phases continuam em 17).

## Deferred Items

Itens deferidos no close de 2026-06-05 — **todos reconciliados/resolvidos em 2026-06-08** (eram tracking stale, não trabalho real em aberto):

| Category | Item | Status |
|----------|------|--------|
| uat_gap | Phase 16 — 16-HUMAN-UAT.md (live BULK COH-05 observable) | RESOLVED — UAT complete, 2/2 passed (08/06) |
| verification_gap | Phase 16 — 16-VERIFICATION.md | RESOLVED — status passed, human_verified 08/06 |
| verification_gap | Phase 10 — 10-VERIFICATION.md | RESOLVED — status passed, human_verified 08/06 |
| quick_task | 260529-jiv-fix-saveall-autocancel | RESOLVED — complete + pushed (a178219, 98b70cc) no repo sibling prompt-factory; "missing" era cross-repo lookup |
| quick_task | 260601-wrl-fix-caption-regression-restaurar-generat | RESOLVED — complete + pushed (eb3387d) no repo sibling prompt-factory; "missing" era cross-repo lookup |

Tech debt da Phase 16 (WR-01..04) **resolvido em 2026-06-08** via quick 260608-jdw — clamp de intensities, strip de diacríticos com `\p{Diacritic}`, `speech_code` à prova de colisão, e COH-05 cross-session outfit cap. Pushed → origin/main do repo sibling prompt-factory (Coolify auto-deploy 2026-06-08). Tech debt remanescente: PromptGenerator single-prompt path sem coerência v2 (by design, ENG-03). Ver `.planning/milestones/v2.0-MILESTONE-AUDIT.md` e 16-VERIFICATION.md.

## v2 Phase Map

| Phase | Name | Requirements | Depends on |
|-------|------|--------------|------------|
| 11 | Flow Characters (A–D) | FLOW-01..05 | — (code done, deploy pending) |
| 12 | Engine Cleanup | ENG-01..03 | — |
| 13 | Configurable Slots (CRUD) | SLOT-01..04 | 12 |
| 14 | Time-of-day Coherence | TIME-01..03 | 13 |
| 15 | Catalog Expansion | CAT-01..05 | — (data investment) |
| 16 | Deep Coherence (outfit + emotion) | COH-01..05 | 13 + 15 |

## Performance Metrics

- Phases completed (v1): 10/10
- Requirements implemented (v1): 55/55
- Pre-launch gates passed (v1): 3/3 (Deploy gate, Roles gate, Restore drill)
- Phases (v2): 0/6 complete
- Requirements (v2): 0/25 (FLOW-01..04 code-done, deploy pending)

## Accumulated Context

### Roadmap Evolution

- Milestone v2 added 2026-06-03: 6 phases (11–16), pre-decomposed by Alex; numbering continues from v1. Phase 11 is mostly-complete-pending-deploy (FLOW-01..04 coded undeployed).
- Phase 9 added: Motor de geração ancorada em concorrente + variedade de personas (escopo novo, pós-migração).

### Decisions Made

| Decision | Rationale | Phase |
|----------|-----------|-------|
| v2 numbering continues at 11 (não reseta) | Subsequent milestone; preserva continuidade do histórico | v2 Roadmap |
| Deploy FLOW (FLOW-05) no início da primeira fase de execução | Código pronto e validado empiricamente no Flow; deploy é a única pendência da Phase 11 | v2 Roadmap |
| 6 fases pré-decompostas pelo Alex (coarse) | Escopo já mapeado da auditoria; não re-split/merge | v2 Roadmap |
| Catálogo Weuker só inspiração (sem importar dados) | Operação isolada; sourcing precisa de aprovação do Alex | Phase 15 |
| Granularity = coarse, 8 phases (v1) | Hard sequential chain — vertical MVP slicing não cabe | v1 Roadmap |
| Phase 03 P01 | 4min | 3 tasks | 7 files |

- [Phase 3]: useCollection uses unique requestKey + cancelled flag, NOT AbortController — SDK overwrites user-supplied abort signal whenever auto-cancel is on (Pitfall 1)
- [Phase 3]: ErrorBoundary inside Layout wrapping Outlet (not at App root) so sidebar persists on render throw and RequireAuth stays outside the boundary
- [Phase 3]: Single seam mapPbError(err) owns the six locked Portuguese error strings; pages MUST NOT compose error copy
- [Phase 4]: D-09 complete: generateId/isSeeded/markSeeded removed from storage.js after grep-confirmed zero callers
- [Phase 5]: API rule @request.auth.role (not .record.role) for PB 0.38.x non-superuser auth context

| Phase 12-engine-cleanup P2 | 15 | 3 tasks | 2 files |
| Phase 13-configurable-slots-crud P02 | 8min | 1 tasks | 1 files |
| Phase 14-time-of-day-coherence-scene-slot P01 | 15min | 2 tasks | 1 files |

- [Phase 14]: deriveSlotBucket: trim+lowercase override validation + HH-range derivation (5-11=manhã, 12-15=tarde, 16-18=fim-de-tarde, else=noite); empty string/unmapped returns null (D-14-04)
- [Phase 14]: generateSlotPrompt extended non-breaking (slotBucket=null disables sub-filter; null-bucket scenes survive in layer 3)
- [Phase 14-02]: slotBucket derivado no .map() (Option B) antes do sufixo #N — evita Pitfall 1 (horario stripped no loop) e Pitfall 6 (label com #N suffix corrompe derivação)
- [Phase 14-02]: SLOT_DEFAULTS fallback intacto: slot.slotBucket undefined → generateSlotPrompt recebe null → degrade gracioso sem filtro de bucket

- [Phase 16-01]: D-16-02 aplicado em prod — MAPPING 15 chaves; 'pergunta direta' canônico não entra no MAPPING (seria no-op pela guarda !==)
- [Phase 16-01]: D-16-03 confirmado em prod — idempotência por guarda !== antes do set/save; re-run pós-normalização = 0 alterações
- [Phase 16-01]: backup pb_backup_acme_20260605132959.zip (3,26 MB) = ponto de restauração para reverter a migração de dados
- [Phase 16-02]: D-16-05: json_schema strict:true + CANONICAL_EMOTIONS enum = constrained decoding; root object { speeches: [...] } exigido pelo strict; refusal/finish_reason!=stop lança Error para re-tentativa; normalizeEmotion NFD cobre drift de acento residual
- [Phase 16-03]: D-16-06: emotionCategories=[] degrada para ladder de intensidade pura original — backward compat total; ladder emoção relaxa intensidade antes de emoção
- [Phase 16-03]: D-16-07/08: formality falsy pula bloco de formalidade; hasAnyDressCode guard = sem restrição quando catálogo sem dress_code (Phase 15 não executada = graceful degrade)
- [Phase 16-03]: D-16-09/10/11: OUTFIT_DAILY_CAP=2 const módulo; par consecutivo (dress_code,bucket) auto-desativável; toda camada de outfit tem guarda if.length>0
- [Phase ?]: JSVM new Record(col)+app.save() confirmado em prod (coollabsio/pocketbase:0.38.2); apply via docker cp sem push ao origin
- [Phase 13]: Estratégia A para consumidores de posting_slots: useCollection inline em vez de getSlotConfig nas páginas (consistente com as 6 outras collections)
- [Phase 13]: Soft-delete via updateItem({status:'inactive'}) para catálogos admin-only — padrão para posting_slots e candidato para catálogos futuros

| Phase 13 P03 | 45min | 3 tasks | 6 files |
| Phase 14-time-of-day-coherence-scene-slot P02 | 25 | 2 tasks | 1 files |

### Engine Audit Findings (carry into v2 — source: AUDIT-GERACAO.md 2026-06-03)

- Pool ativo por archetype: 10 cenários · 5 roupas · 25 falas (alvo v2: ~30 cenas / ~15 roupas).
- Falas: 723 ativas; intensidade 1→229, 2→364, 3→130, **4→0** (por isso slot 20:00 `[3,4]` cai no fallback → ENG-01).
- `emotion_category` tem **22 variantes** (alvo: 7 → COH-01).
- `scenario_match` é campo morto (nem existe no schema) → ENG-02.
- Roupa validada empiricamente no Flow: **não trava** — o Veo segue a roupa do prompt (5 looks, mesmo rosto). Topologia Flow escolhida: 1 projeto único com N Characters.
- Character deve ser criado só com descrição da PESSOA (fundo neutro) — colar prompt inteiro contamina a imagem de referência.

### Todos

- [ ] `/gsd:plan-phase 11` — começa pela Phase 11 (deploy FLOW-05 + verificação em prod dos 4 commits)
- [ ] Phase 11: push `origin/main` no repo irmão `prompt-factory` → Coolify deploy (app uuid nlcuerhphhsx5colix4qteam) → hard-refresh + verificar comportamentos FLOW-01..04 em prod
- [ ] Phase 15: obter aprovação do Alex no fluxo de sourcing do catálogo antes de usar inspiração do Weuker

### Blockers

None.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260529-jiv | Fix "Salvar Todos" only saving ~3 of N records (PB SDK auto-cancellation) | 2026-05-29 | a178219 | [260529-jiv-fix-saveall-autocancel](./quick/260529-jiv-fix-saveall-autocancel/) |
| 260530-0u0 | Export dia da Production Queue formatado para o agente Veo3 — repo prompt-factory | 2026-05-30 | 0c52cf3 | [20260530-export-dia-veo3](./quick/20260530-export-dia-veo3/) |
| 260530-mic | Modal "Importar Concorrente" na tela Speeches — repo prompt-factory | 2026-05-30 | 351334b | [20260530-modal-importar-concorrente](./quick/20260530-modal-importar-concorrente/) |
| 260530-b01 | B-01 Personas próprias: 11 personas originais — prod PB via seed idempotente | 2026-05-30 | (este commit) | [20260530-personas-proprias-b01](./quick/20260530-personas-proprias-b01/) |
| 260530-b02 | B-02 Scenarios com IA por arquétipo — repo prompt-factory | 2026-05-30 | 219757c | [20260530-scenarios-ia-b02](./quick/20260530-scenarios-ia-b02/) |
| 260530-fcp | Fluxo de geração usa cenários da própria persona — repo prompt-factory | 2026-05-30 | 924d007 | [20260530-fluxo-cenarios-por-persona](./quick/20260530-fluxo-cenarios-por-persona/) |
| 260601-wrl | Fix caption regression: restaura generateCaption + IA default-on — repo prompt-factory | 2026-06-02 | eb3387d | [260601-wrl-fix-caption-regression-restaurar-generat](./quick/260601-wrl-fix-caption-regression-restaurar-generat/) |
| 260605-iuu | Close v2.0 audit gap COH-04 — slot formality field + UI + activation (migration 1700000010 backfill + Slots.jsx select + BulkGenerator coerce; prod-verified) | 2026-06-05 | 60ae79d | [260605-iuu-close-v2-0-audit-gap-coh-04-slot-formali](./quick/260605-iuu-close-v2-0-audit-gap-coh-04-slot-formali/) |
| 260608-jdw | Phase 16 tech debt WR-01..04 — clamp intensities, \p{Diacritic} strip, collision-proof speech_code, COH-05 cross-session outfit cap — repo prompt-factory (pushed → Coolify deploy) | 2026-06-08 | ec91bc4, b8b3a40, 373c032, 156adde | [260608-jdw-phase16-tech-debt](./quick/260608-jdw-phase16-tech-debt/) |
| 260609-nsq | Export MD: ordem cronológica + slot no header (# 08:00 - Prompt N) + instrução agente a cada 5 prompts + sort de slots na geração — repo prompt-factory (pushed → Coolify deploy) | 2026-06-09 | f6386cd, c58e1b7 | [260609-nsq-export-md-ordem-slot-instrucao](./quick/260609-nsq-export-md-ordem-slot-instrucao/) |
| 260610-jg5 | Import melhorias Weuker: tipo/narrador por spec name + pickDefaultTechSpec (bulk determinístico) + pegaMode (API+UI) — repo prompt-factory (deploy verificado); dados PB: 3 specs novas + 913 speeches + 121 scenarios + 20 outfits únicos importados (CONTENT-DIFF.md) | 2026-06-10 | ba9c279, dadce74, ae31f59 | [260610-jg5-importar-melhorias-do-weuker-4-technical](./quick/260610-jg5-importar-melhorias-do-weuker-4-technical/) |

## Session Continuity

**Next action (2026-06-05):** Phase 14 concluída e deployada (motor de coerência time-of-day em prod). Avançar para **Phase 15 — Catalog Expansion** (CAT-01..05): `/gsd:discuss-phase 15` (recomendado — há um gate de aprovação no fluxo de sourcing do catálogo antes de usar inspiração do Weuker) ou `/gsd:plan-phase 15`. Phase 11 (deploy FLOW-05) e Phase 16 (Deep Coherence) seguem pendentes.

**Prev action (2026-06-03):** Milestone v2 roadmap criado (Phases 11–16). Phase 11 — Flow Characters: código FLOW-01..04 já existe (4 commits no repo irmão `prompt-factory`, não deployados); a Phase 11 é o deploy (FLOW-05) + verificação. Deploy via push `origin/main` → Coolify; hard-refresh (Ctrl+Shift+R) após deploy.

**Resume context (v1 closeout):** Todas as 10 fases v1 concluídas (migração PB completa). Engine competitor-informed em prod (Phase 10). 11 personas próprias (P01–P11), pool por arquétipo no piso D-09, legado Weuker inativado. App em `prompt-factory.institutosintonia.com.br`; PB em `pb.institutosintonia.com.br`. **prompt-factory-db tem git remote (alexandrelenin) — nunca push p/ weuker.** Repo irmão do app: `/home/alex/projects/prompt-factory/`.

---
*State initialized: 2026-05-24 — last updated 2026-06-03 (Milestone v2 roadmap created, Phases 11–16)*
