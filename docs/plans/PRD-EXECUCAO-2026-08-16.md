# PRD — prompt-factory 100% — execução orquestrada (um claude, subagentes)

**Data:** 2026-08-16 · **Modo:** UM claude no diretório do app, spawnando subagentes,
seguindo um planejador (GSD-style). Alex + Hermes passam o PRD e focam em outra tarefa.
**Diretório:** /home/alex/projects/prompt-factory (main, atualizada)

---

## 0. Como trabalhar (o método)

1. Leia este PRD + os planos aprovados referenciados (docs/plans/PF*.plan.md — todos
   APROVADOS na revisão de 15/08).
2. Use o planejador (GSD: /gsd-quick para começar, /gsd-execute-phase por fase) e SPAWNE
   subagentes para cada tarefa — não faça tudo você. Um subagente por PF.
3. Cada subagente: trabalha na própria branch (pf-3-daughter, pf-5-fe, pf-6-higienizador,
   pf-8-styleguide, pf-9-image), segue o plano aprovado, commita na branch.
4. Você integra: revisa o diff de cada branch, roda a suíte, merge na main na ordem.
5. NUNCA toque em produção sem aprovação explícita do Alex (gates obrigatórios:
   staging primeiro, depois prod com comando pronto + rollback).

## 1. Estado atual (16/08 — verificado, não confie em doc)

- PF-1 e PF-2: MERGEADAS e EM PROD. Provider ativo: mimo-v2.5-pro (trocado por medição;
  zero raciocínio, 257 tokens). Fix pendente de merge na main: `33b5b35` (CTA NOMEAR ação)
  está na branch pf-1-doutrina-cta — **mergear primeiro**.
- ⚠️ PENDÊNCIA: override prod (2770 chars) vs constante código (2345) — o fix 33b5b35
  resolve; após merge, re-aplicar apply-ai-prompts.py em prod SEMPRE comparando byte a byte
  (nunca cegamente).
- Testes: suíte Node (node src/lib/__tests__/*.test.js — NÃO existe npm run test; os
  testes usam bundle esbuild).

## 2. Tarefas em ordem (todas com plano aprovado em docs/plans/)

| # | Tarefa | Branch | Plano | Notas |
|---|---|---|---|---|
| 0 | Merge do fix PF-1 (33b5b35) na main | — | — | PRIMEIRO — destrava a pendência crítica |
| 1 | PF-3 Daughter Selfie (30 cenários fala masculina) | pf-3-daughter | PF3-daughter-selfie.plan.md | falas NOVAS no anexo A; migration 1700000017_add_speech_role.js; staging→aprovação→prod |
| 2 | PF-5 Fé no vídeo (520 falas) | pf-5-fe | PF5-fe-no-video.plan.md | PATCH slot wjtdwr0zqjge1v5 p/ ['fé'] — **exige aprovação Alex**; lote de teste 7 dias |
| 3 | PF-6 Higienizador (ffmpeg) | pf-6-higienizador | PF6-higienizador.plan.md | repo novo ~/projects/higienizador/; druska; SEM falsificação de câmera; sha256 idempotência |
| 4 | PF-8 Style-guide + ai_reviewer | pf-8-styleguide | PF8-styleguide-reviewer.plan.md | credencial prod; calibração threshold antes de enabled=true |
| 5 | PF-9 image-manifesto (datetime/type) | pf-9-image | PF9-image-manifesto.plan.md | depende da PF-7 (filtro no yesbot) — ver ordem abaixo |

## 3. Ordem e dependências

- PF-3, PF-6, PF-8: independentes — podem rodar em paralelo (3 subagentes).
- PF-9: depende da PF-7 (yesbot, outro repo) — ou faz o diff pronto sem merge, ou aguarda.
- PF-5: PATCH em prod exige OK do Alex (lote de teste de fé).
- Merge na main na ordem: 0 → 3 → 6 → 8 (e 5 quando aprovada; 9 quando PF-7 fizer).

## 4. Critérios de aceite gerais (de cada plano aprovado)

- Suíte inteira verde antes de merge (todas as branches).
- Staging deployado e validado antes de qualquer prod.
- Prod: snapshot/rollback + comando pronto + aprovação explícita do Alex.
- Handoff de execução por tarefa (docs/plans/PF<n>-execucao-handoff.md) ao final.

## 5. O que NÃO fazer

- Não tocar na doutrina de CTA já aprovada (PF-1 em prod).
- Não mudar o provider ativo (mimo-v2.5-pro) sem medir antes.
- Não ligar D10 (AUTOPOST_DIRECT_PUBLISH) — é decisão do Alex, separada deste PRD.
- ⚠️ D8 REVISTA em 16/08 (ADENDO no plano PF-6): forjar identidade de câmera (Apple/iPhone 15 Pro)
  **VOLTOU ao escopo** da higienização — evidência de produção (25 cmts vs 0, post do Weuker
  12/08 vs 24+ do yesbot). O PF-6 deve implementar a receita completa do Weuker
  (crop/re-encode + exiftool Make/Model/copyright). `SEND_AI_DISCLOSURE` permanece `false`
  (decisão separada).
- Não tocar no estoque de vídeos (decidido: usar estoque, gerador pausado).

## 6. Entregável final

Handoff consolidado em docs/plans/PRD-EXECUCAO-handoff.md: o que entrou em prod (com
prova: testes, staging, comandos), o que ficou pendente, e as decisões que aguardam o Alex.
