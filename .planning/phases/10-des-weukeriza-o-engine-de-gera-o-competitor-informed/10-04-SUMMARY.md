---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
plan: "04"
subsystem: api
tags: [pocketbase, openai, express, docker, coolify, competitor-style-guide, archetype]

# Dependency graph
requires:
  - phase: "10-01"
    provides: archetype schema added to PocketBase collections
  - phase: "10-02"
    provides: competitor-style-guide.json distilled and committed to repo

provides:
  - "style-guide injetado nos 3 SYSTEM_PROMPTs (speeches, scenarios, captions)"
  - "novo endpoint POST /api/generate-outfits com OUTFIT_SYSTEM_PROMPT + guideSection"
  - "storage.js OWNED sem outfits/speeches (catálogo compartilhado D-02)"
  - "promptEngine.js filtrado por archetype com fallback (sem captionTemplates)"
  - "buildPrompt retorna placeholder de legenda em vez de captionTemplates hardcoded"
  - "Dockerfile corrigido: competitor-style-guide.json copiado para imagem runtime"

affects:
  - "10-05 (frontend engine — consome generate-outfits e archetype filter)"
  - "qualquer task que usa BulkGenerator useAi=false (legenda vira placeholder)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "dev-vs-container path resolution: tentar ../src/lib/... (dev) e ./arquivo (container) via existsSync"
    - "readFileSync no startup do servidor para dados estáticos (style-guide JSON)"
    - "archetype filter com fallback: matchByArchetype || fallbackNoArchetype"

key-files:
  created: []
  modified:
    - "prompt-factory/api/server.js"
    - "prompt-factory/src/lib/storage.js"
    - "prompt-factory/src/lib/promptEngine.js"
    - "prompt-factory/Dockerfile"

key-decisions:
  - "readFileSync do style-guide no startup (não por request) — carregado uma vez, zero overhead por chamada"
  - "guideSection concatenado nos 3 SYSTEM_PROMPTs existentes — enriquecimento sem reescrever prompts"
  - "Dockerfile estágio 2 copia src/lib/competitor-style-guide.json para / do runtime — arquivo de dados fora de dist deve ser copiado explicitamente"
  - "server.js tenta dois caminhos (dev + container) via existsSync — gracioso no dev sem mudar a build"
  - "outfits e speeches removidos do OWNED set — catálogo compartilhado sem owner por design (D-02)"
  - "captionTemplates removidos por completo — useAi=false recebe placeholder; useAi=true continua funcional"

patterns-established:
  - "deploy-fix pattern: quando arquivo de dados está em src/lib/, o Dockerfile stage 2 deve COPY explicitamente (não fica dentro de dist/)"
  - "fallback de catálogo: matchScenarios/matchOutfits por archetype → fallback sem archetype → sempre retorna algo"

requirements-completed: []

# Metrics
duration: ~90min (incluindo deploy-fix)
completed: 2026-05-31
---

# Phase 10 Plan 04: Competitor-Informed Engine Backend Summary

**Style-guide do concorrente injetado nos 4 endpoints de geração (speeches, scenarios, captions, outfits); catálogo compartilhado implementado; captionTemplates removidos; deploy fix para Dockerfile que não incluía JSON de dados no runtime image**

## Performance

- **Duration:** ~90 min (tasks + deploy-fix iteration)
- **Started:** 2026-05-31
- **Completed:** 2026-05-31
- **Tasks:** 3 (+ 1 deploy-fix deviation)
- **Files modified:** 4 (server.js, storage.js, promptEngine.js, Dockerfile)

## Accomplishments

- Competitor style-guide injetado em todos os endpoints de geração via `guideSection` concatenado nos SYSTEM_PROMPTs
- Novo endpoint POST `/api/generate-outfits` funcional em prod (archetype + existingOutfits, retorna items + usage)
- `captionTemplates`, `hashtagSets` e `generateCaption` removidos do promptEngine.js; `buildPrompt` usa placeholder estático
- storage.js `OWNED` set sem `outfits` e `speeches` — catálogo compartilhado (D-02) operacional
- promptEngine.js filtra scenarios e outfits por `persona.archetype` com fallback para registros sem archetype (transição segura)
- Dockerfile corrigido para incluir `competitor-style-guide.json` no runtime image (fix do crash-loop pós-deploy)

## Task Commits

1. **Task 1+2: style-guide injection + generate-outfits + storage + promptEngine** - `318d23d` (feat)
2. **Task 2 (shared catalog): archetype filter + remove captionTemplates** - `de99e7d` (feat)
3. **Deploy-fix (deviation): Dockerfile + server.js dual-path resolution** - `d77db1f` (fix)

## Files Created/Modified

- `prompt-factory/api/server.js` — readFileSync do style-guide no startup; guideSection injetado em 3 SYSTEM_PROMPTs; competitorRefs removido de generate-speeches; novo endpoint generate-outfits; dual-path resolution dev vs container
- `prompt-factory/src/lib/storage.js` — OWNED set: removidos 'outfits' e 'speeches'
- `prompt-factory/src/lib/promptEngine.js` — removidos captionTemplates/hashtagSets/generateCaption; buildPrompt com placeholder de legenda; filtro por archetype com fallback em scenarios e outfits
- `prompt-factory/Dockerfile` — stage 2 agora copia `src/lib/competitor-style-guide.json` para `/app/` no runtime image

## Decisions Made

- `readFileSync` no startup (não por request): carregado uma vez na inicialização, zero overhead por chamada de geração.
- `guideSection` é string construída dos campos do JSON (hook_patterns, cta_types, comment_triggers, emotional_arc, language_note) — não hardcoded, atualiza automaticamente quando o JSON mudar.
- Remoção total de captionTemplates: useAi=true já sobrescreve a legenda via BulkGenerator; useAi=false perde a legenda hardcoded graciosamente (vira placeholder). Decidido manter o tradeoff — os templates eram rígidos e saíam de sincronia.
- Dual-path no server.js: `existsSync('../src/lib/competitor-style-guide.json')` (dev) e `existsSync('./competitor-style-guide.json')` (container). Falha clara com `throw new Error` se nenhum existe — melhor que crash silencioso.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Deploy crash-loop: competitor-style-guide.json ausente no runtime image**

- **Found during:** Task 3 (Build, commit e deploy) — após push para prod
- **Issue:** O Dockerfile stage 2 (`FROM node:18-alpine`) copia apenas `api/server.js` e `dist/` para `/app/`. O arquivo `src/lib/competitor-style-guide.json` fica fora do `dist/` (não é bundlado pelo Vite — é lido pelo Node em runtime). O caminho `path.join(__dirname, '../src/lib/competitor-style-guide.json')` resolve para `/src/lib/...` dentro do container (ENOENT). O servidor crashava imediatamente no startup com uncaught exception → Coolify loop de restart.
- **Root cause:** Threat T-10-12 foi modelado como "arquivo ausente no repo" mas a ameaça real era "arquivo presente no repo mas ausente no runtime image por não estar no dist".
- **Fix:** (a) `Dockerfile`: adicionado `COPY src/lib/competitor-style-guide.json ./` no stage 2, copiando o JSON para `/app/` junto com `server.js`. (b) `server.js`: substituído o `readFileSync` direto por dual-path com `existsSync` tentando `../src/lib/...` (dev) e `./competitor-style-guide.json` (container), com `throw new Error` explícito se nenhum encontrado.
- **Files modified:** `prompt-factory/api/server.js`, `prompt-factory/Dockerfile`
- **Verification:** Container restartou sem erros; log mostra "Prompt Factory API running on port 3050" sem ENOENT; smoke tests passaram.
- **Committed in:** `d77db1f`

---

**Total deviations:** 1 auto-fixed (Rule 1 — bug de packaging/path)
**Impact on plan:** Fix necessário para prod funcionar. Aprendizado importante: arquivos de dados em `src/lib/` lidos pelo Node em runtime devem ser copiados explicitamente no Dockerfile — não ficam em `dist/` e o build do Vite não os inclui.

## Issues Encountered

- **Crash-loop pós-deploy** (resolvido via d77db1f): descrito acima em Deviations. O app ficou fora do ar brevemente entre o primeiro push (318d23d) e o deploy-fix (d77db1f).

## Smoke Test Evidence (Prod)

Executado contra `https://prompt-factory.institutosintonia.com.br` após deploy do fix:

- `POST /api/generate-outfits { archetype: "medico" }` → item com `outfit_description` presente; `usage.estimated_cost ≈ $0.00014`
- `POST /api/generate-speeches` (sem `competitorRefs`) → fala em espanhol válida ("A veces, solo buscamos un abrazo sincero..."); campos `emotion_category` e `engagement` presentes
- Todos os critérios de aceitação do plano satisfeitos

## User Setup Required

Nenhum — sem variáveis de ambiente novas, sem configuração de serviço externo.

## Next Phase Readiness

- Backend do engine competitor-informed operacional em prod
- `generate-outfits` disponível para consumo pelo frontend (10-05)
- Filtro por archetype ativo — frontend (10-05) precisa passar `persona.archetype` nas chamadas de generate-scenarios e generate-outfits
- BulkGenerator com `useAi=false` mostrará placeholder de legenda — aceitável; `useAi=true` continua funcional
- Nenhum bloqueador para 10-05

---
*Phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed*
*Completed: 2026-05-31*
