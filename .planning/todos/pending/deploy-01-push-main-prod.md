---
id: deploy-01-push-main-prod
created: 2026-09-25
source: decisão do Alex (2026-09-25)
priority: medium
---

# TODO-DEPLOY-01 — push em `main` = deploy em prod

**Status:** aberto, **não implementado**. Hoje o push em `main` deploya só o staging (druska); a prod
(Contabo) é deploy manual via API/UI do Coolify, subindo o `main` HEAD do momento.

**Direção:** trabalhar direto em prod. O app não é sensível a ponto de exigir staging→prod.

## Decisões a tomar

1. **Gatilho da prod** (app `marv90lu59ix8894wbjzqaqe`, Coolify do Contabo `https://coolify.readclarito.com`):
   - **(a)** GitHub App / webhook do Coolify do Contabo apontando para o app. Hoje a prod não tem
     GitHub App (usa deploy key, `private_key_id=2`) e nenhum webhook chega nela.
   - **(b)** GitHub Action no push de `main` chamando a API do Contabo
     (`GET /api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe`, bearer do token do Contabo).
2. **`.github/workflows/release.yml`**: hoje chama a API de deploy da prod a cada push de tag `v*`,
   com os secrets `COOLIFY_CONTABO_TOKEN`, `COOLIFY_CONTABO_URL`, `COOLIFY_PROMPTFACTORY_UUID`,
   de estado desconhecido (podem estar vencidos: os tokens do Coolify foram regenerados em 2026-07-15).
   Apagar, reaproveitar como gatilho (b) trocando `on: push: tags` por `on: push: branches: [main]`,
   ou manter. Conferir com `gh secret list -R alexandrelenin/prompt-factory` antes.
3. **Staging no druska** (app `nlcuerhphhsx5colix4qteam`): o push em `main` hoje também o deploya,
   via GitHub App (invisível em `gh api repos/.../hooks`). Decidir se é desligado (auto-deploy off no
   Coolify do druska) ou mantido em paralelo à prod.
4. **Push OU API, nunca os dois** continua valendo. Com o gatilho ligado, depois de um push não se
   chama a API no mesmo ciclo; build falhou, pushe de novo (`--allow-empty`).

## Checklist ao implementar

- [ ] Escolher (a) ou (b) e ligar o gatilho da prod
- [ ] Resolver o `release.yml` (e os secrets)
- [ ] Decidir o destino do staging
- [ ] Um push de teste: conferir na fila do Contabo (`application_id='6'`) que saiu **um** deploy só
- [ ] Atualizar `CLAUDE.md` (seções Deploy e TODO) e `docs/ESTADO.md` §6
- [ ] Marcar `docs/plans/001-tag-gating-prod.md` como superado
