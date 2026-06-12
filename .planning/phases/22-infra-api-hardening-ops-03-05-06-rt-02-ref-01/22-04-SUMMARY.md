---
phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01
plan: "04"
subsystem: infra
tags: [cron, style-guide, competitor-refs, docker, pocketbase, openai]
dependency_graph:
  requires: []
  provides: [REF-01-cron-semanal, competitor-style-guide-refresh]
  affects: [competitor-style-guide.json-no-container]
tech_stack:
  added: []
  patterns:
    - cron user-level (crontab alex@druska) para job semanal sem sudo
    - docker cp + docker restart como mecanismo de propagação (sem rebuild de imagem)
    - append-only run log com generated_at + refs + PASS/FAIL por run (D-12)
key_files:
  created:
    - deploy/refresh/refresh-style-guide.js
    - deploy/refresh/package.json
    - deploy/refresh/pf-refresh-style-guide.service
    - deploy/refresh/pf-refresh-style-guide.timer
    - deploy/refresh/README.md
  modified: []
decisions:
  - "Mecanismo de propagação (b): docker cp + docker restart — arquivo baked na imagem (0 volumes), sem rebuild"
  - "Crontab user-level (alex) em vez de systemd (sem NOPASSWD para systemctl no druska)"
  - "Superuser auth (_superusers collection) em vez de user JWT — alinhado com D-09"
  - "Health check via docker exec cat em vez de HTTP localhost (porta 3050 não exposta no host)"
metrics:
  duration: "311s (5m 11s)"
  completed: "2026-06-12"
  tasks_completed: 3
  files_created: 5
---

# Phase 22 Plan 04: REF-01 Weekly Style-Guide Refresh — Summary

**One-liner:** Cron semanal no druska regenera competitor-style-guide.json de 373 refs via gpt-4o-mini e propaga ao container via docker cp + restart sem rebuild de imagem.

## Completed Tasks

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | refresh-style-guide.js cron script | bb17c78 | deploy/refresh/refresh-style-guide.js, package.json |
| 2 | Mecanismo de propagação (b) | — | decisão resolvida antes da execução (Alex) |
| 3 | Timer/cron + README + instalação druska | 89908b1, e82b10a | *.service, *.timer, README.md |

## Critical Investigation: Mechanism (b) Viability

**Resultado: VIAVEL** — com adaptação.

Investigação inicial revelou:
- `docker inspect` do container `nlcuerhphhsx5colix4qteam-222213739139` → **0 volumes montados**
- `/app/competitor-style-guide.json` está **baked na imagem** (não acessível pelo host via bind mount)
- Não existe caminho de volume host → container onde escrever diretamente

Mecanismo (b) implementado via **docker cp + docker restart** — padrão estabelecido no projeto (STATE.md decisão Phase 17-03: "Deploy sem remote origin: docker cp + docker restart"). O script:
1. Gera o JSON em `/tmp/competitor-style-guide-refresh.json`
2. `docker cp /tmp/... <container>:/app/competitor-style-guide.json`
3. `docker restart <container>` — ~12s de downtime (aceitável para cron semanal)
4. Verifica via `docker exec cat` que `generated_at` dentro do container bate com o esperado

## Test Run Results

```
Run manual em 2026-06-12T22:34:
- 373 refs fetched (327 description, 46 transcription)
- WR-02: dropped 207 descriptions (cap MAX_REFS_PER_TYPE=120)
- gpt-4o-mini: 3923 prompt + 578 completion tokens
- Custo: $0.000935
- docker cp: OK
- docker restart: OK (container up em ~12s)
- generated_at=2026-06-12 confirmado no container
- refresh.log: result=PASS | cost=$0.000935
```

Log file em druska: `/home/alex/pb-promptfactory/refresh/refresh.log`

## Cron Schedule

Instalado via crontab user-level (alex@druska):
```
0 5 * * 0 /usr/bin/node /home/alex/pb-promptfactory/refresh/refresh-style-guide.js >> /home/alex/pb-promptfactory/refresh/refresh.log 2>&1
```
Domingo 05:00 UTC — após backup diário (03:30), sem colisão.

Systemd units criadas no repo (referência para instalação root eventual):
- `pf-refresh-style-guide.service` (Type=oneshot, EnvironmentFile)
- `pf-refresh-style-guide.timer` (OnCalendar=weekly=Sun 05:00, Persistent=true)

Note: `sudo` requer senha interativa no druska (sem NOPASSWD para systemctl/cp). Crontab user-level é o padrão estabelecido no projeto (idêntico ao cron-backup.sh).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Health check via HTTP localhost falhou**
- **Found during:** Task 3 test run
- **Issue:** `fetch http://localhost:3050/api/health` falhou — porta 3050 não está exposta no host (Coolify roteia pelo Traefik, não bind-mount de porta)
- **Fix:** Substituído por `docker exec cat /app/competitor-style-guide.json` + verificação do `generated_at` dentro do container
- **Files modified:** deploy/refresh/refresh-style-guide.js
- **Commit:** e82b10a

**2. [Rule 3 - Blocking] systemd install requer sudo com senha**
- **Found during:** Task 3 instalação
- **Issue:** `sudo systemctl` requer senha interativa; druska não tem NOPASSWD para esse comando; SSH não-TTY não pode prompts interativos
- **Fix:** Instalado via crontab user-level (alex@druska) — padrão já estabelecido no projeto pelo cron-backup.sh. Systemd units ficam no repo como artefatos de referência para eventual instalação root.
- **Impact:** Observabilidade via `systemctl status` não disponível (usa `tail refresh.log` + crontab)
- **Commit:** 89908b1

## Known Stubs

Nenhum stub. O cron está ativo e o primeiro run real produziu um style-guide válido em prod.

## Threat Flags

Nenhuma surface nova. Todas as ameaças do threat model foram mitigadas:
- T-22-13: OPENAI_API_KEY e credencial PB em `.env` chmod 600 em druska (não commitado)
- T-22-14: User-Agent explícito nas chamadas ao PB (`pocketbase` SDK envia UA por padrão)
- T-22-15: WR-02 caps preservados do analog (capRefs + budget + MAX_PROMPT_TOKENS)
- T-22-16: Mecanismo de propagação implementado e validado (docker cp + restart, generated_at confirmado)
- T-22-17: Log append-only com PASS/FAIL + generated_at + refs por run

## Self-Check: PASSED

- `deploy/refresh/refresh-style-guide.js` — FOUND, syntax OK, node --check passes
- `deploy/refresh/pf-refresh-style-guide.timer` — FOUND, OnCalendar present
- `deploy/refresh/pf-refresh-style-guide.service` — FOUND, ExecStart present
- `deploy/refresh/README.md` — FOUND
- Commits: bb17c78, 89908b1, e82b10a — FOUND in git log
- Container running post-restart: `docker ps` STATUS=Up, generated_at=2026-06-12 inside container
- Crontab installed: `crontab -l | grep REF-01` returns the entry
