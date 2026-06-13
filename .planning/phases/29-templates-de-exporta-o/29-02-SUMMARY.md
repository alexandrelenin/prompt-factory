---
phase: 29-templates-de-exporta-o
plan: "02"
subsystem: frontend
tags: [crud, export-templates, react, pocketbase]
dependency_graph:
  requires: [phase-26-schema-foundation]
  provides: [EXPORT-01, EXPORT-02, EXPORT-03, EXPORT-04]
  affects: [src/pages/ExportTemplates.jsx, src/App.jsx, src/components/Layout.jsx]
tech_stack:
  added: []
  patterns: [useCollection, addItem/updateItem/deleteItem, useConfirm, mapPbError]
key_files:
  created:
    - src/pages/ExportTemplates.jsx
  modified:
    - src/App.jsx
    - src/components/Layout.jsx
decisions:
  - "Reordenação por botões ↑/↓ (sem drag-and-drop) — conforme especificado; nenhuma lib de DnD instalada"
  - "is_default NOT included in create/edit payload — PB default is false; setDefault() uses 2-step Promise.all"
  - "PART_KEYS/PART_LABELS defined locally (not imported from exportUtils.js) — 29-01 may not be committed yet"
metrics:
  duration: "~12 min"
  completed: "2026-06-13"
  tasks_completed: 2
  tasks_total: 2
  files_created: 1
  files_modified: 2
---

# Phase 29 Plan 02: ExportTemplates CRUD Summary

**One-liner:** CRUD page for export_templates collection with reorderable parts (↑/↓ buttons), setDefault two-step logic, and adminOnly nav entry.

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | ExportTemplates.jsx — CRUD com lista reordenável | 6545356 | src/pages/ExportTemplates.jsx |
| 2 | Rota /export-templates e item de nav | dbd4876 | src/App.jsx, src/components/Layout.jsx |

## What Was Built

### ExportTemplates.jsx

- `PART_KEYS`: canonical order of 8 export parts
- `PART_LABELS`: human-readable labels for each part key
- `useCollection('export_templates')` with loading/error/empty states
- Modal: text input for name + per-part checkbox + ↑/↓ reorder buttons
- `movePartUp(index)` / `movePartDown(index)`: swap adjacent array entries via destructuring
- `save()`: validates name (required) + at least 1 enabled part; addItem or updateItem based on `editing`; no is_default in payload
- `setDefault(template)`: step 1 — Promise.all to clear is_default on all others; step 2 — set is_default=true on target
- `handleDelete(id)`: useConfirm dialog + deleteItem
- Card list: name + "Padrão" badge (is_default) + enabled part chips + Edit / SetDefault / Delete actions
- `settingDefaultId` state prevents double-click during async setDefault

### App.jsx

- Import ExportTemplates added after AIProviders
- Route `/export-templates` registered inside RequireAuth > Layout block

### Layout.jsx

- `FileOutput` added to lucide-react import
- Nav item `{ path: '/export-templates', icon: FileOutput, label: 'Templates Export', adminOnly: true }` added after Modelos IA

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — page reads live data from `export_templates` collection (seeded in Phase 26). If no templates exist, EmptyState is shown correctly.

## Threat Flags

No new threat surfaces beyond what the plan's threat model covers. deleteRule/updateRule/createRule are enforced server-side at PB.

## Self-Check: PASSED

- [x] src/pages/ExportTemplates.jsx exists (355 lines)
- [x] src/App.jsx has `/export-templates` route
- [x] src/components/Layout.jsx has FileOutput import and nav item with adminOnly:true
- [x] Commit 6545356 exists (ExportTemplates.jsx)
- [x] Commit dbd4876 exists (App.jsx + Layout.jsx)
- [x] Build: `npx vite build --mode development` — no errors
