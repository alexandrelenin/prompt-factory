# HANDOFF — estado atual do prompt-factory

_Última atualização: 2026-07-15. Leia isto primeiro ao retomar. Fatos duráveis também estão na memória do Claude (`repo-topology-consolidated-single-repo`, `planning-methodology-decision`, `prompt-factory-deploy-wiring-reality`, `prefers-parking-ballooning-tangents`)._

## O que está no ar agora

- **Feature JSON-vídeos** (export estruturado na Production Queue) — **LIVE em produção** no commit `d564a61`. Staging e prod ambos saudáveis (200).
- Botões de export na Queue: **`MD-vídeos` · `JSON-legenda` · `JSON-vídeos`** (barra superior direita; habilitam com filtro aplicado).
- `JSON-vídeos`: 1 objeto por prompt `{codigo, titulo, persona, cenario, wardrobe, speech, technical, negative}`, ordenado por página → data → horário. `persona = @handle + descrição`; demais blocos extraídos do `final_prompt`. Lógica pura testada em `src/lib/exportUtils.js` (`parsePromptBlocks`, `buildPersonaField`, `buildVideosJson`) + `src/lib/personaText.js`. Testes: `node src/lib/__tests__/exportVideos.test.js`.

## Estrutura do projeto (mudou em 2026-07-15)

- **Repo único** `prompt-factory` (`git@github.com:alexandrelenin/prompt-factory.git`): app (`src/`, `api/`, `scripts/`) + `.planning/` (arquivo GSD, v1.0–v4.0, **read-only**) + `deploy/` (PocketBase) + `SPEC.md`/`SECURITY.md`.
- O antigo `prompt-factory-db` foi **consolidado aqui** e **arquivado (read-only) no GitHub**. Não empurrar lá.
- **Metodologia daqui pra frente: superpowers.** Planos novos em `docs/plans/NNN-slug.md` (não em `.planning/`, que é arquivo).

## Deploy (fluxo REAL — o CLAUDE.md antigo estava errado)

- **Staging (druska)** — auto-deploy por **webhook** no push de `main`. App uuid `nlcuerhphhsx5colix4qteam`, `staging-prompt-factory.readclarito.com`.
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
| **Desligar auto-deploy do webhook (staging)** | A decidir — evita a corrida de vez, deploya só via API | CLAUDE.md (armadilha) |
| **GSD follow-ups diferidos** | Pendentes (WR-02..05 export; WR-04 revisor) | `.planning/todos/pending/29-*, 30-*` |
| **MODEL-04 UAT** | Bloqueado — precisa 2ª API key não-OpenAI | `.planning/` (v4.0) |

## Verificação rápida de saúde
```bash
curl -s -L -o /dev/null -w "%{http_code}\n" https://prompt-factory.readclarito.com/        # prod
curl -s -L -o /dev/null -w "%{http_code}\n" https://staging-prompt-factory.readclarito.com/ # staging
node src/lib/__tests__/exportVideos.test.js && npm run build                                 # testes + build
```
