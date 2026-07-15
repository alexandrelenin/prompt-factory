# Roadmap: prompt-factory-db

**Defined:** 2026-05-24
**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Milestones

- ✅ **v1.0 — Migração para banco real** — Phases 1–10 (shipped 2026-06-03)
- ✅ **v2.0 — Motor de coerência + catálogo** — Phases 11–16 (shipped 2026-06-05)
- ✅ **v3.0 — Fluxo de produção solo + variação de geração** — Phases 17–25 (shipped 2026-06-13)
- 🚧 **v4.0 — Gestão de Inteligência Artificial** — Phases 26–30 (in progress)

Full details for v1/v2/v3 archived in `.planning/milestones/`.

## Phases

### 🚧 v4.0 — Gestão de Inteligência Artificial (In Progress)

**Milestone Goal:** Dar ao Alex controle sobre a camada de IA do app — editar prompts internos, trocar de modelo/provedor, revisar automaticamente itens gerados, e configurar templates de exportação.

- [x] **Phase 26: Schema Foundation** — 4 novas collections PB + campos opcionais em `generated_prompts`; gating de toda a milestone
- [ ] **Phase 27: Gestão de Prompts** — 5 prompts editáveis via UI, cache TTL no Express, restore-default, fallback seguro
- [ ] **Phase 28: Gestão de Modelos** — multi-provider OpenAI-compat, roteamento por tipo de geração, degradação de schema, spike CLI OAuth
- [ ] **Phase 29: Templates de Exportação** — CRUD de templates configuráveis, renderTemplate(), dropdown no export
- [ ] **Phase 30: IA Revisora** — revisor assíncrono (palavras proibidas + coerência semântica), toggle global, modelo dedicado

## Phase Details

### Phase 26: Schema Foundation

**Goal**: As 4 novas collections PocketBase existem em produção com seus valores padrão semeados, e `generated_prompts` tem os 3 campos opcionais do revisor — desbloqueando todas as fases de feature que seguem
**Depends on**: Nothing (enabler da milestone v4.0)
**Requirements**: (enabler transversal — todos os 24 requisitos dependem deste schema; os requisitos são mapeados individualmente às fases de feature)
**Success Criteria** (what must be TRUE):

  1. Collections `ai_prompts`, `ai_providers`, `ai_reviewer_config`, `export_templates` existem no PocketBase admin UI com os campos corretos e API rules admin-write / public-read
  2. `ai_prompts` tem 5 registros semeados (speeches, captions, scenarios, outfits, veo3_template) com o texto padrão de fábrica preenchido
  3. `generated_prompts` tem 3 novos campos opcionais (`reviewer_pass`, `reviewer_score`, `reviewer_reason`) — registros existentes não afetados (null por padrão)
  4. Migrations são idempotentes: rodar duas vezes não gera erro nem duplicação
  5. Geração existente continua funcionando em produção (zero regressão — schema é aditivo)

**Plans**: 2 plans
Plans:

- [x] 26-01-PLAN.md — Author migration file 1700000015_v4_schema_foundation.js (local, autonomous)
- [x] 26-02-PLAN.md — Deploy to prod PB via docker cp + verify schema + seed + zero regression [Alex approval gate]

**UI hint**: no

### Phase 27: Gestão de Prompts

**Goal**: Alex pode ver e editar como texto livre os 5 prompts de IA diretamente no app, e a geração usa o texto salvo em até 60s — sem restart de container e com fallback garantido se o prompt estiver vazio
**Depends on**: Phase 26
**Requirements**: PROMPT-01, PROMPT-02, PROMPT-03, PROMPT-04, PROMPT-05
**Success Criteria** (what must be TRUE):

  1. Alex acessa a página "Prompts IA" no app, vê os 5 prompts listados com seu texto atual num textarea editável, e consegue salvar um novo texto
  2. Alex clica "Restaurar Padrão" em qualquer prompt e o campo volta ao texto original de fábrica (hardcoded no código, não o "último salvo antes")
  3. Após editar e salvar um prompt, a próxima geração (speeches ou captions) usa o texto novo — sem restart do Express — em até 60s
  4. O campo VEO3 editável contém o bloco de instruções estáticas (estilo, regras negativas, labels); a estrutura de montagem do `buildPrompt` permanece no código
  5. Se Alex salvar um prompt vazio ou deletar o conteúdo, a geração cai automaticamente no texto de fábrica hardcoded e não retorna erro nem dado corrompido

**Plans**: 2 plans
Plans:

- [x] 27-01-PLAN.md — Cache TTL + getSystemPrompt() no server.js (back-end, autonomous)
- [x] 27-02-PLAN.md — AIPrompts.jsx + rota /ai-prompts + nav (front-end + checkpoint visual)

**UI hint**: yes

### Phase 28: Gestão de Modelos

**Goal**: Alex pode cadastrar provedores OpenAI-compatíveis e escolher qual modelo roda cada tipo de geração — com API keys nunca expostas ao browser, degradação segura de Structured Outputs para providers não-OpenAI, e um relatório GO/NO-GO sobre CLI via OAuth
**Depends on**: Phase 26
**Requirements**: MODEL-01, MODEL-02, MODEL-03, MODEL-04, MODEL-05
**Success Criteria** (what must be TRUE):

  1. Alex acessa a página "Modelos" no app, cria um provedor preenchendo nome, base_url, model e o nome da variável de ambiente da key (ex: `OPENROUTER_API_KEY`), e o registro aparece na lista
  2. Alex escolhe qual provedor ativo roda cada tipo de geração (speeches / captions / scenarios / outfits) e a geração passa a usar esse provider sem restart do Express
  3. Inspecionar o Network tab do browser na página de listagem de provedores não revela nenhum campo de chave de API — apenas nome, base_url, model e status
  4. Ao usar um provider que não suporta `json_schema` strict, a geração degrada para `json_object` + validação pós-parse no Express: nenhum dado inválido é gravado no PocketBase
  5. Existe um documento `MODEL-05-CLI-OAUTH.md` em `.planning/` com análise de viabilidade (fatos técnicos, riscos ToS/token, recomendação GO ou NO-GO)

**Plans**: 3 plans
Plans:

- [x] 28-01-PLAN.md — AIProviders.jsx: CRUD de providers sem campo de key + rota /ai-providers + nav (MODEL-01, MODEL-03)
- [x] 28-02-PLAN.md — getActiveProvider() + roteamento dinâmico por tipo + degradação json_object + validação pós-parse (MODEL-02, MODEL-04)
- [x] 28-03-PLAN.md — Spike MODEL-05: documento GO/NO-GO para CLI via OAuth (MODEL-05)

**UI hint**: yes

### Phase 29: Templates de Exportação

**Goal**: Alex pode criar templates de exportação nomeados que definem quais partes incluir e em que ordem, marcar um como padrão, e trocar de template no momento do export — sem quebrar o formato Flow agent atual
**Depends on**: Phase 26
**Requirements**: EXPORT-01, EXPORT-02, EXPORT-03, EXPORT-04, EXPORT-05, EXPORT-06, EXPORT-07
**Success Criteria** (what must be TRUE):

  1. Alex acessa a página "Templates de Exportação", cria um template com nome e escolhe quais partes incluir (página, slot, cena, fala, legenda, roupa, spec) numa lista reordenável
  2. Alex marca um template como padrão e esse passa a ser o selecionado automaticamente nas ações de export (Copiar 5, Exportar MD) sem precisar ir à página de config
  3. Alex escolhe um template diferente no dropdown de export na ProductionQueue e o output muda conforme as partes configuradas — tanto para clipboard quanto para Markdown
  4. O template padrão de fábrica (semeado na Phase 26) gera output idêntico ao `buildPrompt()` atual com os mesmos inputs — verificado lado-a-lado antes do go-live
  5. Ao usar o template padrão de fábrica, o fluxo de "Copiar 5 prompts" para o Google Flow agent continua funcionando exatamente como na v3

**Plans**: 3 plans
Plans:

- [x] 29-01-PLAN.md — renderTemplate() + useExportTemplates hook + paridade EXPORT-07
- [x] 29-02-PLAN.md — ExportTemplates.jsx CRUD + rota/nav
- [x] 29-03-PLAN.md — Dropdown de template em ProductionQueue e GeneratedPrompts

**UI hint**: yes

### Phase 30: IA Revisora

**Goal**: Um segundo agente LLM revisa falas e captions geradas de forma assíncrona — sem bloquear o salvamento — produzindo nota, flag e justificativa; palavras proibidas são detectadas deterministicamente; o revisor tem toggle global e usa um modelo dedicado configurável
**Depends on**: Phase 28 (provider configurável para o revisor)
**Requirements**: REVIEW-01, REVIEW-02, REVIEW-03, REVIEW-04, REVIEW-05, REVIEW-06, REVIEW-07
**Success Criteria** (what must be TRUE):

  1. Alex acessa a página "Revisor IA", liga o toggle, e as gerações seguintes de speeches/captions incluem campos `reviewer_pass`, `reviewer_score` e `reviewer_reason` nos itens salvos no PocketBase
  2. Itens com `reviewer_pass=false` exibem um badge de rejeição (com justificativa) na ProductionQueue e em GeneratedPrompts — Alex pode ver o motivo e decidir manualmente
  3. Uma palavra da lista de proibidas configurada pelo Alex aparece numa fala gerada → `reviewer_pass=false` com justificativa clara; o match é determinístico (string/regex, sem LLM) — não falha por não-determinismo
  4. Após salvar um prompt, o revisor LLM avalia em background: o item aparece salvo imediatamente na UI e o badge de revisão aparece depois, sem atrasar o loop de produção (D-01/D-02: disparo manual via botão "Revisar pendentes")
  5. Alex pode selecionar um provedor dedicado para a revisão (diferente do provedor de geração) na página do Revisor, e o revisor usa `temperature: 0` por padrão

**Plans**: 5 plans
Plans:
**Wave 1**

- [x] 30-01-PLAN.md — Migration 1700000016: score_threshold field + ai_reviewer_config seed (wave 1, autonomous)
- [x] 30-02-PLAN.md — AIReviewer.jsx + rota /ai-reviewer + nav (wave 1, autonomous)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 30-03-PLAN.md — POST /api/review-pending: getReviewerConfig + getPbAdminToken + reviewItem no server.js (wave 2, autonomous)
- [x] 30-04-PLAN.md — reviewerUtils.js + checkForbiddenWords no save + badges GeneratedPrompts/ProductionQueue (wave 2, autonomous)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 30-05-PLAN.md — Deploy migration PB + env vars Coolify + deploy app + smoke tests E2E (wave 3, checkpoint)

**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 26. Schema Foundation | v4.0 | 2/2 | Complete   | 2026-06-13 |
| 27. Gestão de Prompts | v4.0 | 2/2 | Complete    | 2026-06-13 |
| 28. Gestão de Modelos | v4.0 | 3/3 | Complete    | 2026-06-13 |
| 29. Templates de Exportação | v4.0 | 3/3 | Complete    | 2026-06-13 |
| 30. IA Revisora | v4.0 | 5/5 | Complete    | 2026-06-13 |

## Historical Phases

<details>
<summary>✅ v1.0 — Migração para banco real (Phases 1–10) — SHIPPED 2026-06-03</summary>

- [x] Phase 1: PocketBase Deploy + Schema + First Superuser (4/4 plans) — 2026-05-26
- [x] Phase 2: Frontend Auth (3/3 plans) — 2026-05-26
- [x] Phase 3: Data Layer Refactor (7/7 plans) — 2026-05-28
- [x] Phase 4: One-Shot Migration (4/4 plans) — 2026-05-29
- [x] Phase 5: Roles + API Rule Hardening (3/3 plans) — 2026-06-02
- [x] Phase 6: Realtime on ProductionQueue (2/3 plans; RT-02 prod-sync → B-05) — 2026-06-03
- [x] Phase 7: Backup Automation + Restore Drill (3/3 plans) — 2026-05-30
- [x] Phase 8: Cloudflare Access Cleanup (4/4 plans) — 2026-06-03
- [x] Phase 9: Motor de geração ancorada em concorrente (3/3 plans) — 2026-05-29
- [x] Phase 10: Des-Weukerização + Engine Competitor-Informed (6/6 plans) — 2026-05-31

Archive: [v1.0-ROADMAP.md](./milestones/v1.0-ROADMAP.md) · [v1.0-REQUIREMENTS.md](./milestones/v1.0-REQUIREMENTS.md)

</details>

<details>
<summary>✅ v2.0 — Motor de coerência + catálogo (Phases 11–16) — SHIPPED 2026-06-05</summary>

- [x] Phase 11: Flow Characters (A–D) (deploy-only) — 2026-06-05
- [x] Phase 12: Engine Cleanup (3/3 plans) — 2026-06-04
- [x] Phase 13: Configurable Slots (CRUD) (3/3 plans) — 2026-06-04
- [x] Phase 14: Time-of-day Coherence (scene ↔ slot) (2/2 plans) — 2026-06-05
- [x] Phase 15: Catalog Expansion (5/5 plans) — 2026-06-05
- [x] Phase 16: Deep Coherence (outfit + emotion) (4/4 plans) — 2026-06-05

Archive: [v2.0-ROADMAP.md](./milestones/v2.0-ROADMAP.md) · [v2.0-REQUIREMENTS.md](./milestones/v2.0-REQUIREMENTS.md) · [v2.0-MILESTONE-AUDIT.md](./milestones/v2.0-MILESTONE-AUDIT.md)

</details>

<details>
<summary>✅ v3.0 — Fluxo de produção solo + variação de geração (Phases 17–25) — SHIPPED 2026-06-13</summary>

- [x] Phase 17: Schema v3 + Status Canônico (3/3 plans) — 2026-06-11
- [x] Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) (4/4 plans) — 2026-06-12
- [x] Phase 19: Falas: Tracking de Uso + CTA (5/5 plans) — 2026-06-12
- [x] Phase 20: Variação de Geração (scenario_type / camera_type / quota) (5/5 plans) — 2026-06-12
- [x] Phase 21: Motor Unificado (ENG-04..06 + legenda separada) (2/2 plans) — 2026-06-12
- [x] Phase 22: Infra + API Hardening (OPS-03/05, RT-02, REF-01; OPS-06→v4) (5/5 plans) — 2026-06-12
- [x] Phase 23: Import Weuker (REF-02 — nada importado) (2/2 plans) — 2026-06-12
- [x] Phase 24: Hardening Restante (FIX cross-tela) (4/4 plans) — 2026-06-12
- [x] Phase 25: Fechar gaps auditoria v3.0 (F1–F4) (3/3 plans) — 2026-06-12

**Coverage:** 35/35 v3 requirements satisfeitos (OPS-06 deferido v4 por D-13). Audit `gaps_found` (F1–F4) point-in-time, resolvido pela Phase 25 e verificado em prod.

Archive: [v3.0-ROADMAP.md](./milestones/v3.0-ROADMAP.md) · [v3.0-REQUIREMENTS.md](./milestones/v3.0-REQUIREMENTS.md) · [v3.0-MILESTONE-AUDIT.md](./milestones/v3.0-MILESTONE-AUDIT.md)

</details>

---
*Roadmap defined: 2026-05-24*
*Last updated: 2026-06-13 — Phase 30 planned (5 plans: wave 1 ×2, wave 2 ×2, wave 3 ×1 checkpoint)*
