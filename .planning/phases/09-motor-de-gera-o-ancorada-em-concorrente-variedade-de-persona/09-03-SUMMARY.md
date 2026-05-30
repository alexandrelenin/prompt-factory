# 09-03 SUMMARY — Feature "Gerar com IA com contexto de concorrente"

**Plan:** 09-03
**Status:** COMPLETE (checkpoint humano aprovado por Alex em 2026-05-29)
**Autonomous:** false (human-verify checkpoint)

## O que foi entregue

**Backend (`/home/alex/projects/prompt-factory/api/server.js`, +8 linhas, commit `7533cfc`):**
- `generateBatch` aceita `competitorRefs = []` como 5º parâmetro.
- Quando presente, injeta bloco `REFERENCIAS DE ESTILO` com até **80 refs** (cap server-side anti-DoS/custo) no prompt, com instrução anti-cópia explícita: *"NUNCA copies literalmente las referencias; genera frases NUEVAS y ÚNICAS en español"*.
- Retrocompatível: array vazio = nenhum bloco adicionado (geração normal).

**Frontend (`/home/alex/projects/prompt-factory/src/pages/Speeches.jsx`, +32 linhas, commit `ad06ae9`):**
- Import do singleton `pb`; busca refs on-demand via `pb.collection('competitor_refs').getFullList()` (não via useCollection — catálogo shared, não precisa ser estado React).
- Shuffle client-side + `slice(0,80)`; envia no body do fetch para `/api/generate-speeches`.
- Checkbox **"Usar referências de concorrente (engajamento comprovado)"** no modal AI, **marcado por default**.
- Falas geradas salvas via storage.js async (`Promise.all` + `requestKey:null` — pitfall do SDK da Phase 3).

**Deploy:** push para `alexandrelenin/prompt-factory` main → Coolify rebuild na druska. App em https://prompt-factory.institutosintonia.com.br.

## Verificação (conduzida via chrome-devtools-mcp em produção + query ao PB)

1. **UX:** login smoke@example.com → "Gerar com IA" → modal exibe o checkbox marcado por default. Gerou 5 falas → "✅ 5 falas geradas e salvas! (custo $0.000628)". Total 592→597. Build Vite green (após hard-refresh; o branco inicial era cache stale do index.html, não bug).
2. **Originalidade (query ao PB de prod):** as 7 falas geradas pelo app (filtro `legacy_id=""`) cruzadas contra as 373 `competitor_refs` → **0 cópias exatas**, **7/7 em espanhol**, todas com hook de engajamento (pergunta). Exemplos: *"Abrir el corazón puede ser aterrador, pero también liberador. ¿Qué te impide dar ese salto?"*; *"¿Te ha pasado que solo un par de palabras pueden cambiar tu día?..."*.

## must_haves — verificado
- ✅ Falas geradas ancoradas em contexto de concorrente, em espanhol, NOVAS (0 cópias verbatim de 373 refs).
- ✅ Endpoint estendido (não criado novo); cap de 80 server-side.
- ✅ Checkbox de contexto presente e default-on; retrocompatível desmarcado.

## Notas / dívida
- 7 falas de teste permanecem no PB de prod (speech_code AI593-597/AI700-701), por decisão do Alex (aprovou "fechar a fase" mantendo os testes).
- Deploy via Coolify pode exigir hard-refresh (Ctrl+Shift+R) pós-deploy por cache do index.html — comportamento conhecido, não-bug.
