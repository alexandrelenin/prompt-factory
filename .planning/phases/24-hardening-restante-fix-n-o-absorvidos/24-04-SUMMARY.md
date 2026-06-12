---
phase: 24-hardening-restante-fix-n-o-absorvidos
plan: "04"
subsystem: frontend-personas-slots
tags: [hardening, payload-fix, ux, guard-loading, confirm-modal, empty-state, fix-08]
dependency_graph:
  requires: ["24-01"]
  provides: [personas-hardened, slots-hardened]
  affects: [personas-collection, posting_slots-collection]
tech_stack:
  added: []
  patterns: [useConfirm, explicit-payload, saving-guard, EmptyState-non-blocking]
key_files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/pages/Personas.jsx
    - /home/alex/projects/prompt-factory/src/pages/Slots.jsx
decisions:
  - "FIX-02 confirmed non-gap: personas collection has no archetype field by design — the persona IS the archetype source"
  - "Intensity validation range changed to 1-4 (was 1-5) as per FIX-08a spec"
  - "reactivate uses RotateCcw (lucide) icon to visually distinguish from Trash2 (deactivate)"
metrics:
  duration: "~15 min"
  completed: "2026-06-12"
  tasks_completed: 2
  files_modified: 2
---

# Phase 24 Plan 04: Personas + Slots Hardening Summary

Personas e Slots endurecidas: payload explícito sem owner/id/created (elimina 404 de updateRule), guard de duplo-clique com Loader2, useConfirm substitui window.confirm, EmptyState não-bloqueante, e suite FIX-08 completa em Slots (validação 1-4, reativar, sort por horário, alerta emotion vazio).

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Personas — payload limpo, guard/loading, ConfirmModal, EmptyState | 99e8e97 | src/pages/Personas.jsx |
| 2 | Slots — FIX-08 + guard/loading + ConfirmModal + EmptyState | c0ab82e | src/pages/Slots.jsx |

## What Was Built

### Task 1 — Personas.jsx

**FIX-03 Payload limpo:** `save()` monta payload explícito com 16 campos nomeados (persona_name, persona_code, age=parseInt||0, nationality, appearance, hair, beard, eyes, body, skin_texture, emotional_energy, voice_style, personality_rules, negative_rules, flow_character_handle, status). Nenhum `{ ...form }` spread — elimina o 404 causado por `owner`/`id`/`created` no body do updateRule (memória `pb_filter_and_update_gotchas`, T-24-08).

**FIX-03 handleEdit limpo:** `handleEdit()` popula o form via mapeamento explícito campo-a-campo com `?? ''` em vez de `setForm(persona)` direto (que levaria `id`, `created`, `updated`, `owner` para o form).

**FIX-03 Guard + Loading:** Flag `saving` no save (desabilita botão Salvar + mostra Loader2). Flag `deletingId` no delete (desabilita todos os botões de delete + mostra Loader2 no específico).

**FIX-04 ConfirmModal:** `window.confirm('Deletar esta persona?')` substituído por `useConfirm()` com `danger: true`. `{modal}` renderizado no topo do JSX. `inlineError` limpa ao abrir modal (handleEdit), ao cancelar e ao fechar com X.

**FIX-01 EmptyState não-bloqueante:** Early-return removido. EmptyState renderizado dentro do return principal via condicional `personas.length === 0 ? <EmptyState /> : <grid>` — header com "Nova Persona" sempre visível.

**FIX-02 Confirmado não-gap:** `emptyForm` e payload não têm campo `archetype`. A persona é a fonte do arquétipo — não é um gap de schema. Nenhum campo adicionado.

### Task 2 — Slots.jsx

**FIX-08a Validação 1-4:** `n > 5` → `n > 4`; mensagem `'entre 1 e 5'` → `'entre 1 e 4'`; label `'Intensidades (1-5, ...)'` → `'Intensidades (1-4, ...)'`. Validação só no save — slots legados com intensidade 5 não são afetados na visualização.

**FIX-08b Alerta emotion vazio:** Após parsear `emotion_categories`, se array vazio → `setInlineError('Adicione ao menos uma categoria de emoção')` bloqueia save.

**FIX-08c Botão Reativar:** Função `reactivate(id)` — `updateItem('posting_slots', id, { status: 'active' })` + `refetch()`. Ícone `RotateCcw` (lucide) com `title="Reativar"`. Slot inativo exibe RotateCcw; slot ativo exibe Trash2 (desativar). `actionId` unifica o guard para ambos.

**FIX-08d Sort por horário:** `const sorted = [...(slots ?? [])].sort((a,b) => (a.horario||'').localeCompare(b.horario||''))`. Grid mapeada sobre `sorted`.

**FIX-03 Guard + Loading:** Flag `saving` no save. Flag `actionId` (id) no desativar/reativar — Loader2 no botão específico, todos disabled enquanto em-flight.

**FIX-04 ConfirmModal:** `window.confirm('Desativar este slot?')` substituído por `useConfirm()`. `{modal}` renderizado no topo. Limpeza de inlineError ao abrir e cancelar mantida (já existia).

**FIX-01 EmptyState não-bloqueante:** Early-return removido. EmptyState via condicional dentro do return principal.

**Payload limpo mantido:** O payload explícito de ~47-54 (Slots já era o modelo) foi mantido intacto + adicionado o guard de emotion vazio.

## Deviations from Plan

None — plano executado exatamente como escrito.

## FIX-02 Confirmation

Personas não tem campo `archetype` no `emptyForm`, no payload de save, e no schema de visualização dos cards. Por design: a persona IS a fonte do arquétipo (via `persona_code`, `emotional_energy`, `personality_rules`). Tratado como não-gap (A1/A3). Confirmado sem campo adicionado.

## Known Stubs

None — ambas as telas consomem dados reais da coleção PB; nenhum placeholder de dados.

## Threat Flags

None — nenhuma nova superfície de rede ou auth path introduzida. Mitigações T-24-08 e T-24-09/T-24-10 aplicadas (payload explícito, validação 1-4, alerta emotion).

## Self-Check

- [x] Personas.jsx existe: /home/alex/projects/prompt-factory/src/pages/Personas.jsx
- [x] Slots.jsx existe: /home/alex/projects/prompt-factory/src/pages/Slots.jsx
- [x] Commit 99e8e97 (Personas) existe
- [x] Commit c0ab82e (Slots) existe
- [x] Vite build passou (✓ built in 1.84s)
- [x] Greps de verificação do plano: todos OK

## Self-Check: PASSED
