---
type: quick
slug: export-dia-veo3
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
files_modified:
  - src/pages/ProductionQueue.jsx
---

# Quick: Reformular "Export dia" da Production Queue para Veo3

## Objetivo
Mudar `exportDay` em `src/pages/ProductionQueue.jsx` (repo prompt-factory) para gerar um `.md`
otimizado para envio ao agente Veo3.

## Requisitos
1. Prefixar o arquivo, uma vez, com o bloco de instrução do assistente de produção de vídeos
   (Veo 3.1 fast, 9:16, 8s; renomear arquivo no grid; processar em paralelo).
2. Sub-agrupar `dayPrompts` por `page_id` (ordem de aparição). Cada página inicia com marcador
   `-------------------- Página: {nome}` (20 traços; nome via `getPageName`, `(Sem página)` se vazio).
3. Numeração de prompts reinicia em 1 por página; prompts da mesma página separados por `---`
   (sem `---` após o último nem antes do marcador da próxima página).
4. Transformar cada `final_prompt`: remover a legenda (marcador `**📱 LEGENDA PARA O REELS:**` e
   legado `**legenda_instagram:**`), trocar o cabeçalho `# ...` por `# Prompt {N}`, remover linhas
   `**persona_id:**` e `**tipo:**`, remover linhas em branco e `---` internos. Manter persona,
   cenario, idioma, fala (+linha da fala), technical_specifications, negative_rules.
5. Nome do arquivo permanece `prompts-${date}.md`. Não alterar `promptEngine.js` nem `exportUtils.js`.

## Verificação
- Teste unitário ad-hoc (node) da função pura de formatação contra um `final_prompt` real.
- Build/lint do prompt-factory.
- Verificação visual contra app deployado na druska (convenção do projeto).

## Notas
- Cross-repo: código → prompt-factory (push origin alexandrelenin); tracking → prompt-factory-db.
