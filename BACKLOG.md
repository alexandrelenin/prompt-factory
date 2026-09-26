# Backlog: prompt-factory-db

Technical debt and deferred items tracked here for future milestones.

## B-04 — Off-Host Backup Transfer (OPS-03)

**Status:** ✅ Feito em 2026-09-25 (desenho diferente do planejado aqui)
**Decision date:** 2026-05-29 (adiado) · 2026-09-25 (resolvido)

O PB de prod mudou do druska para o Contabo, e o `cron-backup.sh` do druska foi aposentado. Hoje o
backup é o cron **nativo** do PB no Contabo (03:00 UTC, keep 7) e o **artur-1 puxa** os zips via
rsync com uma chave `rrsync -ro` (`deploy/backup/pull-offsite.sh`), com validação, retenção 7+4 e
drill de restore (`deploy/backup/drill-restore.sh`).

**Reference:** `deploy/backup/RUNBOOK.md` (desenho, verificação, drill, restore e pendências).
**Requirement:** OPS-03.
