# PocketBase de produção: backup e restore

**Escopo:** PB de **produção** do prompt-factory, no **Contabo** (`ssh contabo`, `82.197.64.29`),
`https://prompt-factory-pb.readclarito.com`, app Coolify `liz97qc5hfu9gnvm12fk4qtd`,
imagem `ghcr.io/coollabsio/pocketbase:0.38.2`.
**Atualizado:** 2026-09-25 (desenho novo: artur-1 puxa do Contabo; druska fora do circuito).

---

## Desenho

```
Contabo (prod)                                   artur-1 (casa, 10.0.0.42 / ts 100.117.92.47)
PB nativo 03:00 UTC, keep 7                      cron 00:30 America/New_York (04:30/05:30 UTC)
/var/lib/docker/volumes/                         ~/backups/prompt-factory/bin/pull-offsite.sh
  liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data   │  rsync via SSH, chave pf-backup-pull
  /_data/backups/@auto_pb_backup_acme_*.zip  <─────┘  (rrsync -ro: só lê esse diretório)
                                                 ~/backups/prompt-factory/daily/   (7)
                                                 ~/backups/prompt-factory/weekly/  (4, 1 por semana ISO)
```

- **Quem gera o backup:** o cron nativo do PB (03:00 UTC, `cronMaxKeep=7`). É um zip do `pb_data`
  inteiro (`data.db`, `auxiliary.db`, `storage/` — hoje vazio). Não há mais backup "nomeado" por script.
- **Quem leva para fora:** o artur-1, puxando. O Contabo não tem Tailscale e o artur-1 não é
  alcançável de fora, por isso a conexão parte de casa. Não precisa de senha de PB.
- **O druska não participa mais.** Os crons antigos (`cron-backup.sh` 03:30, `offsite-rsync.sh` 04:00,
  `refresh-style-guide.js`) foram **comentados** no crontab de `alex@druska` em 2026-09-25
  (backup do crontab: `~/crontab.bak_pfbackup_20260925T131846`). Falhavam desde 2026-08-29 porque a
  senha do superuser mudou em 2026-08-28 e o druska ficou com a antiga.

### Arquivos no artur-1

| Caminho | O quê |
|---|---|
| `~/backups/prompt-factory/bin/pull-offsite.sh` | cópia de `deploy/backup/pull-offsite.sh` |
| `~/backups/prompt-factory/bin/drill-restore.sh` | cópia de `deploy/backup/drill-restore.sh` |
| `~/backups/prompt-factory/daily/` | 7 `@auto_pb_backup_*.zip` mais recentes |
| `~/backups/prompt-factory/weekly/` | 4 semanais (hardlink do mais novo de cada semana ISO) |
| `~/backups/prompt-factory/quarantine/` | zips que falharam na validação (keep 10, nome `<zip>.<ts>.<daily\|weekly>`) |
| `~/backups/prompt-factory/logs/pull-offsite.log` | uma linha por evento, `PASS`/`FAIL`/`INFO`/`WARN` |
| `~/backups/prompt-factory/logs/last-status` | uma linha: resultado do último run (`PASS ...` ou `FAIL ...`) |
| `~/backups/prompt-factory/alert.env` | **opcional**, não existe hoje: define `PF_ALERT_CMD` (ver "Alerta") |
| `~/.ssh/pf-backup-pull` (+`.pub`) | chave dedicada, ed25519, sem passphrase |
| `~/.ssh/known_hosts_pf_backup` | host key do Contabo (ED25519 `SHA256:82Cpd2L0WLkAaJp/dPwN6+RqvXLo5i9mShIVIDMgt+I`) |

Os `pb_daily_*.zip` que já estavam em `daily/` e `weekly/` (esquema antigo, último de 2026-08-28)
**não são tocados** pela retenção, que só olha `@auto_pb_backup_*`. Apague à mão quando quiser.

### Lado do Contabo

Uma linha em `/root/.ssh/authorized_keys` (backup anterior: `authorized_keys.bak_pfbackup_20260925T171353Z`):

```
command="/usr/bin/rrsync -ro /var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups",restrict ssh-ed25519 AAAA... pf-backup-pull@artur 2026-09-25
```

`restrict` desliga pty, port/agent/X11 forwarding e `~/.ssh/rc`; `rrsync -ro` só aceita rsync de
leitura, ancorado nesse diretório (sem `..`, sem `--remove-source-files`). Testado em 2026-09-25:
`ssh ... ls /` → `rrsync error: SSH_ORIGINAL_COMMAND does not run rsync`; rsync de escrita →
`sending to read-only server is not allowed`; `-L` → `administratively prohibited`.

### Cron (artur-1, crontab de `alex`)

```
30 0 * * * $HOME/backups/prompt-factory/bin/pull-offsite.sh >/dev/null 2>&1
```

O artur-1 está em `America/New_York`: 00:30 local = 04:30 UTC no verão, 05:30 UTC no inverno.
Sempre depois do backup nativo das 03:00 UTC. A saída vai para `/dev/null` de propósito: o que
importa fica no log, em `logs/last-status` e no alerta (quando houver canal).

---

## Verificar

```bash
# último run (deve terminar em "PASS ok: 7 diarios, mais novo ... (<36h)")
ssh artur 'tail -5 ~/backups/prompt-factory/logs/pull-offsite.log'
ssh artur 'ls -lh ~/backups/prompt-factory/daily ~/backups/prompt-factory/weekly'

# rodar na mão (idempotente; só baixa o que falta)
ssh artur '~/backups/prompt-factory/bin/pull-offsite.sh; echo exit=$?'

# conferir contra a origem (acesso root normal ao Contabo, não a chave restrita)
ssh contabo 'ls -l /var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/@auto_*.zip'
```

A cada run, o `pull-offsite.sh` valida **todos** os `@auto_pb_backup_*.zip` de `daily/` e `weekly/`
(não só os recém-baixados): nome com timestamp, `unzip -t`, `data.db` na raiz do zip com cabeçalho
SQLite e, se a origem ainda tem o arquivo, tamanho igual ao da origem. Quem falha vai para
`quarantine/`; como sai de `daily/`, o próximo run baixa de novo enquanto a origem o tiver. Retenção
e frescor só contam arquivos válidos.

Sai com código != 0, grava `FAIL ...` no log e em `logs/last-status`, e dispara o alerta quando:
falta ferramenta no host, SSH/rsync falha, a origem não tem nenhum `@auto_*`, algum zip local é
inválido, não sobra nenhum válido, o válido mais novo tem **mais de 36 h** (backup nativo parou) ou o
script sai de forma inesperada. Os erros de validação e de frescor são acumulados num único `FAIL`.

### Alerta

O script roda `PF_ALERT_CMD` em todo `FAIL`, com a mensagem em `$1` e em `$PF_ALERT_MSG` (timeout
30 s; se o alerta falhar, vira `WARN` no log). Vem do ambiente ou de
`~/backups/prompt-factory/alert.env`, que o script lê se existir:

```bash
# exemplo (ntfy); qualquer comando serve
PF_ALERT_CMD='curl -fsS -m 20 -H "Title: pf-backup" -d "$PF_ALERT_MSG" https://ntfy.sh/<topico-secreto>'
```

**Hoje está vazio:** o artur-1 não tem `mail`/`msmtp`/`ntfy`/`apprise` e nenhum projeto usa um canal
de alerta de operação (conferido em 2026-09-25). Enquanto isso, o `FAIL` só aparece no log e no
`last-status`. Ver Pendências. O hook também não cobre o cron não rodar (artur-1 desligado): para
isso seria preciso um heartbeat externo (healthchecks.io ou similar).

---

## Drill de restore (no artur-1, não toca a prod)

```bash
ssh artur '~/backups/prompt-factory/bin/drill-restore.sh'            # zip mais novo de daily/
ssh artur '~/backups/prompt-factory/bin/drill-restore.sh <zip>'      # zip específico
```

O drill passa pelo **mesmo caminho do restore da prod** (seção Restaurar): o zip entra pela API de
backups e volta por `POST /api/backups/<key>/restore`.

1. Descompacta uma cópia de referência num `mktemp -d`, roda `PRAGMA integrity_check` e conta
   registros por collection direto no sqlite (read-only).
2. Sobe `ghcr.io/coollabsio/pocketbase:0.38.2` **limpo** (pb_data vazio) como container
   `pf-drill-<ts>-<pid>` em `127.0.0.1:<porta livre 18090-18190>`, cria um superuser descartável
   (senha aleatória em memória) e confere que não há collections do app.
3. `POST /api/backups/upload` do zip (key `drill_<nome>.zip`) e confere a key e o tamanho em
   `GET /api/backups`.
4. `POST /api/backups/<key>/restore` → 204; espera o PB reiniciar com o schema do backup e refaz o
   superuser (o restore troca o banco inteiro, inclusive `_superusers`).
5. Confere que a API devolve o mesmo `totalItems` da referência em cada collection não-sistema,
   `personas > 0`, e que os arquivos de `storage/` do zip existem no pb_data restaurado.

O `trap EXIT` remove container e diretório mesmo em falha. Termina em `=== DRILL PASS ===`.

Drills: 2026-09-25, zip `@auto_pb_backup_acme_20260925030000.zip`: PASS (primeira versão, que
montava o zip direto) e PASS pelo endpoint de restore: 9.762 registros em 20 collections,
`personas=11`, `generated_prompts=4245`, `speeches=3302`, `storage/` vazio.

Não dá para medir "frescor" pelo campo `updated`: a maioria das collections deste app não tem
`created`/`updated`. Para saber se os dados estão andando, compare os totais de dois zips.

Quando rodar: antes de mudança grande no schema ou nos dados, e de vez em quando (mensal).

---

## Restaurar

> **Nunca** rode `POST /api/backups/{key}/restore` contra a prod sem antes passar o drill no mesmo zip.
> Substitui todos os dados e reinicia o processo. Só tem volta pelo backup `pre-restore-*` abaixo.

Antes de qualquer restore: **(a)** rode o drill no mesmo zip; **(b)** se o PB de prod ainda responde,
faça um backup manual `pre-restore-<data>.zip` (comando no fim desta seção), que é o caminho de volta.

**1. O zip ainda está no Contabo** (volume inteiro, só dado ruim):
```bash
ssh contabo 'ls /var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/'
# token de superuser: ~/.secrets/pb-superuser-prod.env (ver docs/ESTADO.md)
curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/backups/<key>/restore \
  -H "Authorization: <superuser-token>"      # → 204; PB reinicia; /api/health volta em ~10 s
```

**2. O zip só existe no artur-1** (volume perdido ou backups apagados). A chave `pf-backup-pull` é
só-leitura, então a volta usa acesso normal. Do seu terminal (que tem `ssh artur`), pelo mesmo
upload que o drill usa:
```bash
scp artur:backups/prompt-factory/daily/<zip> /tmp/<key>.zip    # <key>: minúsculas, [a-z0-9_-], termina em .zip
curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/backups/upload \
  -H "Authorization: <superuser-token>" -F "file=@/tmp/<key>.zip;type=application/zip"   # → 204
# depois, o restore via API do passo 1 com <key>.zip
```
(Alternativa sem API: `scp` do zip para `.../_data/backups/` no Contabo e restore do passo 1.)

**3. O PB nem sobe** (restore limpo à mão). Não descompacte por cima do `pb_data`: arquivo que só
existe no volume atual (`storage/` novo, `data.db-wal`/`-shm`, `auxiliary.db`) ficaria misturado com
o snapshot, e o resultado não seria o que passou no drill. Troque o conteúdo inteiro, preservando só
`backups/`, e guarde o antigo fora do volume até validar:
Passo 0: drill PASS no mesmo zip (artur-1) e, no Coolify, **STOP** do app `liz97qc5hfu9gnvm12fk4qtd`.
Se o zip só existe no artur-1, leve-o antes: `scp artur:backups/prompt-factory/daily/<zip> /tmp/ && scp /tmp/<zip> contabo:/root/`.

O bloco abaixo roda como **um script `bash -euo pipefail`**: qualquer passo que falhe (container
ainda de pé, zip ausente ou corrompido, sobra no volume) aborta **antes** de mexer no próximo.
Nada é apagado; o estado anterior fica em `/root/pb-restore-<ts>/old`.
```bash
ssh contabo "Z='<caminho do zip no Contabo>' bash -euo pipefail -s" <<'EOF'
APP=liz97qc5hfu9gnvm12fk4qtd
V=/var/lib/docker/volumes/${APP}-pb-promptfactory-data/_data
RUNNING=$(docker ps -q --filter "name=${APP}")   # fora do if: docker sem resposta aborta aqui (set -e)
if [ -n "$RUNNING" ]; then echo "ABORTADO: container do PB ainda rodando (STOP no Coolify)"; exit 1; fi
test -d "$V/backups" || { echo "ABORTADO: $V/backups não existe"; exit 1; }
test -f "$Z"         || { echo "ABORTADO: zip não existe: $Z"; exit 1; }
unzip -tq "$Z"
R=/root/pb-restore-$(date -u +%Y%m%dT%H%M%SZ); mkdir -p "$R/new" "$R/old"
unzip -q "$Z" -d "$R/new"
test -f "$R/new/data.db"
# 1. tira TUDO do pb_data atual, menos backups/ (inclusive ocultos e -wal/-shm)
find "$V" -mindepth 1 -maxdepth 1 ! -name backups -exec mv -t "$R/old/" {} +
[ "$(ls -A "$V")" = "backups" ] || { echo "ABORTADO: sobrou algo em $V além de backups/"; exit 1; }
# 2. põe o snapshot (sem um eventual backups/ de dentro do zip) e acerta o dono pelo de backups/
find "$R/new" -mindepth 1 -maxdepth 1 ! -name backups -exec mv -t "$V/" {} +
chown -R --reference="$V/backups" "$V"
echo "OK: snapshot no lugar. Estado anterior em $R/old"
EOF
```
Depois: **START** no Coolify, `/api/health` 200 e as contagens (as mesmas do drill). Só então
`ssh contabo 'rm -rf /root/pb-restore-<ts>'`; até lá, `old/` é o caminho de volta (STOP, mesmo
procedimento ao contrário).

**Backup manual antes de mexer em dado** (fica ao lado dos automáticos e **não** entra no pull,
que só pega `@auto_*`):
```bash
curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/backups \
  -H "Authorization: <superuser-token>" -H 'Content-Type: application/json' \
  -d '{"name":"pre-<motivo>-YYYYMMDD.zip"}'     # 204; 400 se já há backup em andamento (ex.: 03:00 UTC)
```

---

## Rotacionar a chave `pf-backup-pull`

```bash
# 1. nova chave no artur-1
ssh artur 'ssh-keygen -t ed25519 -N "" -C "pf-backup-pull@artur $(date +%F)" -f ~/.ssh/pf-backup-pull.new -q && cat ~/.ssh/pf-backup-pull.new.pub'

# 2. no Contabo: backup e troca SÓ da linha pf-backup-pull (mesmo prefixo command=...,restrict)
ssh contabo 'cp -p /root/.ssh/authorized_keys /root/.ssh/authorized_keys.bak_pfbackup_$(date -u +%Y%m%dT%H%M%SZ)'
ssh contabo 'nano /root/.ssh/authorized_keys'   # substituir a chave na linha "pf-backup-pull@artur"

# 3. trocar no artur-1 e testar
ssh artur 'mv ~/.ssh/pf-backup-pull.new ~/.ssh/pf-backup-pull && mv ~/.ssh/pf-backup-pull.new.pub ~/.ssh/pf-backup-pull.pub && ~/backups/prompt-factory/bin/pull-offsite.sh; echo exit=$?'
```

Revogar de vez: apagar a linha `pf-backup-pull@artur` do `authorized_keys` do root no Contabo.

Se a host key do Contabo mudar (reinstalação), o pull falha com `Host key verification failed`.
Confira o fingerprint com `ssh contabo 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'` e
regrave `~/.ssh/known_hosts_pf_backup` no artur-1 com `ssh-keyscan -t ed25519 82.197.64.29`.

---

## Instalação (refazer do zero no artur-1)

```bash
ssh artur 'mkdir -p ~/backups/prompt-factory/bin'
scp deploy/backup/pull-offsite.sh deploy/backup/drill-restore.sh artur:backups/prompt-factory/bin/
ssh artur 'chmod 755 ~/backups/prompt-factory/bin/*.sh'
# chave + known_hosts + linha no Contabo: ver "Rotacionar a chave"
# cron: ver "Cron" acima
```

---

## Pendências

- **`pb_daily_*` acumulados no volume de prod:** 57 zips (+ `.attrs`) criados pelo antigo
  `cron-backup.sh` do druska, sem rotação (2026-05-30 a 2026-08-28), **264 MB** dos ~366 MB de `backups/`. Candidatos
  a apagar (decisão do Alex). Também há backups manuais antigos: `pb_initial_07_provisioning.zip`,
  `pb_backup_acme_20260605132959.zip`, `pre-pf3-rollout-20260818.zip`, `pre-vehicle-selfie-20260818.zip`.
- **Canal de alerta do pull:** o hook `PF_ALERT_CMD` existe, mas está vazio: não há canal pronto no
  artur-1 nem nos projetos. Escolher um (ntfy com tópico secreto é o mais simples; há um bot de
  Telegram em `~/.secrets/telegram-yesbot.env`, mas é do yesbot e o chat de destino não foi conferido)
  e gravar em `~/backups/prompt-factory/alert.env`. Heartbeat externo para o caso de o cron não rodar.
