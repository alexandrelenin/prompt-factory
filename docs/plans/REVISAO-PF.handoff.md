# REVISÃO de planos PF — codex/claude — handoff

**Data:** 2026-08-15 · **Obrigatório** (Alex, 15/08: "antes de avançar, vamos delegar ao codex ou
claude para revisar pelo menos")
**Escopo:** revisar os planos de implementação ANTES de qualquer execução. Você NÃO implementa —
você REVISA e emite parecer.

---

## 1. Os planos a revisar (7, no repo do prompt-factory)

| Plano | Tarefa | Arquivo |
|---|---|---|
| PF-1 | Doutrina de CTA (1 ação por CTA, baixo esforço) | `docs/plans/PF1-doutrina-cta.plan.md` |
| PF-2 | FIX 1/3: spec×cenário, camera_style, environment_guard, disclaimer | `docs/plans/PF2-fix1-3-cenario-spec.plan.md` |
| PF-3 | Daughter Selfie: pool de falas da filha vs desativar | `docs/plans/PF3-daughter-selfie.plan.md` |
| PF-5 | Fé no vídeo: ativar 520 falas para Reels + lote de teste | `docs/plans/PF5-fe-no-video.plan.md` |
| PF-6 | Higienizador próprio: ffmpeg com 6 furos corrigidos, druska | `docs/plans/PF6-higienizador.plan.md` |
| PF-8 | Style-guide refresh + ligar ai_reviewer | `docs/plans/PF8-styleguide-reviewer.plan.md` |
| PF-9 | image-prompts-*.json: datetime/type (autopost de foto) | `docs/plans/PF9-image-manifesto.plan.md` |

O handoff original de cada um (com o escopo e restrições que o plano DEVERIA cumprir):
`docs/plans/PF{1,2,3,5,6,8,9}-*.handoff.md`.

## 2. Como revisar (confrontar com o código REAL — não confiar no plano nem no doc)

Para cada plano, verifique no código:

1. **Linhas citadas existem?** Abra os arquivos apontados e confira os números de linha e o
   conteúdo citado (promptEngine.js, server.js, ImageStudio.jsx, manifest.ts do yesbot).
2. **Os diffs propostos quebram algo?** Pense em efeitos colaterais não listados:
   - PF-1: mudar templates de piso afeta `generateCaption` determinístico? O `titleHook`
     (1ª pergunta ¿…? da legenda) continua funcionando? O json_schema do captions_batch casa?
   - PF-2: emitir `**camera_style:**` quebra o parser do export (parsePromptBlocks/
     exportUtils.js)? O environmentGuard em leanMode? O SCENARIOS_FACTORY novo quebra o
     json_schema scenarios_batch?
   - PF-3: o campo novo `speech_role` no PB quebra algo que lê speeches? O guard fail-closed
     pode deixar slots sem fala?
   - PF-5: trocar o slot 11:00 no PB — confira se `posting_slots` em prod tem mesmo esse id
     (`wjtdwr0zqjge1v5`) e se `horario` é 11:00 (o estudo dizia 11:30/16:30 — o subagente
     corrigiu para 11:00/17:00; VERIFIQUE no PB via admin ou API, ou marque como pendente de
     verificação).
3. **Testes cobrem?** Liste os testes existentes que seriam afetados e se os novos testes
   propostos são viáveis no padrão do repo (o subagente disse "sem jest, roda via node" — confira).
4. **Riscos não listados?** Segurança, produção, PATCH no PB, dependências entre PF.
5. **O que o plano promete que não é verificável?** Marque.

## 3. Saída do parecer (uma seção por plano, em português)

Para cada PF:

```
### PF-N — Veredito: APROVADO | APROVADO COM CORREÇÕES | REJEITADO
- Linhas citadas: ok / problema em X (linha real é Y)
- Diffs: ok / risco não listado: ...
- Testes: ok / faltam: ...
- Correções exigidas (se houver): 1. ... 2. ...
- Observações: ...
```

E no final: **recomendação geral** (pode executar na ordem proposta? o que bloquear primeiro?).

## 4. Regras

- NÃO altere código, NÃO toque no PocketBase, NÃO commite.
- NÃO implemente nada — só parecer.
- Escreva o parecer em `docs/plans/REVISAO-PF-2026-08-15.md` e imprima o resumo.
- Se um plano cita linha que não existe, é REJEITADO até corrigir a citação (não adivinhe).
