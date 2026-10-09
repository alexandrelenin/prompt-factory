## Projeto

**prompt-factory**: app React+Vite (front) + Express (API, Node 20) que gera prompts de vídeo/imagem e legendas em espanhol para Reels. Persistência em **PocketBase** (migração do localStorage concluída em 2026-06). O app **gera**; quem publica é o yesbot.

**Estado atual:** a fonte única é **`docs/ESTADO.md`** (cada fato com o comando que prova). Planos em `docs/plans/` e `.planning/` são histórico.

### Restrições

- **Operação só do Alex**: nada que misture dados ou usuários com a operação do Weuker (remote `weuker` tem push desabilitado de propósito).
- **Aprovação explícita do Alex antes de ação externa**: Coolify, subdomínio, Cloudflare, exposição pública, deploy de prod.
- Commits atômicos, fixes pontuais. Sem bundles grandes.
- `storage.js` mantém a API pública; as ~15 páginas dependem dela.

## Ambientes

| Ambiente | Domínio | uuid Coolify | id na fila |
|---|---|---|---|
| **prod app** (Contabo) | `https://prompt-factory.readclarito.com/prompt-factory/` | `marv90lu59ix8894wbjzqaqe` | `6` |
| **prod PB** (Contabo) | `https://prompt-factory-pb.readclarito.com` (`coollabsio/pocketbase:0.38.2`) | `liz97qc5hfu9gnvm12fk4qtd` | `5` |
| **staging app** (druska) | `https://staging-prompt-factory.readclarito.com/` (302 pro login = de pé) | `nlcuerhphhsx5colix4qteam` | `11` |
| **staging PB** (druska) | `https://staging-prompt-factory-pb.readclarito.com` | `s85n1n1l759rw79ochoq813f` | `12` |

- App serve sob base path **`/prompt-factory/`**. Container Express na porta 3050 (`Dockerfile` multi-stage: build Vite → Express servindo `public/`).
- `readclarito.com` é Cloudflare-proxied: chamadas de script precisam de `User-Agent` (Python-urllib toma 1010).
- **Domínios `*.institutosintonia.com.br` do app e do PB estão mortos (503)** desde a troca para `readclarito.com` (2026-06). Só o domínio mudou; prod nunca saiu do Contabo.
- PB separado por ambiente. `VITE_PB_URL` é **build-time** (vira `ARG` no Dockerfile); `PB_URL`, `OPENCODE_GO_API_KEY`, `PB_REVIEWER_*` são runtime. `PB_URL` do `.env` de prod é IP interno do container: de fora, use o domínio.
- **API de leitura** para os agentes: `https://prompt-factory.readclarito.com/api/v1` (contrato em **`docs/API.md`**). Chaves geradas na tela **Chaves de API** (`/api-keys`, coleção `api_keys`, só o hash). O servidor lê com o usuário de serviço `PB_API_EMAIL`/`PB_API_PASSWORD` (runtime). O JSON-legenda vive em `src/shared/manifest.js`, compartilhado com o botão da Fila.

## Deploy

Regras gerais do Coolify (push-OU-API, checar gatilho no banco, token, domínios em compose): ver **`~/projects/CLAUDE.md`**.

> **Direção (Alex, 2026-09-25): trabalhar direto em prod.** O app não é sensível a ponto de exigir staging→prod. O objetivo é "commit + push em `main` = deploy em prod", **mas isso ainda NÃO existe** (ver [TODO](#todo)). Hoje o push em `main` só deploya o **staging**; prod continua manual.

**Como está hoje (não mudou ainda):**

- **Staging: push em `main` deploya** (verificado 2026-09-07, `is_webhook=t`). O gatilho é um GitHub App, então o hook de repo `629427703` em `active=false` não quer dizer nada.
- **Prod: manual, pela API ou UI do Coolify do Contabo.** Sobe o **`main` HEAD do momento**, sem trava. Nenhum webhook chega na prod (todos os deploys são `is_api=t`). Não há pin de commit.
- **Push OU API, nunca os dois no mesmo ciclo** (vale para o staging hoje e para a prod quando o push passar a deployá-la). Os dois juntos geram 2 deploys concorrentes, que colidem na troca de container e deixam o app em 503 (15/07 e 20/07). Build do push falhou? Pushe de novo (`--allow-empty`), não chame a API.
- **Não pushe duas vezes em sequência.** Dois pushes com 20s de intervalo geraram 2 deploys do mesmo commit (07/09). Convergiu, mas foi sorte: espere o primeiro terminar.
- **Tag `v*`:** o Coolify não reage a ela, **mas `.github/workflows/release.yml` chama a API de deploy da prod em todo push de tag `v*`**. Se os secrets `COOLIFY_CONTABO_*` ainda estiverem no repo, empurrar tag = deploy de prod. Não empurre tag sem conferir.

```bash
# deploy de PROD (só com aprovação do Alex)
curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
  "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
# redeploy de STAGING (só se NÃO houve push neste ciclo)
curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-druska.token)" \
  "https://coolify.institutosintonia.com.br/api/v1/deploy?uuid=nlcuerhphhsx5colix4qteam"
# como os últimos deploys foram disparados (staging; prod = ssh contabo, id '6')
ssh alex@druska "docker exec coolify-db psql -U coolify -tAc \"SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='11' ORDER BY created_at DESC LIMIT 5\""
# saúde: 1 container + 200/302
ssh alex@druska "docker ps | grep nlcuerhphhsx5colix4qteam"
```

- Token: arquivo com o token na linha 1, **`head -1`, nunca `cat`**.

## TODO

### TODO-DEPLOY-01: dev (local) → prod, aposentando o druska

Decisão do Alex (2026-09-25), **não implementada**: parar de usar o druska como staging; fluxo passa a ser dev local → push em `main` → deploy em prod. Plano completo e checklist: **`.planning/todos/pending/deploy-01-push-main-prod.md`**. Resumo:

1. **Gatilho da prod**: (a) GitHub App/webhook do Coolify do Contabo no app `marv90lu59ix8894wbjzqaqe`; ou (b) GitHub Action no push de `main` chamando a API do Contabo.
2. **`release.yml`**: hoje tag `v*` = deploy de prod. Reaproveitar como (b) ou apagar. Secrets `COOLIFY_CONTABO_*` em estado desconhecido.
3. **Aposentar o staging do druska** (`nlcuerhphhsx5colix4qteam` + PB `s85n1n1l759rw79ochoq813f`): desligar primeiro o gatilho (GitHub App/auto-deploy), depois parar os apps, tirar as regras do túnel e o DNS.
4. **Dev local contra qual PB: DECISÃO PENDENTE** (PB local com seed vs. PB de prod).
5. **Tirar os crons do druska** (backup, off-site, refresh-style-guide). Estão falhando:
   - backup/off-site desde 2026-08-29: a senha do superuser de prod mudou em 2026-08-28 14:24Z e `~/.secrets/pb-promptfactory-superuser` do druska ficou com a antiga;
   - refresh desde 2026-06-14: `.env` instalado aponta para o domínio morto, e o `docker cp` vai para o container de staging, nunca para a prod.
   - ✅ **Feito em 2026-09-25 para o backup:** crons comentados no druska; o artur-1 puxa os `@auto_pb_backup_*.zip` do Contabo (rsync + chave `rrsync -ro`) e roda o drill local. Ver `deploy/backup/RUNBOOK.md`.
6. **Checklist pós-migração** no arquivo do TODO.

**Push OU API, nunca os dois** continua valendo depois da migração. O plano de tag-gating (`docs/plans/001-tag-gating-prod.md`) fica superado.

## PocketBase: regras que valem

- **Imagem pinada** (`coollabsio/pocketbase:0.38.2`), nunca `latest`: PB é pré-1.0 e quebra API entre minors. SDK JS `pocketbase@^0.27` casa com o server 0.38.
- Imagem coollabsio escuta na **8080** e o volume tem que montar em **`/app/pb_data`** (não `/pb/pb_data`, que é do exemplo upstream); fora dali os dados caem na camada efêmera do container.
- TLS termina no Traefik; PB serve HTTP puro. Healthcheck: `GET /api/health`.
- **Um único cliente** em `src/lib/pb.js`. `new PocketBase()` em outro lugar diverge o authStore.
- `pb.autoCancellation(false)` é intencional: com ela ligada, operações paralelas na mesma collection se cancelam e perdem dados em silêncio.
- Autorização mora nas **API rules** da collection, não em filtro no JS do cliente.
- Login diário do Alex é um `users` com `role=admin`, não `_superusers`: superuser ignora as API rules e não testa o controle de papel.
- `subscribe` em `useEffect` sempre com `unsubscribe` no cleanup.
- Superuser de prod para scripts: `~/.secrets/pb-superuser-prod.env` (exemplo de auth em `docs/ESTADO.md`).
- Migrations em `deploy/pocketbase/pb_migrations/`, rodar contra **os dois** bancos. Runbook: `deploy/pocketbase/README.md`; backup: `deploy/backup/RUNBOOK.md`.

## GSD

O `.planning/` (milestones v1–v4, até 2026-06) é do GSD. Para trabalho planejado em fases, use `/gsd-quick`, `/gsd-debug` ou `/gsd-execute-phase`.

Este arquivo **não tem marcadores `<!-- GSD:...-start/end -->` de propósito** (removidos em 2026-09-25): com os marcadores, o `generate-claude-md` do GSD substitui o que está entre eles pelo gerado a partir do `.planning/`; sem eles, só anexa seções novas no fim, que dá para apagar. Não recoloque os marcadores.
