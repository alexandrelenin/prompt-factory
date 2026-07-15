# Handoff: tag-gating da produção (Contabo)

**Status:** PARQUEADO (desenhado, não implementado) — 2026-07-15
**Por quê:** decisão de focar em trabalho urgente; retomar numa próxima etapa.

## Contexto verificado (2026-07-15, nos bancos do Coolify)

- **Staging (druska)** — app `nlcuerhphhsx5colix4qteam` (`staging-prompt-factory.readclarito.com`): **auto-deploy por webhook** no push de `main`. O único webhook do repo `alexandrelenin/prompt-factory` aponta pra `coolify.institutosintonia.com.br` (= druska).
- **Produção (Contabo)** — app `marv90lu59ix8894wbjzqaqe` (`prompt-factory.readclarito.com`): `git_branch=main`, `git_commit_sha=HEAD`, `is_auto_deploy_enabled=t`, deploy-key `private_key_id=2`, **sem GitHub App**. **Nenhum webhook chega nele.** Todos os deploys são `is_api=t` — manuais via API/UI, cada um puxando o `main` HEAD. **Tags `v1.0.x` NÃO disparam nada.** Prod hoje roda `2be2d20` (main untagged, deploy de 2026-07-09).
- ⚠️ **Blocker de automação:** token da API do Coolify Contabo (`~/.secrets/coolify-contabo.token`) retorna **401** (revogado/inválido) — igual ao do druska. Sem token válido, não dá pra automatizar via API.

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
| **L2 — script `promote-prod.sh`** | API `PATCH` (ou UPDATE no DB via SSH) | `POST /api/v1/deploy` | ❌ precisa do token API consertado |
| **L3 — GitOps (branch `production`)** | Contabo trackeia `production` | `git push origin vX.Y.Z^{}:production` + webhook novo no Contabo | ❌ precisa criar webhook + branch |

**Recomendação:** L1 como runbook agora (`deploy/promote-prod.md`) + L2 quando o token voltar. L3 só se quiser GitOps puro.

## Guardrails a implementar
- Recusar promover se a tag não existe no `origin` ou seu commit **não é ancestral de `origin/main`** (garante passagem por staging).
- Antes de deployar, mostrar `git log <tag-prod-atual>..<nova-tag>` (o que vai subir).
- Registrar a tag viva em `deploy/PROD-RELEASES.md`.

## Primeiros passos na retomada
1. Decidir L1/L2/L3.
2. Se L2: regenerar o token na UI do Coolify Contabo → salvar em `~/.secrets/coolify-contabo.token` → confirmar `GET /api/v1/applications` = 200.
3. Confirmar se o Coolify 4.1.2 expõe `git_commit_sha` no `PATCH /api/v1/applications/{uuid}` (senão, fallback: UPDATE no `coolify-db` via SSH).
4. Implementar o mecanismo escolhido + guardrails.
5. **Atualizar o `/home/alex/projects/CLAUDE.md`** (seção "Uso e Fluxo de Deploy") pra descrever o novo fluxo tag-gated como o real.

Ref: memória `prompt-factory-deploy-wiring-reality`.
