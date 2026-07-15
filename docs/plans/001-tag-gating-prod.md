# Handoff: tag-gating da produção (Contabo)

**Status:** PARQUEADO (desenhado, não implementado) — 2026-07-15
**Por quê:** decisão de focar em trabalho urgente; retomar numa próxima etapa.
**Atualização 2026-07-15:** o **blocker do token API foi RESOLVIDO** (tokens regenerados nos dois hosts, root, funcionando — ver `prompt-factory-deploy-wiring-reality`). **L2 agora é viável.** Deploys via API já são o caminho padrão (inclusive prod foi promovida via API sem downtime).

## Contexto verificado (2026-07-15, nos bancos do Coolify)

- **Staging (druska)** — app `nlcuerhphhsx5colix4qteam` (`staging-prompt-factory.readclarito.com`): **auto-deploy por webhook** no push de `main`. O único webhook do repo `alexandrelenin/prompt-factory` aponta pra `coolify.institutosintonia.com.br` (= druska).
- **Produção (Contabo)** — app `marv90lu59ix8894wbjzqaqe` (`prompt-factory.readclarito.com`): `git_branch=main`, `git_commit_sha=HEAD`, `is_auto_deploy_enabled=t`, deploy-key `private_key_id=2`, **sem GitHub App**. **Nenhum webhook chega nele.** Todos os deploys são `is_api=t` — via API/UI, cada um puxando o `main` HEAD. **Tags `v1.0.x` NÃO disparam nada.** Prod roda `d564a61` desde 2026-07-15 (promovida via API).
- ✅ **Blocker RESOLVIDO:** tokens da API regenerados (druska id 15, Contabo id 4, root). `curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" "https://coolify.readclarito.com/api/v1/deploy?uuid=<uuid>"` já dispara deploy. Ler o token com `head -1`, nunca `cat`.
- 🚨 **Motivador extra:** o webhook do druska pode **duplicar deploys** (1 push → 2 deploys concorrentes → corrida → app 503). Deploy via API é único/confiável. Isso reforça migrar prod (e talvez staging) pra API-only.

## A ideia central

Prod deixa de seguir `main` HEAD e passa a ficar **pinada ao commit de uma tag**, via o campo `git_commit_sha` (que, quando setado, o Coolify faz checkout no lugar do branch HEAD).

```
main HEAD ──(webhook)──► STAGING (druska)          [inalterado, automático]
   │  validou?
   └─ git tag vX.Y.Z && git push origin vX.Y.Z
        └─ promote: Contabo.git_commit_sha = SHA(vX.Y.Z) → deploy → prod = a tag exata
```
Rollback = re-promover a tag anterior.

## Três níveis (escolher na retomada)

| Nível | Pina o commit | Dispara deploy | Pronto hoje? |
|---|---|---|---|
| **L1 — runbook manual** | campo "Commit SHA" na UI do Coolify | botão Deploy na UI | ✅ sim (zero infra) |
| **L2 — script `promote-prod.sh`** | API `PATCH` (ou UPDATE no DB via SSH) | `GET /api/v1/deploy?uuid=` | ✅ **desbloqueado** (token OK) |
| **L3 — GitOps (branch `production`)** | Contabo trackeia `production` | `git push origin vX.Y.Z^{}:production` + webhook novo no Contabo | ❌ precisa criar webhook + branch |

**Recomendação:** **L2** agora (token funciona) — um `deploy/promote-prod.sh vX.Y.Z` que resolve tag→SHA, seta `git_commit_sha` (via API `PATCH` ou UPDATE no `coolify-db`), dispara `GET /api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe`, e valida. L3 só se quiser GitOps puro.

## Guardrails a implementar
- Recusar promover se a tag não existe no `origin` ou seu commit **não é ancestral de `origin/main`** (garante passagem por staging).
- Antes de deployar, mostrar `git log <tag-prod-atual>..<nova-tag>` (o que vai subir).
- Registrar a tag viva em `deploy/PROD-RELEASES.md`.

## Primeiros passos na retomada
1. Decidir L2 (recomendado) vs L3.
2. ~~Regenerar token~~ — **já feito** (token Contabo id 4 funciona; `GET /api/v1/applications` = 200).
3. Confirmar se o Coolify 4.1.2 expõe `git_commit_sha` no `PATCH /api/v1/applications/{uuid}` (senão, fallback: UPDATE no `coolify-db` via SSH — tenho acesso).
4. Implementar `deploy/promote-prod.sh` + guardrails.
5. **Atualizar o `/home/alex/projects/CLAUDE.md`** (seção "Uso e Fluxo de Deploy") pra descrever o novo fluxo tag-gated como o real.

Ref: memória `prompt-factory-deploy-wiring-reality`.
