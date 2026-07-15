---
quick_id: 260601-wrl
slug: fix-caption-regression-restaurar-generat
description: "Fix caption regression: restaurar generateCaption template fallback + IA default-on (repo prompt-factory)"
date: 2026-06-02
target_repo: /home/alex/projects/prompt-factory
---

# Quick Task 260601-wrl: Fix caption regression (placeholder)

## Problem

Commit `de99e7d` removed `generateCaption`/`captionTemplates`/`hashtagSets` from
`src/lib/promptEngine.js` and replaced the caption in `buildPrompt` with a static
placeholder: `[Legenda gerada com IA — usar BulkGenerator com IA ativada]`.

Effect: any generation WITHOUT the "Usar IA" toggle (single Prompt Generator, or
Bulk with IA off) saves prompts whose `final_prompt` carries only the placeholder
— no usable caption. Hit 110 prod prompts on 2026-06-02 (already data-fixed; backup
at `deploy/roles/caption-fix-backup-20260602.json`). This task fixes the CODE so it
can't recur.

## Decision (with Alex)

Two layers, no more placeholder:
1. **Guaranteed floor:** restore `generateCaption()` (templates) in `buildPrompt` →
   every generation always has a real caption, AI or not.
2. **AI default on:** `useAi` starts `true` in BulkGenerator → Alex's normal flow gets
   unique AI captions (which overwrite the template floor) without remembering a toggle.

## Tasks

### Task 1 — promptEngine.js: restore generateCaption template floor
- File: `/home/alex/projects/prompt-factory/src/lib/promptEngine.js`
- Action: re-add `captionTemplates`, `hashtagSets`, and `export function generateCaption(speech)`
  (verbatim from sibling `/home/alex/projects/prompt-factory-weuker/src/lib/promptEngine.js`
  lines 7-79). In `buildPrompt`, add `const caption = generateCaption(speech)` and replace the
  placeholder line with `${caption}`.
- Verify: `grep -c "generateCaption" src/lib/promptEngine.js` ≥ 2; placeholder string gone
  (`grep -c "usar BulkGenerator com IA ativada" src/lib/promptEngine.js` = 0).
- Done: buildPrompt injects a real template caption.

### Task 2 — BulkGenerator.jsx: IA default-on + honest catch message
- File: `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx`
- Action: change `const [useAi, setUseAi] = useState(false)` → `useState(true)`. The AI path
  still overwrites the template caption when on. Catch message "(legendas: erro, usando
  templates)" is now accurate (template floor exists) — keep/confirm coherent.
- Verify: `grep -c "useState(true)" near useAi`; build green.
- Done: Bulk opens with IA active by default.

### Task 3 — build
- Action: `npm run build` in `/home/alex/projects/prompt-factory` → green.
- Done: bundle builds, no errors.

## Out of scope
- No prod data changes (110 already fixed).
- No deploy in this task (Alex decides when to deploy/push).

## must_haves
- truths:
  - "Generating without AI yields a real caption (template), never the placeholder"
  - "BulkGenerator opens with Usar IA enabled by default"
  - "npm run build passes"
- artifacts:
  - "src/lib/promptEngine.js (generateCaption restored, placeholder removed)"
  - "src/pages/BulkGenerator.jsx (useAi default true)"
