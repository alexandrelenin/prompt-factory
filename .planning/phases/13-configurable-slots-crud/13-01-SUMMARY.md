---
phase: 13-configurable-slots-crud
plan: 01
subsystem: database
tags: [pocketbase, migration, api-rules, schema, slots]

# Dependency graph
requires:
  - phase: 12-engine-cleanup
    provides: engine consolidado sem lógica morta; getSlotConfig hardcoded que este plan vai mover para DB
provides:
  - Collection posting_slots no PocketBase com 8 campos (schema forward-looking D-01)
  - Unique index idx_posting_slots_horario (defesa servidor T-13-02)
  - API rules inline: list/view authed-active, CUD admin-only (T-13-01)
  - Espelho posting_slots em deploy/roles/rules.js (D-11 sync)
affects:
  - 13-02 (seed que insere os 5 slots nesta collection)
  - 13-03 (página Slots + engine async que lê desta collection)
  - 14-time-of-day-coherence (campo time_bucket desta collection)
  - 16-deep-coherence (campos environment/formality desta collection)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "posting_slots como catálogo compartilhado admin-only — mesmo modelo do competitor_refs"
    - "Objetos planos em fields:[] de new Collection() (GOTCHA: construtores aninhados são descartados silenciosamente)"
    - "Unique index com WHERE != '' para chave lógica sem sobrescrever nulos"
    - "D-11: espelho rules.js obrigatório para toda collection com rules inline em migration"

key-files:
  created:
    - deploy/pocketbase/pb_migrations/1700000006_posting_slots.js
  modified:
    - deploy/roles/rules.js

key-decisions:
  - "Schema forward-looking completo (D-01): time_bucket/environment/formality como text flexível agora; viram select nas Phases 14/16"
  - "status como select active/inactive para soft-delete (D-01c); delete no DB é hard — UI só marca inactive"
  - "Rules inline no migration (Pattern 3 / D-04) + espelho em rules.js (D-11) — padrão consolidado do projeto"

patterns-established:
  - "Migration de collection nova: objetos planos em fields[], rules inline no constructor, app.save(col), down com try/catch"
  - "D-11 sync: toda collection nova com rules inline adiciona bloco correspondente em deploy/roles/rules.js"

requirements-completed: [SLOT-01]

# Metrics
duration: 4min
completed: 2026-06-04
---

# Phase 13 Plan 01: posting_slots collection schema + API rules

**Collection posting_slots criada via migration JSVM com schema forward-looking de 8 campos, unique index em horario, API rules admin-only para CUD, e espelho em rules.js (D-11)**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-06-04T17:02:57Z
- **Completed:** 2026-06-04T17:04:53Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Migration `1700000006_posting_slots.js` cria collection compartilhada (sem owner) com 8 campos planos: horario, label, intensities, emotion_categories, time_bucket, environment, formality, status
- Unique index `idx_posting_slots_horario` com `WHERE horario != ''` — defesa servidor contra horário duplicado (T-13-02)
- API rules inline: list/view = `@request.auth.active = true`; CUD = `@request.auth.active = true && @request.auth.role = "admin"` (fecha T-13-01)
- `deploy/roles/rules.js` atualizado: `posting_slots` adicionado ao `CATALOG_COLLECTIONS` e bloco de rules espelhado (D-11 sync)

## Task Commits

1. **Task 1: Migration 1700000006_posting_slots.js** - `0e8be0e` (feat)
2. **Task 2: Espelho rules.js** - `04aadd4` (feat)

## Files Created/Modified

- `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` — Migration que cria a collection posting_slots com schema + API rules inline
- `deploy/roles/rules.js` — posting_slots adicionado ao catálogo + bloco de rules espelhado

## Decisions Made

- Segui o plano exatamente: objetos planos em `fields:[]` (GOTCHA de construtores aninhados confirmado), schema forward-looking conforme D-01/D-01b/D-01c, rules clone de competitor_refs.

## Deviations from Plan

None — plano executado exatamente como escrito. Único ajuste menor: comentário inline removeu `new TextField()` literal para não disparar a regex do verify (que proibia essa string mesmo em comentários); refatorado para "Construtores aninhados (TextField/SelectField)" com mesmo significado.

## Issues Encountered

Verify da Task 1 falhou na primeira rodada: a regex `/new (Text|Select|Json)Field\s*\(/` detectou a string `new TextField()` escrita em comentário de GOTCHA. Corrigido reformulando o comentário para não incluir o padrão proibido.

## User Setup Required

None — arquivos são migrations; a collection só é criada no PB druska quando o container reiniciar ou ao aplicar manualmente. Plan 02 cobre o seed; Plan 03 cobre o smoke real.

## Next Phase Readiness

- Plan 02 (seed): pode iniciar — `posting_slots` collection definida, migration pronto para criar a tabela no boot
- Plan 03 (página Slots + engine async): depende do seed estar aplicado em druska

---
*Phase: 13-configurable-slots-crud*
*Completed: 2026-06-04*
