---
phase: 27-gest-o-de-prompts
plan: 01
subsystem: api/server.js (prompt-factory repo)
tags: [prompt-cache, pocketbase, express, ai-prompts]
dependency_graph:
  requires: [26-01, 26-02]
  provides: [dynamic-prompt-reading-from-pb]
  affects: [generate-speeches, generate-captions, generate-scenarios, generate-outfits]
tech_stack:
  added: []
  patterns: [stale-while-revalidate cache, fire-and-forget refresh, factory fallback]
key_files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/api/server.js
decisions:
  - "guideSection continues to be concatenated at usage site (not stored in PB) — consistent with Phase 26 seed decision"
  - "stale-while-revalidate chosen over blocking await on cache miss — avoids latency spike on first request per 60s window"
  - "empty content field in PB record triggers fallback to *_FACTORY (PROMPT-05 compliance)"
metrics:
  duration: "15m"
  completed: "2026-06-13"
  tasks_completed: 1
  tasks_total: 1
  files_changed: 1
---

# Phase 27 Plan 01: Express Prompt Cache from PocketBase Summary

**One-liner:** Substitui 4 constantes `SYSTEM_PROMPT*` hardcoded por leitura dinâmica da collection `ai_prompts` do PocketBase com cache TTL 60s e fallback ao texto de fábrica.

## What Was Built

`api/server.js` (repo prompt-factory) agora lê os prompts do sistema da collection `ai_prompts` do PocketBase em vez de usar strings hardcoded. Mudanças:

1. **4 constantes renomeadas para `*_FACTORY`** — `SPEECHES_FACTORY`, `CAPTIONS_FACTORY`, `SCENARIOS_FACTORY`, `OUTFITS_FACTORY` — preservando o texto estático original sem o `+ guideSection` (que continua sendo concatenado no ponto de uso).

2. **`refreshPromptCache()`** — fetch assíncrono à `/api/collections/ai_prompts/records?perPage=50` do PB com User-Agent obrigatório para Cloudflare. Atualiza `promptCacheData` (Map keyed por `prompt_key`) e `promptCacheTs`. Falha silenciosa: cache anterior permanece.

3. **`getSystemPrompt(key, factory)`** — stale-while-revalidate: se `now - promptCacheTs > 60s`, dispara `refreshPromptCache()` em background (fire-and-forget) e retorna o dado atual do cache (ou `factory` se cache vazio/key ausente).

4. **4 pontos de uso substituídos** nos `openai.chat.completions.create` de cada endpoint:
   - `/api/generate-speeches` → `getSystemPrompt('speeches', SPEECHES_FACTORY) + guideSection`
   - `/api/generate-captions` → `getSystemPrompt('captions', CAPTIONS_FACTORY) + guideSection`
   - `/api/generate-scenarios` → `getSystemPrompt('scenarios', SCENARIOS_FACTORY) + guideSection`
   - `/api/generate-outfits` → `getSystemPrompt('outfits', OUTFITS_FACTORY) + guideSection`

## Commits

| Repo | Hash | Message |
|------|------|---------|
| prompt-factory | `6326ba2` | feat(27-01): replace hardcoded SYSTEM_PROMPT* constants with PB cache |

## Verification Results

| Check | Result |
|-------|--------|
| `grep -c "getSystemPrompt"` | 5 (1 def + 4 usos) |
| `grep -c "*_FACTORY"` | 8 (2 por constante) |
| `grep -c "promptCacheData\|promptCacheTs\|refreshPromptCache"` | 8 |
| `grep -c "^const SYSTEM_PROMPT..."` (old names) | 0 |
| `node --check api/server.js` | SYNTAX OK |

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. `*_FACTORY` strings são o texto estático real de produção. O PB tem os registros semeados (`speeches`, `captions`, `scenarios`, `outfits`, `veo3_template`) — quando o Alex editar o campo `content` via UI do PB, a próxima geração (após até 60s) usará o texto editado.

## Threat Flags

None. Sem novos endpoints, sem novos paths de auth, sem mudança de schema.

## Self-Check: PASSED

- [x] `/home/alex/projects/prompt-factory/api/server.js` modificado e commitado
- [x] Commit `6326ba2` existe em `git -C /home/alex/projects/prompt-factory log --oneline -1`
- [x] Todas as verificações textuais passaram
- [x] Sintaxe OK via `node --check`
