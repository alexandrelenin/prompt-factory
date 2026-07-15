# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v3.0 — Fluxo de produção solo + variação de geração

**Shipped:** 2026-06-13
**Phases:** 9 (17–25) | **Plans:** 33 | **Tasks:** 54 | **Commits:** ~115

### What Was Built
- Loop diário de produção acelerado: copiar-próximos-5 no formato Flow agent com badge `copied_for_flow_at` sincronizado entre devices, status canônico (`generated/video_ready/posted/rejected`), realtime ⚡/🔴 com polling fallback, Calendar navegável e Dashboard com slots dinâmicos em fuso BR.
- Variação de geração: `scenario_type`/`camera_type` na UI e engine, quota non-solo 1–2/5, atribuição de fala ao acompanhante (`speaker=companion`) anti-identity-drift, spec de câmera compatível por enum (sem acoplamento por substring), 456 cenas re-tageadas.
- Tracking de falas com dedup global cross-session e CTAs variados (`cta_type`, peso menor em "te atreves").
- Motor unificado: `generateRandomPrompt` delega para `generateSlotPrompt`; legenda como campo independente (`caption`); PromptGenerator com dois textareas + toggle Legenda IA.
- Infra/API: backup off-host druska→artur-1 (cron 04:00, rotação 7+4), Bearer middleware + Structured Outputs na API Express, refresh semanal do competitor style-guide.
- Phase 25 (inserida): fechou os 4 gaps da auditoria (VAR-04/VAR-06 na costura write/display, PROD-04/FIX-04 parciais), verificados em prod.

### What Worked
- **Schema-first (Phase 17 concentra todas as migrations PB):** serializar o schema numa fase só eliminou conflitos de migration entre as fases v3 paralelas. 3 migrations idempotentes em prod, zero colisão.
- **Lock de sequência no engine (19→20→21):** as três fases tocam `promptEngine.js`; sequenciá-las evitou merge conflicts custosos em worktrees.
- **Paralelismo seguro:** Phase 22 (infra/server.js) e Phase 23 (repo irmão) rodaram em paralelo com as fases de feature sem overlap de arquivo.
- **Auditoria de milestone antes do close:** rodar `audit-milestone` pegou 2 features mortas na costura write/display (caption salvo mas nunca lido; speaker lido mas nunca escrito) que passaram pelas verificações por-fase. Phase 25 fechou antes de declarar "shipped".
- **Verificação em prod via chrome-devtools:** smoke admin ao vivo confirmou cada gap fechado em vez de confiar só em status de plano.

### What Was Inefficient
- **Costura write/display escapou das verificações por-fase:** VAR-04 e VAR-06 foram marcados completos quando só um lado (schema/engine) existia — o consumidor (UI read-back) faltava. Verificações por-fase confirmaram o que a fase tocou, não o round-trip end-to-end. Custou uma fase inteira (25) de remediação.
- **Status legado arrastado:** PROD-04 deixou cleanup de frontend "deferido" na migration 1700000012; o deferral nunca foi fechado até a Phase 25. Deferir cleanup sem ticket de fechamento vira débito invisível.
- **Extração automática de accomplishments ruidosa:** o `milestone.complete` puxou muitos "One-liner:"/"Status:" dos SUMMARY.md — exigiu curadoria manual da entrada do MILESTONES.md.

### Patterns Established
- **Deploy sem remote:** repo prompt-factory-db não tem origin; deploy de migrations via `docker cp` + `docker restart` do container PocketBase no druska (equivalente ao git push→Coolify). Tag de milestone é local-only.
- **Gate de aprovação humana em import (REF-02):** conteúdo de repo irmão (Weuker) passa por gate explícito do Alex antes de qualquer deploy; no-op (nada importado) é resultado válido e registrado.
- **Fase de fechamento de auditoria:** quando `audit-milestone` acha gaps na costura entre fases, inserir uma fase dedicada (25) que fecha os consumidores, em vez de reabrir fases originais.

### Key Lessons
1. **Verificar o round-trip, não só a ponta que a fase tocou.** Um campo de schema "completo" não vale nada se nenhuma tela lê de volta. Testar end-to-end (escrita → persistência → leitura → display) no critério de verificação.
2. **Deferral sem ticket de fechamento = débito invisível.** Todo "deferido para depois" precisa de um item rastreável ou um gap de auditoria o pega no fim.
3. **Rodar `audit-milestone` antes de `complete-milestone` paga.** Pegou 2 features mortas que as verificações por-fase não pegaram.
4. **Concentrar migrations numa fase de schema desbloqueia paralelismo seguro** sem risco de colisão de migration entre worktrees.

### Cost Observations
- Model mix: Opus nas decisões/auditorias/planejamento, Sonnet na execução das fases — conforme estratégia v3.
- Subagentes Claude para classificação/geração (re-tag de 456 cenas) em vez de gasto OpenAI.
- Notable: a Phase 25 (remediação) foi pequena (3 plans) porque a auditoria localizou exatamente os 4 pontos de costura — diagnóstico preciso barateia o fix.

---

## Milestone: v4.0 — Gestão de Inteligência Artificial

**Shipped:** 2026-06-14
**Phases:** 5 (26–30) | **Plans:** 15 | **Tasks:** 17 | **Requirements:** 24/24

### What Was Built
Camada de gestão de IA: prompts editáveis (`/ai-prompts`), multi-provider OpenAI-compat sem expor keys (`/ai-providers`), templates de exportação (`/export-templates`), e revisor LLM assíncrono (`/ai-reviewer` + `POST /api/review-pending`, 1ª escrita Express→PB). Publicado em staging + produção.

### What Worked
- **Verificar contra dados reais antes de publicar** pegou 2 bugs que grep/build/review não pegaram: discriminador `reviewer_score===null` (o PB guarda zero-values 0/false/"" em colunas opcionais de registros pré-existentes) e o loop de custo de LLM (itens saíam do pending com reason vazio → re-revisão infinita). Ambos corrigidos antes do deploy.
- **Dirigir a verificação eu mesmo** (chrome-devtools + API + SSH/docker) fechou 4/5 itens de UAT sem depender do Alex clicar.
- Fluxo de subagentes no plan-phase (researcher→pattern-mapper→planner→plan-checker, 2 iterações) entregou planos que o checker aprovou com correções pontuais.

### What Was Inefficient
- Desperdicei ~3 gerações OpenAI no UAT 27-1 por não saber que `getSystemPrompt` é **stale-while-revalidate** (a 1ª request após expiry retorna o valor velho). Macete salvo na memória `prompt-cache-stale-while-revalidate`: warm-up + 2ª request.
- A API do Coolify da druska é inacessível deste host (Cloudflare 000); env vars precisaram ir via `php artisan tinker`. A do Contabo funciona direto por IP:8000.

### Patterns Established
- Discriminador "estado decidido" em colunas opcionais do PB: usar a **vacuidade de um TextField** (`reviewer_reason = ""`), não null em Number/Bool.
- Deploy de prod (Contabo) = trigger manual via Coolify API (webhook do GitHub só atinge staging/druska); migration = docker cp + restart; env vars via tinker.

### Key Lessons
- Colunas opcionais novas em tabelas com dados legados = zero-values, não null. Sempre conferir o valor real armazenado.
- Features que fazem chamadas pagas precisam de invariante "todo item sai do loop com estado terminal" pra não re-processar.

### Cost Observations
- Modelo: orquestração Opus; executores/researcher/planner/checker em Sonnet.
- UAT + smoke gastaram ~$0.005 de OpenAI em staging (gerações pequenas + 40 reviews).

## Cross-Milestone Trends

### Process Evolution

| Milestone | Phases | Key Change |
|-----------|--------|------------|
| v1.0 | 1–10 | Migração localStorage→PocketBase; auth + roles + realtime + backup |
| v2.0 | 11–16 | Motor de coerência (horário/emoção/formalidade) + catálogo; audit-before-close pegou COH-04 morto |
| v3.0 | 17–25 | Fases paralelas com schema-first + lock de engine; audit-before-close pegou VAR-04/VAR-06 mortos → Phase 25 de remediação |

### Top Lessons (Verified Across Milestones)

1. **Audit-before-close pega features mortas que as verificações por-fase não pegam** — validado em v2.0 (COH-04 filtro de formalidade morto) e v3.0 (VAR-04/VAR-06 costura write/display). Padrão consolidado: sempre auditar antes de fechar milestone.
2. **Código correto + dado/consumidor ausente = feature morta em prod.** v2.0 COH-04 (engine certo, slots sem valor) e v3.0 VAR-06 (caption salvo, nenhuma tela lê) são o mesmo defeito em formas diferentes. Verificar o caminho completo do dado.
