---
quick_id: 260609-nsq
slug: export-md-ordem-slot-instrucao
date: 2026-06-09
status: complete
repo: prompt-factory (sibling) — code; prompt-factory-db — tracking
commits: f6386cd, c58e1b7
deploy: pushed to origin/main 2026-06-09 → Coolify auto-deploy
origin: investigação "poucos vídeos noturnos"
---

# Quick Task 260609-nsq Summary — Export MD cronológico + slot + instrução a cada 5

Originado da investigação "poucos vídeos noturnos", que revelou que a geração não
ordenava os slots (PB devolve em ordem arbitrária — 21:00 primeiro). 2 commits no
repo sibling `prompt-factory`, build verde.

## Fixes

### T1 — Ordenação cronológica na geração (commit f6386cd)
`src/pages/BulkGenerator.jsx`. `effectiveSlots` era usado sem ordenar. Adicionado sort
por horário (minutos do dia) → novos BULKs ciclam 08:00→21:00 em ordem.

### T2 — Export MD (commit c58e1b7)
`src/pages/ProductionQueue.jsx`:
- **Ordem:** `buildMarkdown` ordena os prompts de cada página por (production_date,
  horário do slot). Corrige também o histórico já gerado (verificado em prod).
- **Header:** `formatPromptForExport` ganhou param `slot` → header `# 08:00 - Prompt 1`.
- **Instrução a cada 5:** `EXPORT_INSTRUCTION` ("Aja como...") agora lidera cada bloco
  de 5 prompts (prompt 1, 6, 11…) de cada página, em vez de uma única no topo. Cada
  bloco = 1 ciclo diário de slots = unidade de copiar/colar no flow.

## Verification
- `npm run build` (vite): verde em T1 e T2.
- Simulação do `buildMarkdown` com dados reais de prod (1 página, 10 prompts):
  ordem 08→21, headers com horário, instrução no prompt 1 e 6, separadores `---`
  mantidos, sem instrução solta no topo. Layout confere com a opção B aprovada pelo Alex.

## Decisão de layout (Alex, 2026-06-09)
- Texto "aja" **antes** do header `# {slot} - Prompt N` (lidera o bloco).
- Slot **na frente** do número no header.
- Ordenação corrigida no export **e** na geração.

## Out of scope
- Adicionar slots noturnos extras (config/dados — decisão separada do Alex). A causa de
  "poucos vídeos noturnos" é que só 1 dos 5 slots ativos é noturno (21:00) → 20% por
  design. Para aumentar: adicionar slots à noite no CRUD de Slots.
- Conteúdo do `final_prompt` armazenado inalterado (slot só no header do export).

## Notes
- Cross-repo: código no sibling `prompt-factory`; tracking aqui.
- Deploy: `git push origin main` no prompt-factory → Coolify auto-deploy. Pendente.
