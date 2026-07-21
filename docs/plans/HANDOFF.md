# HANDOFF — estado atual do prompt-factory

_Última atualização: 2026-07-21. Leia isto primeiro ao retomar. Fatos duráveis também estão na memória do Claude (`repo-topology-consolidated-single-repo`, `planning-methodology-decision`, `prompt-factory-deploy-wiring-reality`, `prefers-parking-ballooning-tangents`)._

## O que está no ar agora

- **Feature JSON-vídeos** (export estruturado na Production Queue) — **LIVE em produção** no commit `d564a61`. Staging e prod ambos saudáveis (200).
- Botões de export na Queue: **`MD-vídeos` · `JSON-legenda` · `JSON-vídeos`** (barra superior direita; habilitam com filtro aplicado).
- `JSON-vídeos`: 1 objeto por prompt `{codigo, titulo, persona, cenario, wardrobe, speech, technical, negative}`, ordenado por página → data → horário. `persona = @handle + descrição`; demais blocos extraídos do `final_prompt`. Lógica pura testada em `src/lib/exportUtils.js` (`parsePromptBlocks`, `buildPersonaField`, `buildVideosJson`) + `src/lib/personaText.js`. Testes: `node src/lib/__tests__/exportVideos.test.js`.
- **Code-review follow-ups (fases 29/30)** — **LIVE em prod** no commit `8a102bb` (deploy API do Contabo, 1m44s, raiz + `/prompt-factory/` 200; staging idem via webhook). Prod anterior `d564a61` **retido pra rollback**. Fixes: **WR-02** (setDefault fail-safe em `ExportTemplates.jsx`), **WR-04/29** (`handleCopy` async/await + caption via renderTemplate), **WR-05** (select value → `defaultTemplate?.id`), **WR-04/30** (janela de repetição em `server.js` conta só falas aprovadas — `reviewer_pass = true`). **WR-03** verificado sem mudança (config global por design D-13).

## Estrutura do projeto (mudou em 2026-07-15)

- **Repo único** `prompt-factory` (`git@github.com:alexandrelenin/prompt-factory.git`): app (`src/`, `api/`, `scripts/`) + `.planning/` (arquivo GSD, v1.0–v4.0, **read-only**) + `deploy/` (PocketBase) + `SPEC.md`/`SECURITY.md`.
- O antigo `prompt-factory-db` foi **consolidado aqui** e **arquivado (read-only) no GitHub**. Não empurrar lá.
- **Metodologia daqui pra frente: superpowers.** Planos novos em `docs/plans/NNN-slug.md` (não em `.planning/`, que é arquivo).

## Deploy (fluxo REAL — o CLAUDE.md antigo estava errado)

- **Staging (druska)** — ⚠️ **auto-deploy DESLIGADO desde 2026-07-20** (webhook `629427703` → `active=false`, por causa da corrida 503 duplicadora). **Staging agora é API-only, igual à prod** — dê push em `main` à vontade, mas o deploy do staging **não sai sozinho**; dispare pelo curl abaixo. App uuid `nlcuerhphhsx5colix4qteam`, `staging-prompt-factory.readclarito.com`.
- **Produção (Contabo)** — **NÃO** é por tag. Deploy manual via **API** puxando `main` HEAD. App uuid `marv90lu59ix8894wbjzqaqe`, `prompt-factory.readclarito.com`.
- **Disparar deploy (o jeito confiável):**
  ```bash
  # staging (druska)
  curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-druska.token)" \
    "https://coolify.institutosintonia.com.br/api/v1/deploy?uuid=nlcuerhphhsx5colix4qteam"
  # prod (Contabo)
  curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
    "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
  ```
  Tokens regenerados 2026-07-15 (root, funcionando). **Ler com `head -1`, nunca `cat`.**
- **Rollback prod:** a imagem `2be2d20` segue no Contabo. Setar `git_commit_sha=2be2d20` (via API PATCH ou UPDATE no coolify-db) e redeployar.
- 🚨 **Armadilha:** o webhook do druska pode **duplicar deploys** (1 push → 2 concorrentes → corrida → 503 sem container). **Deploy via API é único e seguro.** Ver CLAUDE.md.

## Threads abertas

| Thread | Estado | Onde |
|---|---|---|
| **Tag-gating da prod** | Desenhado, parqueado. **Blocker do token resolvido → L2 viável.** | `docs/plans/001-tag-gating-prod.md` |
| **1º uso real do JSON-vídeos em prod** | Observar; ajuste de formato é rápido | — |
| **Cenários de família ("+pessoas")** | ✅ **NO AR e verificado em prod.** 33 importados 2026-07-18; lote dia 30 confirmou **situational 10%** (de 0,1%), 2 com fala companion. Pareamento companion automático (Phase 20/VAR-05). **Concluído.** | `docs/plans/002-family-scenarios.md` (+`.draft.json`, `scripts/import-scenarios.py`) |
| **Roupas black-tie (variedade)** | ✅ **NO AR e verificado em prod 2026-07-20.** Banda `{formal, black-tie}` no slot 20h. Motor `6ca5f7f` (prod `a7d8861`); 17 outfits (**black-tie 0→11**, formal 10→16). Lote dia 30: **20h = 3 formal + 5 black-tie, zero smart-casual**; 2 posts black-tie eram cenas de família. **Concluído** (freq. ajustável por qtd de peças). | `docs/plans/003-black-tie-outfits.md` (+`.draft.json`, `scripts/import-outfits.py`) |
| **Lacunas de variedade do catálogo** | Revisão 17/07 (1.756 prompts): +pessoas ~1%, **black-tie 0**, 75 cenários sem `scenario_type`, 219 nunca usados. +pessoas e black-tie **resolvidos** (002/003). | memória `prompt-catalog-variety-gaps` |
| **Limpeza de catálogo (75/28/252)** | ✅ **APLICADO em prod 2026-07-20/21.** Gap A: nada (75 inativos). Gap B: 5 rancheiro c/ `dress_code`, 20 WKO* → inactive. Gap C=C2 curado: 126 cenários ganharam `archetype` (**0 estrandados**, era 126; pool 33→39-60/arch, magnata +82%). Aviação: 20 premium→magnata, lifestyle distribuído. 151 PATCHes via `backfill-catalog.py`. Falta só ver na saída (próximo lote). | `docs/plans/004-catalog-cleanup.md` (+`.map.json`, `scripts/backfill-catalog.py`) |
| **Promover follow-ups pra prod** | ✅ **Feito 2026-07-17** — prod em `8a102bb` (deploy API, 200). Rollback: `d564a61`. | HANDOFF §Deploy |
| **Desligar auto-deploy do webhook (staging)** | ✅ **FEITO** (verificado 2026-07-21). O webhook `629427703` (→ druska, evento `push`, **único** do repo) está `active=false` **desde 2026-07-20 15:59Z** — desligado ~37 min após a corrida 503 daquele dia (última entrega 15:22Z, push/200; **não** foi auto-desativação do GitHub, `last_response`=200). **Staging agora é API-only** (ver §Deploy). Reativar se precisar: `gh api repos/alexandrelenin/prompt-factory/hooks/629427703 -X PATCH -F active=true`. ⚠️ Coolify pode recriar/reativar o hook se você **re-salvar a config do source** no painel — reconferir depois de mexer lá. | HANDOFF §Deploy · CLAUDE.md (armadilha) |
| **GSD follow-ups diferidos** | **Feitos 2026-07-17** (WR-02/04/05 export, WR-04 revisor em `532e563`). Resta só os itens **Info** do todo 30 (escape de `persona_id`, `max_repetition_days` na UI, custo hardcoded gpt-4o-mini). | `.planning/todos/pending/29-*, 30-*` |
| **MODEL-04 UAT** | Bloqueado — precisa 2ª API key não-OpenAI | `.planning/` (v4.0) |

## Verificação rápida de saúde
```bash
curl -s -L -o /dev/null -w "%{http_code}\n" https://prompt-factory.readclarito.com/        # prod
curl -s -L -o /dev/null -w "%{http_code}\n" https://staging-prompt-factory.readclarito.com/ # staging
node src/lib/__tests__/exportVideos.test.js && npm run build                                 # testes + build
```
