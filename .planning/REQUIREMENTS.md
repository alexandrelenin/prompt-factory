# Requirements: prompt-factory-db — Milestone v3.0

**Defined:** 2026-06-11
**Core Value:** Dados do Alex precisam viver fora do browser — e a v3 acelera o loop diário de produção solo, diversifica a geração e fecha os débitos de infra.

Fontes: 3 demandas do Alex + varredura guiada tela-a-tela (15 dossiês + DECISIONS.md) + pesquisa (STACK/FEATURES/ARCHITECTURE/PITFALLS/SUMMARY).

## v3 Requirements

### PROD — Fluxo de produção (Queue, Calendar, Dashboard)

- [x] **PROD-01**: Usuário copia os próximos 5 prompts do filtro ativo (página+data) com um clique na Production Queue — ordenados por horário, formato Flow agent (reuso do `buildMarkdown`), contagem real se <5 disponíveis
- [x] **PROD-02**: Prompts copiados em lote são marcados com `copied_for_flow_at` no PocketBase (sincroniza entre devices) e exibem badge "Copiado"
- [x] **PROD-03**: Toda cópia para clipboard trata erro (await + try/catch + toast); status nunca avança se a cópia falhou; texto pré-computado antes do clique (Safari user-gesture)
- [x] **PROD-04**: Status de `generated_prompts` unificado em enum canônico nas 3 telas (Queue/GeneratedPrompts/Calendar) com migration dos valores legados
- [x] **PROD-05**: "Marcar tudo postado" pede confirmação simples
- [x] **PROD-06**: Queue exibe indicador de realtime (⚡ ao vivo / 🔴 offline) com polling de fallback quando o WebSocket cai
- [x] **PROD-07**: `generated_prompts` com paginação server-side e atualização otimista (sem refetch total a cada mutação)
- [x] **PROD-08**: Calendar navegável (clique no dia → Queue filtrada), meta correta (só páginas ativas, status canônico, filtro de owner) e realtime
- [x] **PROD-09**: Dashboard correto e ampliado: "hoje" em fuso local (fix UTC), slots lidos de `posting_slots` com indicador correto, filtro server-side, bloco "próximos 5 a copiar", badge de pool de falas, bloco competitor_refs

### SPK — Falas: tracking de uso + CTA interativo

- [x] **SPK-01**: Fala usada é marcada (`last_used_at` + `use_count` em `speeches`) e nunca mais é sorteada — dedup GLOBAL (qualquer página/persona), cross-session, em todos os paths de geração (bulk páginas, persona-only, manual/random)
- [x] **SPK-02**: Histórico existente é backfilled a partir de `generated_prompts.speech_id` na migration
- [x] **SPK-03**: Antes de gerar, o sistema calcula o pool disponível; se insuficiente para a rodada, exibe aviso bloqueante com confirmação ("X falas únicas para Y prompts — repetir?")
- [x] **SPK-04**: Falas IA geradas na rodada atual têm prioridade máxima de uso; o resto do pool segue "nunca usada primeiro, mais antiga primeiro"; sem dedup furado cross-página na mesma rodada
- [x] **SPK-05**: Campo `cta_type` em `speeches` (pergunta_ab, opiniao_direta, experiencia, desafio) + SYSTEM_PROMPT gera falas com CTA embutido variado, peso menor em "desafio" (te atreves), sem keyword-CTAs
- [x] **SPK-06**: Tela Speeches mostra banner de pool disponível com atalho "Gerar mais com IA"; categoria "pega" aparece nos filtros
- [x] **SPK-07**: GeneratedPrompts exibe/filtra a fala usada (speech_id) para auditoria

### VAR — Variação de geração (cenas, câmera, legenda)

- [x] **VAR-01**: Campo `scenario_type` (solo / situational_character / vehicle / movement) na collection `scenarios`, exposto no modal e no filtro da tela, consumido pelo engine
- [x] **VAR-02**: Engine garante quota leve de variação: 1–2 dos 5 prompts diários com cena não-solo, com fallback gracioso se o catálogo do arquétipo não tiver
- [x] **VAR-03**: Catálogo re-tageado (~330 cenas classificadas por scenario_type via IA + revisão do Alex) + ~20–30 cenas novas de movimento/veículo/situacional por arquétipo
- [x] **VAR-04**: Cenas situacionais suportam "quem fala" (main | companion) — a filha fala algo, a mãe dá conselho — e o prompt Veo3 atribui a fala ao personagem certo, com descrição mínima do secundário (anti identity-drift)
- [x] **VAR-05**: Campo `camera_type` em `technical_specs` (standard/companion/dialogue/walk/vehicle) + engine seleciona a spec compatível com o scenario_type sorteado (elimina acoplamento por substring de nome; cameraStyle entra no prompt)
- [x] **VAR-06**: Legenda separada do texto do prompt (campo `caption` no retorno do engine e em `generated_prompts`)

### ENG — Motor unificado

- [x] **ENG-04**: `generateRandomPrompt` delega para `generateSlotPrompt` — coerência v2 completa no path manual/random; escolha manual conflitante gera AVISO (não bloqueia)
- [x] **ENG-05**: Random Generate usa `posting_slots` do PB (intensidade/emoção/formalidade do slot mais próximo) em vez da hora do relógio, reusando dados já carregados (sem 6 fetches por clique)
- [x] **ENG-06**: Legenda IA opcional no path manual (toggle; template como fallback)

### REF — Referências de concorrentes

- [x] **REF-01**: Script de refresh do `competitor-style-guide.json` a partir dos `competitor_refs` do PB, rodando via cron no druska (B-02 — substitui o style-guide congelado de mai/2026)
- [x] **REF-02**: Novidades do gerador de prompts do Weuker analisadas (diff do repo, como quick 260610) e importadas as que fizerem sentido — incluindo o estudo de concorrentes dele

### OPS — Infra e débitos

- [ ] **OPS-03**: Backup off-host — rsync do zip gerado por `POST /api/backups` (não o data.db vivo) druska → artur via systemd timer com SSH sem senha (B-04)
- [ ] **RT-02**: Realtime visual funciona no browser em prod — fix Cloudflare (sequência: compression rule p/ `text/event-stream` → disableChunkedEncoding no cloudflared → HTTP/3 off → grey-cloud) verificado end-to-end (B-05)
- [x] **OPS-05**: API Express com Bearer token interno (middleware) + Structured Outputs (json_schema) nos endpoints captions/scenarios/outfits
- [→] **OPS-06**: `.planning/` movido para o repo do app — **DEFERIDO v4** (spike 2026-06-12 atrito ALTO; decisão Alex; D-13 aplicado, nada bloqueado)

### FIX — Hardening sistêmico (achados da varredura)

- [x] **FIX-01**: EmptyState não esconde mais o botão de criação em nenhuma tela (Pages, Personas, TechnicalSpecs, Slots, Speeches-filtro)
- [x] **FIX-02**: Campo `archetype` presente nos formulários de Personas (CRÍTICO — edit hoje apaga o arquétipo), Scenarios e Outfits
- [x] **FIX-03**: Edits enviam payload limpo (só campos do form) e todos os saves/deletes têm guard de duplo-clique + loading state
- [x] **FIX-04**: Erros inline limpam (timeout/dismiss/reabertura) e confirmações usam modal estilizado (fim do window.confirm)
- [x] **FIX-05**: Saves de lote com chunking/allSettled + contagem "X de Y salvos" (Bulk, Speeches, Scenarios, Outfits — inclui código IA sem colisão)
- [x] **FIX-06**: Delete de página avisa dependências ("X prompts, Y na fila") antes de confirmar; órfãos preservados
- [x] **FIX-07**: Outfits com filtro/busca por arquétipo + badge de arquétipo no card
- [x] **FIX-08**: Slots: botão reativar, ordenação por horário, validação 1–4, alerta de emotion_categories vazio
- [x] **FIX-09**: Auth: authRefresh reativo, 401 via navegação React (sem hard reload — protege bulk em andamento), role reativo, validação de campos
- [x] **FIX-10**: Bulk/telas: validação de range de datas, feedback no copyOne, labels do modal, preview/data do modal da Queue, dead code removido (exportAllAsMarkdown, matchedOutfits, imports mortos), títulos pt-BR, semana iniciando na segunda no Calendar

## Future Requirements (v4+)

- **FUNC-01**: Fluxo de atribuição de páginas a funcionário (carry-forward UAT Phase 5; SPEC §6.4)
- **REF-03**: Implementação do re-scrape próprio via Apify (relatório GO-com-ressalvas entregue em `.planning/research/RESCRAPE-VIABILITY.md`; validar campo transcript antes)
- **PERF-01**: Paginação server-side de `speeches` (quando catálogo >5k)
- **SLOT-05**: Slots por página (horários próprios por página)
- **AUTH-V3**: Troca de senha no app / reset por email (SMTP)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Trabalho de funcionário (atribuição de páginas) | Alex opera sozinho na v3; decidido 2026-06-11 |
| Implementação do re-scrape (B-03) | Escopo era só viabilidade — relatório entregue; GO/NO-GO pós-v3 |
| Migrar endpoints IA para Claude API | OpenAI mantido no runtime; cargas de catálogo via subagentes Claude no dev |
| Fluxo refs→falas ("adaptar como fala") | Catálogos permanecem separados; refs são insumo da IA |
| time_bucket override no modal de Slots | Derivação por horário cobre todos os casos atuais |
| Múltiplas personas por página | Variação modelada na cena (VAR-04) |
| Cascade delete de páginas | Avisar+confirmar preserva histórico (FIX-06) |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| PROD-01 | 18 | Complete |
| PROD-02 | 17 | Complete |
| PROD-03 | 18 | Complete |
| PROD-04 | 17 | Complete |
| PROD-05 | 18 | Complete |
| PROD-06 | 18 | Complete |
| PROD-07 | 18 | Complete |
| PROD-08 | 18 | Complete |
| PROD-09 | 18 | Complete |
| SPK-01 | 19 | Complete |
| SPK-02 | 17 | Complete |
| SPK-03 | 19 | Complete |
| SPK-04 | 19 | Complete |
| SPK-05 | 19 | Complete |
| SPK-06 | 19 | Complete |
| SPK-07 | 19 | Complete |
| VAR-01 | 20 | Complete |
| VAR-02 | 20 | Complete |
| VAR-03 | 20 | Complete |
| VAR-04 | 20 | Complete |
| VAR-05 | 20 | Complete |
| VAR-06 | 17 + 21 | Complete |
| ENG-04 | 21 | Complete |
| ENG-05 | 21 | Complete |
| ENG-06 | 21 | Complete |
| REF-01 | 22 | Complete |
| REF-02 | 23 | Complete |
| OPS-03 | 22 | Pending |
| RT-02 | 22 | Pending |
| OPS-05 | 22 | Complete |
| OPS-06 | 22→v4 | Deferred v4 (spike atrito ALTO, Alex 2026-06-12) |
| FIX-01 | 18 + 20 + 24 | Complete |
| FIX-02 | 20 + 24 | Complete |
| FIX-03 | 24 | Complete |
| FIX-04 | 24 | Complete |
| FIX-05 | 19 + 20 + 24 | Complete |
| FIX-06 | 24 | Complete |
| FIX-07 | 24 | Complete |
| FIX-08 | 24 | Complete |
| FIX-09 | 24 | Complete |
| FIX-10 | 18 + 19 + 24 | Complete |

**Coverage:**
- v3 requirements: 35 total
- Mapped to phases: 35/35 ✓
- Unmapped: 0

---
*Requirements defined: 2026-06-11*
*Last updated: 2026-06-11 — traceability preenchida pelo roadmap v3.0 (Phases 17–24)*
