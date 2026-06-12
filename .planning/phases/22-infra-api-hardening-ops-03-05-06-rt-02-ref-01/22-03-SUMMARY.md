---
phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01
plan: "03"
subsystem: api
tags: [express, openai, pocketbase, jwt, structured-outputs, bearer-auth, middleware]

requires:
  - phase: 21-motor-unificado
    provides: generate-captions endpoint live in prod (frontend precisa de Bearer antes do middleware ativar)

provides:
  - requireAuth middleware Express que valida JWT PB via auth-refresh
  - Bearer header nos 5 call-sites do frontend (guard contra Pitfall 1)
  - generate-captions migrado para json_schema strict (sem regex parsing)
  - generate-scenarios migrado para json_schema strict com enums (environment_type, time_of_day, scenario_type)
  - generate-outfits migrado para json_schema strict com enum dress_code

affects:
  - deploy-22-03 (checkpoint humano pendente — deploy + verificação 401/200 em prod)
  - phase-23 (não afetado — opera em repo separado)
  - phase-24 (não afetado — telas React não dependem do middleware)

tech-stack:
  added: []
  patterns:
    - "requireAuth: valida PB JWT via POST auth-refresh com raw token (sem Bearer prefix) + User-Agent explícito (Cloudflare WAF)"
    - "json_schema strict com raiz objeto (não array) — padrão de generate-speeches estendido para captions/scenarios/outfits"
    - "Frontend envia Bearer via pb.authStore.token em todos os fetch calls para endpoints IA"
    - "Deploy ordering guard: frontend (Bearer) commitado antes do backend (middleware) — Pitfall 1"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/api/server.js
    - /home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
    - /home/alex/projects/prompt-factory/src/pages/Scenarios.jsx
    - /home/alex/projects/prompt-factory/src/pages/Outfits.jsx
    - /home/alex/projects/prompt-factory/src/pages/Speeches.jsx

key-decisions:
  - "PB_URL como const configurável por env (process.env.PB_URL || hardcoded prod URL)"
  - "auth-refresh recebe o token RAW (sem prefixo Bearer) — comportamento confirmado pelo PATTERNS.md"
  - "Rede de segurança scenario_type mantida mesmo com strict (sem custo, pureza redundante útil)"
  - "VALID_SCENARIO_TYPES referenciada diretamente no schema enum (única source of truth)"

patterns-established:
  - "Pattern Bearer middleware: requireAuth valida o JWT do usuário PB sem mint de novo segredo"
  - "Pattern Structured Outputs: raiz objeto obrigatória, guard refusal+finish_reason, sem regex"

requirements-completed: [OPS-05]

duration: 25min
completed: "2026-06-12"
---

# Phase 22 Plan 03: OPS-05 Bearer Auth + Structured Outputs Summary

**Bearer middleware via JWT PocketBase (auth-refresh) + captions/scenarios/outfits migrados de regex para json_schema strict, com 5 call-sites do frontend enviando Authorization Bearer antes do middleware ativar**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-06-12T22:00:00Z
- **Completed:** 2026-06-12T22:25:00Z
- **Tasks:** 2 de 3 concluídas (Task 3 = checkpoint humano pendente)
- **Files modified:** 6

## Accomplishments

- Frontend: `import pb` adicionado em 4 páginas (PromptGenerator, Scenarios, Outfits, Speeches); Bearer header adicionado nos 5 call-sites dos endpoints IA — commitado ANTES do backend para respeitar Pitfall 1 (caption live da Phase 21 não 401a)
- Backend: `requireAuth` middleware implementado; valida JWT PB via `POST auth-refresh` com User-Agent explícito (guard Cloudflare WAF); aplicado em generate-speeches, generate-captions, generate-scenarios, generate-outfits; `/api/health` sem auth
- `generate-captions` migrado: json_schema strict `{captions:[{hook,cta,hashtags}]}`; guard `refusal/finish_reason`; regex removida
- `generate-scenarios` migrado: json_schema strict com enum para `environment_type` (indoor/outdoor), `time_of_day` (11 valores), `scenario_type` (VALID_SCENARIO_TYPES); rede de segurança mantida como redundância
- `generate-outfits` migrado: json_schema strict com enum `dress_code` (casual/smart-casual/formal/black-tie); chave raiz `items` preservada para não quebrar frontend
- Contratos de resposta preservados: `{captions}`, `{scenarios}`, `{items}` + `usage/estimated_cost` inalterados

## Task Commits

(em `/home/alex/projects/prompt-factory`)

1. **Task 1: Frontend — Bearer nos 5 call-sites** - `53952db` (feat)
2. **Task 2: server.js — requireAuth + json_schema** - `cd1eff9` (feat)
3. **Task 3: Deploy + verificação** - PENDENTE (checkpoint humano — ver abaixo)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/api/server.js` — PB_URL const, requireAuth middleware, 4 rotas com auth, 3 endpoints migrados para json_schema
- `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` — import pb + Bearer em generate-captions
- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — Bearer em generate-speeches e generate-captions (2 sites)
- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — import pb + Bearer em generate-scenarios
- `/home/alex/projects/prompt-factory/src/pages/Outfits.jsx` — import pb + Bearer em generate-outfits
- `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` — import pb + Bearer em generate-speeches

## Decisions Made

- `PB_URL` como const no topo de server.js (env-overridable) — reusar o valor do CSP sem duplicar o literal em múltiplos lugares
- Token passado RAW para auth-refresh (sem prefixo "Bearer ") — PocketBase aceita o token cru no header Authorization
- Rede de segurança `scenario_type` mantida mesmo após enum no schema (custo zero, defesa em profundidade)
- `VALID_SCENARIO_TYPES` referenciada diretamente no `enum` do schema — single source of truth

## Deviations from Plan

None — plano executado exatamente como escrito.

## Issues Encountered

None.

## Checkpoint Humano Pendente — Task 3

**Esta task requer aprovação do Alex antes de qualquer ação de deploy.**

### O que foi construído (pronto para deploy)
- `53952db` — Frontend com Bearer headers (5 call-sites)
- `cd1eff9` — Backend com requireAuth + json_schema migration

### Ordem obrigatória de deploy (Pitfall 1)
O frontend (com Bearer) DEVE ser deployado antes ou junto do backend. Nunca o middleware sozinho — a legenda live da Phase 21 está ativa e hoje não envia Bearer; ativar o middleware isolado 401a toda geração de legenda.

### Passos para Alex aprovar e executar

1. **Aprovar o redeploy** no Coolify (uuid `nlcuerhphhsx5colix4qteam`) — push + CI/CD automático via GitHub
2. **Verificar swap de assets stale** (memória `coolify_swap_stale_assets`): conferir o bundle hash do container + hard reload antes de testar
3. **Curl sem token** (deve retornar 401):
   ```bash
   curl -s -o /dev/null -w '%{http_code}' -X POST https://<api-prod>/api/generate-captions \
     -H 'Content-Type: application/json' -d '{}'
   ```
4. **Health sem token** (deve retornar 200):
   ```bash
   curl -s https://<api-prod>/api/health
   ```
5. **Browser logado em prod**: gerar legenda (PromptGenerator), gerar scenarios e outfits via IA — todos devem passar (200) e retornar JSON estruturado
6. **Confirmar legenda Phase 21 não quebrou** (caminho live)

### Sinal de resume
Digite "approved" quando 401-sem-token + 200-com-token confirmados em prod e a legenda live não quebrou.

## Next Phase Readiness

- Tasks 1 e 2 completas e commitadas localmente em `/home/alex/projects/prompt-factory`
- Aguardando aprovação do Alex para push + deploy via Coolify
- Após deploy validado: OPS-05 concluído; Phase 22 pode prosseguir para os planos restantes

---
*Phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01*
*Completed (parcial): 2026-06-12*
