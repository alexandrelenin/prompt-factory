# Roadmap: prompt-factory-db

**Defined:** 2026-05-24
**Core value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Milestones

- ✅ **v1.0 — Migração para banco real** — Phases 1–10 (shipped 2026-06-03)
- ✅ **v2.0 — Motor de coerência + catálogo** — Phases 11–16 (shipped 2026-06-05)
- 🔄 **v3.0 — Fluxo de produção solo + variação de geração** — Phases 17–24 (em andamento)

Full details for v1/v2 archived in `.planning/milestones/`.

## Phases — v3.0

- [x] **Phase 17: Schema v3 + Status Canônico** — migrations PocketBase + backfills que desbloqueiam todas as outras fases
- [x] **Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard)** — copiar-5, status canônico nas 3 telas, realtime indicator, paginação, fixes da Queue/Calendar/Dashboard
- [x] **Phase 19: Falas: Tracking de Uso + CTA** — dedup global, prioridade IA, pool check, cta_type, banner, auditoria, fixes do Bulk/Speeches
- [x] **Phase 20: Variação de Geração (scenario_type / camera_type / quota)** — re-tag catálogo, cenas novas, companion speaker, spec compatível, quota no engine, fixes de Scenarios/TechSpecs
- [x] **Phase 21: Motor Unificado (ENG-04..06 + legenda)** — random→slot delegation, posting_slots no random, legenda separada, fixes do PromptGenerator
- [x] **Phase 22: Infra + API Hardening (OPS-03/05/06, RT-02, REF-01)** — backup off-host, realtime CF fix, Bearer token, Structured Outputs, .planning move (OPS-06 deferido v4)
- [x] **Phase 23: Import Weuker (REF-02)** — diff repo Weuker, análise, import seletivo (gate: nada importado)
- [x] **Phase 24: Hardening Restante (FIX não absorvidos)** — fixes cross-tela: Outfits, Pages, Personas, Slots, Auth
- [x] **Phase 25: Fechar gaps auditoria v3.0 (F1–F4)** — caption display (VAR-06), scenarios.speaker writer (VAR-04), status canônico restante (PROD-04), ConfirmModal no GeneratedPrompts (FIX-04) — verificado em prod 2026-06-12

## Progress — v3.0

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 17. Schema v3 + Status Canônico | 3/3 | Complete    | 2026-06-11 |
| 18. Fluxo de Produção | 4/4 | Complete    | 2026-06-12 |
| 19. Falas: Tracking de Uso + CTA | 5/5 | Complete    | 2026-06-12 |
| 20. Variação de Geração | 5/5 | Complete    | 2026-06-12 |
| 21. Motor Unificado | 2/2 | Complete   | 2026-06-12 |
| 22. Infra + API Hardening | 5/5 | Complete (OPS-06→v4) | 2026-06-12 |
| 23. Import Weuker | 2/2 | Complete (nada importado) | 2026-06-12 |
| 24. Hardening Restante | 4/4 | Complete   | 2026-06-12 |
| 25. Fechar gaps auditoria v3.0 | 3/3 | Complete   | 2026-06-12 |

## Phase Details

### Phase 17: Schema v3 + Status Canônico

**Goal**: PocketBase tem as novas colunas e o enum de status canônico migrados — toda fase subsequente pode ler/gravar sem surpresa de schema
**Depends on**: Phases 1–16 (PB já em prod)
**Requirements**: PROD-04, SPK-01 (campos), SPK-02 (backfill), SPK-05 (cta_type), VAR-01 (scenario_type), VAR-05 (camera_type), VAR-06 (campo caption), PROD-02 (copied_for_flow_at)
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Admin UI do PB mostra: `speeches.last_used_at`, `speeches.use_count`, `speeches.cta_type`; `scenarios.scenario_type`; `technical_specs.camera_type`; `generated_prompts.copied_for_flow_at` e `generated_prompts.caption`
  2. `generated_prompts.status` só contém valores do enum canônico (generated / video_ready / posted / rejected) — valores legados (draft/approved/used) foram migrados
  3. `speeches.use_count` e `speeches.last_used_at` refletem o histórico real extraído de `generated_prompts.speech_id`
  4. Migrations são idempotentes e o app em prod não quebra ao ser deployado com o schema novo

**Parallel-safe with**: Phase 22 (infra/server.js sem overlap), Phase 23 (repo diferente), Phase 24 (apenas lê schema existente)
**Conflicts with**: Phase 18 (lê campos novos), Phase 19 (lê campos novos), Phase 20 (lê scenario_type/camera_type), Phase 21 (lê caption) — todas dependem da Phase 17 estar concluída
**Plans**: 3 plans
Plans:

- [x] 17-01-PLAN.md — Schema v3: 7 campos aditivos em 4 collections
- [x] 17-02-PLAN.md — Backfill use_count + last_used_at em speeches
- [x] 17-03-PLAN.md — Deploy + verificação live da API prod

**UI hint**: no

---

### Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard)

**Goal**: Alex consegue copiar os próximos 5 prompts com um clique, navegar o calendário por data, e ler o Dashboard com dados corretos — tudo em tempo real
**Depends on**: Phase 17 (copied_for_flow_at + status canônico)
**Requirements**: PROD-01, PROD-02, PROD-03, PROD-05, PROD-06, PROD-07, PROD-08, PROD-09
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Botão "Copiar próximos 5" na Production Queue copia o texto no formato Flow agent, exibe toast de sucesso e os 5 prompts recebem badge "Copiado" em todos os devices simultaneamente
  2. Se a cópia falhar (Safari/permissão), o status dos prompts NÃO avança e o toast exibe o erro
  3. Clicar num dia no ProductionCalendar abre a Queue filtrada naquele dia; meta do dia usa apenas páginas ativas e status canônico
  4. Dashboard mostra o bloco "próximos 5 a copiar", o badge do pool de falas, o bloco competitor_refs, e o indicador de slot usa posting_slots (não hora do relógio) — "hoje" calculado em fuso local
  5. Production Queue exibe ⚡ ao vivo quando WebSocket ativo e 🔴 offline com polling de fallback quando cai; lista usa paginação server-side com mutações otimistas

**Parallel-safe with**: Phase 19 (arquivos disjuntos: Queue/Calendar/Dashboard vs Bulk/Speeches), Phase 20 (disjunto), Phase 21 (disjunto), Phase 22 (disjunto), Phase 23 (outro repo)
**Conflicts with**: Phase 17 deve estar completa antes; FIX-10 (modal/preview da Queue) está absorvido nesta fase
**Files principais**: ProductionQueue.jsx, ProductionCalendar.jsx, Dashboard.jsx, exportUtils.js
**Plans**: 4 plans
Plans:
**Wave 1**

- [x] 18-01-PLAN.md — exportUtils async + usePaginatedCollection hook

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 18-02-PLAN.md — ProductionQueue: paginação, copiar-N, modal, realtime
- [x] 18-03-PLAN.md — ProductionCalendar: clique, realtime, fuso, páginas ativas
- [x] 18-04-PLAN.md — Dashboard: UTC fix, slots dinâmicos, 3 novos blocos

**UI hint**: yes

---

### Phase 19: Falas: Tracking de Uso + CTA

**Goal**: Falas nunca se repetem entre gerações; o pool de falas disponíveis é visível e verificável; CTAs são variados e sem o vício "te atreves"
**Depends on**: Phase 17 (last_used_at, use_count, cta_type campos existem)
**Requirements**: SPK-01, SPK-03, SPK-04, SPK-05, SPK-06, SPK-07, FIX-05 (batch speeches/bulk)
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Após gerar um lote de 5 prompts no BulkGenerator, nenhuma fala sorteada repete em qualquer geração futura — o dedup é global (qualquer página/persona) e persiste entre sessions
  2. Se o pool disponível for insuficiente para o lote solicitado, o BulkGenerator exibe um aviso bloqueante com contagem ("X falas únicas para Y prompts") antes de gerar; o usuário pode confirmar para permitir repetição
  3. Falas geradas por IA na rodada atual aparecem primeiro; as restantes são ordenadas por "nunca usada primeiro, mais antiga usada primeiro"
  4. Tela Speeches exibe banner com total de falas disponíveis, atalho "Gerar mais com IA", e a categoria "pega" aparece nos filtros
  5. Tela GeneratedPrompts exibe e filtra a fala usada (speech_id) de cada prompt para auditoria

**Parallel-safe with**: Phase 18 (arquivos disjuntos), Phase 20 (ATENÇÃO — ambas tocam promptEngine.js e BulkGenerator.jsx — ver Conflicts), Phase 22 (disjunto), Phase 23 (outro repo)
**Conflicts with**: Phase 20 (promptEngine.js + BulkGenerator.jsx em overlap — sequenciar 19 → 20); Phase 21 (promptEngine.js — sequenciar 19 → 20 → 21)
**Files principais**: promptEngine.js, BulkGenerator.jsx, Speeches.jsx, GeneratedPrompts.jsx
**Plans**: 5 plans
Plans:
**Wave 1** *(paralelo — sem dependências entre si)*

- [x] 19-01-PLAN.md — Engine: dedup global + camada IA + allowRepeat em promptEngine.js
- [x] 19-02-PLAN.md — Speeches.jsx: banner pool + filtro pega + chunking IA + cta_type; GeneratedPrompts.jsx: audit speech + filtro
- [x] 19-03-PLAN.md — api/server.js: SYSTEM_PROMPT CTA variado + schema cta_type

**Wave 2** *(blocked on 19-01)*

- [x] 19-04-PLAN.md — BulkGenerator: seed global + pool check + modal bloqueante + aiSessionSpeechIds

**Wave 3** *(blocked on 19-04)*

- [x] 19-05-PLAN.md — BulkGenerator: saveAll chunking + tracking de uso speeches + cta_type + badge IA

**UI hint**: yes

---

### Phase 20: Variação de Geração (scenario_type / camera_type / quota / catálogo)

**Goal**: 1–2 dos 5 prompts diários têm cena não-solo (movimento, situacional, veículo), com camera spec compatível e atribuição correta de fala ao personagem secundário
**Depends on**: Phase 17 (scenario_type e camera_type existem no schema), Phase 19 (promptEngine.js estável — sem conflito de merge)
**Requirements**: VAR-01, VAR-02, VAR-03, VAR-04, VAR-05, FIX-05 (batch scenarios), FIX-02 (archetype no modal Scenarios)
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Tela Scenarios exibe e filtra por `scenario_type`; modal de criação/edição inclui o campo; os ~330 cenários existentes têm scenario_type preenchido (re-tag via IA)
  2. Tela TechnicalSpecs exibe e filtra por `camera_type`; modal inclui o campo; specs existentes têm camera_type preenchido
  3. BulkGenerator garante que ao menos 1 dos 5 prompts use cena não-solo (se o catálogo do arquétipo tiver); se não houver, degrada graciosamente sem erro
  4. Quando a cena tem `speaker=companion`, o prompt Veo3 gerado atribui a fala ao personagem secundário (ex.: "a filha diz...") com descrição mínima anti identity-drift
  5. A spec de câmera selecionada é compatível com o scenario_type sorteado (ex.: cena vehicle → spec vehicle; standard → standard) — sem acoplamento por substring de nome

**Parallel-safe with**: Phase 18 (arquivos disjuntos), Phase 22 (disjunto), Phase 23 (outro repo), Phase 24 (não toca promptEngine)
**Conflicts with**: Phase 19 (promptEngine.js + BulkGenerator.jsx — sequenciar após 19); Phase 21 (promptEngine.js — sequenciar 20 → 21)
**Files principais**: promptEngine.js, BulkGenerator.jsx, Scenarios.jsx, TechnicalSpecs.jsx, api/server.js, deploy/pocketbase/pb_migrations/
**Plans**: 5 plans
Plans:
**Wave 1** *(paralelo — sem dependências entre si)*

- [x] 20-01-PLAN.md — Migration PB speaker + canonizar camera_type + /api/generate-scenarios com scenario_type
- [x] 20-02-PLAN.md — UI: Scenarios (filtro/modal archetype+scenario_type/allSettled/EmptyState) + TechnicalSpecs (modal camera_type/EmptyState)

**Wave 2** *(blocked on 20-01 e 20-02)*

- [x] 20-03-PLAN.md — Engine: SCENARIO_TYPE_TO_CAMERA_TYPE + pickCompatibleTechSpec + buildPrompt camera_type + companion speaker
- [x] 20-04-PLAN.md — Catálogo: script retag-scenarios.mjs + execução + checkpoint revisão Alex

**Wave 3** *(blocked on 20-03)*

- [x] 20-05-PLAN.md — BulkGenerator: quota logic non-solo (1–2 em 5) + checkpoint end-to-end

**UI hint**: yes

---

### Phase 21: Motor Unificado (ENG-04..06 + legenda separada)

**Goal**: O caminho manual/random do PromptGenerator tem coerência v2 completa; legenda é campo independente; random usa slot real do PB sem fetches redundantes
**Depends on**: Phase 17 (campo caption existe), Phase 20 (promptEngine.js estável após variação — sem conflito de merge)
**Requirements**: ENG-04, ENG-05, ENG-06, VAR-06 (caption field in engine output)
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Clicar "Random Generate" no PromptGenerator usa o slot mais próximo do PB (intensidade/emoção/formalidade) sem disparar fetches extras — resultado é coerente com a hora atual
  2. Quando o usuário escolhe manualmente uma cena/roupa que conflita com o slot ativo, aparece um aviso amarelo (não bloqueia a geração)
  3. O campo legenda (caption) aparece separado do texto do prompt tanto no retorno do engine quanto em `generated_prompts` — os prompts novos têm os dois campos distintos
  4. O toggle "Legenda IA" no PromptGenerator funciona: ativado chama o endpoint de caption; desativado usa o template como fallback; sem toggle o fluxo Bulk não é afetado

**Parallel-safe with**: Phase 18 (arquivos disjuntos), Phase 22 (server.js toca caption endpoint — coordenar, mas não há merge conflict no frontend), Phase 23 (outro repo), Phase 24 (não toca promptEngine)
**Conflicts with**: Phase 19 (promptEngine.js — sequenciar após 19), Phase 20 (promptEngine.js — sequenciar após 20)
**Files principais**: promptEngine.js, PromptGenerator.jsx, api/server.js (caption endpoint)
**Plans**: 2 plans
Plans:
**Wave 1**

- [x] 21-01-PLAN.md — Engine: buildPrompt retorna {prompt,caption} + generateRandomPrompt delega para generateSlotPrompt + checkAlerts warning + BulkGenerator adapta

**Wave 2** *(blocked on Wave 1)*

- [x] 21-02-PLAN.md — PromptGenerator: dois textareas, toggle Legenda IA, handleGenerate/handleRandomGenerate + save com caption

**UI hint**: yes

---

### Phase 22: Infra + API Hardening (OPS-03/05/06, RT-02, REF-01)

**Goal**: Backup roda off-host automaticamente; realtime funciona no browser em prod (CloudFlare fix); API Express tem Bearer token e Structured Outputs; .planning/ opcionalmente movido
**Depends on**: Phase 17 (schema estável para o cron de refs)
**Requirements**: OPS-03, RT-02, OPS-05, REF-01, OPS-06
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Um systemd timer no druska executa rsync do zip de backup para o artur sem senha (SSH key); o log do último run é verificável com `systemctl status`
  2. O indicador de realtime (⚡/🔴) na Production Queue funciona em prod no browser — WebSocket conecta sem buffering CloudFlare; se a solução for grey-cloud ou compression rule, a configuração está documentada
  3. Chamadas a `/api/generate-captions` e outros endpoints sem Bearer token retornam 401; chamadas com token válido passam
  4. O endpoint `/api/generate-captions` usa `json_schema` (Structured Outputs) — resposta é JSON estruturado sem regex parsing
  5. Um script cron no druska atualiza o `competitor-style-guide.json` a partir dos `competitor_refs` do PB pelo menos semanalmente; a data do último refresh é logada

**Parallel-safe with**: Phase 18, Phase 19, Phase 20, Phase 21 (nenhuma delas toca server.js ou infra druska), Phase 23 (outro repo), Phase 24 (não toca server.js)
**Conflicts with**: Phase 21 toca o frontend do caption endpoint mas não o middleware em server.js — sem conflito real de arquivo, mas coordenar o Bearer token antes de Phase 21 ser deployada em prod
**Files principais**: api/server.js, druska systemd units, competitor-style-guide.json, .planning/ (OPS-06)
**Plans**: 5 plans (um por requisito — operações pequenas; todos autonomous: false por blockers de infra/aprovação)
Plans:
**Wave 1** *(todos paralelos — arquivos disjuntos, sem dependências entre si)*

- [x] 22-01-PLAN.md — OPS-03: backup off-host — **COMPLETO 2026-06-12**: offsite-rsync.sh + units no druska (`~/pb-promptfactory/backup/`); pubkey autorizada no artur-1 (alex@100.117.92.47); test rsync PASS (zip 3.79MB → daily/); cron ativo `0 4 * * *` (após o backup 03:30); rotação 7+4
- [x] 22-02-PLAN.md — RT-02: realtime SSE no browser — **RESOLVIDO 2026-06-12 SEM mudança Cloudflare**: indicador "ao vivo" conectado em prod (chrome-devtools), zero erro console, SSE flushea ~140ms no edge (sem gzip/buffering). Defeito B-05 não reproduz mais; D-05 não precisou ser aplicada. SUMMARY + BACKLOG atualizados
- [x] 22-03-PLAN.md — OPS-05: Bearer middleware + Structured Outputs nos 3 endpoints + 5 call-sites frontend — DEPLOYADO + verificado em prod 2026-06-12 (401 sem token, 200 c/ token, structured output OK)
- [x] 22-04-PLAN.md — REF-01: cron semanal refresh do style-guide — mecanismo (b) docker cp+restart; crontab druska dom 05:00 UTC; test run PASS
- [x] 22-05-PLAN.md — OPS-06: spike mover .planning/ — SPIKE DONE (atrito ALTO, 66d3923); **DECISÃO ALEX 2026-06-12: DEFERIDO para v4** (D-13 aplicado; nenhum arquivo movido)

**UI hint**: no

---

### Phase 23: Import Weuker (REF-02)

**Goal**: Novidades do gerador do Weuker relevantes para Alex foram avaliadas e as que fazem sentido foram importadas — incluindo o estudo de concorrentes dele
**Depends on**: Nada (análise independente em repo irmão)
**Requirements**: REF-02
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Um diff documentado entre o repo do Weuker e o do Alex identifica funcionalidades, prompts e dados novos desde o último import (quick 260610-jg5)
  2. Cada item do diff tem uma decisão: importar / adaptar / descartar — com justificativa registrada
  3. Os itens aprovados para importação estão deployados em prod e verificados (personas, scenarios, speeches, outfits, lógica de prompt — conforme aplicável)

**Parallel-safe with**: Todas as fases (opera em repo irmão, sem overlap de arquivo)
**Conflicts with**: Nenhum
**Files principais**: /home/alex/projects/prompt-factory/ (repo irmão, leitura), CONTENT-DIFF.md
**Plans**: 2 plans
Plans:
**Wave 1**

- [x] 23-01-PLAN.md — Reconfirmar artefatos do Weuker + gerar CONTENT-DIFF.md (decisão por item)

**Wave 2** *(blocked on 23-01 + gate de aprovação do Alex)*

- [x] 23-02-PLAN.md — Gate D-05 — **COMPLETO 2026-06-12: NADA APROVADO**. Alex rejeitou todo o conteúdo (scenarios/speeches/outfits/personas) e ambas as lógicas (commentFocus, PATRONES). Zero deploy ao PB/server.js; cta_type intocado; artefatos do Weuker limpos do disco

**UI hint**: no

---

### Phase 24: Hardening Restante (FIX não absorvidos)

**Goal**: As telas de Outfits, Pages, Personas e Slots têm os fixes de UX/robustez que não foram absorvidos nas fases de feature; Auth tem comportamento reativo correto
**Depends on**: Phase 17 (schema estável), Phase 18 em prod (status canônico nas telas de destino)
**Requirements**: FIX-01 (EmptyState Slots, Pages, Personas, TechSpecs — os não cobertos por fases anteriores), FIX-02 (archetype em Personas, Outfits — Scenarios absorvido em Phase 20), FIX-03 (payload limpo + guard duplo-clique cross-tela), FIX-04 (erros inline + modais), FIX-05 (batch Outfits — Bulk/Speeches absorvidos em Phase 19), FIX-06 (delete página com dependências), FIX-07 (Outfits filtro/busca), FIX-08 (Slots melhorias), FIX-09 (Auth reativo), FIX-10 (misc: labels, dead code, Calendar segunda — Queue/Bulk absorvidos em fases anteriores)
**Success Criteria** (o que deve ser VERDADE ao final):

  1. Em nenhuma tela o EmptyState esconde o botão de criação; em nenhum form o campo `archetype` é perdido no save
  2. Salvar/deletar em qualquer tela tem guard de duplo-clique e loading state; erros inline somem após dismiss ou reabrir o modal; nenhuma tela usa `window.confirm` — todos os confirms são modais estilizados
  3. Deletar uma página com prompts vinculados exibe o aviso de dependências ("X prompts, Y na fila") antes de confirmar; a exclusão não faz cascade nos prompts
  4. Tela Outfits tem filtro/busca por arquétipo e badge de arquétipo no card; Tela Slots tem botão reativar, ordenação por horário, validação de intensidade 1–4, e alerta quando emotion_categories está vazio
  5. Auth: expiração do token faz redirect imediato sem hard reload; role aparece reativo na sidebar; 401 navega via React Router (protege bulk em andamento)

**Parallel-safe with**: Phase 22 (server.js sem overlap), Phase 23 (outro repo)
**Conflicts with**: Phase 19 (Bulk/Speeches fixes já absorvidos — não duplicar), Phase 20 (Scenarios fixes já absorvidos — não duplicar); executa DEPOIS de Phase 18 para não colidir nos status canônicos
**Files principais**: Outfits.jsx, Pages.jsx, Personas.jsx, Slots.jsx, pb.js, Layout.jsx — nenhum destes é tocado pelas Phases 19–21
**Plans**: 4 plans (2 waves)
Plans:
**Wave 1** *(paralelo — fundação + auth, arquivos disjuntos)*

- [x] 24-01-PLAN.md — ConfirmModal + useConfirm (fundação D-01; substitui window.confirm)
- [x] 24-02-PLAN.md — Auth reativo: pb.js sem hard reload no 401 + Layout role reativo (FIX-09)

**Wave 2** *(blocked on 24-01)*

- [x] 24-03-PLAN.md — Outfits + Pages: payload limpo, guard/loading, EmptyState, delete-com-deps (FIX-06), filtro/badge arquétipo (FIX-07)
- [x] 24-04-PLAN.md — Personas + Slots: payload limpo, guard/loading, EmptyState, FIX-08 (1–4, reativar, sort, alerta); FIX-02 confirmado não-gap

**UI hint**: yes

---

## Coverage Map (v3.0)

| Requirement | Phase | Cluster |
|-------------|-------|---------|
| PROD-01 | 18 | Queue |
| PROD-02 | 17 | Schema |
| PROD-03 | 18 | Queue |
| PROD-04 | 17 | Schema |
| PROD-05 | 18 | Queue |
| PROD-06 | 18 | Queue |
| PROD-07 | 18 | Queue |
| PROD-08 | 18 | Calendar |
| PROD-09 | 18 | Dashboard |
| SPK-01 | 19 | Engine |
| SPK-02 | 17 | Schema/backfill |
| SPK-03 | 19 | Engine |
| SPK-04 | 19 | Engine |
| SPK-05 | 19 | Engine |
| SPK-06 | 19 | Speeches UI |
| SPK-07 | 19 | GeneratedPrompts |
| VAR-01 | 20 | Scenarios |
| VAR-02 | 20 | Engine |
| VAR-03 | 20 | Catálogo |
| VAR-04 | 20 | Engine |
| VAR-05 | 20 | TechSpecs |
| VAR-06 | 17+21 | Schema(17) + Engine output(21) |
| ENG-04 | 21 | Engine |
| ENG-05 | 21 | Engine |
| ENG-06 | 21 | PromptGenerator |
| REF-01 | 22 | Infra/cron |
| REF-02 | 23 | Weuker diff |
| OPS-03 | 22 | Backup |
| RT-02 | 22 | Realtime CF |
| OPS-05 | 22 | API |
| OPS-06 | 22→v4 | .planning — DEFERIDO v4 (spike atrito ALTO, decisão Alex 2026-06-12) |
| FIX-01 | 18+20+24 | FIX-01 EmptyState distribuído: Queue/Dashboard(18), Scenarios/TechSpecs(20), restantes(24) |
| FIX-02 | 20+24 | Scenarios(20), Personas+Outfits(24) |
| FIX-03 | 24 | Cross-tela |
| FIX-04 | 24 | Cross-tela |
| FIX-05 | 19+20+24 | Bulk/Speeches(19), Scenarios(20), Outfits(24) |
| FIX-06 | 24 | Pages |
| FIX-07 | 24 | Outfits |
| FIX-08 | 24 | Slots |
| FIX-09 | 24 | Auth |
| FIX-10 | 18+19+24 | Queue/export(18), Bulk(19), misc(24) |

**Coverage: 35/35 requirements mapped ✓** (VAR-06 split: schema em 17, engine output em 21; FIX-01/05/10 divididos entre as fases que já tocam aquelas telas)

---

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

### Phase 25: Fechar gaps auditoria v3.0 (F1–F4)

**Goal**: Os 4 achados da `v3.0-MILESTONE-AUDIT.md` estão fechados — a legenda salva é exibível/copiável no fluxo diário, o `speaker=companion` é gravável e portanto a atribuição de fala ao acompanhante funciona de ponta a ponta, e nenhuma tela escreve status legado nem usa `confirm()` nativo
**Depends on**: Phase 24 (fundação ConfirmModal/useConfirm da Phase 24 é reusada no F4); Phases 17/20/21 (schema caption/speaker + engine já existem — esta fase só fecha os consumidores)
**Requirements**: VAR-06 (display), VAR-04 (writer), PROD-04 (cleanup), FIX-04 (ConfirmModal restante)
**Success Criteria** (o que deve ser VERDADE ao final):

  1. **F1 / VAR-06** — ProductionQueue e GeneratedPrompts leem `generated_prompts.caption` diretamente do PB; o botão "Copiar Legenda" aparece e copia a legenda v3 salva; `extractCaption(final_prompt)` permanece só como fallback para registros legados pré-v3 (sem marcador no texto novo)
  2. **F2 / VAR-04** — Existe um produtor de `scenarios.speaker`: selector main|companion no form de Scenarios.jsx (e, se aplicável, `/api/generate-scenarios` emite o campo); ao criar/editar uma cena situacional como `companion` e gerar prompt, o Veo3 atribui a fala ao personagem secundário (companionBlock dispara) — `speakerIsCompanion` deixa de ser sempre false
  3. **F3 / PROD-04** — PromptGenerator.jsx e GeneratedPrompts.jsx não escrevem mais `used`/`draft`/`approved`; todas as escritas e os selects/filtros usam o enum canônico (generated/video_ready/posted/rejected); um prompt criado/atualizado nessas telas é reconhecido pelo `STATUS_FLOW` da Queue
  4. **F4 / FIX-04** — GeneratedPrompts.jsx usa `useConfirm`/`ConfirmModal` no delete (fim do `confirm()` nativo em `:75`)

**Parallel-safe with**: nenhuma fase ativa (única fase aberta da v3.0)
**Conflicts with**: —
**Files principais** (repo irmão `/home/alex/projects/prompt-factory/`): `src/pages/ProductionQueue.jsx`, `src/pages/GeneratedPrompts.jsx`, `src/pages/PromptGenerator.jsx`, `src/pages/Scenarios.jsx`, `api/server.js` (generate-scenarios schema)
**Audit ref**: `.planning/v3.0-MILESTONE-AUDIT.md` (F1–F4)
**UI hint**: yes
**Plans**: 3 plans (2 waves)

Plans:
**Wave 1** *(paralelo — arquivos disjuntos)*
- [x] 25-01-PLAN.md — F1/VAR-06: ProductionQueue lê generated_prompts.caption (getCaption + fallback)
- [x] 25-02-PLAN.md — F2/VAR-04: selector speaker em Scenarios.jsx + speaker no /api/generate-scenarios

**Wave 2** *(blocked on 25-01 — GeneratedPrompts triple-touch sequenciado)*
- [x] 25-03-PLAN.md — F1+F3+F4: GeneratedPrompts caption/enum canônico/ConfirmModal + PromptGenerator status posted

---
*Roadmap defined: 2026-05-24*
*Last updated: 2026-06-12 — Phases 17–24 complete; v3.0 milestone audit = gaps_found (VAR-04/VAR-06 broken at write/display seam, PROD-04/FIX-04 partial). Phase 25 inserida para fechar F1–F4 antes do complete-milestone.*
