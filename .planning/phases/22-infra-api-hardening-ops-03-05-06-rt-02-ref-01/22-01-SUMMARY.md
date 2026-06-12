---
phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01
plan: 01
subsystem: infra
tags: [backup, rsync, ssh, systemd, pocketbase, artur-1, tailscale]

requires:
  - phase: none
    provides: cron-backup.sh scaffolding pattern already on druska

provides:
  - offsite-rsync.sh: authenticated PB zip download + rsync druska→artur-1 + 7+4 rotation
  - pf-backup-offsite.service + .timer: systemd units for 04:00 UTC daily run
  - artur-1 host key in druska known_hosts

affects: [ops-03, backup-runbook, druska-crontab]

tech-stack:
  added: []
  patterns:
    - "PB file-token download: POST /api/files/token → GET /api/backups/{key}?token=..."
    - "Off-host rotation via SSH remote ls -1t | tail -n +N | xargs rm"
    - "Weekly snapshot: copy latest daily→weekly on DOW=7"

key-files:
  created:
    - deploy/backup/offsite-rsync.sh
    - deploy/backup/pf-backup-offsite.service
    - deploy/backup/pf-backup-offsite.timer
  modified:
    - deploy/backup/RUNBOOK.md

key-decisions:
  - "Agendamento NÃO ativado (crontab/timer); depende da pubkey no artur-1 — documentado pronto p/ ativar"
  - "StrictHostKeyChecking=yes mantido (T-22-02: não desabilitar verificação de host)"
  - "Script NÃO dispara POST /api/backups — só baixa o zip mais recente criado pelo cron-backup.sh das 03:30"
  - "Rotação weekly via DOW=7 (domingo) — discretionary D-03"
  - "ExecStart aponta para /home/alex/pb-promptfactory/backup/offsite-rsync.sh no druska"

requirements-completed: [OPS-03]

duration: 25min
completed: 2026-06-12
---

# Phase 22 Plan 01: OPS-03 Off-Host Backup Summary

**rsync autenticado druska→artur-1 com download de zip via PB file-token, rotação 7 daily + 4 weekly e units systemd prontas — agendamento pendente de autorização de pubkey no artur-1**

## Performance

- **Duration:** 25 min
- **Started:** 2026-06-12T22:45:00Z
- **Completed:** 2026-06-12T23:10:00Z
- **Tasks:** 3 (Task 1 já resolvida pelo Alex; Tasks 2+3 executadas)
- **Files modified:** 4

## Accomplishments

- `offsite-rsync.sh` criado com scaffolding completo: auth superuser PB, file-token download, rsync com SSH key dedicada, rotação 7 daily + 4 weekly via SSH remoto, log `tee -a` PASS/FAIL
- Units `pf-backup-offsite.service` (oneshot) e `.timer` (OnCalendar=04:00 UTC, Persistent=true) criadas no repo
- Host key do artur-1 (100.117.92.47) adicionada ao known_hosts do druska via `ssh-keyscan`
- Script copiado para `~/pb-promptfactory/backup/offsite-rsync.sh` no druska; `bash -n` OK; `chmod +x` aplicado
- RUNBOOK.md atualizado com §Off-Host Transfer: destino, passo pendente, como testar, como ativar

## Task Commits

1. **Tasks 2+3: offsite-rsync.sh + units + RUNBOOK** - `b9bf610` (feat)

## Files Created/Modified

- `deploy/backup/offsite-rsync.sh` — Script principal: PB auth + file-token download + rsync + rotação 7+4
- `deploy/backup/pf-backup-offsite.service` — Unit oneshot; ExecStart→/home/alex/pb-promptfactory/backup/offsite-rsync.sh
- `deploy/backup/pf-backup-offsite.timer` — Timer 04:00 UTC, Persistent=true
- `deploy/backup/RUNBOOK.md` — §Off-Host Transfer reescrita: status implementado, passo pendente, comandos de ativação

## Decisions Made

- Agendamento (crontab/systemd) deliberadamente NÃO ativado: rsync retorna `Permission denied (publickey,password)` até pubkey instalada no artur-1
- `StrictHostKeyChecking=yes` mantido para mitigar T-22-02 (spoofing)
- Script NÃO dispara `POST /api/backups` — evita colisão 400 com cron-backup.sh (Pitfall 1)
- Rotação weekly baseada em DOW (dia da semana = domingo) — solução simples sem depender de datas

## Deviations from Plan

Nenhuma — plano executado conforme especificado, com as restrições explícitas do contexto:
- Task 1 (checkpoint:decision) já estava resolvida pelo Alex
- Ativação do timer/crontab explicitamente adiada (dependência de pubkey pendente)
- sudo não tentado no druska (sem TTY; mesmo padrão que 22-04)

## Issues Encountered

**grep de verificação relatou falsos positivos** para `data.db` e `POST /api/backups`: as ocorrências estão exclusivamente em comentários de documentação ("Do NOT..."), não em código executável. Verificado com `grep -n`.

## Pending (Reportar ao Alex)

**Passo pendente: instalar a pubkey no artur-1** (requer senha do host).

Executar no druska (ou localmente) com a senha do artur-1:
```bash
ssh-copy-id -i ~/.ssh/id_ed25519_artur.pub alex@100.117.92.47
```

Após instalação, testar:
```bash
# No druska:
ssh -i ~/.ssh/id_ed25519_artur -o StrictHostKeyChecking=yes alex@100.117.92.47 'echo OK'
# Depois:
bash ~/pb-promptfactory/backup/offsite-rsync.sh
tail -20 ~/pb-promptfactory/backups/offsite-rsync.log
```

Se exit 0 e log PASS → ativar o crontab:
```bash
# crontab -e no druska:
0 4 * * * /home/alex/pb-promptfactory/backup/offsite-rsync.sh >> /home/alex/pb-promptfactory/backups/offsite-rsync.log 2>&1
```

## Next Phase Readiness

- Script e units estão prontos; nenhum bloqueio de código para outras fases
- 22-02 (RT-02 SSE Cloudflare), 22-03 (OPS-05 Bearer), 22-04 (REF-01) todos concluídos
- Fase 22 completa após: (a) pubkey artur-1 + teste rsync, (b) ativação do crontab

## Self-Check: PASSED

- `deploy/backup/offsite-rsync.sh` existe e `bash -n` OK
- `deploy/backup/pf-backup-offsite.service` existe com ExecStart
- `deploy/backup/pf-backup-offsite.timer` existe com OnCalendar
- `deploy/backup/RUNBOOK.md` atualizado
- Commit `b9bf610` existe no git log

---
*Phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01*
*Completed: 2026-06-12*

---

## Atualização 2026-06-12 — COMPLETO (pubkey instalada pelo Alex)

- Alex autorizou a pubkey no artur-1; SSH com chave OK (`alex@100.117.92.47`, retorna `alex@artur`).
- Dirs criados no destino: `~/backups/prompt-factory/{daily,weekly}`.
- **Test run do `offsite-rsync.sh` no druska: PASS** — baixou `pb_daily_20260612_073001.zip` (3.79 MB) via file token, rsync para `daily/`, rotação OK, exit 0. Zip confirmado no artur-1.
- **Cron ativado no druska:** `0 4 * * * /home/alex/pb-promptfactory/backup/offsite-rsync.sh >> .../offsite-rsync.log 2>&1` (roda 04:00, depois do cron-backup das 03:30).
- Units systemd permanecem no repo como referência; agendamento ativo via crontab user-level (druska exige TTY p/ `sudo systemctl`).

**OPS-03 fechado.**
