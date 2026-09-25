# prompt-factory-db — Migração para banco real

## What This Is

Migração da camada de persistência do **prompt-factory** (app React+Vite + Express que gera prompts Veo3 e legendas em espanhol para Reels de Instagram) de **localStorage do browser** para **PocketBase**. Resolve perda de dados entre devices, falta de backup e impossibilidade de operação multi-usuário (Alex + funcionários da operação dele).

## Core Value

**Dados do Alex precisam viver fora do browser** — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Current Milestone: v4.0 Gestão de Inteligência Artificial

**Goal:** Dar ao Alex controle sobre a camada de IA do app — editar os prompts internos, trocar de modelo/provedor, revisar automaticamente itens gerados, e configurar templates de exportação.

**Target features:**
- **Gestão de Prompts** — editar como texto livre os 4 system prompts (`speeches`, `captions`, `scenarios`, `outfits`) + o template de montagem VEO3 local (`buildPrompt`), persistidos no PB, com restaurar-padrão.
- **Gestão de Modelos** — configurar provedores via endpoints OpenAI-compat (`base_url` + `key` + `model`) no PB; escolher modelo por tipo de geração (Google/OpenAI/OpenRouter/Minimax). + Estudo de viabilidade (spike GO/NO-GO) de CLI de IA no servidor via OAuth.
- **IA Revisora (on/off configurável)** — 2º agente que valida itens gerados (falas repetidas, cenários repetidos, palavras proibidas configuráveis, contexto condizente) produzindo nota + flag (aprovar/rejeitar) com justificativa.
- **Templates de Exportação** — criar/nomear templates escolhendo partes (nome da pág, slot, separador, cena, fala…), ordenar/incluir/omitir, marcar padrão, trocar por export; vale para export MD e cópia clipboard.

## Current State

**Shipped:** v1.0 (Migração para banco real, Phases 1–10, 2026-06-03) + v2.0 (Motor de coerência + catálogo, Phases 11–16, 2026-06-05) + v3.0 (Fluxo de produção solo + variação de geração, Phases 17–25, 2026-06-13). All three milestones archived in `.planning/milestones/`.

O app `prompt-factory` roda em produção no **Contabo** (Coolify; `prompt-factory.readclarito.com/prompt-factory/`) sobre PocketBase (`prompt-factory-pb.readclarito.com`); staging no druska (`staging-prompt-factory.readclarito.com`). Os domínios `*.institutosintonia.com.br` estão mortos (503) desde 2026-06 — dados fora do browser, sync multi-device, login de funcionário role-gated. A geração é competitor-informed, coerente e variada: slots configuráveis (`posting_slots` CRUD), coerência de horário/emoção/formalidade, catálogo de ~30 cenas / ~15 roupas por arquétipo, anti-repetição, suporte ao modo Google Flow Character, e (v3) cenas não-solo com `scenario_type`/`camera_type`, atribuição de fala ao acompanhante (`speaker=companion`), legenda como campo independente, e motor unificado no path manual/random.

O loop diário de produção do Alex (operando sozinho) tem copiar-próximos-5 no formato Flow agent, status canônico (`generated/video_ready/posted/rejected`), realtime ⚡/🔴 com fallback, Calendar navegável e Dashboard com slots dinâmicos. Falas têm dedup global cross-session e CTAs variados. Infra: backup off-host (druska→artur-1, cron 04:00), Bearer token + Structured Outputs na API Express, refresh semanal do competitor style-guide.

**v2.0 audit:** PASSED (25/25). O único gap (COH-04 — filtro de formalidade morto em prod) foi fechado pela quick task 260605-iuu antes do close.

**v3.0 audit:** PASSED. A auditoria foi `gaps_found` (F1–F4) point-in-time — VAR-04/VAR-06 quebrados na costura write/display, PROD-04/FIX-04 parciais. A **Phase 25** (inserida) fechou os quatro e foram verificados ao vivo em prod (chrome-devtools). Ver `.planning/milestones/v3.0-MILESTONE-AUDIT.md` (banner `✅ RESOLVED`).

**v4.0 (Gestão de IA) COMPLETA (2026-06-13):** Phase 26 (schema foundation — 4 collections em staging+prod), **Phase 27 (Gestão de Prompts) completa** — `/ai-prompts` edita os 5 prompts (incl. `veo3_template`); Express lê via `getSystemPrompt`/cache 60s/`*_FACTORY`. **Phase 28 (Gestão de Modelos) completa (2026-06-13)** — `/ai-providers` (admin) cadastra providers OpenAI-compatíveis SEM expor key (só `env_key_name`, MODEL-03 verificado: nenhuma key cruza o browser); Express roteia por `getActiveProvider(type)` (cache 60s, fallback OpenAI) com degradação `json_object` + validação pós-parse para providers sem `json_schema` strict; spike MODEL-05 = NO-GO (API keys cobrem tudo). Verificado em staging (criação/listagem/sem-key/geração-fallback). UAT pendente: roteamento E2E com provider real não-OpenAI (precisa 2ª key). PROMPT-01..05 + MODEL-01..05 satisfeitos. **Phase 29 (Templates de Exportação) completa (2026-06-13)** — `/export-templates` (admin) faz CRUD de templates nomeados (partes on/off + ordem, marcar padrão); `renderTemplate()` em `exportUtils.js` (paridade EXPORT-07 com `formatPromptForExport`, trunca legenda inline legada — CR-01); dropdown de template nas telas `/queue` e `/history` (export/cópia template-aware, fallback p/ formato legado quando nenhum template). 7/7 pontos verificados ao vivo no staging; code review CR-01+WR-01 corrigidos (16/16 testes), WR-02..05 em todo. EXPORT-01..07 satisfeitos. **Phase 30 (IA Revisora) completa (2026-06-13) — última do v4.0** — `/ai-reviewer` (admin): toggle global, lista de palavras proibidas (match determinístico word-boundary + accent-insensitive, REVIEW-03), `score_threshold` configurável, provider dedicado (`getActiveProvider('review')`, `temperature:0`); botão "Revisar pendentes" → `POST /api/review-pending` (1ª escrita Express→PB via token admin) revisa speeches/captions em lote (cap 20), nota+flag+justificativa numa chamada LLM estruturada (repetição por persona/7d + coerência arquétipo/slot), `reviewer_pass = score >= threshold`, palavra proibida = reprovação terminal; badges de rejeição/pendente na Queue e History. Verificado ao vivo no staging (40 itens revisados, 1 rejeitado, Express→PB write OK). Discriminador robusto = `reviewer_reason` vazio (zero-value gotcha do PB corrigido, c64a5ab); code review WR-01/02/03 corrigidos (778d784), WR-04+Info em todo. Disparo manual (não auto-on-save) por decisão consciente (D-01/D-02). REVIEW-01..07 satisfeitos.

**Origem das milestones entregues:** SPEC §6 + auditoria do motor (`.planning/AUDIT-GERACAO.md`) + estratégia Flow (`.planning/FLOW-DOCS.md`) + varredura tela-a-tela v3 (15 dossiês + DECISIONS.md).

## Requirements

### Validated

**v1.0 — Migração para banco real (Phases 1–10):**
- [x] PocketBase no Coolify (druska) com volume persistente + imagem pinada — Phase 1
- [x] Schema completo das 8 collections + campo `owner` (schema-as-code) — Phase 1
- [x] Tela de login (email/senha) + RequireAuth antes de qualquer rota — Phase 2
- [x] `src/lib/storage.js` reescrito como wrapper async sobre PB SDK mantendo a API pública — Phase 3
- [x] ~15 páginas migradas para async + loading/error states + ErrorBoundary — Phase 3
- [x] Script one-shot idempotente de migração do localStorage do Alex — Phase 4
- [x] Dois roles funcionais (`admin` / `funcionario`) + matriz de 5 API rules por collection (owner-forge/reassign bloqueados) — Phase 5
- [x] Sync multi-device via realtime WebSocket na Production Queue (cleanup canônico) — Phase 6 (in-browser prod sync → B-05)
- [x] Backup automatizado do `/pb_data` (SQLite online backup) + restore drill + runbook — Phase 7
- [x] Cloudflare Access removido do subdomain do app; auth nativa PB — Phase 8
- [x] Admin UI do PocketBase acessível para Alex criar funcionários e editar dados — Phase 5
- [x] Decisões SPEC §6 resolvidas e documentadas em Key Decisions — Phases 1/7/8
- [x] Engine competitor-informed: `competitor_refs` + style-guide + catálogo por arquétipo + des-Weukerização — Phases 9–10

**v2.0 — Motor de coerência + catálogo (Phases 11–16):**
- [x] Flow Characters (botão, `@handle`, `**wardrobe:**`, lean prompt + export) — Phase 11
- [x] Limpeza do motor (`scenario_match` removido, `generateSlotPrompt` unificado) — Phase 12
- [x] Slots configuráveis (`posting_slots` collection + página Slots CRUD) — Phase 13
- [x] Coerência de horário (cena casa o bucket do slot, fallback em camadas) — Phase 14
- [x] Expansão de catálogo (~30 cenas / ~15 roupas por arquétipo + `dress_code`) — Phase 15
- [x] Coerência profunda (emotion 22→7 travada na IA, filtro emoção+intensidade, filtro formalidade, anti-repetição) — Phase 16

**v3.0 — Fluxo de produção solo + variação de geração (Phases 17–25, 2026-06-13):**
- [x] Schema v3 aditivo: 7 campos novos em 4 collections + enum `rejected` + backfill `use_count`/`last_used_at` (PROD-02/04, VAR-06 campo, SPK-01/02/05) — Phase 17
- [x] Fluxo de produção: copiar-5 formato Flow + `copied_for_flow_at`, status canônico, realtime ⚡/🔴 + fallback, paginação server-side + otimista, Calendar navegável, Dashboard com slots dinâmicos e fuso BR (PROD-01/03/05/06/07/08/09) — Phase 18
- [x] Tracking de uso de falas: dedup global cross-session, prioridade IA, pool check bloqueante, cta_type, banner, auditoria speech_id (SPK-01/03/04/05/06/07) — Phase 19
- [x] Variação de geração: scenario_type/camera_type na UI e engine, quota non-solo 1–2/5, speaker=companion anti-drift, spec compatível, 456 cenas re-tageadas (VAR-01/02/03/04/05) — Phase 20
- [x] Motor unificado: buildPrompt retorna {prompt,caption}, generateRandomPrompt delega para generateSlotPrompt, aviso de conflito, PromptGenerator com dois textareas + toggle Legenda IA (ENG-04/05/06, VAR-06 engine) — Phase 21
- [x] Infra + API hardening: backup off-host druska→artur-1 (cron 04:00, rotação 7+4), realtime prod verificado, Bearer middleware + Structured Outputs, refresh semanal do style-guide (OPS-03, RT-02, OPS-05, REF-01) — Phase 22
- [x] Import Weuker (REF-02): diff analisado, gate do Alex — nada importado (no-op válido); artefatos limpos — Phase 23
- [x] Hardening cross-tela: ConfirmModal/useConfirm, auth reativo (sem hard reload no 401, role reativo), payloads limpos + guard duplo-clique, EmptyState não-bloqueante, delete-com-deps, Outfits/Slots (FIX-01..10) — Phase 24
- [x] Fechamento de gaps de auditoria: caption legível/copiável (VAR-06 display), speaker writer (VAR-04), status legado removido (PROD-04), ConfirmModal no GeneratedPrompts (FIX-04) — Phase 25 (verificado em prod)

### Active

**v4.0 — Gestão de Inteligência Artificial:** requisitos sendo definidos em `.planning/REQUIREMENTS.md` (4 frentes: gestão de prompts, gestão de modelos, IA revisora, templates de exportação).

### Deferred / Carry-forward

- [→] **OPS-06**: mover `.planning/` para o repo do app — **DEFERIDO v5** (spike 2026-06-12 atrito ALTO: 155 paths absolutos, SDK não resolve repos irmãos, MEMORY.md perderia contexto; D-13 aplicado, nada bloqueado). Alex (2026-06-13) agrupou isso com a estrutura staging-prod como candidato da próxima milestone após a v4.
- [→] **DEPLOY-V5** (carry-forward — Alex 2026-06-13): finalizar/limpar a estrutura staging→prod já criada — servir na raiz em vez de base path `/prompt-factory/` (ajustar `vite.config.js` + Express) e 301 do domínio antigo `prompt-factory.institutosintonia.com.br` (hoje 503, sem redirect). Candidato à próxima milestone junto com OPS-06.
- [ ] **FUNC-01** (carry-forward — UAT Phase 5, 2026-06-02 → v4): Funcionário obtém páginas de trabalho via admin atribuindo `owner` da página ao funcionário. Direção escolhida; falta detalhar o fluxo (UI de atribuição, bulk, reatribuição). NÃO tornar `pages` catálogo compartilhado. Liga-se a SPEC §6.4. Fora da v3 por decisão do Alex (2026-06-11): opera sozinho nesta milestone.
- [ ] **REF-03** (v4+): re-scrape próprio via Apify — relatório GO-com-ressalvas em `.planning/research/RESCRAPE-VIABILITY.md`; validar campo transcript antes.
- [ ] **PERF-01** (v4+): paginação server-side de `speeches` quando catálogo >5k.
- [ ] **SLOT-05** (v4+): slots por página (horários próprios por página).
- [ ] **AUTH-V3** (v4+): troca de senha no app / reset por email (SMTP).

### Out of Scope

- OAuth (Google/GitHub) — só email/senha em v1
- 2FA — não justifica complexidade para 2-5 usuários internos
- Tela própria de auditoria — PocketBase já loga, não vale UI dedicada agora
- Multi-tenancy (vários "Alex" no mesmo PB com isolamento) — single-tenant por design
- Endpoint público / API para terceiros consumirem — operação interna
- Refactor da geração OpenAI no Express atual — continua como está
- Migrar app do Weuker (`YesMonetize/prompt-factory`) — operação separada, não compartilha dados nem código com Alex

## Context

**App existente** em `/home/alex/projects/prompt-factory/` (repo `alexandrelenin/prompt-factory`), em produção no **Contabo** via Coolify (`prompt-factory.readclarito.com/prompt-factory/`, Cloudflare-proxied). *(Na época da migração, maio/2026, rodava em `prompt-factory.institutosintonia.com.br` na druska, atrás de Cloudflare Access; esse domínio está morto.)*

**Persistência atual:** 100% localStorage do browser via `src/lib/storage.js` (54 linhas, prefixo `pf_`). Collections: `pages`, `personas`, `scenarios` (160 itens seedados), `outfits`, `technical_specs`, `speeches`, `generated_prompts`.

**Backend atual:** `api/server.js` (Express) servindo build estático + endpoints OpenAI gpt-4o-mini (`/api/generate-speeches`, `/api/generate-captions`, `/api/health`). Não toca dados — passa-prompt OpenAI apenas. Permanece como está.

**Trigger da migração (2026-05-24):** sessão de debugging mostrou que o app do Alex e do Weuker tinham comportamentos diferentes em prompts porque o estado em localStorage era diferente entre browsers/devices — não era diferença de código. Confirmou que o modelo localStorage não escala para a operação que o Alex quer rodar (multi-device + funcionário).

**Frontend:** React Router. Páginas-chave: Personas, Pages, Scenarios, Speeches, Outfits, Technical Specs, Generated Prompts, Production Queue, Production Calendar, Prompt Generator, Bulk Generator. `ProductionQueue.jsx` é o caso mais complexo (bom estudo para o refactor).

**Operação alvo:** single-tenant Alex (+ funcionários dele). Weuker é parceiro de código mas tem operação isolada — fora do escopo.

## Constraints

- **Tech stack**: PocketBase (Go binário + SQLite + admin UI nativa). Decidido vs Supabase/Postgres custom/SQLite direto por simplicidade, auth/realtime/admin UI prontos, e R$0 de custo.
- **Deploy** (atualizado 2026-09-25): `git push origin main` → **staging** na **druska** (`staging-prompt-factory.readclarito.com`, GitHub App). **Produção** no **Contabo** (`prompt-factory.readclarito.com`) é deploy **manual** via API/UI do Coolify do Contabo, subindo o `main` HEAD do momento; **não há gate por tag**: o Coolify não reage a tag; o `release.yml` ainda chama a API da prod em push de tag `v*`, com secrets `COOLIFY_CONTABO_*` de estado desconhecido. Direção nova: trabalhar direto em prod, com push em `main` deployando a prod — **ainda não implementado**, ver TODO-DEPLOY-01 no `CLAUDE.md`. PocketBase é serviço **separado por ambiente** (prod `prompt-factory-pb.readclarito.com` / staging `staging-prompt-factory-pb.readclarito.com`) — migrations/seed v4 rodam contra os dois bancos distintos. `VITE_PB_URL` é build-time (precisa de `ARG`/`ENV` no Dockerfile, commit `ddeceba`); `PB_URL`/`OPENAI_API_KEY` são runtime. App serve sob base path `/prompt-factory/`. Detalhes na memória `deploy-staging-prod-model`.
- **Frontend wrapper**: o refactor da camada de dados deve manter a API pública de `storage.js` para minimizar diff nas ~15 páginas.
- **Operação Alex apenas**: nada que mistura dados ou usuários com a operação do Weuker.
- **Validação antes de envio externo**: qualquer ação no Coolify, criação de subdomain, mudança de Cloudflare Access ou exposição pública precisa de aprovação explícita do Alex antes.
- **Operações pequenas**: commits atômicos, fixes pontuais sem cerimônia. Sem bundles grandes.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| PocketBase como backend de dados | Auth + roles + realtime + admin UI prontos; 1 binário deployável; SQLite ok para volume previsto (<100MB) | ✓ Good — shipped v1.0; em prod desde 2026-05-26 |
| Manter API pública de `storage.js` (`getCollection`, etc.) | Reduzir o blast radius do refactor pelas ~15 páginas; trocar implementação interna por PB SDK | ✓ Good — Phase 3; ~15 páginas migradas sem mudar assinatura |
| Single-tenant (Alex + funcionários) | Operação Weuker é separada; multi-tenant inflaria complexidade sem ganho | ✓ Good — mantido em v1.0/v2.0 |
| Express atual continua como API OpenAI | Geração de speeches/captions não toca persistência; refatorar agora é escopo extra | ✓ Good — `api/server.js` continua a API OpenAI |
| Email/senha sem OAuth em v1 | 2-5 usuários internos; OAuth adiciona configuração externa sem ganho proporcional | ✓ Good — Phase 2; OAuth fica em AUTH-V2 |
| Subdomain do PocketBase | `pb-promptfactory.institutosintonia.com.br` vs `pb.institutosintonia.com.br` (genérico) | ✓ Decided (SPEC §6.1) — `pb.institutosintonia.com.br` em prod |
| Sem Cloudflare Access no PB; CF apenas DNS grey-cloud | Auth nativa do PB cobre `/api/*` e `/_/`; grey-cloud evita SSE buffering; menos camadas para debugar. Superuser protegido por senha forte + MFA TOTP. | ✓ Decided 2026-05-24 (SPEC §6.2) |
| Scenarios compartilhados (sem `owner`) | Catálogo único, admin cura, funcionário read-only. Mais simples para 2-5 usuários. Per-user fork pode virar v2 se necessário. | ✓ Decided 2026-05-24 (SPEC §6.3) |
| Funcionário pode criar prompts | CRUD próprio vs só operar prompts do admin | ✓ Decided (SPEC §6.4, Phase 5) — funcionário cria generated_prompts OK; ⚠ fluxo de atribuição de páginas a funcionário fica em aberto (carry-forward p/ v3) |
| Estratégia de backup do `/pb_data` | Destino e frequência | ✓ Decided (SPEC §6.5, Phase 7) — on-host `POST /api/backups` + restore drill; off-host (B-04) deferido |
| Slot 20:00 mantém intensidade `[3,4]` (não `[3]`) | Nível 4 válido por schema (tier mais forte); pool ativo 3→130/4→0 produz output idêntico hoje, auto-incorpora nível 4 quando existir | ✓ Good (D-02, Phase 12) — verificado ao vivo |
| Catálogo compartilhado por arquétipo + filtro | scenarios/outfits/speeches viram pool global tageado por `archetype`; geração filtra por persona; `persona_id` opcional | ✓ Good (Phase 10) — engine competitor-informed em prod |
| COH-04 ativado por dado de slot, não só código | engine de formalidade estava correto mas slots sem valor + sem UI → filtro morto em prod | ✓ Fixed (quick 260605-iuu) — migration 1700000010 backfill + Slots formality select; prod-verified |
| Cloudflare Access no app pós-auth | Remover ou manter como camada extra | ✓ Decided 2026-05-26 — REMOVED (D-01, Phase 8). Snapshots: .planning/phases/08-cloudflare-access-cleanup/snapshots/. Evidence: 08-CFA-REMOVAL-LOG.md (BEFORE chain hits sintonia.cloudflareaccess.com; AFTER chain bypasses it entirely, ≤3 redirects). |
| Phase 17 concentra todas as migrations PB | Schema serializado evita conflitos de migration entre fases v3 paralelas | ✓ Good — 3 migrations idempotentes em prod; nenhuma colisão |
| Sequência obrigatória 19→20→21 para promptEngine.js | As 3 fases tocam o mesmo arquivo; merge conflict em worktrees seria custoso | ✓ Good — engine evoluído sem retrabalho de merge |
| Deploy sem remote: docker cp + docker restart | Repo prompt-factory-db não tem remote; mecanismo equivalente ao git push→Coolify | ✓ Good — todas as migrations v3 deployadas assim |
| OPS-06 (.planning move) deferido v4 | Spike mostrou atrito ALTO: 155 paths absolutos, SDK não resolve repos irmãos, MEMORY.md perderia contexto | — Pending (D-13, Phase 22) — reavaliar em v4 |
| REF-02 (import Weuker): nada importado | Alex rejeitou todo o conteúdo e ambas as lógicas no gate D-05 — no-op válido | ✓ Good — cta_type intocado; artefatos limpos do disco |
| Phase 25 inserida para fechar gaps de auditoria pré-close | Audit achou VAR-04/VAR-06 mortos na costura write/display + PROD-04/FIX-04 parciais; melhor fechar que arrastar débito | ✓ Good — F1–F4 fechados e verificados em prod antes do milestone close |
| Fluxo staging→prod por git tag (app repo) | push main→staging(druska), tag `v*`→prod(Contabo) via GitHub Actions `release.yml`; PB separado por ambiente; substitui o docker-cp/single-env druska | ✓ Decided 2026-06-13 (Alex) — verificado: Dockerfile `ARG VITE_PB_URL` (ddeceba), `release.yml`, base `/prompt-factory/`, remote alexandrelenin/prompt-factory. ⚠️ **Superado:** prod na prática é deploy manual via API (sem gate por tag); em 2026-09-25 o Alex decidiu ir direto para prod (TODO-DEPLOY-01) |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-06-13 after Phase 30 (IA Revisora) complete — **v4.0 (Gestão de IA) milestone COMPLETO** (phases 26–30, 12/12 plans). Previously: after Phase 29 (Templates de Exportação) complete. Previously: after v3.0 milestone — Phases 17–25 shipped (fluxo de produção solo, variação de geração, motor unificado, infra/API hardening, gaps de auditoria fechados). 35/35 requirements satisfeitos (OPS-06 deferido v4). v1.0, v2.0 e v3.0 arquivados em `.planning/milestones/`. v4.0 (Gestão de IA) iniciada via `/gsd-new-milestone`. Deploy atualizado para o fluxo staging(druska)→prod(Contabo) por git tag (Alex, 2026-06-13); OPS-06 + cleanup de deploy movidos para v5.*
