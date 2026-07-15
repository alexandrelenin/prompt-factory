# 30-05 SUMMARY — Deploy + infra + smoke E2E

**Plan:** 30-05 (autonomous: false — driven by orchestrator, Alex aprovou "vc dirige tudo")
**Status:** ✓ Complete
**Date:** 2026-06-13

## O que foi feito

Tasks T1–T4 do plano, todas dirigidas pelo orquestrador (Alex pediu para dirigir tudo, incluindo a infra).

### T1 — Update rule do generated_prompts (verificado, sem mudança)
- A conta `smoke@example.com` (collection `users`, role=admin, id `kjil2tx153394vl`) **é owner dos 786 `generated_prompts`** de staging (verificado via API). Logo a update rule por owner já permite o PATCH do Express autenticado como essa conta — **rule não alterada**.
- Pre-check do filtro de pendentes: ver "Bug encontrado" abaixo.

### T2 — Env vars PB_REVIEWER no Coolify
- `PB_REVIEWER_EMAIL=smoke@example.com` e `PB_REVIEWER_PASSWORD` adicionadas ao app `prompt-factory` (id 11) via `php artisan tinker` no container `coolify` (a API do Coolify é inacessível deste host por Cloudflare — DB stores values encrypted, então usei o Eloquent model que encripta corretamente). `is_runtime=true, is_buildtime=false`. Verificado que decriptam e foram injetadas no novo container.

### T3 — Migration 1700000016 no PB staging
- `scp` → druska → `docker cp` para o container PB `s85n1n1l759rw79ochoq813f-095000000000` em `/app/pb_migrations/` → `docker restart`.
- Log: `score_threshold added` + `singleton not found — creating` + `singleton seeded/updated` + `applied`.
- Singleton verificado: `enabled=false→true (via UI), score_threshold=7, generation_types=["speeches","captions"], max_repetition_days=7, forbidden_words=[], provider_id=''`.

### T4 — Deploy app + smoke E2E
- `git push origin main` (app repo) → Coolify webhook → novo container na imagem `c64a5ab` (~2min), app HTTP 200, env vars injetadas.
- Smoke (ao vivo em `staging-prompt-factory.readclarito.com`):
  - **A** ✓ rota `/ai-reviewer` carrega; nav item "Revisor IA" (adminOnly).
  - **B** ✓ toggle + threshold + forbidden_words salvam no PB (`enabled=true, forbidden_words=["puta","idiota"], score_threshold=7`).
  - **D** ✓ botão "Revisar pendentes" → endpoint revisou **20 itens** (cap perPage=20): 20 aprovados (score 7–8, `pass=true`), justificativas reais em espanhol do LLM via OpenAI fallback (`[provider] no active provider for type=review — using OpenAI fallback`). **Primeira escrita Express→PB** confirmada (PATCH dos campos reviewer_*).
  - **E** ✓ badges: 20 "Aprovado (X/10)", 766 "Não revisado" (sutil), **zero "Rejeitado (0/10)"** — confirma o fix do discriminador.
  - **F** ✓ BulkGenerator carrega sem erros de console; server.js saudável (geração intacta).
  - **C** — checagem determinística no save (client): código deployado + unit-tested + double-check server-side provado pelo endpoint; não disparada ao vivo (conteúdo de teste não contém as palavras proibidas; evitei rejeitar dados reais em massa).

## Bug encontrado e corrigido durante a execução (deviation)

**Discriminador "revisado vs não-revisado" — commit `c64a5ab` (app repo).**
- O código (Plans 03/04) usava `reviewer_score === null` como "não revisado". Mas nos 786 registros pré-existentes o PocketBase armazena **zero-values**: `reviewer_score=0`, `reviewer_pass=false`, `reviewer_reason=""` (não null). Verificado via API antes do deploy.
- Consequência: o filtro `reviewer_score=null` do endpoint retornava **0** (o botão devolveria `reviewed:0` silenciosamente) **e** os badges marcariam todos os 766 não-revisados como "Rejeitado (0/10)".
- Fix: discriminador robusto = **`reviewer_reason` não-vazio = revisado**. Aplicado em `api/server.js` (filtro `reviewer_reason = ""`), `GeneratedPrompts.jsx` e `ProductionQueue.jsx` (lógica de badge). Confirmado ao vivo (pre-check 786 pendentes; badges corretos).
- Isto é exatamente o risco que o plan-checker sinalizou (Blocker 1 / Q2) e que foi pego por verificar contra dados reais antes do deploy.

## Estado deixado no staging
- Revisor **enabled=true** com `forbidden_words=["puta","idiota"]`, threshold 7. 20 itens revisados (aprovados). 766 ainda pendentes.
- (Opcional) desligar o toggle ou limpar os 20 reviewer_* se quiser staging "limpo" — é dado de teste.

## Commits
- App repo (prompt-factory): `c64a5ab` (fix discriminador) — além dos commits das waves 1-2.
- Migration deployada no PB staging (não é commit — docker cp).
- Promoção a produção (tag vX.Y.Z) fica para quando Alex decidir.

## Self-Check: PASSED
Migration aplicada + singleton; env vars no Coolify; app deployado; smoke A,B,D,E,F ao vivo; bug do discriminador corrigido e verificado. Pendência conhecida: promoção a prod (manual, decisão do Alex).
