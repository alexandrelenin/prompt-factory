---
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
plan: "01"
subsystem: database
tags: [pocketbase, migration, jsvm, schema, server-js, openai-prompt]

requires:
  - phase: 17-01
    provides: migration pattern 1700000011 (SelectField, guard getByName, up/down)
  - phase: 17-03
    provides: deploy mechanism via docker cp + docker restart no druska

provides:
  - migration 1700000014 deployed: scenarios.speaker (required=false, values main|companion)
  - technical_specs.camera_type canonized: companion_daughter→companion, walk_movement→walk
  - /api/generate-scenarios emits scenario_type field in JSON schema (4 values: solo/movement/vehicle/situational_character)

affects: [phase-21, phase-20-03, phase-20-04]

tech-stack:
  added: []
  patterns:
    - SelectField canonization: update camField.values directly, guard by checking old value presence
    - SCENARIO_SYSTEM_PROMPT extension: append CAMPO instruction before guideSection

key-files:
  created:
    - deploy/pocketbase/pb_migrations/1700000014_speaker_field.js
  modified:
    - /home/alex/projects/prompt-factory/api/server.js (SCENARIO_SYSTEM_PROMPT + userPrompt)

key-decisions:
  - "Migration 1700000014 usa guard getByName para speaker e verifica presença de companion_daughter para canonização — ambos idempotentes"
  - "DOWN não reverte camera_type canonização — valores curtos são a forma canônica permanente"
  - "Deploy via docker cp para /app/pb_migrations/ (não /app/pb_data/migrations/) — lição aprendida: pb_data/migrations é diretório de dados, pb_migrations é o diretório de código executado pelo JSVM"

requirements-completed: [VAR-04, VAR-05]

duration: ~25min
completed: 2026-06-12
---

# Phase 20 Plan 01: Speaker Field + camera_type Canonization + scenario_type no Prompt Summary

**Migration 1700000014 deployada em prod (scenarios.speaker + canonização camera_type), e /api/generate-scenarios estendido para emitir scenario_type nos 4 valores do enum.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-06-12T16:34:00Z
- **Completed:** 2026-06-12T16:42:00Z
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments

- Migration `1700000014_speaker_field.js` criada, commitada e deployada em prod via docker cp + docker restart
- `scenarios.speaker` SelectField (required=false, values: main|companion) adicionado — pré-requisito para o engine de falas (Plan 03) atribuir speaker correto
- `technical_specs.camera_type` canonizado: `companion_daughter→companion`, `walk_movement→walk` (sem underscores) — permite `pickCompatibleTechSpec` fazer match direto
- `/api/generate-scenarios` instrui o modelo OpenAI a emitir `scenario_type` classificado nas 4 categorias, cenas novas já saem pré-classificadas

## Task Commits

1. **Task 1: Migration PB — speaker + canonização camera_type** - `29e7978` (feat) — repositório prompt-factory-db
2. **Task 2: Deploy em prod + verificação** - deploy via docker cp, sem commit separado (migration já commitada na Task 1)
3. **Task 3: Estender /api/generate-scenarios para scenario_type** - `8b7d5ee` (feat) — repositório prompt-factory

## Files Created/Modified

- `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` — Migration JSVM: campo speaker (SelectField required=false, main|companion) + canonização camera_type (companion_daughter→companion, walk_movement→walk), guard getByName para idempotência, up+down functions
- `/home/alex/projects/prompt-factory/api/server.js` — SCENARIO_SYSTEM_PROMPT: instrução `CAMPO scenario_type` com 4 valores; userPrompt: `"scenario_type":"..."` adicionado ao formato JSON de saída

## Decisions Made

- Deploy via `docker cp /tmp/1700000014... container:/app/pb_migrations/` (não `/app/pb_data/migrations/`) — a primeira tentativa copiou para o diretório errado (`pb_data/migrations`); o JSVM carrega de `/app/pb_migrations/`. Corrigido na mesma sessão.
- DOWN function não reverte a canonização de camera_type: os valores curtos são a forma canônica e reverter para underscores quebraria o engine.
- Guard de canonização verifica presença de `companion_daughter` (valor antigo) em vez de verificar ausência dos valores novos — mais robusto.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Diretório correto de migrations no container**
- **Found during:** Task 2 (deploy)
- **Issue:** Primeira tentativa copiou para `/app/pb_data/migrations/` (diretório de dados). O PocketBase não executou a migration — logs mostraram apenas "Server started" sem a migration 1700000014.
- **Fix:** Identificado via `find /app -name "17000000*.js"` que as migrations 11-13 estão em `/app/pb_migrations/`. Segunda cópia para o diretório correto + restart = migration aplicada com sucesso.
- **Files modified:** nenhum — correção de procedimento de deploy
- **Committed in:** N/A (deploy via SSH)

---

**Total deviations:** 1 auto-fixed (blocking — wrong target directory for docker cp)
**Impact on plan:** Sem impacto no resultado final. Migration aplicada corretamente após correção.

## Issues Encountered

- API pública `https://pb.institutosintonia.com.br/api/collections/*` retornou HTTP 530 (Cloudflare) durante verificação inicial. Resolvido usando python3 no host druska para fazer chamadas autenticadas direto ao localhost:8080 do container via `docker exec wget`.

## Verification Results

| Check | Resultado |
|-------|-----------|
| Log container: 1700000014 aplicada sem erro | PASS — 4 linhas de log confirmando speaker + camera_type |
| scenarios.speaker values | PASS — `['main', 'companion']` |
| scenarios.speaker required | PASS — `False` |
| technical_specs.camera_type values | PASS — `['standard', 'companion', 'dialogue', 'walk', 'vehicle']` |
| grep -c "scenario_type" server.js | PASS — 2 ocorrências (SYSTEM_PROMPT + userPrompt) |

## Known Stubs

Nenhum — as mudanças são schema/prompt estáticos sem dados de UI dependentes.

## Threat Surface Scan

Nenhum novo endpoint ou boundary de trust introduzido. A instrução adicionada ao SCENARIO_SYSTEM_PROMPT é texto estático sem interpolação de input do usuário (T-20-01-03: accept, conforme threat model do plano).

## Next Phase Readiness

- **Phase 20-02 e subsequentes:** podem iniciar — `scenarios.speaker` disponível em prod, `camera_type` canonizado, `scenario_type` emitido pelo endpoint de geração
- **Phase 21 (Motor Unificado):** pré-requisito `scenario_type` no schema da API satisfeito

---

## Self-Check: PASSED

- [x] `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js` existe e commitado — `29e7978`
- [x] Commit `8b7d5ee` existe no repo prompt-factory — confirmado acima
- [x] Migration aplicada em prod — logs confirmam 4 linhas de execução sem erros
- [x] scenarios.speaker PASS — valores `['main', 'companion']`, required False
- [x] technical_specs.camera_type PASS — valores `['standard', 'companion', 'dialogue', 'walk', 'vehicle']`
- [x] server.js scenario_type PASS — 2 ocorrências (SYSTEM_PROMPT + userPrompt)

---
*Phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo*
*Completed: 2026-06-12*
