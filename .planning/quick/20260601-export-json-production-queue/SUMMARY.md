---
type: quick
slug: export-json-production-queue
created: 2026-06-01
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
commit: 51d97b7
deployed: 2026-06-01 (Coolify, bundle index-JghuA1Uq.js)
files_modified:
  - src/lib/exportUtils.js
  - src/pages/ProductionQueue.jsx
---

# Quick: Export JSON + Export MD escopados pelo filtro — concluído

## O que mudou
Na Production Queue (`src/pages/ProductionQueue.jsx`, repo prompt-factory):
- O botão por-dia **"Export dia"** foi removido e substituído por **dois botões globais** na barra
  de filtros: **Export MD** e **Export JSON**.
- Ambos exportam o conjunto **`filtered`** — o que o filtro ativo (página / data / status) mostra.
  Sem filtro = fila inteira; com filtro = só o subconjunto.
- `exportDay(date, dayPrompts)` foi refatorado em `buildMarkdown(list)` (puro) + `exportMd()`.
- Novos helpers no componente: `exportFilename(ext)` (`prompts-{filterDate||'todos'}.{ext}`),
  `formatDateTime(p)` (`DD/MM/YYYY` de `production_date` + hora do `post_slot` antes do `#`),
  `captionTitle(p)` (4 primeiras palavras da legenda extraída), `exportJson()`.
- "Marcar tudo postado" continua por dia, intacto. Botões desabilitam quando `filtered.length === 0`.

Em `src/lib/exportUtils.js`: novo helper `exportAsJson(content, filename)` (espelha
`exportAsMarkdown`, mime `application/json`).

**Estrutura do JSON** — array de `{ page, title, caption, datetime }`:
- `page` = nome da página (via `page_id`)
- `title` = 4 primeiras palavras da legenda
- `caption` = legenda extraída do `final_prompt`
- `datetime` = ex. `"25/05/2026 08:00"`

## Verificação
- `npm run build` (vite) — OK, 1609 módulos, sem erros.
- Commit `51d97b7` em prompt-factory, push para origin (alexandrelenin/prompt-factory); deploy
  Coolify concluído (bundle `index-JghuA1Uq.js` no ar).
- **Validação visual no app deployado (druska, read-only, Claude-driven):**
  - Ambos os botões presentes na barra de filtros; "Export dia" ausente (0 ocorrências).
  - Export JSON capturado via hook em `URL.createObjectURL`: array de **774** itens, chaves exatas
    `["page","title","caption","datetime"]`; 1º item `page:"Hombres Buenos Existen"`,
    `title:"El pasado enseña, el"`, `datetime:"25/05/2026 08:00"`.
  - Escopo por filtro: com o filtro de status "Aguardando Veo3" ativo, o export caiu para **262**
    itens (bate com o stat 262).
  - Export MD capturado: `text/markdown`, começa com a instrução Veo3, contém marcadores `Página:`.
  - Zero erros/warnings de console.

## Notas
- Cross-repo: código → prompt-factory (push origin alexandrelenin); tracking → prompt-factory-db.
- Estende o quick anterior [[../20260530-export-dia-veo3]].
- Prioridade: feito à frente da fase 11 e da checagem de segurança da fase 10 (pedido do Alex).
- Coolify stale-bundle: hard-reload direto numa sub-rota logo após o deploy dá erro de MIME/404
  (cache do swap). First-load limpo funciona. Convenção do projeto: hard-reload (Ctrl+Shift+R) após deploy.
