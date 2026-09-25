# PocketBase Backup + Restore Runbook

**Scope:** prompt-factory PocketBase de **produção**, no **Contabo** (`https://prompt-factory-pb.readclarito.com`, app Coolify `liz97qc5hfu9gnvm12fk4qtd`)
**Last updated:** 2026-05-30 (corpo) · 2026-09-25 (banner de estado abaixo)

> **Estado verificado em 2026-09-25 (ler antes do resto):**
>
> - **Onde está o PB de prod:** Contabo (`ssh contabo`), volume `liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data`
>   (`/var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/`).
>   O domínio antigo `pb.institutosintonia.com.br` está **morto (503)**. O PB do druska
>   (`s85n1n1l759rw79ochoq813f`) hoje é o **staging** (`staging-prompt-factory-pb.readclarito.com`).
>   O corpo deste runbook foi escrito quando o PB de prod morava no druska; os comandos `docker`
>   abaixo valem para o host onde o container está (prod = `ssh contabo`).
> - **Backup nativo do PB (03:00 UTC): funcionando** — `@auto_pb_backup_acme_20260925030000.zip` no volume de prod.
> - 🔴 **Backup nomeado do host (`cron-backup.sh`, 03:30 UTC) e off-host para o artur-1
>   (`offsite-rsync.sh`, 04:00) estão FALHANDO desde 2026-08-29.** Os dois rodam pelo crontab do
>   `alex@druska` contra `prompt-factory-pb.readclarito.com` e morrem em
>   `FAIL authentication failed — check /home/alex/.secrets/pb-promptfactory-superuser`.
>   Último PASS: 2026-08-28 (`pb_daily_20260828_073001.zip`). Logs:
>   `~/pb-promptfactory/backups/backup-pb.log` e `offsite-rsync.log` no druska.
> - O off-host **está agendado** (crontab do druska), ao contrário do que a seção B-04 abaixo diz.
> - **Causa da falha (diagnosticada 2026-09-25):** a senha do superuser de prod foi trocada em
>   **2026-08-28 14:24Z** (`_superusers.updated`; mesmo instante de `~/.secrets/pb-superuser-prod.env`,
>   que tem a senha nova e bate com o hash). O arquivo do druska `~/.secrets/pb-promptfactory-superuser`
>   ficou com a senha antiga — **não bate com o hash atual**. Domínio e e-mail estão certos.
> - Último off-host no artur-1: `~/backups/prompt-factory/daily/pb_daily_20260828_073001.zip`.
> - `deploy/backup/cron-backup.sh` e `offsite-rsync.sh` deste repo foram sincronizados com as cópias
>   instaladas no druska (domínio `prompt-factory-pb.readclarito.com` + `trap ERR`). O `drill-restore.sh`
>   do druska está **mais velho** que o do repo (sem o fix CR-02) e o do repo ainda procura o container
>   pelo uuid do **staging** (`s85n1n1l759rw79ochoq813f`) — ver TODO-DEPLOY-01.
> - O druska vai deixar de ser staging (TODO-DEPLOY-01): estes crons **saem de lá**. Plano no TODO.

---

## Overview

This runbook covers daily backup automation, retention, manual backup/restore procedures,
and how to re-run the restore drill. It is self-contained — no need to read research docs.

**§6.5 decision (2026-05-29):** On-host daily backup only. Off-host transfer to the artur
server is deferred (B-04 — next milestone). Backups currently live on the same host as the DB.

**OPS-03 status (2026-06-12):** Off-host transfer script + systemd units implemented (B-04).
**PENDING:** SSH public key must be installed on artur-1 before rsync can run. See §"Off-Host Transfer (B-04)" below.

**What is automated:**
- PocketBase native cron triggers a daily backup at 03:00 UTC (7-day auto-rotation)
- Host cron script at 03:30 UTC creates a named backup and logs PASS/FAIL

**What is NOT yet active (pending pubkey install on artur-1):**
- Off-host transfer — script + units ready; see §"Off-Host Transfer (B-04)" below

---

## Backup Schedule and Location

### Schedule

| Trigger | Time (UTC) | Backup name pattern | Retention |
|---------|-----------|---------------------|-----------|
| PB native cron | `0 3 * * *` | `@auto_pb_backup_*.zip` | 7 files (auto-rotated by `cronMaxKeep=7`) |
| Host cron script | `30 3 * * *` | `pb_daily_YYYYMMDD_HHMMSS.zip` | Accumulates on volume (not auto-rotated in v1) |

The 30-minute gap prevents HTTP 400 collisions — PB serializes backup operations.

### Backup location

| Path | Description |
|------|-------------|
| Inside container | `/app/pb_data/backups/` |
| On host (direct, prod no Contabo) | `/var/lib/docker/volumes/liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data/_data/backups/` |
| On host (staging no druska) | `/var/lib/docker/volumes/s85n1n1l759rw79ochoq813f-pb-promptfactory-data/_data/backups/` |

Volume name: prod `liz97qc5hfu9gnvm12fk4qtd-pb-promptfactory-data` · staging `s85n1n1l759rw79ochoq813f-pb-promptfactory-data`

### List backups

```bash
# Via Docker (prod = ssh contabo):
docker exec <container-id> ls -lh /app/pb_data/backups/

# Via API (requires superuser token):
curl -sf https://prompt-factory-pb.readclarito.com/api/backups \
  -H "Authorization: <superuser-token>"
```

---

## Retention

| Type | Count | Rotation |
|------|-------|----------|
| `@auto_pb_backup_*` | 7 | PB auto-prunes when count exceeds `cronMaxKeep` |
| `pb_daily_*` (host script) | Accumulates | Not auto-rotated in v1; each backup ≈ 8–17 MB |

**To increase auto-retention** (no restart needed):
```bash
PATCH https://prompt-factory-pb.readclarito.com/api/settings
Authorization: <superuser-token>
Content-Type: application/json

{"backups": {"cronMaxKeep": 14}}
```

---

## Verify Backups Are Healthy

Run the automated check (requires env vars — not stored in git):

```bash
PB_URL=https://prompt-factory-pb.readclarito.com \
PB_SUPERUSER_EMAIL=<email> \
PB_SUPERUSER_PASSWORD=<password-from-secrets-file> \
bash deploy/pocketbase/checks/06-backup-exists.sh
```

Expected output: `PASS: backup found — key=... age=...h`

Full suite: `bash deploy/pocketbase/checks/run-all.sh` (with all env vars set).

---

## Triggering a Manual Backup

1. Authenticate (get superuser token):
```bash
curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/collections/_superusers/auth-with-password \
  -H 'Content-Type: application/json' \
  -d '{"identity":"<email>","password":"<password>"}'
# → {"token":"<jwt>", ...}
```

2. Create backup:
```bash
curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/backups \
  -H "Authorization: <token>" \
  -H 'Content-Type: application/json' \
  -d '{"name":"manual_YYYYMMDD.zip"}'
# → HTTP 204 on success; 400 if a backup is already in progress
```

See `deploy/backup/cron-backup.sh` for a working implementation of the auth + trigger pattern.

---

## Restore Procedure (Scratch Container — for Drill or Emergency)

> **NEVER run `/api/backups/{key}/restore` against `prompt-factory-pb.readclarito.com`.**
> That restarts the live process and replaces ALL prod data. Use the scratch procedure below.

### Automated (recommended):

```bash
bash deploy/backup/drill-restore.sh
```

Script handles everything: copies backup from prod container, spins scratch on `localhost:8091`,
uploads ZIP, restores, runs PRAGMA, verifies Alex's data, then tears down. Ends with
`=== DRILL COMPLETE: PASS ===`.

### Manual steps (condensed reference):

1. Copy latest backup ZIP from prod container to `/tmp/`:
   ```bash
   docker cp <prod-container>:/app/pb_data/backups/<key>.zip /tmp/restore-test.zip
   ```

2. Create scratch volume + container on port 8091:
   ```bash
   docker volume create pb-scratch-restore
   docker run -d --name pb-scratch -v pb-scratch-restore:/app/pb_data \
     -p 8091:8080 ghcr.io/coollabsio/pocketbase:0.38.2
   ```

3. Bootstrap scratch superuser:
   ```bash
   docker exec pb-scratch /app/pocketbase superuser upsert <email> <temp-password>
   ```

4. Authenticate to scratch, upload ZIP, trigger restore:
   ```bash
   # Upload (PB stores file under the local filename, not the original key)
   curl -sf -X POST http://localhost:8091/api/backups/upload \
     -H "Authorization: <scratch-token>" -F "file=@/tmp/restore-test.zip"

   # Restore (fire-and-forget goroutine — wait 8s before PRAGMA)
   curl -sf -X POST http://localhost:8091/api/backups/restore-test.zip/restore \
     -H "Authorization: <scratch-token>"
   sleep 8
   ```

5. PRAGMA integrity_check (must return `ok`):
   ```bash
   docker exec pb-scratch sqlite3 /app/pb_data/data.db "PRAGMA integrity_check;"
   ```

6. Re-bootstrap scratch superuser (prod DB replaced the temp one after restore), then verify data:
   ```bash
   docker exec pb-scratch /app/pocketbase superuser upsert <email> <temp-password>
   curl -sf http://localhost:8091/api/collections/personas/records \
     -H "Authorization: <new-scratch-token>"
   # → totalItems > 0
   ```

7. Cleanup:
   ```bash
   docker rm -f pb-scratch && docker volume rm pb-scratch-restore
   ```

---

## Re-Running the Restore Drill

**When:** Before each production milestone release (pre-launch gate #3).

**How:**
```bash
bash deploy/backup/drill-restore.sh
```

Script is idempotent — cleans up before and after. Requires `docker` access on druska and
the prod superuser password at `~/.secrets/pb-promptfactory-superuser`.

> ⚠️ (2026-09-25) O script ainda aponta para o domínio morto (`PROD_URL`) e procura o container
> pelo uuid do druska (`s85n1n1l759rw79ochoq813f`, hoje staging). Para drill contra a prod, ajuste
> `PROD_URL` para `https://prompt-factory-pb.readclarito.com` e rode no Contabo (container `liz97qc5hfu9gnvm12fk4qtd-*`).

Full output must end with `=== DRILL COMPLETE: PASS ===`.

**Pre-launch gate criteria (all must be true):**
- `PRAGMA integrity_check` → `ok`
- App boots against restored DB (scratch health: `GET /api/health` → 200)
- Lists return Alex's data (`personas.totalItems > 0`)

---

## Restore to Production (Emergency Only)

Use only when the live `data.db` is corrupt or unrecoverable.

1. **First:** run the drill on the same backup ZIP to confirm it is valid.

2. Get a superuser token (see §"Triggering a Manual Backup" step 1).

3. Trigger prod restore:
   ```bash
   curl -sf -X POST https://prompt-factory-pb.readclarito.com/api/backups/<key>/restore \
     -H "Authorization: <superuser-token>"
   # → 204; PB process restarts; live data is replaced
   ```

4. Monitor: `GET /api/health` will return 200 once PB is back up (typically within 10s).

> This is irreversible. Confirm the backup key is correct before sending the request.

---

## Off-Host Transfer (B-04) — Implementado, pendente autorização de pubkey

**Status (2026-06-12): IMPLEMENTADO — pendente autorização da pubkey no artur-1.**

Script, units systemd e host key do artur-1 já estão prontos no druska. O agendamento NÃO
foi ativado ainda porque o rsync falha com `Permission denied (publickey,password)` até que a
chave pública seja instalada no destino.

### O que já está pronto

| Artefato | Localização no druska | Estado |
|----------|----------------------|--------|
| Script | `~/pb-promptfactory/backup/offsite-rsync.sh` | Copiado, `chmod +x`, `bash -n` OK |
| SSH key par | `~/.ssh/id_ed25519_artur` + `.pub` | Existente (não recriar) |
| Host key artur-1 | `~/.ssh/known_hosts` | Adicionada via `ssh-keyscan 100.117.92.47` |
| Unit service | `deploy/backup/pf-backup-offsite.service` | Repo; NÃO instalada em `/etc/systemd/system/` ainda |
| Unit timer | `deploy/backup/pf-backup-offsite.timer` | Repo; NÃO instalada ainda |
| Crontab entry | Documentado abaixo | NÃO ativado ainda |

### Destino

- **Host:** artur-1 — IP Tailscale `100.117.92.47`
- **Usuário SSH:** `alex`
- **Caminho:** `~/backups/prompt-factory/` (subdirs `daily/` e `weekly/`)
- **SSH key druska:** `~/.ssh/id_ed25519_artur`

### Passo pendente: instalar pubkey no artur-1

Executar UMA VEZ (precisa da senha do artur-1):
```bash
# No terminal local do Alex (ou num host com acesso):
ssh-copy-id -i ~/.ssh/id_ed25519_artur.pub alex@100.117.92.47
# Ou manualmente:
cat ~/.ssh/id_ed25519_artur.pub | ssh alex@100.117.92.47 'mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys'
```

### Verificar rsync antes de ativar

Após instalar a pubkey, testar manualmente:
```bash
# No druska:
ssh -i ~/.ssh/id_ed25519_artur -o StrictHostKeyChecking=yes alex@100.117.92.47 'echo OK'
# Esperado: OK (sem pedir senha)

# Teste real do script (requer zip existente no PB):
bash ~/pb-promptfactory/backup/offsite-rsync.sh
# Verificar log:
tail -20 ~/pb-promptfactory/backups/offsite-rsync.log
# Verificar destino:
ssh -i ~/.ssh/id_ed25519_artur alex@100.117.92.47 'ls -lh ~/backups/prompt-factory/daily/'
```

### Ativar agendamento após teste OK

**Opção A — crontab user-level (recomendada; sem sudo):**
```bash
# No druska, adicionar ao crontab:
crontab -e
# Adicionar a linha:
0 4 * * * /home/alex/pb-promptfactory/backup/offsite-rsync.sh >> /home/alex/pb-promptfactory/backups/offsite-rsync.log 2>&1
```

**Opção B — systemd timer (requer sudo no druska):**
```bash
# Copiar units (requer sudo):
sudo cp /repo/deploy/backup/pf-backup-offsite.service /etc/systemd/system/
sudo cp /repo/deploy/backup/pf-backup-offsite.timer   /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pf-backup-offsite.timer
# Verificar:
systemctl status pf-backup-offsite.timer
```

### Retenção

| Tipo | Quantidade | Rotação |
|------|-----------|---------|
| Daily | 7 arquivos | Automática pelo script (ls -1t + xargs rm) |
| Weekly | 4 arquivos | Aos domingos, copia o daily mais recente para `weekly/` |

### Verificar saúde do off-host backup

```bash
# No druska — último run do script:
tail -20 ~/pb-promptfactory/backups/offsite-rsync.log

# Se timer systemd instalado:
systemctl status pf-backup-offsite.timer
journalctl -u pf-backup-offsite --no-pager -n 30

# Listar zips no destino:
ssh -i ~/.ssh/id_ed25519_artur alex@100.117.92.47 'ls -lh ~/backups/prompt-factory/daily/ ~/backups/prompt-factory/weekly/ 2>/dev/null'
```

---

## Common Pitfalls

**Pitfall 1 — Two triggers at the same minute → HTTP 400**
PB native cron fires at 03:00 UTC; host script fires at 03:30 UTC. If both are scheduled
at the same minute, the second call returns `400 backup already in progress`. The 30-minute
gap is intentional and must be preserved when adjusting the schedule.

**Pitfall 2 — Restore fires against prod instead of scratch**
`drill-restore.sh` hardcodes `localhost:8091` and has a guard that aborts if `SCRATCH_URL`
does not contain `localhost`. Never copy the restore `curl` command and point it at the prod
URL manually.

**Pitfall 4 — PRAGMA runs too soon after restore → checks empty DB**
`POST /api/backups/{key}/restore` returns 204 immediately but completes asynchronously.
The `drill-restore.sh` script waits 8 seconds and polls `/api/health` before running PRAGMA.
If running manually, wait at least 8s after the 204 before executing `PRAGMA integrity_check`.
