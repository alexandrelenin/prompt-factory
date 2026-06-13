---
phase: 28-gest-o-de-modelos
plan: "01"
subsystem: frontend
tags: [crud, ai-providers, pocketbase, react, nav]
dependency_graph:
  requires: [26-01]
  provides: [MODEL-01, MODEL-03]
  affects: [src/pages/AIProviders.jsx, src/App.jsx, src/components/Layout.jsx]
tech_stack:
  added: []
  patterns: [useCollection, addItem/updateItem, useConfirm, mapPbError, EmptyState/LoadingState/ErrorState]
key_files:
  created:
    - src/pages/AIProviders.jsx
  modified:
    - src/App.jsx
    - src/components/Layout.jsx
decisions:
  - "env_key_name shown in modal for admin config but hidden (Key: ***) in list cards — UX clarity, not security (name of var is not a secret)"
  - "PowerOff icon used for deactivate (distinguishable from delete); RotateCcw for reactivate — same pattern as Slots but adapted for boolean is_active vs status string"
metrics:
  duration: "~15 min"
  completed: "2026-06-13"
  tasks_completed: 2
  tasks_total: 2
  files_changed: 3
---

# Phase 28 Plan 01: AIProviders CRUD Page Summary

**One-liner:** CRUD de providers de IA sem campo de key — só `env_key_name` (nome da var de ambiente) — com rota e nav adminOnly.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Criar AIProviders.jsx | 04f9ca8 | src/pages/AIProviders.jsx (novo) |
| 2 | Registrar rota e nav | 04f9ca8 | src/App.jsx, src/components/Layout.jsx |

(Tasks 1+2 commitadas atomicamente no mesmo commit pois Task 2 depende do arquivo criado na Task 1.)

## What Was Built

`AIProviders.jsx` — página CRUD completa para a coleção `ai_providers` (Phase 26, já em prod):

- **Lista** exibe: nome, base_url (truncada em 40 chars), modelo, badge de `generation_type`, status ativo/inativo. Campo `env_key_name` aparece como "Key: ***" na lista (UX — não exibe informação desnecessária), mas é editável normalmente no modal.
- **Modal criar/editar**: campos `name`, `base_url`, `model`, `env_key_name`, `generation_type` (select com 6 opções), `is_active` (checkbox).
- **Validações client-side**: name obrigatório; base_url com https:// (http:// aceito só para localhost); model obrigatório; env_key_name obrigatório e no padrão `UPPERCASE_WITH_UNDERSCORES`.
- **Deactivate/Reactivate**: toggle com `updateItem('ai_providers', id, { is_active: false/true })`, com confirmação via `useConfirm` para desativação e `actionId` state para loading por item.
- Segurança MODEL-03: nenhum campo `api_key`, `secret`, `token`, `password` em nenhuma parte do componente (verificado por grep — resultado 0).

`App.jsx` — import + rota `/ai-providers` adicionada dentro do bloco `<Route element={<Layout />}>`.

`Layout.jsx` — `Cpu` adicionado ao import de lucide-react; navItem `{ path: '/ai-providers', icon: Cpu, label: 'Modelos IA', adminOnly: true }` inserido após Prompts IA.

## Verification Results

```
OK: useCollection ai_providers
OK: campo env_key_name presente
OK: campo api_key AUSENTE (segurança)
OK: campo apiKey AUSENTE (segurança)
OK: campo generation_type presente
OK: campo is_active presente
OK: App.jsx tem rota /ai-providers
OK: App.jsx importa AIProviders
OK: Layout.jsx tem navItem ai-providers
OK: NavItem é adminOnly
Build: ✓ built in 2.04s (sem erros)
Security grep (api_key|apiKey|secret|password): 0 ocorrências
```

## Deviations from Plan

None — plano executado exatamente como escrito.

Tasks 1 e 2 foram commitadas juntas (único commit `04f9ca8`) porque a Task 2 requer o arquivo criado na Task 1 para o import funcionar. Comportamento previsto quando tasks são dependentes no mesmo plano.

## Known Stubs

None — nenhum dado fake, placeholder ou TODO que impeça o objetivo do plano.

## Threat Flags

Nenhuma nova superfície de segurança além do mapeado no threat model do plano.

| Boundary | Status |
|----------|--------|
| T-28-01 (campo api_key ausente) | MITIGATED — grep confirma 0 ocorrências |
| T-28-02 (API rule admin-only para CUD) | INHERITED FROM PHASE 26 — em prod desde migration 1700000015 |
| T-28-03 (env_key_name exposição) | ACCEPTED — nome da var não é segredo |

## Self-Check: PASSED

- [x] `src/pages/AIProviders.jsx` existe: FOUND
- [x] `src/App.jsx` contém `ai-providers`: FOUND
- [x] `src/components/Layout.jsx` contém `ai-providers`: FOUND
- [x] Commit `04f9ca8` existe no repo `/home/alex/projects/prompt-factory`: FOUND
- [x] Build limpo: ✓ built in 2.04s
