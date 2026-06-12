# prompt-factory-db — Migração para banco real

## What This Is

Migração da camada de persistência do **prompt-factory** (app React+Vite + Express que gera prompts Veo3 e legendas em espanhol para Reels de Instagram) de **localStorage do browser** para **PocketBase**. Resolve perda de dados entre devices, falta de backup e impossibilidade de operação multi-usuário (Alex + funcionários da operação dele).

## Core Value

**Dados do Alex precisam viver fora do browser** — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Current State

**Shipped:** v1.0 (Migração para banco real, Phases 1–10, 2026-06-03) + v2.0 (Motor de coerência + catálogo, Phases 11–16, 2026-06-05). Both milestones archived in `.planning/milestones/`.

O app `prompt-factory` roda em produção (`prompt-factory.institutosintonia.com.br`, Coolify/druska) sobre PocketBase (`pb.institutosintonia.com.br`) — dados fora do browser, sync multi-device, login de funcionário role-gated. A geração é competitor-informed e coerente: slots configuráveis (`posting_slots` CRUD), coerência de horário/emoção/formalidade, catálogo de ~30 cenas / ~15 roupas por arquétipo, anti-repetição, e suporte ao modo Google Flow Character.

**v2.0 audit:** PASSED (25/25). O único gap encontrado (COH-04 — filtro de formalidade morto em prod) foi fechado pela quick task 260605-iuu antes do close. Ver `.planning/milestones/v2.0-MILESTONE-AUDIT.md`.

## Current Milestone: v3.0 Fluxo de produção solo + variação de geração

**Goal:** Acelerar o loop diário de produção do Alex (operando sozinho), diversificar a geração de prompts e fechar débitos de infra — com escopo final definido por uma varredura tela-a-tela conduzida com o Alex.

**Target features:**

*Fluxo de produção:*
- Copiar próximos 5 prompts — botão na Production Queue (filtro página+data) que copia os 5 próximos por ordem de horário no formato Flow agent (`[instrução] + [prompts]`, mesmo padrão do export MD) e marca como copiados
- Controle de uso de falas — fala usada não repete; aviso + confirmação quando pool insuficiente; falas recém-geradas por IA têm prioridade (~2000 falas no pool)

*Variação de geração:*
- Cenas com personagens situacionais e movimento — filha falando, mãe dando conselho, cachorro, veículos (carro/avião/helicóptero), cenas caminhando/interagindo com pessoas e objetos (não são personagens fixos persistentes)
- Falas interativas/CTA — perguntas diretas ao espectador, "deixe nos comentários", "escreve qual é"; reduzir o vício "te atreves a..."
- Import de novidades do gerador de prompts do Weuker — nova rodada de análise/diff (como a quick 260610), incluindo o estudo de concorrentes dele
- B-02 live refs — alimentar `competitor_refs` (373 reels) ao vivo na geração, em vez do style-guide estático
- ENG-03 follow-up — coerência v2 no caminho single-prompt do PromptGenerator

*Infra/débitos:*
- B-04 — backup off-host (rsync druska → artur)
- B-05 — realtime visual no browser (Cloudflare: compression rule no host `pb.` / HTTP/3 off)
- B-03 — somente pesquisa de viabilidade de re-scrape próprio
- Mover `.planning/` para o repo do app — se não acrescentar dificuldade importante; senão, defere para v4

*Transversal:*
- Varredura tela-a-tela: agentes pré-analisam cada página (dossiê por tela), depois sessão interativa Alex + Claude decide o que entra na v3; decisões viram requirements

**Estrutura de trabalho:** roadmap com fases independentes para execução paralela em múltiplas sessões (worktrees); planos autossuficientes por fase; revisão cruzada de planos com Gemini/Codex (`/gsd-review`); Opus nas decisões, Sonnet na execução.

**Fora desta milestone:** fluxo funcionário↔páginas (Alex opera sozinho na v3; carry-forward para v4).

**Origem das milestones entregues:** SPEC §6 + auditoria do motor (`.planning/AUDIT-GERACAO.md`) + estratégia Flow (`.planning/FLOW-DOCS.md`).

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

**v3.0 — Fluxo de produção solo + variação de geração (Phases 17+, em andamento):**
- [x] Schema v3 aditivo: 7 campos novos em 4 collections + enum `rejected` + backfill `use_count`/`last_used_at` — Phase 17 (2026-06-11)
- [x] Fluxo de produção: copiar-5, status canônico, realtime, paginação, Dashboard com slots dinâmicos — Phase 18 (2026-06-12)
- [x] Tracking de uso de falas: dedup global, prioridade IA, pool check, cta_type, banner, auditoria — Phase 19 (2026-06-12)
- [x] Variação de geração: scenario_type/camera_type na UI e engine, quota non-solo 1–2/5, speaker=companion, spec compatível — Phase 20 (2026-06-12)
- [x] Motor unificado: buildPrompt retorna {prompt,caption}, generateRandomPrompt delega para generateSlotPrompt, PromptGenerator com dois textareas + toggle Legenda IA, caption salvo como campo distinto em generated_prompts — Phase 21 (2026-06-12)

### Active

_v3.0 em definição — requirements serão gerados após a varredura tela-a-tela + pesquisa. Ver "Current Milestone" acima e `.planning/REQUIREMENTS.md` quando criado._

- [ ] **[Carry-forward — UAT Phase 5, 2026-06-02 — DEFERIDO p/ v4]** Funcionário obtém páginas de trabalho via admin atribuindo `owner` da página ao funcionário. Direção escolhida; falta detalhar o fluxo (UI de atribuição, bulk, reatribuição). NÃO tornar `pages` catálogo compartilhado. Liga-se a SPEC §6.4. Fora da v3 por decisão do Alex (2026-06-11): opera sozinho nesta milestone.

### Out of Scope

- OAuth (Google/GitHub) — só email/senha em v1
- 2FA — não justifica complexidade para 2-5 usuários internos
- Tela própria de auditoria — PocketBase já loga, não vale UI dedicada agora
- Multi-tenancy (vários "Alex" no mesmo PB com isolamento) — single-tenant por design
- Endpoint público / API para terceiros consumirem — operação interna
- Refactor da geração OpenAI no Express atual — continua como está
- Migrar app do Weuker (`YesMonetize/prompt-factory`) — operação separada, não compartilha dados nem código com Alex

## Context

**App existente** em `/home/alex/projects/prompt-factory/` (repo `alexandrelenin/prompt-factory`), já em produção em `prompt-factory.institutosintonia.com.br` via Coolify na druska, hoje atrás de Cloudflare Access.

**Persistência atual:** 100% localStorage do browser via `src/lib/storage.js` (54 linhas, prefixo `pf_`). Collections: `pages`, `personas`, `scenarios` (160 itens seedados), `outfits`, `technical_specs`, `speeches`, `generated_prompts`.

**Backend atual:** `api/server.js` (Express) servindo build estático + endpoints OpenAI gpt-4o-mini (`/api/generate-speeches`, `/api/generate-captions`, `/api/health`). Não toca dados — passa-prompt OpenAI apenas. Permanece como está.

**Trigger da migração (2026-05-24):** sessão de debugging mostrou que o app do Alex e do Weuker tinham comportamentos diferentes em prompts porque o estado em localStorage era diferente entre browsers/devices — não era diferença de código. Confirmou que o modelo localStorage não escala para a operação que o Alex quer rodar (multi-device + funcionário).

**Frontend:** React Router. Páginas-chave: Personas, Pages, Scenarios, Speeches, Outfits, Technical Specs, Generated Prompts, Production Queue, Production Calendar, Prompt Generator, Bulk Generator. `ProductionQueue.jsx` é o caso mais complexo (bom estudo para o refactor).

**Operação alvo:** single-tenant Alex (+ funcionários dele). Weuker é parceiro de código mas tem operação isolada — fora do escopo.

## Constraints

- **Tech stack**: PocketBase (Go binário + SQLite + admin UI nativa). Decidido vs Supabase/Postgres custom/SQLite direto por simplicidade, auth/realtime/admin UI prontos, e R$0 de custo.
- **Deploy**: Druska via Coolify, 1 container PocketBase + 1 volume persistente. Mesmo host do Express atual.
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
*Last updated: 2026-06-12 — Phase 21 complete (motor unificado: buildPrompt retorna objeto, generateRandomPrompt delega, PromptGenerator dois textareas + toggle Legenda IA, caption campo distinto no PB). Phases 17–21 complete. v3.0 milestone in progress (Phases 22–24 remaining). v1.0 e v2.0 arquivados em `.planning/milestones/`.*
