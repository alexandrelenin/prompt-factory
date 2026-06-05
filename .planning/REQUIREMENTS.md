# Requirements: prompt-factory-db

**Defined:** 2026-05-24
**Core Value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices do mesmo usuário, e permitir login de funcionário sem expor dados para outras operações.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Infrastructure (PocketBase Deploy)

- [ ] **INFRA-01**: PocketBase container deployed via Coolify na druska com volume persistente nomeado em `/app/pb_data` (default dir da imagem coollabsio — `/pb/pb_data` só serve para o Dockerfile upstream com WORKDIR /pb, que NÃO é usado) e imagem pinada (`ghcr.io/coollabsio/pocketbase:0.38.2`)
- [ ] **INFRA-02**: Subdomain definido e DNS apontado (Cloudflare em modo **grey-cloud / DNS-only**); Traefik termina TLS no Coolify; sem CF na frente do tráfego
- [ ] **INFRA-03**: First superuser criado via shell do container ANTES do DNS ser atachado (fecha janela CVE-2024-31218)
- [ ] **INFRA-04**: PocketBase aceita conexões diretas do Traefik (grey-cloud — não há `CF-Connecting-IP`); rate limiter usa IP do Traefik
- [ ] **INFRA-05**: Healthcheck `/api/health` configurado no Coolify; container reinicia automaticamente em falha
- [ ] **INFRA-06**: SSE `/api/realtime` flushes em ≤2s (grey-cloud bypassa o buffering de SSE da Cloudflare; sem workarounds necessários)
- [ ] **INFRA-07**: ✓ **Resolvido** — Sem Cloudflare Access no PB. Cloudflare apenas DNS (grey-cloud). Auth nativa do PB cobre `/api/*` e admin UI.
- [ ] **INFRA-08**: Superuser do PocketBase com **MFA TOTP** habilitado (PB v0.38+); senha forte armazenada no 1Password

### Schema

- [ ] **SCHEMA-01**: Collection `users` (built-in) estendida com campos `name`, `role` (enum: admin/funcionario), `active` (bool, default true)
- [ ] **SCHEMA-02**: Collection `pages` com campos atuais + `owner` (relation users)
- [ ] **SCHEMA-03**: Collection `personas` com campos atuais + `owner`
- [ ] **SCHEMA-04**: Collection `scenarios` com campos atuais (legacy id, scenario_code, name, description, persona_id, environment_type, time_of_day, visual_mood, status) **sem campo `owner`** — catálogo compartilhado (SPEC §6.3 resolvido: shared). Admin cria/edita; funcionário tem read-only.
- [ ] **SCHEMA-05**: Collections `outfits`, `technical_specs`, `speeches` com campos atuais + `owner`
- [ ] **SCHEMA-06**: Collection `generated_prompts` com campos atuais + `owner`; enum `status` em (`generated`, `video_ready`, `posted`)
- [ ] **SCHEMA-07**: Todas as collections com campo `legacy_id` (text, unique opcional) para idempotência da migração one-shot
- [x] **SCHEMA-08**: Schema versionado como código em `deploy/pocketbase/pb_migrations/` no repo; admin UI usada para design, não como fonte de verdade

### Authentication

- [ ] **AUTH-01**: Tela `/login` aceitando email/senha bloqueia acesso a qualquer rota da aplicação
- [ ] **AUTH-02**: Sessão persiste entre refreshes do browser via `pb.authStore` (LocalAuthStore default)
- [ ] **AUTH-03**: Botão de logout disponível no Layout limpa authStore e redireciona para `/login`
- [ ] **AUTH-04**: Token expirado → SDK retorna 401 → frontend redireciona para `/login?next=<rota-atual>`
- [ ] **AUTH-05**: Token TTL para admin ≤1h com refresh automático em background; CSP header configurada no Express para mitigar XSS sobre `localStorage`
- [ ] **AUTH-06**: Singleton `src/lib/pb.js` é a única instância PB client da aplicação (nunca construído por componente)
- [ ] **AUTH-07**: `RequireAuth` wrapper aplicado em todas as rotas existentes da app

### Data Layer

- [ ] **DATA-01**: `src/lib/storage.js` reescrito como wrapper async sobre PocketBase SDK preservando assinatura pública (`getCollection`, `addItem`, `updateItem`, `deleteItem`, `getById`)
- [ ] **DATA-02**: `addItem`/`updateItem` auto-injetam `owner = pb.authStore.record.id` no payload de write para collections com owner
- [ ] **DATA-03**: `setCollection` (bulk overwrite) NÃO é re-exportado — chamadas existentes refatoradas para add/update/delete específicos
- [ ] **DATA-04**: Todas as ~15 páginas/libs que consomem storage migradas para async + estados de loading + estados de error
- [ ] **DATA-05**: `ProductionQueue.jsx` é o canary do refactor (mais complexa; pattern documentado lá antes de aplicar nas outras)
- [x] **DATA-06**: ErrorBoundary global + AbortController em fetches longos; loading flickers eliminados em testes em slow-3G

### Data Migration

- [ ] **MIGR-01**: Snapshot do localStorage do Alex (JSON dump via DevTools) capturado antes de qualquer cache-clear
- [x] **MIGR-02**: Script one-shot server-side (Node) lê o snapshot e POSTa em batch para PocketBase usando `legacy_id` como idempotency key
- [x] **MIGR-03**: Modo dry-run que reporta o que seria criado/skipado sem efetuar mudanças
- [x] **MIGR-04**: Log de migração persistido (`migration_log` por collection) para auditoria; re-execução é segura (idempotente)
- [ ] **MIGR-05**: Dados do Alex (~10 prompts, 160 scenarios, personas, pages) presentes em produção com `owner = alex` após execução

### Roles & API Rules

- [x] **ROLES-01**: Dois roles funcionais: `admin` (Alex — full CRUD em tudo, todos os usuários) e `funcionario`
- [x] **ROLES-02**: Matriz de 5 API rules (list/view/create/update/delete) explicitamente preenchida em cada collection (vazia = admin-only, NUNCA público)
- [x] **ROLES-03**: Toda create rule de collection com owner inclui `@request.body.owner = @request.auth.id` (impede forja de owner)
- [x] **ROLES-04**: Toda update rule inclui `@request.body.owner:isset = false` (impede reassign de owner)
- [x] **ROLES-05**: `users.create` rule restrita a admin (signup público desabilitado)
- [x] **ROLES-06**: Rules checam `active = true` (usuários desativados ficam sem acesso sem precisar deletar)
- [x] **ROLES-07**: Decisão SPEC §6.4 (funcionario cria `generated_prompts` ou só opera) resolvida e refletida nas rules
- [x] **ROLES-08**: UI esconde botões/rotas que o role atual não pode usar (apenas UX — enforcement real é nas rules)
- [x] **ROLES-09**: Per-role smoke tests automatizados commitados (funcionario forjando owner retorna 403; admin acessa tudo; etc.)
- [x] **ROLES-10**: Alex consegue criar funcionário via PocketBase admin UI (`/_/`); fluxo de password handoff documentado

### Realtime Sync

- [x] **RT-01**: Hook `useRealtimeCollection(name, {filter})` em `src/lib/realtime.js` com cleanup canônico (cancelled flag + unsub Promise) que sobrevive React Strict Mode + HMR
- [x] **RT-02**: `ProductionQueue.jsx` assina `generated_prompts` filtrado por `owner = currentUser` — mudou status num device, aparece no outro
- [x] **RT-03**: DevTools mostra exatamente 1 conexão `/api/realtime` ativa por aba (sem leak de subscriptions)
- [ ] **RT-04**: Indicador visual de status da conexão WS (opcional v1, mas valioso para troubleshooting)

### Operations & Backup

- [x] **OPS-01**: Decisão SPEC §6.5 (destino + frequência) resolvida e documentada
- [x] **OPS-02**: Backup automatizado via `POST /api/backups` (SQLite online backup API — nunca `cp` raw) com retenção definida
- [ ] **OPS-03**: ~~Arquivo de backup transferido off-host~~ **DEFERIDO p/ próx. milestone** (decisão Alex 2026-05-29; tech debt B-04 — rsync para servidor artur). Não implementado na Phase 7.
- [x] **OPS-04**: Restore drill executado pelo menos uma vez — backup restaurado em container scratch, `PRAGMA integrity_check` retorna `ok`, app boota e lista dados
- [x] **OPS-05**: Runbook escrito: como restaurar, onde estão os backups, qual a frequência, como rodar drill

### Cloudflare Access Cleanup

- [x] **CFA-01**: Decisão SPEC §6.6 documentada — REMOVED (D-01, Phase 8, ver PROJECT.md Key Decisions e 08-CFA-REMOVAL-LOG.md)
- [x] **CFA-02**: Redirect chain verificada com `curl -v -L` em 08-CFA-REMOVAL-LOG.md (BEFORE chain hits sintonia.cloudflareaccess.com; AFTER chain ≤3 redirects, sem cloudflareaccess.com)
- [x] **CFA-03**: N/A — Access foi REMOVIDO (D-01), não mantido. Funcionários usam apenas o /login do PB. Branch "Se mantido" não se aplica.

## Milestone v2 Requirements — Motor de coerência + catálogo

**Defined:** 2026-06-03
**Goal:** Geração coerente (horário, roupa, emoção) e variada (catálogo amplo por arquétipo), com lógica morta removida e slots configuráveis. Numeração de fases continua do v1 (Phases 11–16).

### Flow Characters (FLOW) — Phase 11

> Código já implementado (commits `c0a3964`, `618363f`, `1216b77`, `04b77f5` em `prompt-factory`); deploy pendente — push na primeira fase de execução.

- [x] **FLOW-01**: Botão "Personagem Flow" na página Personas copia um prompt de criação de Character limpo (só a pessoa, inglês, fundo neutro, sem cena/roupa) + hint de voz (`voice_style`)
- [x] **FLOW-02**: Modo `@character` no prompt do dia via `persona.flow_character_handle` (preenchido → emite `@Nome` e dropa bloco de aparência; vazio → prompt completo)
- [x] **FLOW-03**: `**wardrobe:**` como linha própria no prompt; outfits gerados em inglês (system prompt de `generate-outfits` em inglês)
- [x] **FLOW-04**: Lean prompt mode + export "Flow Agent Instructions" (technical_specs + negative_rules movidos pras Agent Instructions do projeto Flow)
- [ ] **FLOW-05**: Os 4 commits deployados em prod (push `origin/main` → Coolify) e verificados no app

### Engine Cleanup (ENG) — Phase 12

- [x] **ENG-01**: Slot 20:00 ajustado de intensidade `[3,4]` para `[3]` (nível 4 não existe no pool ativo)
  > **D-02 (Phase 12 discuss):** ENG-01 reinterpretado — manter `[3,4]`. Nível 4 é válido por schema e
  > representa tier 'mais forte/sedutor' para conteúdo futuro (Phase 15). Com pool ativo 3→130/4→0, os dois
  > conjuntos produzem output idêntico hoje. Verificado ao vivo em prod (2026-06-03: 1→229, 2→364, 3→130, 4→0, 5→0).
  > Sem mudança de código. ENG-01 fecha com verificação ao vivo.
- [x] **ENG-02**: Lógica morta de `scenario_match` removida do motor de roupas (campo não existe mais no schema)
- [x] **ENG-03**: Duplicação da lógica de `generateRandomPrompt` unificada (PromptGenerator + BulkGenerator num caminho único)

### Configurable Slots (SLOT) — Phase 13

- [x] **SLOT-01**: Collection `posting_slots` no PocketBase com campos: horário, intensidades, bucket de horário, emoções, ambiente, formalidade
- [x] **SLOT-02**: Seed idempotente de `posting_slots` com os slots atuais (preserva a config vigente)
- [x] **SLOT-03**: `getSlotConfig` lê a config dos slots do banco (async) em vez de hardcoded
- [x] **SLOT-04**: Página "Slots" com CRUD (criar/editar/remover/listar) — admin gerencia

### Time-of-day Coherence (TIME) — Phase 14

- [x] **TIME-01**: Motor casa a cena ao bucket de horário do slot (manhã/tarde/fim-de-tarde/noite) usando `time_of_day` da cena
- [x] **TIME-02**: Fallback em camadas quando não há cena no bucket exato (bucket adjacente → qualquer cena do archetype)
- [x] **TIME-03**: Geração do dia respeita o horário do slot (acaba o "tudo de dia" no Veo3) — verificável no output gerado

### Catalog Expansion (CAT) — Phase 15

- [ ] **CAT-01**: Cada archetype tem ~30 cenas cobrindo a variedade alvo (carros, aeronaves, navios, hotéis/pousadas, lagos, esqui, viagens, parques, restaurantes, cavalos, fazendas, montanhas, jardins, estádios…)
- [ ] **CAT-02**: Distribuição equilibrada das cenas pelos buckets de horário (todo archetype com cena de manhã/tarde/noite)
- [ ] **CAT-03**: Cada archetype tem ~15 roupas
- [x] **CAT-04**: Campo `dress_code` adicionado às roupas + roupas existentes classificadas
- [ ] **CAT-05**: Catálogo do Weuker consultado só como inspiração (sem importar/misturar dados); fluxo de sourcing aprovado pelo Alex antes de usar

### Deep Coherence (COH) — Phase 16

- [x] **COH-01**: `emotion_category` normalizado de 22 variantes para 7 (taxonomia definida e aplicada aos dados existentes)
- [x] **COH-02**: Saída da IA travada nas 7 categorias de emoção (não inventa novas)
- [x] **COH-03**: Slot filtra fala por emoção + intensidade (regra efetiva, não só preferência fraca)
- [x] **COH-04**: Slot filtra roupa por formalidade (`dress_code` ↔ formalidade do slot)
- [x] **COH-05**: Anti-repetição — geração evita repetir cena+roupa parecidas em sequência

## Future Requirements (deferred)

Deferred to future release. Tracked but not in current roadmap.

### Auth Hardening

- **AUTH-V2-01**: OAuth (Google/GitHub) login
- **AUTH-V2-02**: 2FA via TOTP
- **AUTH-V2-03**: Email-based password reset self-service (hoje admin reseta via PB UI)

### Observability

- **OBS-V2-01**: Tela de auditoria dedicada (quem fez o quê quando) — hoje fica nos logs do PocketBase
- **OBS-V2-02**: Métricas operacionais (request count, error rate, realtime connections) em dashboard

### Multi-tenancy

- **MT-V2-01**: Vários "Alex" no mesmo PocketBase com isolamento por tenant — abriria possibilidade de oferecer o app pra terceiros

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| OAuth / 2FA / email-based reset (v1) | 2-5 usuários internos; complexidade não justifica para o escopo atual |
| Tela própria de auditoria | PocketBase já loga; UI dedicada não vale o esforço agora |
| Multi-tenancy ("vários Alex" no mesmo PB) | Single-tenant por design — operação Weuker é isolada |
| API pública / endpoint para terceiros | Operação interna apenas |
| Refactor da geração OpenAI no Express | Não toca persistência; fora do escopo da migração |
| Migrar app do Weuker (`YesMonetize/prompt-factory`) | Operação separada — não compartilha dados nem código |
| PWA / offline / optimistic UI em toda parte | Não é pain point e adiciona complexidade |
| Self-service signup | Admin (Alex) cria usuários via PB admin UI; signup público é vetor de risco |
| Real-time em todas as páginas | Só ProductionQueue tem pain point real; resto é fetch-on-mount |
| TanStack Query / Zustand / SWR | PB SDK + LocalAuthStore + `getFullList` são suficientes; layer extra invalida cache do realtime |

## Traceability

Which phases cover which requirements. Validated by roadmapper 2026-05-24.

| Requirement | Phase | Status |
|-------------|-------|--------|
| INFRA-01 | Phase 1 | Pending |
| INFRA-02 | Phase 1 | Pending |
| INFRA-03 | Phase 1 | Pending |
| INFRA-04 | Phase 1 | Pending |
| INFRA-05 | Phase 1 | Pending |
| INFRA-06 | Phase 1 | Pending |
| INFRA-07 | Phase 1 | Resolved (no CF Access) |
| INFRA-08 | Phase 1 | Pending |
| SCHEMA-01 | Phase 1 | Pending |
| SCHEMA-02 | Phase 1 | Pending |
| SCHEMA-03 | Phase 1 | Pending |
| SCHEMA-04 | Phase 1 | Pending |
| SCHEMA-05 | Phase 1 | Pending |
| SCHEMA-06 | Phase 1 | Pending |
| SCHEMA-07 | Phase 1 | Pending |
| SCHEMA-08 | Phase 1 | Complete |
| AUTH-01 | Phase 2 | Pending |
| AUTH-02 | Phase 2 | Pending |
| AUTH-03 | Phase 2 | Pending |
| AUTH-04 | Phase 2 | Pending |
| AUTH-05 | Phase 2 | Pending |
| AUTH-06 | Phase 2 | Pending |
| AUTH-07 | Phase 2 | Pending |
| DATA-01 | Phase 3 | Pending |
| DATA-02 | Phase 3 | Pending |
| DATA-03 | Phase 3 | Pending |
| DATA-04 | Phase 3 | Pending |
| DATA-05 | Phase 3 | Pending |
| DATA-06 | Phase 3 | Complete |
| MIGR-01 | Phase 4 | Pending |
| MIGR-02 | Phase 4 | Complete |
| MIGR-03 | Phase 4 | Complete |
| MIGR-04 | Phase 4 | Complete |
| MIGR-05 | Phase 4 | Pending |
| ROLES-01 | Phase 5 | Complete |
| ROLES-02 | Phase 5 | Complete |
| ROLES-03 | Phase 5 | Complete |
| ROLES-04 | Phase 5 | Complete |
| ROLES-05 | Phase 5 | Complete |
| ROLES-06 | Phase 5 | Complete |
| ROLES-07 | Phase 5 | Complete |
| ROLES-08 | Phase 5 | Complete |
| ROLES-09 | Phase 5 | Complete |
| ROLES-10 | Phase 5 | Complete |
| RT-01 | Phase 6 | Complete |
| RT-02 | Phase 6 | Complete |
| RT-03 | Phase 6 | Complete |
| RT-04 | Phase 6 | Pending |
| OPS-01 | Phase 7 | Complete |
| OPS-02 | Phase 7 | Complete |
| OPS-03 | Phase 7 | Deferred → next milestone (B-04) |
| OPS-04 | Phase 7 | Complete |
| OPS-05 | Phase 7 | Complete |
| CFA-01 | Phase 8 | Resolved (Phase 8, 2026-05-26) |
| CFA-02 | Phase 8 | Resolved (Phase 8, 2026-05-26) |
| CFA-03 | Phase 8 | Resolved (Phase 8, 2026-05-26) |

**Coverage (v1):**
- v1 requirements: 56 total
- Mapped to phases: 56
- Unmapped: 0 ✓

### Milestone v2 Traceability

Filled by roadmapper 2026-06-03.

| Requirement | Phase | Status |
|-------------|-------|--------|
| FLOW-01 | Phase 11 | Done (code) — pending deploy |
| FLOW-02 | Phase 11 | Done (code) — pending deploy |
| FLOW-03 | Phase 11 | Done (code) — pending deploy |
| FLOW-04 | Phase 11 | Done (code) — pending deploy |
| FLOW-05 | Phase 11 | Pending (deploy) |
| ENG-01 | Phase 12 | Complete (D-02 — manter [3,4], verificado ao vivo 2026-06-03) |
| ENG-02 | Phase 12 | Complete |
| ENG-03 | Phase 12 | Complete |
| SLOT-01 | Phase 13 | Complete |
| SLOT-02 | Phase 13 | Complete |
| SLOT-03 | Phase 13 | Complete |
| SLOT-04 | Phase 13 | Complete |
| TIME-01 | Phase 14 | Complete |
| TIME-02 | Phase 14 | Complete |
| TIME-03 | Phase 14 | Complete |
| CAT-01 | Phase 15 | Pending |
| CAT-02 | Phase 15 | Pending |
| CAT-03 | Phase 15 | Pending |
| CAT-04 | Phase 15 | Complete |
| CAT-05 | Phase 15 | Pending |
| COH-01 | Phase 16 | Complete |
| COH-02 | Phase 16 | Complete |
| COH-03 | Phase 16 | Complete |
| COH-04 | Phase 16 | Complete |
| COH-05 | Phase 16 | Complete |

**Coverage (v2):**
- v2 requirements: 25 total
- Mapped to phases: 25
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-24*
*Last updated: 2026-05-24 after SPEC §6.2 / §6.3 resolution (grey-cloud, no CF Access, MFA on superuser, scenarios shared)*
*Last updated: 2026-05-26 after Phase 8 closeout (CFA-01/02/03 resolved; §6.6 — REMOVED)*
