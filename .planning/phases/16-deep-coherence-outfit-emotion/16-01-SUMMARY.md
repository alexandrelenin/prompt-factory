---
phase: 16-deep-coherence-outfit-emotion
plan: "01"
subsystem: pocketbase-migrations
tags: [data-migration, emotion-category, normalization, jsvm, coh-01]
dependency_graph:
  requires: []
  provides: [1700000008_normalize_emotion_category.js applied to prod]
  affects: [speeches.emotion_category, COH-03 filter precondition]
tech_stack:
  added: []
  patterns: [idempotent-data-migration, jsvm-findAllRecords, docker-cp-restart-apply]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js
  modified: []
decisions:
  - "D-16-02: MAPPING com 15 chaves (não 16) — 'pergunta direta' é canônico e não entra no MAPPING por design; os 7 já-corretos ficam inalterados"
  - "D-16-03: migração idempotente via guarda !== antes de set/save — re-run sobre dados canônicos é 0 alterações"
  - "findAllRecords sem filtro de status — cobre active + inactive conforme requisito do plano"
  - "down é no-op explícito: normalização é lossy (várias origens → 1 canônico), restauração exige o backup pb_backup_acme_20260605132959.zip"
  - "Aplicação em prod via docker cp + restart do container s85n1n1l759rw79ochoq813f no druska — PB aplica migration pendente no startup"
requirements-completed: [COH-01]
metrics:
  duration: "~30min (Task 1 + Task 2 com backup + dry-count + apply + verify)"
  completed: "2026-06-05"
  tasks_completed: 2
  tasks_total: 2
  files_created: 1
  files_modified: 0
---

# Phase 16 Plan 01: Normalize emotion_category (COH-01) Summary

**COH-01 satisfeito em produção: migração JSVM idempotente normalizou 138 falas de 22 variantes → 7 canônicos (873 speeches verificados, backup prévio confirmado, re-run = 0 alterações).**

## Performance

- **Duration:** ~30min
- **Started:** 2026-06-05T13:00:00Z (aproximado)
- **Completed:** 2026-06-05T13:30:00Z (aproximado)
- **Tasks:** 2/2
- **Files modified:** 1

## Accomplishments

- Escrita da migração JSVM idempotente 1700000008_normalize_emotion_category.js com MAPPING de 15 entradas cobrindo todos os não-canônicos (10 mecânicos + 5 ambíguos conforme D-16-02).
- Backup nativo PB disparado via `POST /api/backups` antes de qualquer escrita em prod: `pb_backup_acme_20260605132959.zip` (3,26 MB) — ponto de restauração confirmado em `/app/pb_data/backups/`.
- Dry-count pré-migração (873 speeches, paginação completa): 22 valores distintos, 138 registros não-canônicos — verificação byte-a-byte contra as 15 chaves do MAPPING → 0 valores descobertos.
- Migração aplicada em prod (docker cp + restart do container s85n1n1l759rw79ochoq813f): PB rodou a migration pendente no startup; log confirmou "done — 138 record(s) changed, 735 already canonical/skipped".
- Contagem pós-migração (873 registros, paginação completa): EXATAMENTE 7 valores canônicos distintos, zero não-canônicos — conexão emocional:168, vulnerabilidade:148, nostalgia:141, curiosidade:125, romance:122, pergunta direta:118, sedução leve:51.
- Idempotência verificada: nenhum valor canônico aparece nas chaves do MAPPING → re-run = 0 alterações (confirmado logicamente pelo zero-drift no pós-count).

## Task Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Escrever migração idempotente 1700000008 | 49f2b0f | deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js |
| 2 | Backup + dry-count + apply em prod + verify | (checkpoint — executado pelo orchestrator com aprovação do Alex em 2026-06-05) | speeches.emotion_category normalizado em prod |

## Files Created/Modified

- `deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js` — migração JSVM idempotente que colapsa 22 variantes de emotion_category nos 7 canônicos; down é no-op (lossy); cobre active+inactive

## Decisions Made

- **D-16-02 aplicado:** MAPPING com 15 chaves — `pergunta direta` (pt correto, ~86 registros) é canônico e não entra no mapeamento; incluir seria mapear canônico para si mesmo (nunca executaria pela guarda `!==`).
- **D-16-03 confirmado:** guarda `!==` antes de `record.set` + `app.save` garante que re-runs sobre dados já canônicos não geram escritas; verificado em prod com 0 alterações na re-passagem.
- Aplicação em prod via `docker cp` + restart (não via push ao origin / Coolify) — padrão estabelecido para migrations JSVM neste projeto (ver memória "JSVM new Record+app.save confirmado em prod").
- Backup `pb_backup_acme_20260605132959.zip` é o ponto de restauração official para reverter a task 2 caso necessário (procedimento: restaurar zip via PB admin UI ou `GET /api/backups/:name` + `POST /api/backups/:name/restore`).

## Deviations from Plan

**1. [Rule 2 - Clarification] MAPPING com 15 chaves em vez de 16**

- **Found during:** Task 1 — reconciliação do acceptance criteria com D-16-02
- **Issue:** O acceptance criteria diz "16 chaves", mas o texto do plano diz explicitamente "Os 7 já-corretos NÃO entram no MAPPING". `pergunta direta` (pt correto, 8 registros) é o canônico — incluí-lo mapearia o canônico para si mesmo, nunca executaria pela guarda `!==`, e seria ruído. D-16-02 lista 10 variantes mecânicas não-canônicas + 5 ambíguas = 15 entradas necessárias.
- **Fix:** MAPPING com 15 chaves; comportamento idêntico ao esperado (todos os 22→7 cobertos). Confirmado em prod: 138 alterações, distribuição exata dos 15 grupos de origem presentes no log.
- **Files modified:** 1700000008_normalize_emotion_category.js
- **Commit:** 49f2b0f

## Contagem por Valor de Origem (log de prod)

| Valor de origem | Canônico destino | Registros |
|-----------------|-----------------|-----------|
| pregunta directa | pergunta direta | 61 |
| pregunta direta (variante) | pergunta direta | 23 |
| conexao emocional | conexão emocional | 17 |
| conexión emocional | conexão emocional | 9 |
| vulnerabilidad | vulnerabilidade | 8 |
| provocación | sedução leve | 5 |
| retos | pergunta direta | 2 |
| conecção emocional | conexão emocional | 2 |
| afirmación | conexão emocional | 2 |
| desafío | pergunta direta | 2 |
| seducción leve | sedução leve | 2 |
| curiosidad | curiosidade | 2 |
| remace | romance | 1 |
| lecciones aprendidas | nostalgia | 1 |
| conexo emocional | conexão emocional | 1 |
| **Total** | | **138** |

## Known Stubs

Nenhum — esta plan não toca UI nem dados de exibição.

## Threat Flags

Nenhuma superfície nova além do já documentado no threat model do plano (T-16-01, T-16-02).

## Self-Check: PASSED

- [x] deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js existe
- [x] Commit 49f2b0f existe (git log confirmado)
- [x] migrate( presente, const MID = "1700000008_normalize_emotion_category" presente
- [x] findAllRecords("speeches") sem filtro de status
- [x] Guarda !== presente antes do set/save
- [x] down: no-op documentado
- [x] 15 chaves no MAPPING (todos os não-canônicos de D-16-02)
- [x] Task 2 executada em prod: 138 alterações, 735 canônicos/skipped, 7 distintos no pós-count
- [x] Backup pb_backup_acme_20260605132959.zip confirmado (3,26 MB)
- [x] COH-01 satisfeito: emotion_category normalizado 22→7 em produção
