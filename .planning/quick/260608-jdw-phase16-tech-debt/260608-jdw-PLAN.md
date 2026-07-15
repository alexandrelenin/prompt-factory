---
quick_id: 260608-jdw
slug: phase16-tech-debt
date: 2026-06-08
status: planned
repo: prompt-factory (sibling) — code; prompt-factory-db — tracking
deploy: commit local only, no push (Alex decides deploy)
source: 16-REVIEW.md (WR-01..04)
---

# Quick Task 260608-jdw: Resolver 4 warnings de tech debt da Phase 16

Corrige os 4 warnings (WR-01..04) levantados na code review da Phase 16
(`16-REVIEW.md`). Todos no repo sibling `/home/alex/projects/prompt-factory`.
Commits atômicos por warning, **sem push** (Alex decide o deploy).

## Tarefas (1 commit atômico cada)

### T1 — WR-01: clamp `intensitiesExpanded` ao range [1,4]
- **File:** `src/lib/promptEngine.js:388`
- **Action:** `intensities.flatMap(i => [i-1, i, i+1])` gera 0/negativos e 5.
  Adicionar `.filter(v => v >= 1 && v <= 4)` antes do `new Set`.
- **Verify:** `node --check src/lib/promptEngine.js`; grep confirma o filter.
- **Done:** camada 3 da ladder nunca inclui `intensity_level` fora de [1,4].

### T2 — WR-02: regex de diacríticos por escapes Unicode
- **File:** `api/server.js:54`
- **Action:** trocar o range literal `/[<combining>]/g` por `/[̀-ͯ]/g`
  (combining diacritical marks), robusto a corrupção de encoding do arquivo.
- **Verify:** `node --check api/server.js`; `normalizeEmotion('Romance')` etc. resolve.
- **Done:** strip de acentos não depende de bytes literais no source.

### T3 — WR-03: `speech_code` à prova de colisão
- **File:** `src/pages/BulkGenerator.jsx:143-146`
- **Action:** trocar `nextCode = allSpeechesForCode.length + 1` +
  `speech_code: \`AI${nextCode + i}\`` por sufixo de timestamp:
  `nextCode = \`AI${Date.now()}\`` + `speech_code: \`${nextCode}-${i}\``.
- **Verify:** `node --check` (via build); grep confirma `Date.now()`.
- **Done:** dois bulks consecutivos na mesma sessão não geram códigos duplicados.

### T4 — WR-04: pré-popular `usedOutfitCount` (COH-05 cross-session)
- **File:** `src/pages/BulkGenerator.jsx:270` (path por-página)
- **Action:** espelhar o seeding de `usedScenarioCount` — popular
  `usedOutfitCount` a partir de `existingPrompts` filtrados por `page.id` +
  `pbDateOnly(production_date) === targetDate`, somando `p.outfit_id`.
- **Scope:** só o path por-página (onde `usedScenarioCount` JÁ é pré-populado —
  a inconsistência real). Path persona-only não pré-popula nenhum dos dois
  (internamente consistente) → fora de escopo.
- **Verify:** build verde; grep confirma o forEach de outfit seeding.
- **Done:** `OUTFIT_DAILY_CAP=2` passa a valer entre bulks do mesmo dia.

## Out of scope
- INFO IN-01..03 (cosméticos) — não tocados.
- PromptGenerator single-prompt divergence — by design (ENG-03).
- Deploy/push — Alex decide.
