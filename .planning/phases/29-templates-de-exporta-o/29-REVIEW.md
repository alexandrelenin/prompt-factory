---
phase: 29-templates-de-exporta-o
reviewed: 2026-06-13T20:30:00Z
depth: standard
files_reviewed: 8
files_reviewed_list:
  - src/lib/exportUtils.js
  - src/lib/useExportTemplates.js
  - src/pages/ExportTemplates.jsx
  - src/pages/ProductionQueue.jsx
  - src/pages/GeneratedPrompts.jsx
  - src/App.jsx
  - src/components/Layout.jsx
  - src/lib/__tests__/exportUtils.test.js
findings:
  critical: 1
  warning: 5
  info: 4
  total: 10
resolved:
  - "CR-01 — fixed in app commit a93dafb (truncate inline caption marker before scanning; +3 regression tests)"
  - "WR-01 — fixed in app commit a93dafb (ExportTemplates imports canonical EXPORT_PARTS)"
deferred:
  - "WR-02 setDefault non-atomic — follow-up todo"
  - "WR-03 export_templates funcionario visibility — follow-up todo (verify PB list rule)"
  - "WR-04 GeneratedPrompts handleCopy caption:'' + unawaited copy — follow-up todo"
  - "WR-05 controlled <select value=''> React warning — follow-up todo"
status: resolved
---

# Phase 29: Code Review Report

**Reviewed:** 2026-06-13T20:30:00Z
**Depth:** standard
**Files Reviewed:** 8
**Status:** resolved (CR-01 + WR-01 fixed in app commit `a93dafb`; WR-02..05 deferred to follow-up todo)

## Summary

Phase 29 adds template-driven export: a pure `renderTemplate()`, a `useExportTemplates()` PB hook, a CRUD page, and dropdown integration in ProductionQueue + GeneratedPrompts. The hook follows the established `requestKey`/`cancelRequest` cleanup pattern correctly, the two-step `setDefault` is reasonable for single-user, and the unit tests pass (13/13). Calibrated for a single-user/private SPA (no XSS/injection vectors since output is plain-text markdown and all PB filters are server-enforced), so severity is weighted toward correctness rather than security.

One real correctness defect rises to Critical: `renderTemplate` does not strip the legacy caption marker from `final_prompt`, so older records leak caption text into the body — the EXPORT-07 parity test passes only because its fixture omits that marker. The remaining findings are robustness/consistency warnings, most notably a `PART_KEYS` vs `EXPORT_PARTS` order divergence that makes UI-created "all parts" templates render in a different (non-parity) order than the verified canonical one.

## Critical Issues

### CR-01: renderTemplate leaks the legacy caption marker into the body (parity break on real records)

**File:** `src/lib/exportUtils.js:90-143`
**Issue:** The legacy `formatPromptForExport` (ProductionQueue.jsx:73-77) truncates `final_prompt` at the first caption marker (`**📱 LEGENDA PARA O REELS:**` or `**legenda_instagram:**`) before any other processing. `renderTemplate`'s line scanner has no detector for these markers, so when a `generated_prompts` record still embeds the caption inline (older records / records where `caption` field is empty), the marker line and the caption text are swallowed into whichever block was last active (in practice `technical_spec`) and leak into the rendered body.

Reproduction (confirmed): a record whose `final_prompt` ends with
```
**technical_specifications:**
specs

**📱 LEGENDA PARA O REELS:**
Esta legenda não deveria aparecer no corpo
```
renders as body output containing both the marker line and the caption text appended to the technical_spec block. The EXPORT-07 parity test passes only because `FIXTURE_FINAL_PROMPT` (test file lines 59-82) ends at `negative_rules` and never includes a caption marker — so the test does not exercise this path. In GeneratedPrompts, `handleCopy`/`exportFiltered` pass `caption: prompt.caption || ''`, which means for records relying on the inline caption (`caption` field empty), the body is corrupted AND the dedicated caption part is empty.

**Fix:** Strip the caption markers before the block scan, mirroring `formatPromptForExport`:
```js
let finalPrompt = promptRecord.final_prompt || ''
for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
  const idx = finalPrompt.indexOf(marker)
  if (idx !== -1) finalPrompt = finalPrompt.slice(0, idx)
}
const lines = finalPrompt.split('\n')
```
Then resolve the caption from the same legacy-extraction path the rest of the app uses (`promptRecord.caption || extractCaption(promptRecord.final_prompt)`) so the caption part is populated even when only the inline marker exists. Add a test fixture that includes the caption marker to lock this in.

## Warnings

### WR-01: PART_KEYS order diverges from EXPORT_PARTS — UI "all parts" template breaks canonical parity

**File:** `src/pages/ExportTemplates.jsx:11-20`
**Issue:** `PART_KEYS` (the order used to seed `emptyForm.parts` for new templates, line 35) is `[page_name, slot, separator, scene, speech, caption, outfit, technical_spec]`, but the canonical `EXPORT_PARTS` in exportUtils.js is `[page_name, slot, separator, scene, outfit, speech, technical_spec, caption]`. They are NOT the same order (verified). A new template created via the UI with every part enabled therefore renders `speech` before `outfit` and `caption` before `technical_spec` — diverging from the EXPORT-07-verified factory order. The plan summary (29-01) explicitly reordered `EXPORT_PARTS` to fix exactly this kind of parity bug, but the CRUD page hard-codes a different local list (per 29-02 decision "PART_KEYS defined locally — 29-01 may not be committed yet"), and that temporary divergence was never reconciled.

**Fix:** Import the canonical order instead of redefining it:
```js
import { EXPORT_PARTS } from '../lib/exportUtils'
const PART_KEYS = EXPORT_PARTS
```
(Keep `PART_LABELS` local; only the ordering source needs to be single-sourced.)

### WR-02: setDefault two-step is non-atomic — a step-2 failure leaves zero defaults

**File:** `src/pages/ExportTemplates.jsx:129-152`
**Issue:** `setDefault` clears `is_default` on all other templates (step 1, `Promise.all`) then sets `is_default=true` on the target (step 2). If step 1 succeeds but step 2 fails (network error, 404), the collection is left with NO default template until the user retries. Conversely, if one of the step-1 updates fails mid-`Promise.all`, you can be left with two defaults. Single-user/private tooling lowers the blast radius, but the inconsistent intermediate state is silent (only an inline error string surfaces) and the UI does not refetch on the failure path, so the card badges show stale state.

**Fix:** Set the target's `is_default=true` first (step order swap), so the worst case is "two defaults" (harmless — `useExportTemplates` picks the first by sort) rather than "zero defaults". Also `refetch()` in the `catch` to reconcile the displayed badges with server truth:
```js
} catch (err) {
  setInlineError(mapPbError(err).message)
  refetch()
}
```

### WR-03: addItem on export_templates injects no owner, but the page assumes single-tenant visibility

**File:** `src/pages/ExportTemplates.jsx:113-117`, `src/lib/storage.js` (OWNED set)
**Issue:** `export_templates` is not in storage.js's `OWNED` set, so `addItem`/`updateItem` do not inject `owner`. The page (and `useExportTemplates`) read the whole collection unscoped. For the current admin-only/single-operator model this is acceptable, but `Templates Export` is gated `adminOnly` in the nav while the export dropdowns in ProductionQueue/GeneratedPrompts are visible to all roles (`funcionario` included). If a funcionário's PB list rule returns templates, they consume admin-authored templates — which may be intended, but it is undocumented and relies entirely on the server-side list rule being correct. Confirm the PB API rule for `export_templates` matches the intended visibility; the client does no scoping.

**Fix:** Document/verify the `export_templates` list rule explicitly (e.g. shared-read for admin-authored templates, or owner-scoped). If owner-scoping is desired, add `export_templates` to the OWNED set in storage.js and set the list rule accordingly.

### WR-04: GeneratedPrompts handleCopy/exportFiltered swallow caption extraction and ignore copy failures

**File:** `src/pages/GeneratedPrompts.jsx:114-148`
**Issue:** Two problems in the copy/export path:
1. `caption: prompt.caption || ''` is passed unconditionally. Because `renderTemplate` treats a provided `''` as "explicit empty caption" (`optsCaption !== undefined` is true), records that only carry the inline legacy caption produce output with no caption — unlike the ProductionQueue/legacy path which uses `getCaption()` fallback. This compounds CR-01.
2. `handleCopy` calls `copyToClipboard(text)` without `await` and without a `.catch` (line 123). A clipboard rejection (permission/insecure context) is an unhandled promise rejection and the UI still flips to the "copied!" check (line 124), falsely signalling success.

**Fix:** Resolve caption via the shared fallback (`prompt.caption || extractCaption(prompt.final_prompt) || ''`) and await the clipboard write with error surfacing:
```js
try { await copyToClipboard(text); setCopied(prompt.id); setTimeout(() => setCopied(''), 2000) }
catch (err) { setInlineError(`Erro ao copiar: ${err.message}`) }
```
(`extractCaption` currently lives in ProductionQueue.jsx — promote it to exportUtils.js to share.)

### WR-05: ProductionQueue template dropdown has no value-matching option on first paint

**File:** `src/pages/ProductionQueue.jsx:652-664`, `src/pages/GeneratedPrompts.jsx:160-172`
**Issue:** The `<select>` uses `value={selectedTemplateId ?? ''}` but renders no `<option value="">`. On the first render before the pre-select effect fires (`selectedTemplateId === null`), the controlled value `''` matches no option, so React warns and the browser displays the first option while the underlying selection state is `null`. The memo still resolves `selectedTemplate` to `defaultTemplate`, so output is correct, but the displayed dropdown label can briefly disagree with the template actually used, and React logs a controlled-component warning.

**Fix:** Either seed `selectedTemplateId` from `defaultTemplate?.id` in `useState` initializer is not possible (template loads async), so render the select only once a value exists, or add a disabled placeholder option:
```jsx
<select value={selectedTemplateId ?? ''} ...>
  {selectedTemplateId == null && <option value="" disabled>Selecionar template…</option>}
  {exportTemplates.map(...)}
</select>
```

## Info

### IN-01: extractCaption / formatPromptForExport duplicated across module boundary

**File:** `src/pages/ProductionQueue.jsx:72-91, 352-371`
**Issue:** `formatPromptForExport` and `extractCaption` live inline in ProductionQueue.jsx, are replicated as a copy in the test file (exportUtils.test.js:14-32), and `renderTemplate` re-implements overlapping block-stripping logic. Three copies of the same caption/header rules drift independently — CR-01 is a direct symptom (renderTemplate forgot the caption-strip the other copies have).

**Fix:** Move `formatPromptForExport` and `extractCaption` into exportUtils.js and import them everywhere (including the test), so the parity contract has one source of truth.

### IN-02: settingDefaultId guard blocks ALL set-default buttons, not just the in-flight one

**File:** `src/pages/ExportTemplates.jsx:232`
**Issue:** Every set-default button is `disabled={!!settingDefaultId}`, so clicking one disables them all during the async op. Intended as a double-submit guard, but the disabled-all behaviour is broader than the loading spinner (which is per-id at line 236). Minor UX inconsistency; harmless.

**Fix:** Optionally scope disable to the active row: `disabled={settingDefaultId === template.id}` (the global guard at line 130 already prevents concurrent calls).

### IN-03: collapseBlock empty-string return makes empty blocks indistinguishable from absent ones

**File:** `src/lib/exportUtils.js:148-164`
**Issue:** `collapseBlock([])` returns `''`, and the assembly loop (line 183) skips `''` content. So a block that exists in `final_prompt` but contains only blank lines is silently dropped identically to a block that never appeared. For current data this is fine (blocks are always populated), but it means the template's `enabled` flag and the source data are conflated — an enabled-but-empty part disappears with no signal.

**Fix:** No change needed for v1; document that empty source blocks are omitted regardless of part enablement.

### IN-04: emptyForm shared object reference reused across openNew calls

**File:** `src/pages/ExportTemplates.jsx:33-36, 52`
**Issue:** `emptyForm` is a module-level object; `openNew` does `setForm(emptyForm)` (same reference). Because `togglePart`/`movePart*`/`save` always create new arrays/objects via spread, the shared `emptyForm.parts` array is never mutated in place, so this is currently safe. But it is fragile — any future in-place edit to `form.parts` would corrupt the shared default for all subsequent "new template" opens.

**Fix:** Clone on use: `setForm({ ...emptyForm, parts: PART_KEYS.map(key => ({ key, enabled: true })) })` or wrap `emptyForm` in a factory function.

---

_Reviewed: 2026-06-13T20:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
