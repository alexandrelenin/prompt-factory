# prompt-factory-db — Migração para banco real

## What This Is

Migração da camada de persistência do **prompt-factory** (app React+Vite + Express que gera prompts Veo3 e legendas em espanhol para Reels de Instagram) de **localStorage do browser** para **PocketBase**. Resolve perda de dados entre devices, falta de backup e impossibilidade de operação multi-usuário (Alex + funcionários da operação dele).

## Core Value

**Dados do Alex precisam viver fora do browser** — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## Current Milestone: v2 — Motor de coerência + catálogo

**Goal:** Tornar a geração de prompts coerente (horário, roupa, emoção) e variada (catálogo amplo por arquétipo), eliminando lógica morta e tornando os slots de postagem configuráveis.

**Target features:**
- **Flow Characters (A–D)** — botão "Personagem Flow" na Personas, modo `@character` (`flow_character_handle`), `**wardrobe:**` próprio + outfits em inglês, lean prompt + export "Flow Agent Instructions". **Código feito (commits c0a3964, 618363f, 1216b77, 04b77f5); deploy pendente** — push de `prompt-factory` na primeira fase de execução.
- **Limpeza do motor** — slot 20:00 `[3,4]→[3]`, remover `scenario_match` morto, unificar a duplicação do `generateRandomPrompt`.
- **Slots configuráveis (CRUD)** — collection `posting_slots` + página "Slots"; `getSlotConfig` lê do banco; seed com os slots atuais.
- **Coerência de horário (cena ↔ slot)** — motor casa a cena pelo bucket de horário (manhã/tarde/fim-de-tarde/noite) com fallback em camadas; resolve o "tudo de dia" no Veo3.
- **Expansão de catálogo** — alvo ~30 cenas / ~15 roupas por arquétipo, distribuídas pelos buckets; campo `dress_code` nas roupas. Sourcing do catálogo Weuker apenas como inspiração (sem importar/misturar dados).
- **Coerência profunda (roupa + emoção)** — normalizar `emotion_category` 22→7 + travar a saída da IA; slot filtra fala por emoção+intensidade e roupa por formalidade; anti-repetição (cena+roupa parecidas que cansam a audiência).

**Origem:** auditoria do motor de geração em `.planning/AUDIT-GERACAO.md` (2026-06-03) + estratégia Flow em `.planning/FLOW-DOCS.md`.

## Requirements

### Validated

- [x] Dois roles funcionais: `admin` (Alex, full CRUD) e `funcionario` (CRUD restrito) — Validated in Phase 5: Roles + API Rule Hardening
- [x] API rules por collection que implementam as permissões dos roles — Validated in Phase 5: matriz de 5 regras × 9 coleções aplicada em prod, smoke-test 15/15 verde

### Active

- [ ] Deploy PocketBase no Coolify (druska) com volume persistente
- [ ] Schema completo das collections (users, pages, personas, scenarios, outfits, technical_specs, speeches, generated_prompts) espelhando localStorage atual + campo `owner`
- [ ] Tela de login (email/senha) antes de qualquer rota da app
- [ ] Substituir `src/lib/storage.js` por wrapper sobre PocketBase SDK mantendo a mesma API pública (`getCollection`, `addItem`, `updateItem`, `deleteItem`)
- [ ] Migrar todas as ~15 páginas/libs que chamam storage para async + estados de loading
- [ ] Sync multi-device do mesmo usuário (realtime WebSocket no mínimo na Production Queue)
- [ ] Script one-shot de migração dos dados atuais do localStorage do Alex (~10 prompts, 160 scenarios, personas, pages)
- [ ] Admin UI do PocketBase acessível para o Alex criar funcionários e editar dados crus
- [ ] Backup automatizado do `/pb_data` (snapshot SQLite + uploads) com frequência e destino definidos
- [ ] Decisões pendentes do SPEC §6 resolvidas e documentadas em Key Decisions
- [ ] **[Emergiu na UAT Phase 5 — direção decidida 2026-06-02, detalhar depois]** Funcionário obtém páginas de trabalho via **admin atribuindo páginas a funcionário** (opção c/a: admin define/reatribui `owner` da página para o funcionário). Alex escolheu essa direção; **falta discutir em detalhe** o fluxo (UI de atribuição? bulk? reatribuição? funcionário vê só as suas). NÃO tornar `pages` catálogo compartilhado. Liga-se a SPEC §6.4.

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
| PocketBase como backend de dados | Auth + roles + realtime + admin UI prontos; 1 binário deployável; SQLite ok para volume previsto (<100MB) | — Pending |
| Manter API pública de `storage.js` (`getCollection`, etc.) | Reduzir o blast radius do refactor pelas ~15 páginas; trocar implementação interna por PB SDK | — Pending |
| Single-tenant (Alex + funcionários) | Operação Weuker é separada; multi-tenant inflaria complexidade sem ganho | — Pending |
| Express atual continua como API OpenAI | Geração de speeches/captions não toca persistência; refatorar agora é escopo extra | — Pending |
| Email/senha sem OAuth em v1 | 2-5 usuários internos; OAuth adiciona configuração externa sem ganho proporcional | — Pending |
| Subdomain do PocketBase | `pb-promptfactory.institutosintonia.com.br` vs `pb.institutosintonia.com.br` (genérico) | — Pending (SPEC §6.1) |
| Sem Cloudflare Access no PB; CF apenas DNS grey-cloud | Auth nativa do PB cobre `/api/*` e `/_/`; grey-cloud evita SSE buffering; menos camadas para debugar. Superuser protegido por senha forte + MFA TOTP. | ✓ Decided 2026-05-24 (SPEC §6.2) |
| Scenarios compartilhados (sem `owner`) | Catálogo único, admin cura, funcionário read-only. Mais simples para 2-5 usuários. Per-user fork pode virar v2 se necessário. | ✓ Decided 2026-05-24 (SPEC §6.3) |
| Funcionário pode criar prompts | CRUD próprio vs só operar prompts do admin | — Pending (SPEC §6.4) — ⚠ UAT Phase 5: funcionário cria generated_prompts OK, mas não tem páginas próprias (owned+isolated+nav escondida) → fluxo de atribuição de páginas em aberto |
| Estratégia de backup do `/pb_data` | Destino e frequência | — Pending (SPEC §6.5) |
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
*Last updated: 2026-06-05 — Milestone v2: Phase 16 (Deep Coherence) complete — `emotion_category` normalizado 22→7 em prod, saída da IA travada nos 7 canônicos (Structured Outputs), slot filtra fala por emoção+intensidade e roupa por formalidade (degrada graciosamente sem Phase 15), anti-repetição de roupa por dia. COH-01..05 validados (COH-04 code-complete; observabilidade plena de `dress_code` aguarda Phase 15). v1 PocketBase migration complete (10 phases).*
