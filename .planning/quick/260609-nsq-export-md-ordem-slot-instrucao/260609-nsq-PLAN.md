---
quick_id: 260609-nsq
slug: export-md-ordem-slot-instrucao
date: 2026-06-09
status: planned
repo: prompt-factory (sibling) — code; prompt-factory-db — tracking
deploy: TBD (Alex decide)
origin: investigação "poucos vídeos noturnos" — bug de ordenação confirmado
---

# Quick Task 260609-nsq: Export MD cronológico + slot no header + instrução a cada 5

Melhorias na exportação Markdown (`ProductionQueue.jsx`) para facilitar copiar/colar no
flow Veo3, + correção do bug de ordenação na geração. Decisões do Alex:
- Layout B: texto "aja" (EXPORT_INSTRUCTION) **antes** do header `# {slot} - Prompt N`,
  liderando cada bloco de 5 (e no início da página).
- Header com slot **na frente** do número: `# 08:00 - Prompt 1`.
- Ordenação cronológica corrigida **no export E na geração**.

## Tarefas

### T1 — Ordenação cronológica na geração (BulkGenerator.jsx:67)
- **Action:** `effectiveSlots` é usado sem ordenar (ordem do PB = arbitrária, hoje 21:00 primeiro).
  Ordenar por horário (minutos do dia) antes de usar nos 2 loops.
- **Verify:** build verde; slots ciclam 08:00→21:00 em ordem.
- **Done:** novos BULKs geram na ordem cronológica.

### T2 — Export MD: ordem + slot no header + instrução a cada 5 (ProductionQueue.jsx)
- **buildMarkdown:** dentro de cada página, ordenar prompts por (production_date, horário
  do post_slot); numerar 1..N nessa ordem.
- **formatPromptForExport:** novo param `slot`; header vira `# {slot} - Prompt {seq}`
  (fallback `# Prompt {seq}` se slot vazio).
- **Instrução repetida:** EXPORT_INSTRUCTION inserida ANTES do header do prompt 1, 6, 11…
  de cada página (i % 5 === 0). Remover a instrução única do topo (agora é por-página).
  Separadores `---` entre prompts mantidos.
- **Verify:** build verde; export de 1 dia/página mostra instrução no prompt 1 e 6,
  headers com horário, prompts em ordem cronológica.
- **Done:** MD pronto pra colar em blocos de 5 (= 1 ciclo diário de slots).

## Out of scope
- Adicionar slots noturnos extras (decisão de config/dados do Alex — não nesta task).
- Mudar o conteúdo do final_prompt armazenado (slot só no header do export).
