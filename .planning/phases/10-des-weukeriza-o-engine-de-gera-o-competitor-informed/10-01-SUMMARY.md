---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
plan: "01"
subsystem: database
tags: [pocketbase, migration, jsvm, schema, archetype, select-field]

# Dependency graph
requires:
  - phase: 01-pocketbase-deploy-schema-first-superuser
    provides: PocketBase prod container running at pb.institutosintonia.com.br with initial schema
  - phase: 09-competitor-informed-generation
    provides: collections personas, scenarios, outfits, speeches populated with production data
provides:
  - "Campo archetype (select, required=false, 11 valores) presente nas collections personas, scenarios, outfits e speeches em prod"
  - "Migration JSVM reversível commitada em deploy/pocketbase/pb_migrations/1700000002_add_archetype.js"
affects:
  - 10-02
  - 10-03
  - 10-04
  - archetype-backfill
  - persona-catalog

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Técnica B (fields.add em collection existente) para migration JSVM de campo novo — não usar Técnica A (objetos planos) em collections com dados existentes"
    - "docker cp para /app/pb_migrations (não /app/pb_data/pb_migrations) no container coollabsio/pocketbase"
    - "Verificação de schema via sqlite3 direto no container quando superuser token não está disponível"

key-files:
  created:
    - deploy/pocketbase/pb_migrations/1700000002_add_archetype.js
  modified: []

key-decisions:
  - "required:false no SelectField archetype — obrigatório para não corromper ~1000 registros legado sem valor no campo"
  - "Caminho correto do migrations dir é /app/pb_migrations, não /app/pb_data/pb_migrations (D-14: pb_migrations fica fora do volume de dados no coollabsio image)"
  - "Verificação de schema via sqlite3 dentro do container em vez de curl /api/collections — campos de schema requerem token _superusers; o deploy/.env contém apenas credenciais users (app-admin)"

patterns-established:
  - "Deploy de migration JSVM: scp para druska /tmp/, docker cp para /app/pb_migrations/<container>, docker restart"
  - "Verificação pós-migration: docker logs --tail=20 para confirmar linhas [migration ...] + sqlite3 /app/pb_data/data.db para schema + SELECT COUNT(*) para integridade de registros"

requirements-completed: []

# Metrics
duration: ~30min
completed: 2026-05-31
---

# Phase 10 Plan 01: Archetype Schema Migration Summary

**SelectField `archetype` (required=false, 11 valores) adicionado via migration JSVM Técnica B e aplicado em prod nas 4 collections sem corrupção de dados**

## Performance

- **Duration:** ~30 min
- **Started:** 2026-05-31T00:00:00Z
- **Completed:** 2026-05-31T00:30:00Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- Migration JSVM `1700000002_add_archetype.js` criada com up/down usando Técnica B (`.fields.add` / `.fields.removeByName`) — compatível com collections existentes com dados
- Migration aplicada em prod (container `9bf5cd8c948c`, imagem `coollabsio/pocketbase:0.38.2`) com 4 linhas de sucesso no log
- Campo `archetype` confirmado presente nos 4 collections (personas, scenarios, outfits, speeches) sem corrupção: personas 21, scenarios 165, outfits 45, speeches 597 registros intactos

## Task Commits

1. **Task 1: Criar migration 1700000002_add_archetype.js** — `4a58f71` (feat)
2. **Task 2: Deploy da migration no container prod** — executado pelo orquestrador (sem commit separado de código)

## Files Created/Modified

- `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` — Migration JSVM com up (add SelectField archetype em personas/scenarios/outfits/speeches) e down (removeByName em ordem inversa)

## Decisions Made

- `required: false` explícito no SelectField — sem isso a migration falha em todos os ~1000 registros legado sem valor no campo
- Técnica B (`.fields.add` em collection existente) em vez de Técnica A (objeto plano no construtor de Collection) — Técnica A silenciosamente descarta campos em collections com dados
- ARCHETYPES array usa slugs ASCII sem cedilha/acento (`capitao`, `medico`, `musico`) para compatibilidade com o select field do PocketBase

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Caminho do migrations dir corrigido de /app/pb_data/pb_migrations para /app/pb_migrations**

- **Found during:** Task 2 (deploy da migration)
- **Issue:** O `<what-built>` do plano indicava `docker cp ... CONTAINER_ID:/app/pb_data/pb_migrations/` mas o coollabsio/pocketbase image não monta pb_migrations dentro do volume de dados. O diretório correto é `/app/pb_migrations` (D-14: pb_migrations fica fora do volume).
- **Fix:** `docker cp` redirecionado para `/app/pb_migrations/1700000002_add_archetype.js` no container
- **Files modified:** nenhum arquivo de código — só o comando de deploy
- **Verification:** Log do container mostrou `[migration 1700000002_add_archetype] archetype added to {personas,scenarios,outfits,speeches}` + linha `applied` sem erros
- **Committed in:** N/A (desvio no comando de deploy, não no arquivo commitado)

---

**Total deviations:** 1 auto-fixed (Rule 1 — path errado no plano)
**Impact on plan:** Desvio de caminho sem impacto no artefato commitado. Migration aplicada com sucesso no destino correto.

## Issues Encountered

**Verificação de schema via API requer token _superusers.** O `deploy/.env` contém apenas credenciais da collection `users` (app-admin), não do `_superusers`. A verificação `curl /api/collections/personas` retornaria 403. Solução adotada: verificação via `sqlite3 /app/pb_data/data.db` direto no container — executa dentro do container com permissões do processo PocketBase, sem necessidade de token. Resultado confirmou campo archetype presente e contagens de registros intactas.

## User Setup Required

None - migration aplicada automaticamente no startup do container. Nenhuma ação manual requerida.

## Next Phase Readiness

- Campo `archetype` presente em prod nas 4 collections — fundação para Phase 10 completa
- Próximo: 10-02 (backfill de archetype via IA nos registros de personas) pode prosseguir imediatamente
- Nenhum bloqueador

---
*Phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed*
*Completed: 2026-05-31*
