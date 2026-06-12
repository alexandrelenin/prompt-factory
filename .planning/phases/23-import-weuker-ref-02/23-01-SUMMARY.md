---
phase: 23-import-weuker-ref-02
plan: "01"
subsystem: analysis
tags: [diff, weuker, import, content-analysis, ref-02]
dependency_graph:
  requires: []
  provides: [CONTENT-DIFF.md, REF-02-analysis]
  affects: []
tech_stack:
  added: []
  patterns: [ssh-artifact-collection, python3-json-inventory, niche-filter]
key_files:
  created:
    - .planning/phases/23-import-weuker-ref-02/CONTENT-DIFF.md
  modified: []
decisions:
  - "Diff via server.js + u-admin.json, NÃO git (weuker/main congelado em 75c54e7)"
  - "commentFocus e PATRONES VIRALES: adaptar (aditivos ao SYSTEM_PROMPT) — gate Alex em 23-02"
  - "classifyCompetitorBatch + /api/import-competitor: descartar"
  - "Personas Weuker: descartar todas (constraint B-01 originalidade)"
  - "competitor_refs: 0 novos (373 idênticos, fonte Corazones que Conectan)"
  - "~152 scenarios, ~192 speeches, ~38 outfits como candidatos a adaptar/importar em 23-02"
metrics:
  duration: "~45 min"
  completed: "2026-06-12"
  tasks_completed: 2
  files_created: 1
---

# Phase 23 Plan 01: Weuker Content Diff Analysis Summary

**One-liner:** Análise diff server.js + u-admin.json documenta 3 técnicas de copywriting candidatas e ~382 itens de conteúdo a importar (pré-dedup), com 373 competitor_refs descartados por dedup trivial.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Reconfirmar artefatos do Weuker e inventariar conteúdo | (análise /tmp — sem commit) | /tmp/weuker-23/u-admin.json (re-copiado, não commitado) |
| 2 | Escrever CONTENT-DIFF.md com decisão por item | 285c919 | .planning/phases/23-import-weuker-ref-02/CONTENT-DIFF.md |

## Deliverable: CONTENT-DIFF.md

Arquivo gerado em `.planning/phases/23-import-weuker-ref-02/CONTENT-DIFF.md` (173 linhas).

### Seção Lógica — 5 itens

| Item | Decisão |
|------|---------|
| pegaMode | descartar (já importado em 260610-jg5) |
| commentFocus | adaptar — gate Alex em 23-02 |
| PATRONES VIRALES COMPROBADOS | adaptar — gate Alex em 23-02 |
| Técnica scenarios via transcrição | adaptar — gate Alex em 23-02 (baixa prioridade) |
| classifyCompetitorBatch + /api/import-competitor | descartar |

### Seção Conteúdo — distribuição de decisões

| Collection | descartar | adaptar/importar |
|------------|-----------|-----------------|
| personas | 13 | 0 |
| scenarios | ~17 (cowboy/rancho) | ~152 (Solange-compat + neutral) |
| speeches | 0 | ~192 (todos genéricos, sem nicho Weuker) |
| outfits | ~10 (western) | ~38 (elegant + neutral) |
| technical_specs | 0 | 0 (já importados) |
| competitor_refs | 373 | **0 novos** |

**Totais decisões:**
- **descartar:** ~413 itens
- **adaptar/importar:** ~382 itens (pré-dedup)

### Seção competitor_refs — dedup confirmado

Zero novos refs. Todos os 373 são da fonte única "Corazones que Conectan" com datas de import 2026-05-24/25 — idênticos ao que o Alex já tem. D-03 resolve trivialmente.

## Artefatos Reconfirmados

| Artefato | mtime servidor | Ação |
|----------|---------------|------|
| server.js Weuker | 2026-06-09 | Cópia local ok (2026-06-12), reutilizada |
| u-admin.json Weuker | 2026-06-11 | Re-copiado (havia sido removido) para /tmp/weuker-23/ |

Grep de keywords confirmou exatamente o diff documentado na pesquisa (23-RESEARCH.md):
- Alex: commentFocus=0, PATRONES=0, cta_type=5, pegaMode=4
- Weuker: commentFocus=5, PATRONES=1, classifyCompetitorBatch=2, cta_type=0

## Deviations from Plan

Nenhuma. O diff estava pré-computado pela pesquisa (23-RESEARCH.md); a execução confirmou os números e materializou o documento de decisão conforme especificado.

## Security Notes

- u-admin.json do Weuker copiado para /tmp/weuker-23/ (não commitado — dados operacionais do Weuker)
- Nenhum dado do Weuker foi commitado neste repositório
- Nenhum deploy ao PocketBase de prod foi feito nesta plan (somente análise, conforme D-05)
- Limpeza de /tmp/weuker-23/ fica para Plan 23-02 após uso

## Self-Check: PASSED

- [x] CONTENT-DIFF.md existe em `.planning/phases/23-import-weuker-ref-02/CONTENT-DIFF.md`
- [x] Commit 285c919 existe
- [x] 173 linhas (> 60 mínimo)
- [x] Seções Lógica, Conteúdo e competitor_refs presentes com decisão+justificativa por item
- [x] Personas marcadas como descartar (constraint B-01)
- [x] competitor_refs resolve para zero novos (D-03)
- [x] Nenhum POST ao PB disparado nesta plan
