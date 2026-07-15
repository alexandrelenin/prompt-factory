---
phase: 29-templates-de-exporta-o
plan: "01"
subsystem: ui
tags: [export, templates, pocketbase, react-hook, pure-function, tdd]

requires:
  - phase: 26-schema-foundation
    provides: export_templates collection (name, parts json, is_default bool)

provides:
  - renderTemplate() pure function in exportUtils.js
  - EXPORT_PARTS (8 canonical keys, factory order)
  - DEFAULT_TEMPLATE_PARTS (all 8 enabled — factory default)
  - useExportTemplates() hook returning { templates, defaultTemplate, loading, error, refetch }

affects:
  - 29-02-export-templates-crud-ui
  - 29-03-dropdown-export

tech-stack:
  added: []
  patterns:
    - "renderTemplate: pure function with no IO — receives prompt record + template record, returns string"
    - "block extraction via line-by-line scan (no complex regex); compact output (no blank lines between blocks)"
    - "useExportTemplates: requestKey + cancelRequest pattern (same as useCollection.js)"

key-files:
  created:
    - src/lib/useExportTemplates.js
    - src/lib/__tests__/exportUtils.test.js
  modified:
    - src/lib/exportUtils.js

key-decisions:
  - "EXPORT_PARTS canonical order follows natural final_prompt structure (separator, scene, outfit, speech, technical_spec, caption) — not the aspirational order in the plan which differed from actual buildPrompt output"
  - "renderTemplate joins blocks with single \\n (compact, like formatPromptForExport) not double \\n; caption separated by \\n\\n at end"
  - "Tests use Node-pure pattern (no vitest) — consistent with existing promptEngine.speechLayers.test.js convention"
  - "useExportTemplates sort: -is_default,name guarantees is_default=true record comes first; fallback to templates[0]; null if empty"

patterns-established:
  - "Export block extraction: detect block start by marker prefix scan, accumulate lines, collapseBlock removes internal blank lines"
  - "page_name and slot render only as part of the header line — not as standalone body segments"

requirements-completed: [EXPORT-02, EXPORT-03, EXPORT-06, EXPORT-07]

duration: 30min
completed: "2026-06-13"
---

# Phase 29 Plan 01: Templates de Exportação — Camada de Dados Summary

**renderTemplate() pura + useExportTemplates() hook: fundação da exportação por template com paridade bit-a-bit verificada contra formatPromptForExport (EXPORT-07)**

## Performance

- **Duration:** ~30 min
- **Started:** 2026-06-13T18:00:00Z
- **Completed:** 2026-06-13T18:30:00Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- `renderTemplate(promptRecord, templateRecord, opts)` — função pura que extrai blocos do `final_prompt` por varredura linha-a-linha e monta output conforme `templateRecord.parts` (ordem + enabled)
- `EXPORT_PARTS` e `DEFAULT_TEMPLATE_PARTS` exportados de `exportUtils.js` (8 partes canônicas, ordem natural do `buildPrompt`)
- `useExportTemplates()` hook com requestKey único, cleanup via `cancelRequest`, e resolução de `defaultTemplate` (is_default → templates[0] → null)
- 13 testes Node-puros passando, incluindo paridade EXPORT-07

## Task Commits

1. **Task 1 RED: teste de paridade** - `84c2b3d` (test)
2. **Task 1 GREEN: renderTemplate + EXPORT_PARTS + DEFAULT_TEMPLATE_PARTS** - `1f60456` (feat)
3. **Task 2: useExportTemplates hook** - `932258e` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/exportUtils.js` — adicionados `EXPORT_PARTS`, `DEFAULT_TEMPLATE_PARTS`, `renderTemplate()`
- `/home/alex/projects/prompt-factory/src/lib/useExportTemplates.js` — criado hook `useExportTemplates()`
- `/home/alex/projects/prompt-factory/src/lib/__tests__/exportUtils.test.js` — 13 testes Node-puros (TDD RED→GREEN)

## Decisions Made

- **Ordem canônica corrigida:** O plano listava `speech` antes de `outfit` em `EXPORT_PARTS`, mas `buildPrompt()` produz `wardrobe` (outfit) antes de `fala` (speech). A ordem implementada segue o `final_prompt` real para garantir paridade com `formatPromptForExport`. [Rule 1 - Bug] corrigido automaticamente.
- **Join compacto:** `renderTemplate` usa `\n` entre blocos (sem blank lines) igual a `formatPromptForExport`. Caption separada por `\n\n`. Isso foi necessário para EXPORT-07 passar.
- **Testes Node-puros:** O plano referenciava `npx vitest run` mas o projeto não tem vitest configurado. Usado padrão Node-puro existente (como `promptEngine.speechLayers.test.js`). [Rule 3 - Blocking] resolvido sem instalar nova dependência.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Ordem de EXPORT_PARTS corrigida para corresponder à estrutura real do final_prompt**
- **Found during:** Task 1 (RED→GREEN, teste de paridade EXPORT-07)
- **Issue:** O plano especificava ordem `[..., scene, speech, caption, outfit, technical_spec]` mas `buildPrompt()` produz `wardrobe` (outfit) antes de `idioma/fala` (speech). Template padrão com a ordem do plano produzia output diferente de `formatPromptForExport`, quebrando EXPORT-07.
- **Fix:** `EXPORT_PARTS` reordenado para `[page_name, slot, separator, scene, outfit, speech, technical_spec, caption]` — seguindo a ordem natural do `final_prompt`; teste ajustado para refletir a ordem correta.
- **Files modified:** `src/lib/exportUtils.js`, `src/lib/__tests__/exportUtils.test.js`
- **Verification:** Teste EXPORT-07 passa (`renderTemplate(default) === formatPromptForExport + caption`)
- **Committed in:** `1f60456` (Task 1 feat commit)

**2. [Rule 3 - Blocking] Vitest não instalado — usado padrão Node-puro**
- **Found during:** Task 1 (verificação de como executar testes)
- **Issue:** O plano especificava `npx vitest run` mas o projeto não tem vitest em `devDependencies`. Instalar vitest seria adição de dependência não planejada.
- **Fix:** Adotado padrão Node-puro já existente em `src/lib/__tests__/promptEngine.speechLayers.test.js` — script ES module com `assert()` manual e `process.exit(1)` em falhas. Funcionalidade equivalente sem nova dependência.
- **Files modified:** `src/lib/__tests__/exportUtils.test.js`
- **Verification:** `node src/lib/__tests__/exportUtils.test.js` — 13 passed, 0 failed
- **Committed in:** `84c2b3d` (Task 1 test commit)

---

**Total deviations:** 2 auto-fixed (1 bug, 1 blocking)
**Impact on plan:** Ambos os fixes necessários para corretude. Sem scope creep.

## Issues Encountered

- Blocos internos do `technical_spec` (`**technical_specifications:**` + `**negative_rules:**`) vinham separados por duas linhas em branco (resíduo dos `---` separadores do `final_prompt`). `collapseBlock` corrigido para remover todas as linhas em branco internas, matching o comportamento de `formatPromptForExport`.

## Known Stubs

Nenhum stub. `renderTemplate` é função pura que processa dados reais; `useExportTemplates` carrega dados reais do PocketBase.

## Threat Flags

Nenhum novo vetor de ameaça além do já registrado no `<threat_model>` do plano. T-29-03 mitigado: `renderTemplate` itera sobre `EXPORT_PARTS` (array fixo de 8 itens) — complexidade O(8) garantida independente do conteúdo de `templateRecord.parts`.

## Next Phase Readiness

- **29-02 (CRUD UI):** pode importar `useExportTemplates` e `EXPORT_PARTS` imediatamente — hook e constantes prontas.
- **29-03 (dropdown export):** pode importar `renderTemplate` e `useExportTemplates` — todo o pipeline de renderização está pronto.
- Nenhum bloqueio.

## Self-Check

- [x] `src/lib/exportUtils.js` existe e tem 3 exports novos (`EXPORT_PARTS`, `DEFAULT_TEMPLATE_PARTS`, `renderTemplate`)
- [x] `src/lib/useExportTemplates.js` existe com hook e default export
- [x] `src/lib/__tests__/exportUtils.test.js` existe com 13 testes passando
- [x] Commits `84c2b3d`, `1f60456`, `932258e` existem em `prompt-factory` repo

---
*Phase: 29-templates-de-exporta-o*
*Completed: 2026-06-13*
