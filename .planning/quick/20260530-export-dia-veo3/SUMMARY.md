---
type: quick
slug: export-dia-veo3
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
commit: 0c52cf3
files_modified:
  - src/pages/ProductionQueue.jsx
---

# Quick: Export dia formatado para o agente Veo3 — concluído

## O que mudou
`exportDay` em `src/pages/ProductionQueue.jsx` (repo prompt-factory) foi reformulado. Adicionados:
- `EXPORT_INSTRUCTION` — bloco de instrução do assistente de produção (Veo 3.1 fast, 9:16, 8s).
- `PAGE_MARKER_PREFIX` — 20 traços.
- `formatPromptForExport(finalPrompt, seq)` — função pura: remove legenda/persona_id/tipo/linhas
  em branco/`---` internos, troca o cabeçalho por `# Prompt {N}`, mantém persona, cenario, idioma,
  fala, technical_specifications, negative_rules.
- `exportDay` agora sub-agrupa por `page_id`, emite o marcador de página, reinicia a numeração por
  página (prompts separados por `---`) e prefixa a instrução uma vez.

`promptEngine.js` e `exportUtils.js` não foram tocados. Nome do arquivo continua `prompts-${date}.md`.

## Verificação
- Teste ad-hoc em node replicando a lógica contra `final_prompt` no formato real (2 páginas +
  1 sem página): saída idêntica ao formato pedido; todos os asserts passaram (instrução no topo,
  sem persona_id/tipo/legenda/hashtags, 3 marcadores de página, numeração reinicia por página,
  `(Sem página)` para page_id vazio, marcador com 20 traços, technical_specifications multi-linha
  preservado).
- `npm run build` (vite) — OK, 1608 módulos, sem erros.
- Commit `0c52cf3` em prompt-factory, push para origin (alexandrelenin/prompt-factory).

## Pendente (opcional)
- Verificação visual no app deployado na druska (clicar "Export dia" e conferir o .md baixado) —
  depende do redeploy Coolify após o push. Lógica e build já validados.
