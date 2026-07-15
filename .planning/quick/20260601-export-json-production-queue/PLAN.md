---
type: quick
slug: export-json-production-queue
created: 2026-06-01
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
files_modified:
  - src/lib/exportUtils.js
  - src/pages/ProductionQueue.jsx
---

# Quick: Export JSON + Export MD escopados pelo filtro na Production Queue

## Objetivo
Adicionar um download em **JSON** na tela Production Queue e mudar o export existente para
escopo de filtro. Prioridade acima da fase 11 e da checagem de segurança da fase 10 (pedido do Alex).

## Requisitos
1. Substituir o botão por-dia **"Export dia"** por **dois botões globais** na barra de filtros:
   **Export MD** e **Export JSON**.
2. Ambos exportam o conjunto **`filtered`** — exatamente o que o filtro ativo (página / data /
   status) está mostrando. Sem filtro = fila inteira; com filtro de data = só aquele dia.
3. **Export MD:** mesma estrutura do export atual (instrução Veo3 + seções por página + prompts
   numerados), agora sobre `filtered`. Refatorar `exportDay(date, dayPrompts)` em
   `buildMarkdown(list)` puro + `exportMd()`.
4. **Export JSON:** array de objetos `{ page, title, caption, datetime }`:
   - `page` ← `page_name` (via `page_id`)
   - `title` ← primeiras **4 palavras** da legenda extraída
   - `caption` ← legenda extraída do `final_prompt` (mesma lógica do `extractCaption`)
   - `datetime` ← `DD/MM/YYYY` (de `production_date`) + hora do `post_slot` (prefixo antes do `#`,
     ex. `"08:00#1"` → `08:00`) → `"25/05/2026 08:00"`
5. Nome dos arquivos: `prompts-{filterDate || 'todos'}.{md,json}`.
6. Novo helper `exportAsJson(content, filename)` em `src/lib/exportUtils.js` (espelha
   `exportAsMarkdown`, mime `application/json`).
7. "Marcar tudo postado" continua por dia, intacto. Botões desabilitam quando `filtered.length === 0`.

## Decisões (confirmadas com o Alex)
- Granularidade: botões **globais** escopados pelo filtro (substituem o por-dia).
- `title` = primeiras 4 palavras da legenda (mesma convenção do rename do export MD).
- Processo: quick task, sem fase no roadmap.

## Verificação
- Build/lint do prompt-factory (`npm run build`).
- Validação visual no app deployado na druska (convenção do projeto) após redeploy Coolify.

## Notas
- Cross-repo: código → prompt-factory (push origin alexandrelenin); tracking → prompt-factory-db.
- Estende o quick anterior [[../20260530-export-dia-veo3]] (Export dia → Veo3).
