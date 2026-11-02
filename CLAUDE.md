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
| ~~staging app/PB~~ (druska) | 🛑 **Aposentado em 22/10/2026**: apps `nlcuerhphhsx5colix4qteam` / `s85n1n1l759rw79ochoq813f` parados, auto-deploy desligado, regras do túnel e DNS (`staging-prompt-factory(-pb).readclarito.com`) removidos | — | — |

- App serve sob base path **`/prompt-factory/`**. Container Express na porta 3050 (`Dockerfile` multi-stage: build Vite → Express servindo `public/`).
- `readclarito.com` é Cloudflare-proxied: chamadas de script precisam de `User-Agent` (Python-urllib toma 1010).
- Os domínios antigos `prompt-factory.institutosintonia.com.br` e `pb.institutosintonia.com.br` (mortos desde a troca para `readclarito.com`, 2026-06) tiveram o DNS removido em 22/10/2026. Só o domínio mudou; prod nunca saiu do Contabo.
- PB separado por ambiente. `VITE_PB_URL` é **build-time** (vira `ARG` no Dockerfile); `PB_URL`, `OPENCODE_GO_API_KEY`, `PB_REVIEWER_*`, `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` são runtime. As duas do Telegram (mesmo bot dos avisos do yesbot, `~/.secrets/telegram-yesbot.env`) alimentam o vigia da chave do provider (`api/lib/providerWatch.js`, A07): confere a chave ao subir e a cada 6h, avisa no Telegram quando ela é recusada, e o app mostra uma faixa vermelha. `PB_REVIEWER_*` e `PB_API_*` apontam para o mesmo usuário de serviço `pf-api@pf.local` (admin; até 2026-10-11 o revisor apontava para um `@example.com` inexistente e o revisor IA/scripts de import falhavam no login). `PB_URL` do `.env` de prod é IP interno do container: de fora, use o domínio.
- **API de leitura** para os agentes: `https://prompt-factory.readclarito.com/api/v1` (contrato em **`docs/API.md`**). Chaves geradas na tela **Chaves de API** (`/api-keys`, coleção `api_keys`, só o hash). O servidor lê com o usuário de serviço `PB_API_EMAIL`/`PB_API_PASSWORD` (runtime). O JSON-legenda vive em `src/shared/manifest.js`, compartilhado com o botão da Fila.

## Deploy

Regras gerais do Coolify (push-OU-API, checar gatilho no banco, token, domínios em compose): ver **`~/projects/CLAUDE.md`**.

> **Sem staging (Alex, 2026-10-11).** Fluxo: testar local → push em `main` → deploy de prod. Precisa testar num servidor? Sobe na druska só para o teste e **derruba depois** (a druska é máquina de testes, ver `~/projects/CLAUDE.md`). Não tente validar no staging antigo.

- **Prod: push em `main` deploya** (webhook do repo → `https://coolify.readclarito.com/webhooks/source/github/events/manual`, com o `manual_webhook_secret_github` do app; mesmo modelo do solange-site). Confira na fila: `is_webhook=t`. Ligado em 22/10/2026 (hook `701527197`).
- O secret fica **criptografado** no banco do Coolify (`eyJpdiI6…`): para recriar o hook, use o valor decifrado (`docker exec coolify php artisan tinker --execute='echo App\Models\Application::find(6)->manual_webhook_secret_github;'`). Com o ciphertext, o Coolify responde `No matching application or invalid signature`.
- **Não chame a API de deploy depois de um push.** Push OU API, nunca os dois no mesmo ciclo no mesmo app: dois deploys concorrentes colidem na troca de container e deixam o app em 503 (15/07 e 20/07). Build falhou? Pushe de novo (`--allow-empty`), não use a API.
- API só para redeployar **sem push novo** (ex.: mudou env var), e só com a fila parada. Desde a 4.4.7 (22/10/2026) o deploy é **POST**: GET em `/deploy` devolve `post_required` e não deploya.
- Não há mais `release.yml`: tag `v*` não deploya nada.

```bash
# redeploy SEM push novo (só com aprovação do Alex)
curl -X POST -A pf/1.0 -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
  "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
# fila da prod (id '6') e saúde
ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='6' ORDER BY created_at DESC LIMIT 5\""
ssh contabo "docker ps | grep marv90lu59ix8894wbjzqaqe"   # 1 container; app → 200
```

- Token: arquivo com o token na linha 1, **`head -1`, nunca `cat`**.

## TODO

### TODO-DEPLOY-01: dev (local) → prod, aposentando o druska

Decisão do Alex (2026-09-25), **§1–§3 feitos em 22/10/2026**: parar de usar o druska como staging; fluxo passa a ser dev local → push em `main` → deploy em prod. Plano completo e checklist: **`.planning/todos/pending/deploy-01-push-main-prod.md`**. Resumo:

1. **Gatilho da prod**: ✅ 22/10/2026: **webhook do repo** para o Coolify do Contabo (modelo do solange-site), ligado e testado.
2. **`release.yml`**: ✅ removido junto (com o webhook, tag `v*` viraria segundo deploy).
3. **Aposentar o staging do druska**: ✅ 22/10/2026: auto-deploy desligado, apps parados, regras do túnel e DNS removidos, hook antigo do repo (druska) apagado.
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
