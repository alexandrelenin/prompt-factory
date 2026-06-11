---
phase: 17-schema-v3-status-can-nico
plan: "03"
subsystem: pocketbase-migrations
tags: [deploy, migrations, pocketbase, schema-v3, docker]
dependency_graph:
  requires:
    - phase: 17-01
      provides: migration files 1700000011 + 1700000012
    - phase: 17-02
      provides: migration file 1700000013
  provides: [schema-v3-deployed, backfill-applied-prod]
  affects: [phase-18, phase-19, phase-20, phase-21]
tech_stack:
  added: []
  patterns: [docker-cp-deploy, migration-apply-on-restart]
key_files:
  created: []
  modified: []
key_decisions:
  - "Deploy via docker cp + docker restart (repo sem remote origin) — equivalente ao mecanismo documentado no README para 'After container recreation'"
  - "206 speeches distintas referenciadas pelos 780 generated_prompts — backfill atualizou exatamente 206 speeches"
requirements-completed: [PROD-04]
duration: ~8min
completed: 2026-06-11
---

# Phase 17 Plan 03: Deploy das Migrations v3 em Prod Summary

**3 migrations JSVM aplicadas em prod (7 campos aditivos + enum rejected + backfill 206 speeches) via docker cp + restart do container PocketBase no druska.**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-06-11T23:20:00Z
- **Completed:** 2026-06-11T23:28:00Z
- **Tasks:** 2
- **Files modified:** 0 (deploy — sem modificação de código-fonte)

## Accomplishments

- 3 migration files copiados para o container via `docker cp` e aplicados via `docker restart`
- Schema v3 ativo em prod: 7 novos campos em 4 collections + `rejected` no enum de status
- Backfill completo: 206 speeches com `use_count > 0` (identificadas a partir dos 780 generated_prompts)
- Todos os 4 checks de verificação passaram — prod validado via REST API

## Task Commits

Este plano não gerou commits próprios — os 3 arquivos de migration já estavam commitados nos planos 17-01 (c52006c, ab7d1ff, 26c0c30) e 17-02 (d44f8ab, ddf8fac). O deploy foi feito via docker cp diretamente no container druska.

## Verification Results — SUCCESS CRITERIA CHECKLIST

| Check | Resultado |
|-------|-----------|
| CHECK 1: generated_prompts.copied_for_flow_at | PRESENT |
| CHECK 1: generated_prompts.caption | PRESENT |
| CHECK 1: generated_prompts.status inclui 'rejected' | YES — values: ['generated', 'video_ready', 'posted', 'rejected'] |
| CHECK 2: speeches.last_used_at | PRESENT |
| CHECK 2: speeches.use_count | PRESENT |
| CHECK 2: speeches.cta_type | PRESENT |
| CHECK 3: scenarios.scenario_type | PRESENT |
| CHECK 3: technical_specs.camera_type | PRESENT |
| CHECK 4: speeches com use_count > 0 | 206 totalItems |

## Container Logs — Migrations Aplicadas

```
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] adding 7 additive fields to 4 collections
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] copied_for_flow_at added to generated_prompts
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] caption added to generated_prompts
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] last_used_at added to speeches
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] use_count added to speeches
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] cta_type added to speeches
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] scenario_type added to scenarios
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] camera_type added to technical_specs
2026/06/11 23:25:36 [migration 1700000011_schema_v3_additive_fields] applied: 7 fields added across 4 collections
2026/06/11 23:25:36 [migration 1700000012_status_canonical_enum] expanding status enum on generated_prompts
2026/06/11 23:25:36 [migration 1700000012_status_canonical_enum] 'rejected' added to status enum
2026/06/11 23:25:36 [migration 1700000012_status_canonical_enum] applied: status enum now includes 'rejected'
2026/06/11 23:25:36 [migration 1700000013_backfill_speech_usage] iniciando backfill de use_count + last_used_at em speeches
2026/06/11 23:25:36 [migration 1700000013_backfill_speech_usage] carregados 780 generated_prompts
2026/06/11 23:25:36 [migration 1700000013_backfill_speech_usage] 206 speeches distintas referenciadas
2026/06/11 23:25:36 [migration 1700000013_backfill_speech_usage] backfill: 206 speeches atualizados
2026/06/11 23:25:36 Server started at http://0.0.0.0:8080
```

## Files Created/Modified

Nenhum arquivo criado ou modificado neste plano. Os migration files já existiam nos commits anteriores.

## Decisions Made

- Deploy via `docker cp` + `docker restart`: o repositório não tem remote `origin` configurado, impossibilitando `git push origin main`. O mecanismo alternativo documentado no README de deploy ("After container recreation") é equivalente: copiar os arquivos para o container via `docker cp` e reiniciar. O resultado é idêntico.
- Backfill aplicou 206 speeches (não 780): 780 generated_prompts referenciavam 206 speeches distintas — consistente com reuso de falas no fluxo de geração.

## Deviations from Plan

### Desvio 1: Deploy via docker cp em vez de git push

- **Encontrado em:** Task 1
- **Issue:** O plano assume `git push origin main` para disparar Coolify auto-deploy. O repo `prompt-factory-db` não tem remote `origin` configurado (`git remote -v` retornou vazio).
- **Fix:** Seguiu o procedimento documentado no `deploy/pocketbase/README.md` §"After container recreation": `scp` + `docker cp` dos 3 arquivos + `docker restart`. Mecanismo equivalente — o PB aplica migrations no boot de qualquer forma.
- **Impacto:** Nenhum. Schema v3 está ativo em prod conforme verificado pelos 4 checks.

---

**Total deviations:** 1 (deploy mechanism — sem impacto no resultado)

## Issues Encountered

Nenhum. Container subiu healthy após restart, migrations aplicadas sem erros, todos os checks passaram.

## Threat Surface Scan

Nenhum novo endpoint, path de auth ou boundary de trust introduzido. Deploy foi leitura/escrita no container PocketBase existente via SSH no druska (trust root já estabelecido). T-17C-01 (SU_TOKEN efêmero) mitigado — token usado apenas para leitura de schema, não armazenado.

## Known Stubs

Nenhum — este plano é puramente de infraestrutura/deploy.

## Next Phase Readiness

- **Phase 18 (Fluxo de Produção):** pode iniciar — `copied_for_flow_at` e `status.rejected` disponíveis em prod
- **Phase 19 (Falas: Tracking de Uso):** pode iniciar — `last_used_at`, `use_count`, `cta_type` disponíveis e backfillados
- **Phase 20 (Variação de Geração):** pode iniciar após Phase 19 — `scenario_type` e `camera_type` disponíveis
- **Phase 21 (Motor Unificado):** aguarda Phase 20

**Phase 17 COMPLETA.** Schema v3 ativo em prod. Bloqueador das fases subsequentes removido.

---

## Self-Check: PASSED

- [x] 3 migrations aplicadas em prod — confirmado via logs do container
- [x] CHECK 1 (generated_prompts): copied_for_flow_at PRESENT, caption PRESENT, rejected YES
- [x] CHECK 2 (speeches): last_used_at PRESENT, use_count PRESENT, cta_type PRESENT
- [x] CHECK 3 (scenarios + technical_specs): scenario_type PRESENT, camera_type PRESENT
- [x] CHECK 4 (backfill): 206 speeches com use_count > 0

---
*Phase: 17-schema-v3-status-can-nico*
*Completed: 2026-06-11*
