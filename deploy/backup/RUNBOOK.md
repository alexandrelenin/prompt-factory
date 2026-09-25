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
| `~/backups/prompt-factory/logs/pull-offsite.log` | uma linha por evento, `PASS`/`FAIL`/`INFO` |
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
Sempre depois do backup nativo das 03:00 UTC.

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

O `pull-offsite.sh` sai com código != 0 e grava `FAIL ...` no log quando: SSH/rsync falha, um zip
novo tem tamanho diferente da origem ou não passa no `unzip -t` (o arquivo local é apagado), não há
`data.db` no zip, ou o backup mais novo tem **mais de 36 h** (backup nativo do PB parou).
**Não há alerta ativo:** a saída do cron vai para `/dev/null`; quem olha é o log.

---

## Drill de restore (no artur-1, não toca a prod)

```bash
ssh artur '~/backups/prompt-factory/bin/drill-restore.sh'            # zip mais novo de daily/
ssh artur '~/backups/prompt-factory/bin/drill-restore.sh <zip>'      # zip específico
```

Descompacta o zip num `mktemp -d`, roda `PRAGMA integrity_check` e conta registros por collection
direto no sqlite, sobe `ghcr.io/coollabsio/pocketbase:0.38.2` como container `pf-drill-<ts>-<pid>`
em `127.0.0.1:<porta livre 18090-18190>`, cria um superuser descartável (senha aleatória em memória)
e confere que a API devolve o mesmo `totalItems` que o sqlite em cada collection não-sistema, com
`personas > 0`. O `trap EXIT` remove container e diretório mesmo em falha. Termina em `=== DRILL PASS ===`.

Primeiro drill (2026-09-25, zip `@auto_pb_backup_acme_20260925030000.zip`): PASS, 9.762 registros,
`personas=11`, `generated_prompts=4245`, `speeches=3302`.

Não dá para medir "frescor" pelo campo `updated`: a maioria das collections deste app não tem
`created`/`updated`. Para saber se os dados estão andando, compare os totais de dois zips.

Quando rodar: antes de mudança grande no schema ou nos dados, e de vez em quando (mensal).

---

## Restaurar

> **Nunca** rode `POST /api/backups/{key}/restore` contra a prod sem antes passar o drill no mesmo zip.
> Substitui todos os dados e reinicia o processo. É irreversível.

**1. O zip ainda está no Contabo** (volume inteiro, só dado ruim):
```bash
ssh contabo 'ls /var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/'
# token de superuser: ~/.secrets/pb-superuser-prod.env (ver docs/ESTADO.md)
curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/backups/<key>/restore \
  -H "Authorization: <superuser-token>"      # → 204; PB reinicia; /api/health volta em ~10 s
```

**2. O zip só existe no artur-1** (volume perdido ou backups apagados). A chave `pf-backup-pull` é
só-leitura, então a volta usa acesso normal. Do seu terminal (que tem `ssh artur` e `ssh contabo`):
```bash
scp artur:backups/prompt-factory/daily/<zip> /tmp/
scp /tmp/<zip> contabo:/var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/
# depois, o restore via API do passo 1 com esse <zip> como key
```
Se o PB nem sobe, dá para parar o app no Coolify, descompactar o zip no lugar do `pb_data`
(`.../_data/`, preservando `backups/`) e subir de novo. Antes, rode o drill no mesmo zip.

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
- Alerta de falha do pull (hoje só log).
- `deploy/pocketbase/checks/06-backup-exists.sh` ainda cita o `cron-backup.sh` num comentário.
