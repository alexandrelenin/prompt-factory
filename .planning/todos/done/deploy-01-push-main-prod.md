---
id: deploy-01-push-main-prod
created: 2026-09-25
updated: 2026-11-07
source: decisão do Alex (2026-09-25)
priority: high
---

# TODO-DEPLOY-01 — migração para dev (local) → prod, aposentando o druska

**Status:** ✅ **FECHADO em 07/11/2026.** §1–§3 feitos em 22/10; backup off-site no artur-1 desde 25/09. O que sobrou (§4 PB de dev, §5.4 style guide, alerta do backup, resquícios da druska) está em `docs/BACKLOG.md` (B03, B05, B06, B09). Daqui para baixo é histórico.

**22/10/2026:** §1 = **(a) webhook do repo** (o solange-site já usa esse modelo; o app tem `manual_webhook_secret_github`). §2 = `release.yml` **apagado** (o GET dele também já estava morto: o Coolify 4.4.7 exige POST). Roteiro da virada em `~/projects/RUNBOOK-deploy-direto-prod.md`.

**Executado em 22/10/2026:** webhook ligado (hook `701527197`), primeiro deploy por push `85e6126` com `is_webhook=t`. §3 feito: auto-deploy dos apps 11/12 desligado no druska, apps parados, regras do túnel e DNS de `staging-prompt-factory(-pb).readclarito.com`, `prompt-factory.institutosintonia.com.br` e `pb.institutosintonia.com.br` removidos. Seguem abertos §4–§7.

**Decisão (Alex, 2026-09-25):** parar de usar o druska como staging. O fluxo passa a ser
**dev local → push em `main` → deploy em prod (Contabo)**. O app não é sensível a ponto de exigir
staging→prod.

**Hoje:** o push em `main` deploya só o staging (druska, via GitHub App); a prod (Contabo) é deploy
manual via API/UI do Coolify, subindo o `main` HEAD do momento. O druska também hospeda os crons
de backup off-site e o refresh do style-guide, que estão quebrados (ver §4).

---

## 1. Gatilho de deploy da prod

App `marv90lu59ix8894wbjzqaqe` (fila `application_id='6'`), Coolify do Contabo
`https://coolify.readclarito.com`.

- **(a)** GitHub App/webhook do Coolify do Contabo apontando para o app. Hoje a prod não tem
  GitHub App (usa deploy key, `private_key_id=2`) e nenhum webhook chega nela.
- **(b)** GitHub Action no push de `main` chamando `GET /api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe`
  com o bearer do token do Contabo. Reaproveita o `release.yml` (§2).

Regras que continuam valendo: **push OU API, nunca os dois no mesmo ciclo**; build falhou, pushe de
novo (`--allow-empty`); não pushe duas vezes seguidas sem esperar o primeiro deploy terminar.

## 2. `.github/workflows/release.yml`

Hoje dispara deploy de prod em todo push de tag `v*`, com os secrets `COOLIFY_CONTABO_TOKEN`,
`COOLIFY_CONTABO_URL`, `COOLIFY_PROMPTFACTORY_UUID`. Estado dos secrets **desconhecido**: o `gh`
desta máquina está sem auth (`gh secret list` → 401 em 2026-09-25), e os tokens do Coolify foram
regenerados em 2026-07-15, então o token do secret pode estar morto.

- Se escolher (b): trocar `on: push: tags` por `on: push: branches: [main]`, conferir/atualizar os
  secrets, e **garantir que o Coolify do Contabo não tenha auto-deploy por outra via** (senão vira o
  par push+API).
- Se escolher (a): apagar o `release.yml` (senão tag `v*` = segundo deploy).

## 3. Aposentar o staging do druska

- App `nlcuerhphhsx5colix4qteam` (fila `'11'`) e PB `s85n1n1l759rw79ochoq813f` (fila `'12'`).
- **Primeiro desligar o gatilho**: auto-deploy off no app do druska. O gatilho é GitHub App
  (`source_type='App\Models\GithubApp'`), invisível em `gh api repos/.../hooks`; o hook de repo
  `629427703` já está `active=false` e isso não diz nada. Conferir que o GitHub App do druska não
  tem mais o repo `alexandrelenin/prompt-factory` (ou remover o repo do app).
- Depois: parar os dois apps no Coolify do druska. Tirar as regras de ingress de
  `staging-prompt-factory.readclarito.com` e `staging-prompt-factory-pb.readclarito.com` do
  `~/.cloudflared/config.yml` (backup antes; **`docker restart druska-tunnel`, nunca `kill -s HUP`**)
  e os registros DNS na Cloudflare.
  - O mesmo `config.yml` ainda tem as regras **mortas** de `prompt-factory.institutosintonia.com.br`
    e `pb.institutosintonia.com.br` (linhas ~50-58 em 2026-09-25; o domínio `institutosintonia` foi
    para o Contabo). Saem junto, no mesmo restart.
  - Volume órfão `pb-promptfactory-data` (sem prefixo de uuid, criado 2026-06-10, **vazio**, nenhum
    container usa). Pode ser removido; o do staging é `s85n1n1l759rw79ochoq813f-pb-promptfactory-data`.
  - Env `OPENCODE_API_KEY` existe **só** no app de staging (provider Zen antigo; a prod usa
    `OPENCODE_GO_API_KEY`). Não foi resgatada; morre com o app.
- Antes de apagar o PB de staging: decidir se vira a base do PB local de dev (§4, decisão pendente);
  se sim, tirar um backup dele.
- Prova de que o push não deploya mais o druska: após o push de teste do §6, nenhuma linha nova em
  `application_deployment_queues` com `application_id='11'` no druska.

## 4. Dev local contra qual PB — **DECISÃO PENDENTE**

- **PB local** (docker `coollabsio/pocketbase:0.38.2` + `pb_migrations/`, seed a partir de um
  backup de prod ou do staging): isola dev de dado real; custa manter o seed.
- **PB de prod**: zero infra; dev escreve em dado real (4.245 `generated_prompts`, 3.302 `speeches`).
  `VITE_PB_URL` é build-time e o fallback de `src/lib/pb.js` já aponta para a prod.
- Registrar a escolha aqui e no `CLAUDE.md`.

## 5. Tirar os crons do druska e consertar a auth

> ✅ **Feito em 2026-09-25 (itens 1, 2, 3 e 5):** artur-1 puxa os `@auto_pb_backup_*.zip` do Contabo
> (chave `rrsync -ro`, cron 00:30 America/New_York, retenção 7d+4w), drill de restore PASS, e as 3 linhas
> do crontab do druska estão **comentadas** (backup em `~/crontab.bak_pfbackup_20260925T131846`).
> Ver `deploy/backup/RUNBOOK.md`. Falta: item 4 (refresh) e apagar os 57 `pb_daily_*` do volume de prod.

Crontab de `alex@druska` (horários em hora local do druska, EDT):

| Linha | Script instalado | Estado |
|---|---|---|
| `30 3 * * *` | `~/pb-promptfactory/bin/cron-backup.sh` | FAIL auth desde 2026-08-29 |
| `0 4 * * *` | `~/pb-promptfactory/backup/offsite-rsync.sh` → artur-1 | FAIL auth desde 2026-08-29 |
| `0 5 * * 0` | `~/pb-promptfactory/refresh/refresh-style-guide.js` | FAIL auth desde **2026-06-14** |

**Causa (diagnosticada 2026-09-25, sem alterar nada):**
- Backup e off-site: a senha do superuser de prod foi trocada em **2026-08-28 14:24Z**
  (`_superusers.updated`, mesmo instante em que `~/.secrets/pb-superuser-prod.env` foi reescrito,
  backup `.bak_senha_20260828_102410`). O arquivo `~/.secrets/pb-promptfactory-superuser` do druska
  **não bate com o hash atual** (conferido com bcrypt contra `_superusers.password`); o
  `pb-superuser-prod.env` local bate. Domínio (`prompt-factory-pb.readclarito.com`) e e-mail estão
  certos. Último PASS: 2026-08-28 07:30Z.
- Refresh: o `.env` instalado (`~/pb-promptfactory/refresh/.env`) ainda tem
  `PB_URL=https://pb.institutosintonia.com.br` (morto, 503). Falha desde a troca de domínio.
  Além disso, `CONTAINER_NAME` aponta para um container de **staging** que nem existe mais
  (sufixo `-222213739139`; hoje é `-154109083379`).

**Plano:**

1. **Backup off-site (o mínimo necessário).** Recomendação: **artur-1 puxa do Contabo** por
   SSH/rsync os `@auto_pb_backup_*.zip` direto de
   `/var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/`.
   Sem senha de superuser no caminho (some a classe de falha de 28/08). O Contabo não tem Tailscale
   e o artur-1 está na LAN de casa, então o sentido tem que ser artur-1 → Contabo (IP público).
   - Chave dedicada do artur-1 no `authorized_keys` do Contabo, restrita (`rrsync -ro` no diretório
     de backups, `no-pty,no-port-forwarding`).
   - Cron no artur-1 (ele já tem cron e `docker`): rsync diário ~06:00 UTC (depois do nativo das
     03:00 UTC), retenção 7 diários + 4 semanais em `~/backups/prompt-factory/` (onde já estão os de
     até 2026-08-28).
   - Alternativa: cron no Contabo + `rclone` para R2/S3 (ou o S3 nativo do PB em
     `settings.backups.s3`, hoje `enabled=false`). Mais uma credencial para manter.
   - Alerta de falha: o log só existe no host que roda; decidir se vale um aviso (e-mail/Telegram).
2. **`cron-backup.sh` (backup nomeado `pb_daily_*` via API): aposentar.** Duplica o nativo das 03:00
   no mesmo volume, e os `pb_daily_*` acumulam sem rotação (há ~60 lá desde 2026-05-30). Depois de
   aposentar, decidir se apaga os `pb_daily_*` antigos do volume.
3. **Drill de restore:** `deploy/backup/drill-restore.sh` pega o zip por `docker cp` do container
   local e procura o container pelo **uuid do PB de staging** (`s85n1n1l759rw79ochoq813f`), com
   fallback `name=pocketbase`; no druska isso acha o staging, não a prod. Reescrever para rodar no
   artur-1 a partir do zip já puxado (pula o Step B e a auth de prod). A cópia instalada no druska
   é mais velha que a do repo (sem o fix CR-02).
4. **Refresh do style-guide:** decidir se continua existindo. Se sim, redesenhar: o app lê
   `/app/competitor-style-guide.json`, que vem do `src/lib/competitor-style-guide.json` da imagem
   (`Dockerfile`); `docker cp` + restart se perde no próximo deploy. Caminho coerente com o fluxo
   novo: gerar localmente (ou em CI) e **commitar o JSON** → push → deploy. Credenciais: superuser
   de prod novo (`~/.secrets/pb-superuser-prod.env`), `OPENAI_API_KEY` (já está local em
   `~/.secrets/prompt-factory-api.env`, mesmo valor do `.env` do druska, conferido por hash).
   - **Requisito da versão nova: o JSON vai commitado em `src/lib/competitor-style-guide.json`.**
     Sem `docker cp`, sem container-alvo, sem cron no druska.
   - O código antigo foi **arquivado e marcado como aposentado** em `deploy/_archive/refresh/`
     (2026-09-25). Histórico: 1 `PASS` em 2026-06-12 (no staging), `FAIL` nas 15 semanas seguintes.
     Serve de base (prompt, caps WR-02, validação de chaves), não de modelo de entrega.
5. **Desinstalar do druska** só depois do substituto ter um PASS: as 3 linhas do crontab,
   `~/pb-promptfactory/`, `~/.secrets/pb-promptfactory-superuser*`, `~/.ssh/id_ed25519_artur`
   (e a pubkey dele no `authorized_keys` do artur-1). As units `pf-*.service/timer` do repo nunca
   foram instaladas (não há timers `pf-*` no druska).
   Também `~/.pf-pb-superuser-staging` (credencial do PB de staging; a cópia local é
   `~/.secrets/pb-superuser-staging.env`) e os `*.bak_20260823` de `~/pb-promptfactory/`.
   Inventário de 2026-09-25: fora de `~/pb-promptfactory/` não há nada do prompt-factory no druska
   (nem em `/opt`, `/srv`, systemd), exceto as menções em `~/fonte-viewer/docs/` (outro projeto).

6. **O que ainda cita o druska no repo, fora de `deploy/backup/`** (inventário 2026-09-25):
   - `CLAUDE.md` (Ambientes, Deploy): comandos de staging. Sai no checklist do §6.
   - `deploy/pocketbase/README.md`: o corpo é o bootstrap de 2026-05 feito no druska. Tem aviso no
     topo; reescrever os passos para o Contabo (ou para o PB local do §4) quando a migração fechar.
   - `scripts/pf3_pb.py` (`SAFE_HOSTS`) e `scripts/prova-companion-role.mjs` tratam o host `druska`
     como alvo seguro (não-prod, escreve sem confirmação). Tirar `druska` da lista junto com o staging.
   - `scripts/provision-image-collections.py` e `scripts/import-image-catalog.py`: só comentário.
   - Nenhum script de `deploy/` (fora de `backup/`) chama host do druska. Os scripts Node de
     `deploy/` passaram a **exigir `PB_URL`** (sem default para a prod).

## 6. Checklist de verificação pós-migração

- [ ] Gatilho escolhido e ligado; `release.yml` resolvido; secrets conferidos
- [ ] Push de teste em `main`: **um** deploy na fila do Contabo (`application_id='6'`, `is_webhook=t`
      ou vindo da Action), `finished`, 1 container `marv90lu59ix8894wbjzqaqe`, e
      `curl -A 'pf/1.0' https://prompt-factory.readclarito.com/prompt-factory/api/health` → 200
- [ ] Nenhum deploy novo no druska (`application_id='11'`) para esse push
- [ ] Staging parado; `staging-prompt-factory*.readclarito.com` fora do túnel e do DNS; os outros
      domínios do druska seguem 200 (o túnel é compartilhado)
- [ ] Off-site: um zip de hoje no artur-1, tamanho coerente (~13 MB em 2026-09-25) e
      `unzip -t` OK
- [ ] Drill de restore passou contra esse zip (`PRAGMA integrity_check` = ok, `personas` > 0)
- [ ] Crontab do druska sem linhas do prompt-factory
- [ ] Decisão do PB de dev registrada
- [ ] `CLAUDE.md` (Ambientes, Deploy, TODO), `docs/ESTADO.md` §6 e `deploy/backup/RUNBOOK.md`
      atualizados; `docs/plans/001-tag-gating-prod.md` marcado como superado
- [ ] `~/projects/CLAUDE.md` (raiz): tirar `prompt-factory` e `pocketbase` da tabela do druska

## 7. Lixo de `deploy/` quando o druska sair (candidatos, não apagar sem decidir)

- `deploy/backup/pf-backup-offsite.service` e `.timer` (nunca instalados; druska → artur-1).
- `deploy/backup/cron-backup.sh` (se o §5.2 aposentar).
- `deploy/backup/offsite-rsync.sh` (substituído pelo pull do artur-1).
- ~~`deploy/refresh/`~~: já arquivado em `deploy/_archive/refresh/` (2026-09-25), README marcado
  como aposentado. Apagar de vez depois do redesenho do §5.4, se ninguém mais precisar.
