---
quick_id: 260601-wrl
slug: fix-caption-regression-restaurar-generat
status: complete
date: 2026-06-02
target_repo: /home/alex/projects/prompt-factory
commit: eb3387d
---

# Quick Task 260601-wrl Summary — Fix caption regression (placeholder)

## What was done

Restored the caption "floor" and made AI captions the default, so a prompt can
never again be saved with only the `[Legenda gerada com IA — …]` placeholder.

1. **`src/lib/promptEngine.js`** — re-added `captionTemplates`, `hashtagSets`, and
   `generateCaption(speech)` (verbatim from the pre-`de99e7d` state / sibling repo
   prompt-factory-weuker). `buildPrompt` now does `const caption = generateCaption(speech)`
   and injects `${caption}` where the placeholder string used to be.
2. **`src/pages/BulkGenerator.jsx`** — `useAi` now defaults to `true` (`useState(true)`).
   The AI path still overwrites the template floor with unique, fala-connected captions
   when active; the catch fallback message "(legendas: erro, usando templates)" is now
   accurate because the template floor really exists.

## Behavior after fix

- Generate WITH AI (default now): unique AI caption connected to each fala (unchanged path).
- Generate WITHOUT AI (toggle off, or single Prompt Generator): real template caption — never a placeholder.
- AI endpoint failure: falls back to the template floor already baked into final_prompt.

## Verification

- `grep -c generateCaption src/lib/promptEngine.js` = 2 (def + call) — PASS
- `grep -c "usar BulkGenerator com IA ativada" src/lib/promptEngine.js` = 0 (placeholder gone) — PASS
- `useAi` default = `useState(true)` — PASS
- `npm run build` → ✓ built in 2.06s (1609 modules, 360.99 kB) — PASS
- Atomic commit `eb3387d` in prompt-factory

## Out of scope / not done

- **No prod data changes** in this task — the 110 affected prompts were already
  data-fixed earlier (backup at `deploy/roles/caption-fix-backup-20260602.json`).
- **No deploy/push** — Alex decides when to push prompt-factory to Coolify. The fix
  is committed locally on `main` in the prompt-factory repo, build green.

## Related

- Discovered during Phase 05 UAT. Root cause: commit `de99e7d` (2026-05-31)
  "remove captionTemplates".
