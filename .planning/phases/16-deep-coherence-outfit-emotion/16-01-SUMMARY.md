---
phase: 16-deep-coherence-outfit-emotion
plan: "01"
subsystem: pocketbase-migrations
tags: [data-migration, emotion-category, normalization, jsvm, coh-01]
dependency_graph:
  requires: []
  provides: [1700000008_normalize_emotion_category.js]
  affects: [speeches.emotion_category]
tech_stack:
  added: []
  patterns: [idempotent-data-migration, jsvm-findAllRecords]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js
  modified: []
decisions:
  - "MAPPING com 15 chaves (não 16): 'pergunta direta' é canônico e não entra no MAPPING por design (D-16-02 + plano)"
  - "findAllRecords sem filtro de status — cobre active + inactive conforme requisito"
  - "down é no-op explícito: normalização é lossy, restauração requer backup"
metrics:
  duration: "5min"
  completed: "2026-06-05"
  tasks_completed: 1
  tasks_total: 2
  files_created: 1
  files_modified: 0
---

# Phase 16 Plan 01: Normalize emotion_category (COH-01) Summary

**One-liner:** Migração JSVM idempotente que colapsa 15 variantes não-canônicas de emotion_category nos 7 canônicos aprovados (D-16-02), cobrindo falas ativas e inativas.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Escrever migração idempotente 1700000008 | 49f2b0f | deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js |

## Task 2 — Checkpoint Ativo

Task 2 (backup + dry-count + aplicar em prod + verificar) é `type="checkpoint:human-verify"` e requer aprovação explícita antes de escrever em dados de produção (threat model T-16-01).

## Deviations from Plan

**1. [Rule 2 - Clarification] MAPPING com 15 chaves em vez de 16**

- **Found during:** Task 1 — reconciliação do acceptance criteria com D-16-02
- **Issue:** O acceptance criteria diz "16 chaves", mas o texto do plano diz explicitamente "Os 7 já-corretos NÃO entram no MAPPING". `pergunta direta` (pt correto, 8 registros) é o canônico — incluí-lo mapearia o canônico para si mesmo, nunca executaria pela guarda `!==`, e seria ruído. D-16-02 lista 10 variantes mecânicas não-canônicas + 5 ambíguas = 15 entradas necessárias.
- **Fix:** MAPPING com 15 chaves; comportamento idêntico ao esperado (todos os 22→7 cobertos).
- **Files modified:** 1700000008_normalize_emotion_category.js
- **Commit:** 49f2b0f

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
