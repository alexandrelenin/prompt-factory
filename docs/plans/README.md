# Índice de `docs/plans/`

**O que este diretório é:** planos, specs e estudos. **Histórico de como uma entrega foi feita.**

**O que ele NÃO é:** fonte de estado. O estado do projeto vive em
[`../ESTADO.md`](../ESTADO.md) — uma linha por afirmação, cada uma com o comando que a prova.
Nada em `archive/` é fonte de verdade.

Regra de sucessão: quando um plano é absorvido por outro, ele **vai para `archive/`** e ganha uma
linha na tabela de superados dizendo **quem o absorveu**. Doc superada não circula com nota de
correção — sai de circulação. *(Decisão do Alex, 21/08.)*

---

## Vivo

### Topo — comece por aqui

| Arquivo | O que é |
|---|---|
| [`PLANO-GERAL-OPERACAO.md`](PLANO-GERAL-OPERACAO.md) | **Plano de programa.** Os 4 repos, as 7 trilhas (T0..T7), dependências e ordem. Muda para o mega brain quando ele existir. |
| [`PLANO-LEAD-E-LEGENDA.md`](PLANO-LEAD-E-LEGENDA.md) | **Plano executável.** Mapa do estado real medido em 21/08, inventário completo de débito e as Fases 0..5. Em conflito com o de programa, **este manda**. |
| [`PF11-onde-esta-o-retorno.handoff.md`](PF11-onde-esta-o-retorno.handoff.md) | **Medição de 05/09 + o que foi aplicado.** Onde está o retorno (alocação, não legenda), varredura dos modelos do OpenCode Go, restauração da doutrina campeã, e o **passo a passo** de gerar/agendar uma semana. ⚠️ Prova errado o "ninguém comenta" do `ESTADO.md` (o canal ligou em 25/08). |

### Planos escritos e **não executados**

Não existe handoff de execução deles — seguem abertos.

| Arquivo | Trilha | Estado |
|---|---|---|
| [`PF5-fe-no-video.plan.md`](PF5-fe-no-video.plan.md) + `.handoff.md` | fora de trilha | parqueado com motivo |
| [`PF6-higienizador.plan.md`](PF6-higienizador.plan.md) + `.handoff.md` | T2 (parcial) | higienização roda à mão; automação parqueada |
| [`PF7-bomba-manifesto.handoff.md`](PF7-bomba-manifesto.handoff.md) | **T3** | risco vivo; a T3 mata na raiz |
| [`PF8-styleguide-reviewer.plan.md`](PF8-styleguide-reviewer.plan.md) + `.handoff.md` | fora de trilha | parqueado com motivo |
| [`PF9-image-manifesto.plan.md`](PF9-image-manifesto.plan.md) + `.handoff.md` | **T5** | pré-requisito das imagens no ar |
| [`001-tag-gating-prod.md`](001-tag-gating-prod.md) | fora de trilha | decisão parqueada, ainda aberta |

### Estudos que valem como spec

| Arquivo | O que mediu |
|---|---|
| [`ESTUDO-ATRIBUICAO-LEADS-2026-08-21.md`](ESTUDO-ATRIBUICAO-LEADS-2026-08-21.md) | o elo `video_id ≠ story_id`; base da T1 |
| [`ESTUDO-YESBOOSTER-2026-08-18.md`](ESTUDO-YESBOOSTER-2026-08-18.md) | a esteira do Weuker, medida |
| [`RASTREIO-APP-YESBOOSTER-2026-08-18.md`](RASTREIO-APP-YESBOOSTER-2026-08-18.md) | rastreio do app dele |
| [`ESTEIRA-COMPARATIVO-2026-08-19.md`](ESTEIRA-COMPARATIVO-2026-08-19.md) + `.handoff.md` | parque de máquinas e topologia da esteira |

---

## Superado (`archive/`)

Histórico. Ninguém precisa ler para saber o estado atual.

| Arquivo | Absorvido por |
|---|---|
| `PF10-legendas-doutrina-unica.plan.md` | **Fase 2 (T4a)** do `PLANO-LEAD-E-LEGENDA.md` — o detalhe de execução do encanamento ainda sai daqui |
| `010-padrao-vencedor-legendas.md` | Fase 3 (T4b) — o A/B vira retroativo depois da T1 |
| `PF1-doutrina-cta.plan.md` · `PF1-doutrina-cta.handoff.md` · `PF1-execucao-handoff.md` | Fases 2 e 3 (doutrina de legenda) |
| `PF2-fix1-3-cenario-spec.plan.md` · `.handoff.md` · `PF2-execucao-handoff.md` | executados; catálogo já em produção |
| `PF3-daughter-selfie.plan.md` · `.handoff.md` · `PF3-execucao-handoff.md` | executados |
| `PF3B-family-moment.plan.md` · `PF3B-execucao-handoff.md` | executados |
| `PF3C-voz-do-acompanhante.plan.md` · `PF3C-execucao-handoff.md` · `PF3C-rollout-{staging,prod}-handoff.md` | executados |
| `VEHICLE-SELFIE-rollout-handoff.md` | executado |
| `002-family-scenarios.md` · `003-black-tie-outfits.md` · `004-catalog-cleanup.md` | executados; catálogo em produção |
| `005-image-prompts.md` · `005-image-prompts-RETOMADA.md` · `007-imagens-abas.md` · `008-image-scene-relevance.md` | `/imagens` no ar desde 24/07 |
| `009-import-prompts-colega.md` · `.plan.md` | executado |
| `011-gestao-usuarios.md` · `.plan.md` | executado |
| `HANDOFF.md` | **`../ESTADO.md`** — foi provado errado em três pontos em 21/08; estado agora só vive numa doc com o comando que prova |
| `ESTUDO-LEGENDAS-2026-08-21.md` | Fases 2 e 3 do `PLANO-LEAD-E-LEGENDA.md`. Vale como histórico do split de legendas; o §1 dele diz "Instagram Reels" e **está errado** — é Facebook |
| `PRD-EXECUCAO-2026-08-16.md` · `.plan.md` | `PLANO-LEAD-E-LEGENDA.md` |
| `REVISAO-PF-2026-08-15.md` · `REVISAO-PF.handoff.md` · `REVISAO-CODIGO-PF.handoff.md` | inventário de débito do `PLANO-LEAD-E-LEGENDA.md` |

---

## Dados — **não movem**

Estes arquivos são **lidos por script**. Movê-los quebra ferramenta em silêncio, sem erro visível.
Por isso nenhum `.json` foi para `archive/`, mesmo quando o `.md` do mesmo plano foi.

| Arquivo / pasta | Lido por |
|---|---|
| `002-family-scenarios.draft.json` | `scripts/import-scenarios.py` |
| `003-black-tie-outfits.draft.json` | `scripts/import-outfits.py` |
| `004-backfill-ops.json` · `004-scene-archetype-map.json` | `scripts/backfill-catalog.py` |
| `006-image-*.draft.json` | `scripts/import-image-{scenes,outfits}.py`, `src/lib/__tests__/imageEngine.test.js` |
| `008-image-scenes-rewrite.draft.json` | `scripts/update-image-scenes.py` |
| `009-import-colega.draft.json` · `009-fix-*.json` | `scripts/import-colleague-prompts.py` |
| `010-falas-fe-weuker.json` · `010-captions-rollback.json` · `010-datas-set-para-ago.json` | scripts do plano 010 |
| `PF2-fix1-3-classification.json` + `.rollback.json` | `scripts/pf2-fix-scenario-selfie.mjs`, `scripts/pf2-guard-vehicle-spec.mjs` |
| `PF3C-prod-fam-snapshot.json` | `scripts/seed-fam-staging.py` |
| `pf1-rollback/` · `pf3-rollback/` · `pf3b-rollback/` | destino dos snapshots de rollback dos patches |
| `evidence/` | evidência de execução |

---

## A decidir — fila de limpeza do repo (levantada em 07/09/2026)

**Como esta fila funciona** *(combinado com o Alex em 07/09)*: o levantamento inteiro fica escrito
aqui; a **decisão é um item por vez**. A cada rodada eu mostro **um** item com as opções, o Alex
escolhe, a execução vai para **subagentes**, esta seção é atualizada e só então passamos ao
próximo. Entre um item e outro o contexto pode ser limpo — por isso cada item abaixo carrega a
evidência que o sustenta, e não depende de nada que só exista na conversa.

Estado: **7 itens abertos, 0 resolvidos.** Ordem sugerida = a de baixo para cima em risco: 2 → 3 →
5 → 4 → 6 → 1 → 7.

### 1. Branch `plan-009-import-colega` + worktree (24 MB, 25 commits, último 02/08)

A `main` passou por cima: o `scripts/import-colleague-prompts.py` dela é de **22/08**, o da branch
parou em **02/08**. Dos 6 arquivos exclusivos da branch, 5 são descartáveis e **1 tem valor real**:

| arquivo exclusivo | veredito |
|---|---|
| `scripts/colleague_import/personas_snapshot.py` | **superado** — a `main` absorveu a função no `builder.py` (`_APPEARANCE_FIELDS` L16, `persona_appearance()` L19) |
| `scripts/__tests__/test_persona_text.py` | **única perda real** — trava de drift que garante que o `persona_appearance()` do Python espelha o `personaAppearance()` de `src/lib/personaText.js`, e o `sanitize_appearance_for_image()` espelha o de `imageEngine.js`. Na `main` sobrou só um **comentário** (`test_builder.py:52`) |
| `docs/plans/009-personas-snapshot.json` | insumo do módulo superado |
| `docs/plans/HANDOFF.md` | a `main` arquivou de propósito |
| `.planning/todos/pending/30-reviewer-followups.md` | sobra do GSD, arquivado |
| `.superpowers/sdd/009-.../task-2-report.md` | relatório de execução, histórico |

- **(a)** adaptar `test_persona_text.py` para importar do `builder.py` da `main`, commitar a trava, **depois** apagar branch + worktree
- **(b)** apagar branch + worktree agora, sem a trava
- **(c)** deixar parada

Reconferir: `git diff --name-status plan-009-import-colega main | awk '$1=="D"'` · `git log -1 --format=%ad --date=short main -- scripts/import-colleague-prompts.py`

### 2. Branch remota `origin/pf-1-doutrina-cta`

Tip `62ea854` (16/08) **é ancestral da `main`**: 0 arquivo exclusivo, 89 commits atrás. Apagar a
referência não perde conteúdo.

- **(a)** `git push origin --delete pf-1-doutrina-cta`
- **(b)** manter

Reconferir: `git merge-base --is-ancestor origin/pf-1-doutrina-cta main && echo absorvida`

### 3. `DESPACHO-PF1.md` (sem versionar, 15/08, 42 linhas)

Ordem de serviço já cumprida: manda trabalhar no worktree `/home/alex/projects/pf1`, que **não
existe mais**, na branch do item 2, que já foi absorvida.

- **(a)** apagar · **(b)** commitar em `docs/plans/archive/` como histórico

### 4. `AGENTS.md` (sem versionar, 22/07, 34 linhas) — **descreve outro projeto**

Template genérico nunca adaptado, e mente onde importa: manda rodar `npm run test` (Jest) — que
**não existe** aqui (JS é `node src/lib/__tests__/x.test.js`, Python é pytest em `scripts/`); fala
em "CommonJS bundle in `dist/`" (aqui é Vite/SPA); o "Repository map" tem 8 entradas ainda escritas
como *"explain what lives here"*; cita `CONTRIBUTING.md` e `agents/README.md`, inexistentes.
Como AGENTS.md é lido automaticamente por agentes, versioná-lo assim é pior que não ter.

- **(a)** apagar · **(b)** reescrever do zero com o que é verdade e commitar

### 5. `docs/omniroute-providers-reference.md` (sem versionar, 24/08, 94 linhas)

Pesquisa real: catálogo OmniRoute v3.8.50 (349 providers) filtrado nos candidatos "API key +
OpenAI-compatible", amarrado em como o `api/server.js` consome provedor via coleção `ai_providers`,
com o risco de ToS do kernel deles registrado. Ninguém referencia o arquivo ainda.

- **(a)** commitar em `docs/` e indexar aqui · **(b)** apagar

### 6. `.context/` (sem versionar, 436 KB, 40 arquivos versionáveis)

Dotcontext. O `.gitignore` já ignora `cache/`, `runtime/`, `plans/` e `**/archive/`, mas **não a
raiz** — então `docs/architecture.md`, `data-flow.md`, `security.md`, `testing-strategy.md`,
`config/policy.json`, `skills/` ficam fora do git.

Pergunta que decide: esses `.context/docs/*.md` são usados de verdade, ou nascem gerados e
desatualizados?

- **(a)** commitar os 40 · **(b)** ignorar `.context/` inteiro

### 7. Trava de drift vermelha na suíte Python *(débito de produto, não higiene)*

`test_captions.py::test_espelho_dos_templates_bate_com_o_motor_js` → `assert 47 == 37`: o espelho
Python de `captionTemplates` tem **37 hooks**, o motor JS tem **47**. O espelho está **10 templates
atrás** — é a divergência já conhecida ("85% das legendas vêm do espelho congelado").

- **(a)** sincronizar o espelho · **(b)** matar o espelho e fazer o Python chamar o motor ·
  **(c)** adiar (segue vermelha)

Reconferir: `cd scripts && python3 -m pytest __tests__/test_captions.py -q`

---

## Planejamento histórico (GSD — não estender)

Os marcos **v1.0–v4.0** (30 fases) foram planejados com **GSD** e vivem em
[`../../.planning/`](../../.planning/). É o registro histórico de como o produto foi construído.
Está **arquivado**: leia para contexto, mas trabalho novo é planejado aqui, no fluxo
**superpowers** (`brainstorming` → `writing-plans` → TDD → `requesting-code-review` → `verify`).
