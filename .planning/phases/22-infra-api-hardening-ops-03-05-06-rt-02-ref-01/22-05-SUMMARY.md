---
phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01
plan: 05
subsystem: infra
tags: [gsd, planning, tooling, repo-migration]

requires: []
provides:
  - "Spike report: atrito de mover .planning/ para prompt-factory medido e classificado como ALTO"
  - "Recomendação documentada: deferir OPS-06 para v4 conforme D-13"
affects: [v4-planning]

tech-stack:
  added: []
  patterns: []

key-files:
  created:
    - ".planning/phases/22-infra-api-hardening-ops-03-05-06-rt-02-ref-01/22-05-SPIKE-PLANNING-MOVE.md"
  modified: []

key-decisions:
  - "OPS-06 deferido para v4 — atrito ALTO: 155 paths absolutos quebrariam, GSD SDK não resolve repos irmãos, MEMORY.md perdido"

patterns-established: []

requirements-completed: [OPS-06]

duration: 25min
completed: 2026-06-12
---

# Phase 22 Plan 05: Spike .planning/ Move Summary

**Spike de viabilidade de mover `.planning/` (2.6 MB, 173 arquivos) para o repo `prompt-factory`: atrito classificado ALTO — 155 caminhos absolutos, SDK não resolve repos irmãos, MEMORY.md seria perdido. OPS-06 deferido para v4 conforme D-13.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-06-12T22:15:00Z
- **Completed:** 2026-06-12T22:40:00Z
- **Tasks:** 1 de 2 (Task 2 é checkpoint:decision — aguardando Alex)
- **Files modified:** 1

## Accomplishments

- Spike executado sem mover nenhum arquivo (conforme instrução)
- 5 dimensões de atrito medidas: paths absolutos, resolução GSD, tamanho, conflito, working directory
- Veredicto ALTO documentado com critério explícito e evidência quantitativa
- Segurança do destino confirmada: repo `prompt-factory` é privado (T-22-18 mitigada)

## Task Commits

1. **Task 1: Spike — medir o atrito de mover .planning/ para o repo do app** - `66d3923` (docs)

## Files Created/Modified

- `.planning/phases/22-infra-api-hardening-ops-03-05-06-rt-02-ref-01/22-05-SPIKE-PLANNING-MOVE.md` — relatório completo do spike com veredicto ALTO e recomendação de deferir para v4

## Decisions Made

- **OPS-06 deferido para v4** — os três critérios de atrito ALTO do plano foram atendidos: (1) GSD quebra (SDK não resolve repos irmãos sem `sub_repos` configurado), (2) 155 paths absolutos a corrigir em 57 arquivos, (3) MEMORY.md acumulado no v3 seria inacessível. D-13 prevê exatamente este caso.

## Deviations from Plan

Nenhuma — spike executado exatamente como especificado. Nenhum arquivo foi movido.

## Issues Encountered

Nenhum.

## Pending: Task 2 — Decisão Alex

**Status:** Aguardando decisão do Alex (checkpoint:decision bloqueante).

**Contexto:** Com base no spike (atrito ALTO), a decisão D-13 recomenda deferir OPS-06 para v4. Mas a decisão final é do Alex.

**Opções:**
| Opção | Descrição | Prós | Contras |
|-------|-----------|------|---------|
| `deferir` | OPS-06 → v4 | Não arrisca tooling GSD; não bloqueia 22-01..04; alinhado a D-13 | .planning/ continua sem remote até v4 |
| `executar` | Move agora | OPS-06 fechado; .planning/ no remote | Exige corrigir 155 paths + reconfigurar MEMORY.md + CLAUDE.md |

**Sinal de retomada:** Responda "deferir" (OPS-06 → v4) ou "executar" (move agora).

Se deferir: OPS-06 será marcado deferido-v4 em STATE/BACKLOG e REQUIREMENTS.md.
Se executar: será necessário um novo agente para a Task 2 com o move completo.

## Next Phase Readiness

- 22-01, 22-02, 22-04 (e 23-02) não foram afetados por este plano
- OPS-06 não bloqueia nenhum outro requisito da fase 22

---
*Phase: 22-infra-api-hardening-ops-03-05-06-rt-02-ref-01*
*Completed: 2026-06-12 (parcial — Task 2 pendente decisão)*
