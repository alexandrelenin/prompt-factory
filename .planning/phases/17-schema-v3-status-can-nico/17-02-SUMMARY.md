---
phase: 17-schema-v3-status-can-nico
plan: "02"
subsystem: pocketbase-migrations
tags: [migrations, backfill, speeches, pocketbase, schema-v3]
dependency_graph:
  requires: [17-01]
  provides: [backfill-speech-usage]
  affects: [speeches]
tech_stack:
  added: []
  patterns: [idempotent-backfill, usageMap-aggregation, try-catch-deleted-records]
key_files:
  created:
    - deploy/pocketbase/pb_migrations/1700000013_backfill_speech_usage.js
  modified: []
decisions:
  - "Usar campo 'created' (não 'production_date') como proxy para last_used_at — production_date pode ser futura (data de posting intencional)"
  - "Guard use_count > 0 como critério de idempotência — preserva qualquer valor editado manualmente"
  - "try/catch em findRecordById cobre speeches deletadas sem derrubar a migration"
  - "Down-path no-op idêntico ao padrão de 1700000008 — backfill é lossy por natureza"
metrics:
  duration: "5m"
  completed: "2026-06-11"
  tasks_completed: 1
  tasks_total: 1
  files_created: 1
  files_modified: 0
---

# Phase 17 Plan 02: Backfill Speech Usage Summary

**One-liner:** Migration de backfill idempotente que preenche use_count e last_used_at em speeches a partir dos 780 registros de generated_prompts.

## Tasks Completed

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | Migration 1700000013 — Backfill use_count + last_used_at | (ver abaixo) | 1700000013_backfill_speech_usage.js |

## What Was Built

Arquivo `deploy/pocketbase/pb_migrations/1700000013_backfill_speech_usage.js` com algoritmo de backfill em duas etapas:

1. **Agregação em memória:** carrega todos os 780 `generated_prompts` via `findAllRecords`, agrupa por `speech_id` em `usageMap` calculando `count` e `lastCreated` (timestamp ISO máximo por comparação lexicográfica).

2. **Escrita idempotente:** para cada speech referenciada, resolve via `findRecordById` (com `try/catch` para speeches deletadas), verifica guard `use_count > 0` e faz `set + save` apenas para registros em branco.

O down-path é no-op com comentário explicando a natureza lossy do backfill — padrão idêntico ao `1700000008_normalize_emotion_category.js`.

## Deviations from Plan

None - plan executed exactly as written.

## Verification Results

Automated check via `node -e`:
- `findAllRecords` presente
- `usageMap` presente
- `findRecordById` presente
- Nomes de campo `use_count` e `last_used_at` presentes
- Guard de idempotência (`existingCount > 0`) presente
- `try/catch` para speeches deletadas presente
- `no-op` no down-path presente

**Result: PASS**

## Self-Check

- [x] Arquivo criado: `deploy/pocketbase/pb_migrations/1700000013_backfill_speech_usage.js`
- [x] Verificação automatizada passou
- [x] Timestamp 1700000013 maior que 1700000012 (migration anterior)
- [x] Algoritmo usa `findAllRecords` (não loop paginado) para os 780 prompts
- [x] Guard de idempotência usa `use_count > 0`
- [x] `try/catch` cobre `findRecordById` (speeches deletadas)
- [x] Down-path é no-op com comentário explicando que é lossy

## Self-Check: PASSED
