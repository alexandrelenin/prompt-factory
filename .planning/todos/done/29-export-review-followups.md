---
id: 29-export-review-followups
created: 2026-06-13
source: 29-REVIEW.md
priority: medium
---

# Phase 29 export — code-review follow-ups (deferred warnings)

From `29-REVIEW.md`. CR-01 + WR-01 were fixed inline (app commit a93dafb). The
remaining warnings were deferred by decision (Alex, 2026-06-13):

- **WR-02** — `setDefault` two-step in `ExportTemplates.jsx` is non-atomic: a step-2
  failure leaves zero defaults, and the catch path doesn't `refetch()`. Swap step
  order (set new default first, then clear others) + refetch on error.
- **WR-03** — `export_templates` has no client owner-scoping; export dropdowns are
  visible to `funcionario` while the CRUD page is `adminOnly`. Verify the PB list
  rule matches intent.
- **WR-04** — `GeneratedPrompts.handleCopy` passes `caption: ''` (defeats
  renderTemplate's caption fallback) and calls `copyToClipboard` without
  `await`/`catch` while still flipping to the "copied!" state.
- **WR-05** — controlled `<select value=''>` without a matching `<option value="">`
  triggers a React warning + brief label/selection disagreement on first paint.

App repo: `/home/alex/projects/prompt-factory/src/pages/{ExportTemplates,GeneratedPrompts}.jsx`

---

## Resolução — conferido item a item em 2026-08-22 (Tarefa 0.3 do `PLANO-LEAD-E-LEGENDA.md`)

| Item | Estado | Prova |
|---|---|---|
| **WR-02** | ✅ resolvido | `e807f76 fix(export-templates): make setDefault fail-safe (WR-02)` — `src/pages/ExportTemplates.jsx:124-146`: o novo default é gravado **primeiro** (l. 132), os outros são limpos depois, e o `catch` faz `refetch()` (l. 146). |
| **WR-03** | ✅ resolvido (verificação, sem mudança) | A regra **bate com a intenção declarada**: decisão **D-13** em `deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js:34` — `listRule/viewRule=""` (leitura pública), CRUD só `admin`. `funcionario` ver o dropdown de export é intencional; editar template é que é `adminOnly`. |
| **WR-04** | ✅ resolvido | `532e563 fix(prompts): await clipboard + fix template-select value (WR-04, WR-05)` |
| **WR-05** | ✅ resolvido | mesmo commit `532e563` |
