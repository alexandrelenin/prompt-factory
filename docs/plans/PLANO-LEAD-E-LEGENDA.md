# Do post ao lead: medir, então calibrar — plano consolidado

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use `superpowers:subagent-driven-development`
> (recomendado) ou `superpowers:executing-plans`, tarefa por tarefa. Os passos usam checkbox
> (`- [ ]`) para rastreio. Cada tarefa termina em commit.

**Goal:** ligar cada legenda que publicamos ao número de **leads** que ela produziu, e só então
mexer na doutrina de legenda — em vez de calibrar no escuro.

**Architecture:** a esteira tem dois bancos que já sabem tudo, mas não se falam. O PocketBase do
prompt-factory sabe qual legenda tem o código `c_<id>`; o MariaDB do yesbot sabe qual post recebeu
comentário e quem virou subscriber. A junção falha por **um** motivo: a publicação grava o
`video_id` do reel, e o webhook de comentário reporta o `story_id` do feed. A Fase 1 costura esses
dois ids, a Fase 2 arruma o encanamento da geração para que a doutrina seja **trocável** (e não
cravada), a Fase 3 calibra com o número na mão, e a Fase 4 trata o convite ao grupo e a publicação
de imagem.

**Tech Stack:** React 18 + Vite 6 (front), Express (`api/`), Python 3 (`scripts/`), PocketBase
(migrations em `deploy/pocketbase/pb_migrations/`) — repo `prompt-factory`. Next.js 14 + MariaDB +
PM2 — repo `yesbot` (`~/projects/yesbot`). Testes JS = script node puro com harness esbuild;
testes Python = `pytest`; testes yesbot = `vitest`.

**Spec:** `docs/plans/ESTUDO-ATRIBUICAO-LEADS-2026-08-21.md` (Fase 1) e
`docs/plans/archive/ESTUDO-LEGENDAS-2026-08-21.md` §3 e §5 (Fases 2 e 3).

**Acima deste:** `PLANO-GERAL-OPERACAO.md` — o plano de programa, que define as trilhas e as
dependências entre os quatro repos. Este documento é o **detalhe executável** das trilhas T0, T1,
T4 e T5. Se divergirem em ordem ou dependência, o plano geral manda; em passo a passo, este manda.

**Substitui:** `PF10-legendas-doutrina-unica.plan.md` (aposentado — virou as Fases 2 e 3, com o
objetivo corrigido: a doutrina passa a ser **trocável e medível**, não imposta).

---

## Global Constraints

- **A plataforma é FACEBOOK.** Não existe conta de Instagram na operação (Alex, 21/08). Todo post
  é reel em página do Facebook. Nenhum texto novo deste projeto pode dizer "Instagram".
- **Nenhuma escrita em produção sem OK explícito do Alex** — vale para o PocketBase de prod, para
  o MariaDB do yesbot e para qualquer disparo de deploy.
- **O caminho de publicação do yesbot não se toca nesta fase.** É o código de maior raio de
  explosão da esteira (manda DM real para pessoa real). A costura da Fase 1 é feita por um
  resolvedor **separado**, nunca dentro de `facebook-publish.ts`.
- **Deploy do yesbot: push OU API, nunca os dois** (o gatilho é GitHub App, invisível em
  `gh api repos/.../hooks`). Staging = `mirror template-staging` no druska; prod = merge em
  `origin/master` + PM2 em `82.197.65.46`. Ver `~/projects/CLAUDE.md`.
- **Idioma:** textos gerados em espanhol; comentários de código e commits em português.
- **Commits atômicos**, um por tarefa, mensagem convencional.
- **Comandos de teste** (baseline atual, prompt-factory): JS
  `for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done` → 358 asserts, 0 falhas;
  Python `python3 -m pytest scripts/__tests__ -q` → **1 falha conhecida**
  (`test_espelho_dos_templates_bate_com_o_motor_js`), que a Tarefa 2.3 elimina.
  Build: `npm run build`.
- **Doutrina PF-1** (`docs/plans/PF1-doutrina-cta.handoff.md` §3) segue valendo como **hipótese
  em teste**, não como verdade: uma ação por CTA → comentar; baixo esforço; termo de carinho + 👇;
  o CTA nomeia a ação; proibido pedir compartilhar/guardar/etiquetar e "cuéntame tu historia".

---

## Mapa do estado real (auditado ao vivo em 21/08 — código, bancos e hosts)

> 🔄 **Superado por [`docs/ESTADO.md`](../ESTADO.md) em 22/08 (Tarefa 0.5).** O que vale como
> estado é lá; esta seção fica como o registro do que foi medido em 21/08. **Três números daqui
> não sobreviveram à remedição:**
>
> | Dizia aqui (21/08) | Medido em 22/08 |
> |---|---|
> | "os **476** posts com nome `_h<ts>` são nossos, higienizados" | **40** publicados carregam o sufixo do higienizador, e são o lote de 21/08. Os outros 452 sem `c_` são `NNN_hash_hash.mp4`, **sem marca de origem** — a cadeia de custódia da T2 continua necessária, e por um motivo maior do que se pensava |
> | "9.815 leads em agosto, **todos** de comentário" | **11.437** leads, **92%** por comentário (10.478); há também `messenger` 760, `scan` 163, `sync` 36 |
> | "1.123 posts publicados" | **1.139** publicados + 40 `staged` (o lote de 22/08) |

Antes de qualquer tarefa, o que **de fato** está de pé. Cada linha foi conferida em 21/08.

### Os QUATRO caminhos de legenda (o estudo de 21/08 contou três)

| # | Caminho | Onde vive | Quanto produziu |
|---|---|---|---|
| 1 | **IA** — `CAPTIONS_FACTORY` | `api/server.js:499`, sobreponível por `ai_prompts` | 424 legendas (jun/jul) |
| 2 | **Piso sem IA** — `generateCaption` | `src/lib/promptEngine.js:147`, catálogo PF-1 (47 CTAs) | **0** em produção |
| 3 | **Importador Python** — espelho congelado | `scripts/colleague_import/captions.py` (37 CTAs antigos) | 2.436 (85%) |
| 4 | 🆕 **Montador de manifesto — escrito à mão, por lote** | `~/projects/yesbot/scripts/montar_manifesto.py` | **os lotes atuais**, inclusive o de 21/08 |

O caminho 4 **não aparecia em nenhum estudo** e é o que está no ar hoje. Ele já implementa quase
toda a doutrina PF-1 — uma ação por CTA, resposta de 1 a 3 palavras, proibido "cuéntame tu
historia", zero link externo, `title` = o CTA — e traz **o número que faltava**:

> **teto de 155 chars — "cabe antes do 'Ver mais' do FB"**

É a dobra do **Facebook**, medida por quem monta os lotes. Substitui o `HOOK_MAX = 110` que a
PF-10 tinha derivado da dobra de ~125 chars do **feed do Instagram** (plataforma onde não
publicamos). A Fase 3 valida 155 contra o dado de lead em vez de adotá-lo de olhos fechados.

### Higienização — **existe, funciona e rodou hoje**

`~/projects/yesbot/scripts/higienizar.sh` (versionado no repo do yesbot) está implantado em
**morgana**, em `~/higien/`, **byte a byte idêntico ao repo** (sha `951d5d2f…`). Rodou em 21/08
das 16:14 às 16:24: **59 vídeos, 0 falhas** (~10 s por vídeo). Receita: crop 5% + scale lanczos +
`eq`/`noise`/`unsharp` + reencode x264 + `exiftool` forjando `Apple / iPhone 15 Pro`; **não apaga
a entrada** e **não grava o copyright do Weuker** (diferenças deliberadas em relação ao original).

- **morgana tem `ffmpeg` e `exiftool`; druska não tem nenhum dos dois.** O host está certo.
- **O que falta é só automação:** não há cron nem timer — hoje alguém roda à mão (Fase 5.4).
- ⚠️ **Correção do que eu disse antes:** a PF-6 **não** está aberta. Eu havia procurado o marcador
  errado (o repo `~/projects/higienizador`, que o plano previa e que nunca precisou existir).

### Nomes de arquivo — e uma correção importante de leitura

O higienizador preserva o nome e acrescenta `_h<timestamp>`:
`412_215194d1_b9004795.mp4` → `412_215194d1_b9004795_h1787343290685029121.mp4`.

Portanto os 476 posts publicados com nome `NNN_..._h<ts>.mp4` **são nossos, higienizados** — não
"do colega", como eu classifiquei na primeira leitura. **A comparação "colega 8,69 × nosso 4,98
leads/post" não é só confundida por tempo: os rótulos estavam errados.** Ela comparava o nosso
conteúdo antes e depois do pipeline novo. Está descartada, e este parágrafo existe para que
ninguém a ressuscite.

Consequência prática para a Fase 1: **só os 647 arquivos `c_<id>` ligam ao PocketBase**. Os outros
476 têm a legenda gravada em `yb_autopost_items.caption` — dá para medir **forma × lead** neles,
mas não para ligá-los a um registro de `generated_prompts`.

### Publicação

- 1.123 posts publicados, **todos `reel`**; `photo` = **0**, sempre (ver Fase 4).
- Convite ao grupo: `enabled:false`, **0 posts** com `group_cta=1`, **0** legendas com link.
- 8 páginas ativas, 9.815 leads de comentário em agosto.

---

## Estrutura de arquivos

| Arquivo | Responsabilidade | Fase/Tarefa |
|---|---|---|
| `docs/plans/README.md` | **reescrever** — índice do que está vivo e do que foi superado | 0.1 |
| `docs/plans/archive/` | **criar** — destino dos `.md` superados (JSONs **não** se movem) | 0.1 |
| `~/projects/yesbot/src/lib/migrations.ts` | coluna `fb_story_id` | 1.1 |
| `~/projects/yesbot/src/lib/autopost/story-id.ts` | **criar** — resolve video_id → story_id | 1.1 |
| `~/projects/yesbot/scripts/resolve-story-ids.ts` | **criar** — backfill + cron | 1.2 |
| `scripts/lead_report/` | **criar** — extrator + junção por `code` | 1.3, 1.4 |
| `src/lib/legendaTitle.js` | **criar** — título do reel sem depender de "¿…?" | 2.1 |
| `src/lib/captionDoctrine.json` | **criar** — o catálogo, dado único | 2.2 |
| `src/lib/promptEngine.js` | passa a ler o JSON | 2.2 |
| `scripts/colleague_import/captions.py` | lê o mesmo JSON; trava de drift cobre CTA | 2.3 |
| `api/captionRules.js` | **criar** — dedupe (Fase 2) e doutrina (Fase 3) | 2.4, 3.2 |
| `src/pages/BulkGenerator.jsx` | pareia por índice ecoado, conta o que faltou | 2.4 |
| `api/server.js` | schema com índice; validação | 2.4, 3.2 |
| `Dockerfile` | **copiar `api/captionRules.js`** no estágio 2 | 2.4 |
| `deploy/pocketbase/pb_migrations/*_caption_parts.js` | **criar** — hook/cta/hashtags separados | 2.5 |

---

# FASE 0 — arrumar a casa (docs) · ✅ **EXECUTADA em 2026-08-22**

> **Resultado:** 36 `.md` superados em `docs/plans/archive/` · índice novo em
> `docs/plans/README.md` · `docs/ESTADO.md` criado com o comando de prova em cada linha ·
> `__pycache__` fora do índice e no `.gitignore` · todos 29/30 conferidos item a item e fechados
> em `.planning/todos/done/` · 6 ponteiros de branch apagados · `main` pushada (staging subiu
> sozinho pelo webhook). **Nenhum `.json` se moveu.**
>
> Dois desvios do texto abaixo, ambos deliberados:
> 1. **0.5 foi executada antes de 0.4** — escrever o `ESTADO.md` primeiro permitiu **um único
>    push**, em vez de dois ciclos de deploy no staging.
> 2. O `git add -A docs/plans scripts api src` do Passo 6 da 0.1 **puxa o `__pycache__` e as duas
>    docs "a decidir"** — corrigido por `--amend` antes do push. Se alguém repetir esta fase, o
>    comando precisa ser específico, não `-A`.

**Por quê primeiro:** `docs/plans/` tem **78 arquivos (54 `.md`, 11 MB)** sem índice e sem sucessão
declarada. Foi assim que a frase "falta a fonte de métrica" sobreviveu meses estando errada. Sem
isto, este plano vira só mais um arquivo no monte.

**Entregável da fase:** o **Mapa do estado real** e o **Inventário completo** (mais acima neste
documento) passam a ser a única lista de pendências do projeto, referenciada pelo
`docs/plans/README.md`. Nenhuma mudança de comportamento — só documentação e higiene de repo.

## Tarefa 0.1 — índice e arquivo morto

**Files:**
- Create: `docs/plans/archive/` (diretório)
- Rewrite: `docs/plans/README.md`
- Move: os `.md` **superados** listados abaixo

**Regra que não pode ser quebrada:** **nenhum `.json` se move.** Vários são lidos por scripts
(`002/003/004/006/008-*.draft.json`, `009-import-colega.draft.json`, `010-falas-fe-weuker.json`,
`PF2-fix1-3-classification.json`, `PF3C-prod-fam-snapshot.json`, as pastas `pf*-rollback/`).
Mover quebra ferramenta em silêncio.

- [x] **Passo 1: conferir quais `.md` são citados por código**

```bash
cd /home/alex/projects/prompt-factory
grep -rn "docs/plans/[A-Za-z0-9._-]*\.md" --include=*.py --include=*.js --include=*.mjs \
  --include=*.jsx --include=*.sh scripts src api
```
Esperado hoje: `009-import-prompts-colega.plan.md`, `011-gestao-usuarios.md`,
`PF1-doutrina-cta.handoff.md`, `PF2-execucao-handoff.md`, `PF3B-family-moment.plan.md`.
Anote a lista — o Passo 3 conserta cada citação.

- [x] **Passo 2: mover os superados**

```bash
mkdir -p docs/plans/archive
git mv docs/plans/PF10-legendas-doutrina-unica.plan.md docs/plans/archive/
for f in 002-family-scenarios 003-black-tie-outfits 004-catalog-cleanup 005-image-prompts \
         005-image-prompts-RETOMADA 007-imagens-abas 008-image-scene-relevance \
         010-padrao-vencedor-legendas 011-gestao-usuarios; do
  git mv "docs/plans/$f.md" docs/plans/archive/ 2>/dev/null
done
git mv docs/plans/009-import-prompts-colega.md docs/plans/009-import-prompts-colega.plan.md \
       docs/plans/011-gestao-usuarios.plan.md docs/plans/archive/
git mv docs/plans/PF1-doutrina-cta.handoff.md docs/plans/PF1-doutrina-cta.plan.md \
       docs/plans/PF1-execucao-handoff.md docs/plans/PF2-execucao-handoff.md \
       docs/plans/PF2-fix1-3-cenario-spec.handoff.md docs/plans/PF2-fix1-3-cenario-spec.plan.md \
       docs/plans/PF3-daughter-selfie.handoff.md docs/plans/PF3-daughter-selfie.plan.md \
       docs/plans/PF3-execucao-handoff.md docs/plans/PF3B-execucao-handoff.md \
       docs/plans/PF3B-family-moment.plan.md docs/plans/PF3C-execucao-handoff.md \
       docs/plans/PF3C-rollout-prod-handoff.md docs/plans/PF3C-rollout-staging-handoff.md \
       docs/plans/PF3C-voz-do-acompanhante.plan.md docs/plans/VEHICLE-SELFIE-rollout-handoff.md \
       docs/plans/PRD-EXECUCAO-2026-08-16.md docs/plans/PRD-EXECUCAO-2026-08-16.plan.md \
       docs/plans/REVISAO-PF-2026-08-15.md docs/plans/REVISAO-PF.handoff.md \
       docs/plans/REVISAO-CODIGO-PF.handoff.md docs/plans/archive/
```

**Fica FORA do arquivo morto (segue vivo):** este plano, `HANDOFF.md`, `README.md`,
`001-tag-gating-prod.md` (decisão parqueada, ainda aberta), `PF5-fe-no-video.*`,
`PF6-higienizador.*`, `PF7-bomba-manifesto.handoff.md`, `PF8-styleguide-reviewer.*`,
`PF9-image-manifesto.*` (os quatro **não foram executados** — não existe handoff de execução
deles), `ESTEIRA-COMPARATIVO-2026-08-19.md` + `.handoff.md`, `ESTUDO-YESBOOSTER-2026-08-18.md`,
`RASTREIO-APP-YESBOOSTER-2026-08-18.md`, `ESTUDO-LEGENDAS-2026-08-21.md`,
`ESTUDO-ATRIBUICAO-LEADS-2026-08-21.md`, e **todos os `.json` e pastas `*-rollback/`**.

- [x] **Passo 3: consertar as citações que apontam para os movidos**

Para cada arquivo achado no Passo 1, trocar o caminho para `docs/plans/archive/<arquivo>`.
São citações em comentário/docstring — nenhuma lógica muda.

```bash
grep -rln "docs/plans/PF1-doutrina-cta.handoff.md\|docs/plans/PF2-execucao-handoff.md\|docs/plans/PF3B-family-moment.plan.md\|docs/plans/011-gestao-usuarios.md\|docs/plans/009-import-prompts-colega.plan.md" scripts src api \
  | xargs sed -i 's#docs/plans/\(PF1-doutrina-cta.handoff.md\|PF2-execucao-handoff.md\|PF3B-family-moment.plan.md\|011-gestao-usuarios.md\|009-import-prompts-colega.plan.md\)#docs/plans/archive/\1#g'
```

- [x] **Passo 4: rodar a suíte para provar que nada quebrou**

Run: `for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done && python3 -m pytest scripts/__tests__ -q`
Expected: os mesmos 358 asserts / 0 falhas no JS, e a **mesma única** falha conhecida no Python.

- [x] **Passo 5: reescrever `docs/plans/README.md` como índice**

O README passa a ter três seções, cada linha com **estado** e **quem superou**:
`## Vivo` (o plano atual + estudos que são spec + planos não executados),
`## Superado` (uma linha por arquivo em `archive/`, dizendo por quem foi absorvido),
`## Dados` (os `.json` e pastas de rollback, com o aviso de que são lidos por script e não se movem).

- [x] **Passo 6: commit**

```bash
git add -A docs/plans scripts src api
git commit -m "docs(plans): consolida em um plano, arquiva os superados e cria o índice"
```

## Tarefa 0.2 — higiene do repositório

**Files:**
- Modify: `.gitignore`
- Remove do índice: `scripts/__pycache__/`

- [x] **Passo 1: ignorar o bytecode do Python**

`scripts/__pycache__/` tem 7 `.pyc` sem versionar aparecendo em todo `git status`. Não é decisão,
é ruído.

```bash
grep -q '__pycache__' .gitignore || printf '\n# bytecode do Python\n__pycache__/\n*.pyc\n' >> .gitignore
git rm -r --cached scripts/__pycache__ 2>/dev/null || true
```

- [x] **Passo 2: provar que o `git status` ficou limpo desse ruído**

Run: `git status --short | grep -c pycache`
Expected: `0`

- [x] **Passo 3: listar (sem decidir) os arquivos soltos na raiz**

`AGENTS.md`, `DESPACHO-PF1.md`, `.context/`, `docs/PERSONAGEM_SOL_GATINHA_PSICOLOGA_2026-08-05.md`
seguem sem versionar. **Não commitar nem apagar** — é a Decisão pendente nº 4. Só registrar a
lista no `README.md` da Tarefa 0.1, seção `## A decidir`.

- [x] **Passo 4: commit**

```bash
git add .gitignore && git commit -m "chore: ignora bytecode do Python e tira o __pycache__ do indice"
```

## Tarefa 0.3 — fechar a divergência dos todos 29 e 30

**Files:**
- Move ou reabre: `.planning/todos/pending/29-export-review-followups.md`, `30-reviewer-followups.md`

**O conflito:** o `HANDOFF.md` afirma que os follow-ups de GSD estão **"TODOS FEITOS"** (commits
`532e563` e `7881a00`), mas os dois arquivos continuam em `pending/`. Um dos dois está errado, e
enquanto estiver assim ninguém sabe qual.

- [x] **Passo 1: conferir item a item contra o código**

Para cada item deferido nos dois arquivos (WR-02, WR-04, WR-05 do 29; WR-04 do 30), achar no
código a mudança que o resolve — ou confirmar que não existe.

```bash
git log --oneline 532e563 7881a00 --stat | head -40
```

- [x] **Passo 2: agir conforme o achado**

- Todos resolvidos → `git mv .planning/todos/pending/{29,30}-*.md .planning/todos/done/`
- Algum **não** resolvido → manter em `pending/` e **corrigir a linha do `HANDOFF.md`** que diz
  "TODOS FEITOS", nomeando o que sobrou.

Não vale escolher o caminho mais cômodo: o objetivo é o doc parar de mentir, não parecer limpo.

- [x] **Passo 3: commit**

```bash
git add .planning/todos docs/plans/HANDOFF.md
git commit -m "docs(todos): reconcilia os follow-ups 29 e 30 com o que esta no codigo"
```


## Tarefa 0.4 — reconciliar branches e pushar

**Por quê está na Fase 0:** 8 commits vivem só nesta máquina, e há trabalho não mergeado nos dois
repos que ninguém tinha listado. Nenhuma das duas coisas muda comportamento — é higiene, e é a
única tarefa desta fase que sai da máquina.

- [x] **Passo 1: pushar a `main` do prompt-factory**

⚠️ **O push dispara deploy do staging** (GitHub App). Sendo doc-only é inofensivo, mas **não
chame a API de deploy depois** — é o par proibido (`~/projects/CLAUDE.md`).

```bash
git push origin main
```

- [x] **Passo 2: conferir que o staging subiu sozinho e parou de pé**

```bash
ssh alex@druska "docker exec coolify-db psql -U coolify -tAc \"SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='11' ORDER BY created_at DESC LIMIT 3\""
curl -sL -o /dev/null -w '%{http_code}\n' https://staging-prompt-factory.readclarito.com/
```
Expected: um deploy `is_webhook=t`, `finished`, e **200** no domínio.

- [x] **Passo 3: apagar os ponteiros de branch já mergeados**

Confirmado por `git rev-list --count main..<branch>` = 0 nas seis:

```bash
git branch -d pf-1-doutrina-cta pf-2-fix13 pf-3-daughter pf-3b-family-moment \
              pf-3c-voz-acompanhante pf3c-review-base
```

`plan-009-import-colega` fica: é worktree (`.claude/worktrees/plan-009`) e apagar exige remover o
worktree antes. **Não apagar nesta tarefa** — só registrar como stale (já está no inventário).

- [x] **Passo 4: listar o não-mergeado do yesbot no inventário, sem mergear nada**

Mergear branch de outro repo não é higiene — é decisão de produto, e o yesbot é o host de maior
risco. Esta tarefa só garante que a lista existe e está certa:

```bash
cd ~/projects/yesbot
for b in $(git branch --format='%(refname:short)'); do
  n=$(git rev-list --count origin/master..$b 2>/dev/null)
  [ "${n:-0}" != "0" ] && echo "$b: $n"
done
```
Conferir contra a tabela "Trabalho não mergeado" deste plano e corrigir se divergir.

- [x] **Passo 5: commit**

```bash
git add docs/plans/PLANO-LEAD-E-LEGENDA.md
git commit -m "docs(plano): inventario de branches conferido apos a limpeza"
```

## Tarefa 0.5 — arquivar a doc velha e escrever uma doc NOVA validada

**Decisão do Alex (21/08), que substitui a regra anterior:** doc superada **vai para o arquivo** e
o estado passa a viver numa **doc nova, validada** — em vez de ganhar nota de correção e continuar
circulando. *(A regra de "nota de correção" que estava aqui foi descartada.)*

**O padrão a copiar já existe no repo ao lado:** `~/projects/yesbot/docs/ESTADO.md` — fonte única
de estado, com a regra explícita **"nada entra nesta tabela sem o comando que prova"**, e a
declaração de que handoffs/specs/planos descrevem *como uma entrega foi feita* e valem como
histórico, não como estado.

**Files:**
- Create: `docs/ESTADO.md`
- Move: `docs/plans/HANDOFF.md` → `docs/plans/archive/`
- Move: `docs/plans/archive/ESTUDO-LEGENDAS-2026-08-21.md` → `docs/plans/archive/`

- [x] **Passo 1: escrever `docs/ESTADO.md`**

Cabeçalho igual ao do yesbot (fonte única, o que é estado e o que é histórico, e a regra da prova).
Uma linha por afirmação, e **cada linha traz o comando que a prova**. Conteúdo mínimo, todo já
medido em 21/08 e disponível no "Mapa do estado real" deste plano:

| bloco | o que a tabela afirma |
|---|---|
| Plataforma | Facebook, reel, 8 páginas; **zero** Instagram |
| Caminhos de legenda | os **quatro**, com quanto cada um produziu |
| Publicação | 1.123 posts, todos reel; `photo` = 0; convite ao grupo desligado |
| Lead | 9.815 em agosto, todos de comentário; junção post↔legenda **quebrada** (video_id ≠ story_id) |
| Higienização | script em morgana, 59 vídeos / 0 falhas em 21/08, **sem automação** |
| Deploy | staging auto-deploya no push (GitHub App); prod é API-only e fica para trás em silêncio |
| Ambientes | uuids, domínios e como conferir |

- [x] **Passo 2: provar cada linha antes de escrevê-la**

Não copiar deste plano por conveniência: **rodar o comando de novo** e colar o resultado. Uma linha
sem comando que a prove **não entra**. É a única regra que impede o `ESTADO.md` de virar o próximo
`HANDOFF.md`.

- [x] **Passo 3: arquivar as duas docs superadas**

```bash
git mv docs/plans/HANDOFF.md docs/plans/archive/
git mv docs/plans/ESTUDO-LEGENDAS-2026-08-21.md docs/plans/archive/
```

⚠️ O `HANDOFF.md` é citado pela **memória** (`MEMORY.md` abre com "Leia `docs/plans/HANDOFF.md`").
Atualizar essa linha para apontar ao `docs/ESTADO.md` **na mesma tarefa** — senão a próxima sessão
começa lendo um arquivo que saiu do lugar.

- [x] **Passo 4: reescrever o índice apontando para o novo estado**

No `docs/plans/README.md` (Tarefa 0.1): `docs/ESTADO.md` é a fonte de estado; `docs/plans/` guarda
planos; `docs/plans/archive/` guarda histórico; nada de `archive/` é fonte de verdade.

- [x] **Passo 5: atualizar o item do Botcake no backlog do yesbot**

`~/projects/yesbot/BACKLOG.md` afirma "0 via `comment`" (medição de 15/07). Em agosto foram
**9.815** — o caminho nativo **não é mais código morto**. Reescrever o contexto com a medição nova,
mantendo o status represado.

- [x] **Passo 6: commit (um por repo)**

```bash
git add docs/ESTADO.md docs/plans/README.md docs/plans/archive
git commit -m "docs(estado): fonte unica validada; HANDOFF e o estudo de legendas vao para o arquivo"
cd ~/projects/yesbot && git add BACKLOG.md
git commit -m "docs(backlog): o comment->DM deixou de ser codigo morto (9.815 leads em agosto)"
```

## Tarefa 0.6 — ⏸ PARQUEADA: alimentar o brain

**Decisão do Alex (21/08):** não alimentar o `~/projects/brain` agora — ele vai criar um **mega
brain** único para todos os repos e agentes, e investir no atual é trabalho jogado fora.

**A medição que sustenta a decisão:** das 14 pastas em `brain/projects/`, **7 têm 1 arquivo cada,
todas paradas em 26/06** (criadas e abandonadas no mesmo dia); `shared/accounts/`, `shared/people/`
e `shared/vendors/` estão **vazias**. Só 4 frentes estão vivas — yesbot (33), jrnetwork (34),
rotador (25) e `domains/adsense-facebook` (48).

**O que fica no lugar:** o estado vive **dentro de cada repo**, no `docs/ESTADO.md` da Tarefa 0.5 —
que é o padrão que está funcionando (o do yesbot foi atualizado em 21/08). Quando o mega brain
existir, ele **indexa** esses arquivos em vez de copiá-los: o brain atual envelheceu exatamente
onde copiou conteúdo, e sobreviveu onde apontou para o repo vivo.


---

# FASE 1 — costurar a atribuição (a métrica) · ⚠️ **EXECUTADA em 2026-08-22 — máquina pronta, medida vazia**

> **O que ficou pronto:** coluna `fb_story_id` + `resolveStoryId`/`toFeedStoryId` (12 testes) ·
> backfill de **1.147 de 1.147 posts, 0 falhas** · cron horária (`37 * * * *`) · relatório
> `docs/plans/evidence/lead-report-2026-08-22.tsv` (1.147 linhas, 647 casadas com o PocketBase).
>
> **O critério de aceite NÃO foi atingido, e não por falha da costura.** O plano esperava
> `> 200` posts casando com comentário. **Deu 1.** A costura foi provada contra a Graph de
> produção (`GET /{video_id}?fields=post_id` → `122118181221315308`, sufixo exato do `post_id`
> do log). O que não existe é o outro lado: **199 reels nossos recentes têm 0 comentário e 0
> like**, contra 12.596 comentários em 281 posts das outras identidades **nas mesmas páginas**.
>
> **Causa medida:** `~/projects/yesbot/src/workers/autopost.ts:369` usa
> `publishing_token || page_access_token`, e nas 8 páginas o `publishing_token` é o token de
> **System User** — a identidade que o teste O/S/U do yesbot trata como **controle negativo**.
> Nada foi alterado no caminho de publicação: é decisão do Alex. Ver **A8** em
> `~/projects/yesbot/docs/ESTADO.md`.
>
> **Correção de rota do próprio plano:** a Tarefa 1.2 mandava gravar o que a Graph devolvesse.
> A Graph devolve o `post_id` **puro**; o log guarda `<page_fb_id>_<post_id>`. Gravar cru teria
> mantido a junção em zero — o `toFeedStoryId` normaliza e recusa prefixo de outra página.
>
> **O que ficou em produção, e o que foi desfeito (decisão do Alex, 22/08):**
>
> | | Veredito |
> |---|---|
> | Coluna `fb_story_id` + 1.147 linhas preenchidas | **fica** — aditiva, anulável e **inerte** (nenhum código deployado a lê). É dado medido, e serve de evidência para a spec |
> | Cron horária + `/usr/local/bin/yesbot-story-ids.sh` + 2 arquivos copiados para `/var/www/yesbot` | **revertidos** — rodavam a partir de arquivo não versionado, por fora do deploy e por fora do portão de aprovação |
>
> ⚠️ **Erro meu, corrigido:** escrevi aqui que o deploy apagaria os arquivos copiados. **É falso.**
> `scripts/deploy.sh` faz `git reset --hard origin/master` e **não** tem `git clean` — arquivo não
> versionado **sobrevive indefinidamente** e diverge da branch sem ninguém ver. O risco era o
> oposto do que documentei.
>
> **Pendência:** o resolvedor e a Tarefa 1.4 (automação) só voltam depois de a branch
> `feat/fb-story-id` passar pelo caminho normal — merge em `origin/master` + deploy.


**Estado:** ✅ aprovada pelo Alex em 21/08 ("fazer a costura para saber video x legenda sim").

**Medido antes de começar** (`ESTUDO-ATRIBUICAO-LEADS-2026-08-21.md`): 9.815 leads em agosto, todos
de comentário; 11.919/11.919 comentaristas casam com subscriber; **0/1.123** posts casam com os 376
posts que receberam comentário. `fb_post_id` == `fb_video_id` nas 24 linhas em que os dois existem —
prova de que o `finish` do reel devolve `id` (vídeo) e nunca `post_id` (story).

## Tarefa 1.1 — o yesbot passa a saber o story id

**Files:**
- Modify: `~/projects/yesbot/src/lib/migrations.ts` (lista `COLUMN_MIGRATIONS`)
- Create: `~/projects/yesbot/src/lib/autopost/story-id.ts`
- Create: `~/projects/yesbot/src/lib/autopost/story-id.test.mts`

**Interfaces:**
- Produces: `resolveStoryId(videoId: string, pageToken: string): Promise<string | null>` — devolve
  o story id (`<page>_<story>`) ou `null` quando a Graph não souber. Consumido pela Tarefa 1.2.

- [x] **Passo 1: escrever o teste que falha**

Criar `~/projects/yesbot/src/lib/autopost/story-id.test.mts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { resolveStoryId } from './story-id';

describe('resolveStoryId', () => {
  it('devolve o post_id quando a Graph responde', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ post_id: '888059647733117_122148349485236314' }),
    });
    const r = await resolveStoryId('936926788748417', 'TOKEN', fetchMock as never);
    expect(r).toBe('888059647733117_122148349485236314');
  });

  it('devolve null quando a resposta nao traz post_id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: '936926788748417' }) });
    expect(await resolveStoryId('936926788748417', 'TOKEN', fetchMock as never)).toBeNull();
  });

  it('devolve null em erro HTTP, sem lancar', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({}) });
    expect(await resolveStoryId('x', 'TOKEN', fetchMock as never)).toBeNull();
  });

  it('devolve null em erro de rede, sem lancar', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    expect(await resolveStoryId('x', 'TOKEN', fetchMock as never)).toBeNull();
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Run: `cd ~/projects/yesbot && npx vitest run src/lib/autopost/story-id.test.mts`
Expected: FAIL — `Cannot find module './story-id'`.

- [x] **Passo 3: implementar**

Criar `~/projects/yesbot/src/lib/autopost/story-id.ts`:

```ts
// Resolve o story id do feed a partir do video_id de um reel.
//
// Por que existe: a publicacao (`/{page}/video_reels`) devolve `video_id`, e e isso que fica em
// `yb_autopost_items.fb_post_id`. O webhook de comentario reporta `<page_id>_<story_id>`, que e
// outro numero. Medido em 2026-08-21: 0 casamentos entre 1.123 posts publicados e os 376 posts
// que receberam comentario. Sem esta costura nao existe lead por post.
//
// ⚠️ NAO chamar isto dentro do caminho de publicacao. Publicar e o codigo de maior risco da
// esteira; esta resolucao roda depois, num job separado (scripts/resolve-story-ids.ts).
//
// Nunca lanca: um id que nao resolve vira `null` e o job tenta de novo depois.

const GRAPH = 'https://graph.facebook.com/v21.0';

type FetchLike = typeof fetch;

export async function resolveStoryId(
  videoId: string,
  pageToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<string | null> {
  const url = `${GRAPH}/${encodeURIComponent(videoId)}?fields=post_id&access_token=${encodeURIComponent(pageToken)}`;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    const json = (await res.json()) as { post_id?: unknown };
    return typeof json.post_id === 'string' && json.post_id ? json.post_id : null;
  } catch {
    return null;
  }
}
```

- [x] **Passo 4: rodar e ver passar**

Run: `npx vitest run src/lib/autopost/story-id.test.mts`
Expected: 4 passed.

- [x] **Passo 5: acrescentar a coluna à lista de migrações**

Em `~/projects/yesbot/src/lib/migrations.ts`, no fim de `COLUMN_MIGRATIONS`:

```ts
  // Story id do feed (`<page_id>_<story_id>`), resolvido DEPOIS da publicacao pelo job
  // scripts/resolve-story-ids.ts. E a unica chave que liga o post ao comentario — e portanto
  // ao lead. `fb_post_id` guarda o video_id do reel e NAO serve para esse join.
  { table: 'yb_autopost_items', column: 'fb_story_id', definition: 'VARCHAR(128) DEFAULT NULL' },
```

- [x] **Passo 6: commit**

```bash
cd ~/projects/yesbot
git add src/lib/autopost/story-id.ts src/lib/autopost/story-id.test.mts src/lib/migrations.ts
git commit -m "feat(atribuicao): resolve o story id do feed a partir do video_id do reel"
```

## Tarefa 1.2 — backfill dos posts já publicados

**Files:**
- Create: `~/projects/yesbot/scripts/resolve-story-ids.ts`

**Interfaces:**
- Consumes: `resolveStoryId` da Tarefa 1.1.
- Produces: linhas de `yb_autopost_items` com `fb_story_id` preenchido.

- [x] **Passo 1: escrever o script**

Criar `~/projects/yesbot/scripts/resolve-story-ids.ts`:

```ts
// Preenche yb_autopost_items.fb_story_id para posts publicados que ainda nao o tem.
//
// Idempotente: so olha linhas com fb_story_id IS NULL. Seguro de rodar quantas vezes quiser.
// --dry-run mostra o que faria sem escrever nada.
//
// Uso:  npx tsx scripts/resolve-story-ids.ts [--dry-run] [--limit N]

import pool from '../src/lib/db';
import { resolveStoryId } from '../src/lib/autopost/story-id';
import type { RowDataPacket } from 'mysql2';

const dryRun = process.argv.includes('--dry-run');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : 5000;

async function main() {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT i.id, i.fb_post_id, p.page_access_token
       FROM yb_autopost_items i
       JOIN yb_pages p ON p.id = i.page_id
      WHERE i.status = 'published' AND i.fb_post_id IS NOT NULL AND i.fb_story_id IS NULL
      ORDER BY i.id DESC LIMIT ?`, [limit]);

  console.log(`${rows.length} itens sem story id`);
  let ok = 0, falhou = 0;
  for (const r of rows) {
    const story = await resolveStoryId(String(r.fb_post_id), String(r.page_access_token));
    if (!story) { falhou++; continue; }
    if (!dryRun) {
      await pool.query('UPDATE yb_autopost_items SET fb_story_id = ? WHERE id = ?', [story, r.id]);
    }
    ok++;
    if (ok % 50 === 0) console.log(`  ${ok} resolvidos...`);
  }
  console.log(`resolvidos: ${ok} · nao resolvidos: ${falhou}${dryRun ? ' (dry-run: nada gravado)' : ''}`);
  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
```

- [x] **Passo 2: rodar em DRY-RUN contra 5 itens, em produção**

⚠️ Leitura apenas — não grava. Pedir OK do Alex antes de rodar sem `--dry-run`.

```bash
ssh root@82.197.65.46 'cd /var/www/yesbot && npx tsx scripts/resolve-story-ids.ts --dry-run --limit 5'
```
Expected: `5 itens sem story id` e `resolvidos: 5` (ou o motivo de cada falha).
**Se resolver 0 de 5, PARE** — quer dizer que `?fields=post_id` não é o caminho para reel; nesse
caso, testar `GET /{video_id}?fields=permalink_url` e derivar o story id do permalink antes de
seguir. Não invente um terceiro caminho sem medir.

- [x] **Passo 3: rodar de verdade (exige OK do Alex — escreve em prod)**

```bash
ssh root@82.197.65.46 'cd /var/www/yesbot && npx tsx scripts/resolve-story-ids.ts'
```

- [x] **Passo 4: provar que a junção passou a fechar**

```bash
ssh root@82.197.65.46 'cd /var/www/yesbot && set -a && . ./.env && set +a && \
 mysql -u"$DATABASE_USER" -p"$DATABASE_PASSWORD" "$DATABASE_NAME" -e "
 SELECT COUNT(*) AS posts_com_comentario FROM yb_autopost_items i
  WHERE i.fb_story_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM yb_comment_automation_logs l WHERE l.post_id = i.fb_story_id);"'
```
Expected: um número **maior que zero**. Antes desta tarefa era exatamente 0.

- [x] **Passo 5: commit**

```bash
cd ~/projects/yesbot && git add scripts/resolve-story-ids.ts
git commit -m "feat(atribuicao): backfill do story id dos posts ja publicados"
```

## Tarefa 1.3 — a tabela de resultado por `code`

**Files:**
- Create: `scripts/lead_report/extract.py` (lê o yesbot por SSH, escreve TSV)
- Create: `scripts/lead_report/join.py` (junta com o PocketBase por `code`)
- Create: `scripts/__tests__/test_lead_report.py`

**Interfaces:**
- Produces: `docs/plans/evidence/lead-report-<data>.tsv` com uma linha por post:
  `code, page, published_at, comentarios, comentaristas, leads_d7, leads_d14, group_cta, hook_len, caption_len, cta`

- [x] **Passo 1: escrever o teste da junção (sem rede)**

Criar `scripts/__tests__/test_lead_report.py`:

```python
"""A juncao por code e pura: recebe as duas listas e devolve as linhas casadas.

Nao toca em rede nem em banco — o extrator e que faz isso. Aqui provamos as tres
regras que ja nos morderam: casar por code, nao por ordem; contar lead dentro da
janela; e nao inventar linha quando o post nao tem legenda conhecida.
"""
from scripts.lead_report.join import juntar

def test_casa_por_code_nao_por_ordem():
    posts = [{"code": "c_b", "leads_d7": 3}, {"code": "c_a", "leads_d7": 1}]
    legendas = [{"code": "c_a", "caption": "A"}, {"code": "c_b", "caption": "B"}]
    linhas = {l["code"]: l for l in juntar(posts, legendas)}
    assert linhas["c_a"]["caption"] == "A" and linhas["c_a"]["leads_d7"] == 1
    assert linhas["c_b"]["caption"] == "B" and linhas["c_b"]["leads_d7"] == 3

def test_post_sem_legenda_conhecida_vai_para_o_relatorio_marcado():
    linhas = juntar([{"code": "c_x", "leads_d7": 9}], [])
    assert len(linhas) == 1 and linhas[0]["caption"] is None

def test_legenda_sem_post_nao_entra():
    assert juntar([], [{"code": "c_y", "caption": "Y"}]) == []
```

- [x] **Passo 2: rodar e ver falhar**

Run: `python3 -m pytest scripts/__tests__/test_lead_report.py -q`
Expected: FAIL — `ModuleNotFoundError: scripts.lead_report.join`.

- [x] **Passo 3: implementar `join.py`**

```python
"""Junta o resultado medido no yesbot com a legenda gerada no prompt-factory.

A chave e o `code` (`c_<id>`, o id do registro no PocketBase) — nunca a ordem da fila.
Ver memoria `autopost-code-is-pb-record-id`.
"""
from typing import Any


def juntar(posts: list[dict[str, Any]], legendas: list[dict[str, Any]]) -> list[dict[str, Any]]:
    por_code = {l["code"]: l for l in legendas}
    saida = []
    for p in posts:
        l = por_code.get(p["code"])
        saida.append({**p, "caption": l["caption"] if l else None})
    return saida
```

- [x] **Passo 4: rodar e ver passar**

Run: `python3 -m pytest scripts/__tests__/test_lead_report.py -q`
Expected: 3 passed.

- [x] **Passo 5: implementar o extrator**

`scripts/lead_report/extract.py` roda, via SSH, esta consulta (janela de maturação embutida —
o lead conta se o comentário veio até D+7 / D+14 **depois da publicação daquele post**):

```sql
SELECT SUBSTRING_INDEX(SUBSTRING_INDEX(i.file_name,'.',1),'_',2)  AS code,
       p.page_name, i.published_at, i.group_cta,
       TO_BASE64(i.caption)                                        AS caption_b64,
       -- `code` = os DOIS primeiros tokens do nome sem extensao: `c_e1zo6k2hbtyp5x0.mp4` -> `c_e1zo6k2hbtyp5x0`,
       -- e `c_abc_hash.mp4` -> `c_abc`. Espelha matchFileByCode (prefixo + fronteira), em vez de
       -- cortar so pela extensao — o higienizador acrescenta sufixos ao nome.
       (SELECT COUNT(*) FROM yb_comment_automation_logs l
         WHERE l.post_id = i.fb_story_id)                          AS comentarios,
       (SELECT COUNT(DISTINCT l.commenter_id) FROM yb_comment_automation_logs l
         WHERE l.post_id = i.fb_story_id)                          AS comentaristas,
       (SELECT COUNT(DISTINCT l.commenter_id) FROM yb_comment_automation_logs l
          JOIN yb_subscribers s ON s.subscribe_id = l.commenter_id AND s.source = 'comment'
         WHERE l.post_id = i.fb_story_id
           AND l.created_at < i.published_at + INTERVAL 7 DAY)     AS leads_d7,
       (SELECT COUNT(DISTINCT l.commenter_id) FROM yb_comment_automation_logs l
          JOIN yb_subscribers s ON s.subscribe_id = l.commenter_id AND s.source = 'comment'
         WHERE l.post_id = i.fb_story_id
           AND l.created_at < i.published_at + INTERVAL 14 DAY)    AS leads_d14
  FROM yb_autopost_items i JOIN yb_pages p ON p.id = i.page_id
 WHERE i.status = 'published' AND i.fb_story_id IS NOT NULL;
```

**A legenda vem junto, em base64, e isso não é redundância.** Só 647 dos 1.123 posts têm nome
`c_<id>`; os outros 476 são vídeos higienizados cujo nome nunca carregou o código (ver o Mapa do
estado real). Para esses, `yb_autopost_items.caption` é a **única** cópia da legenda publicada —
sem ela, dois terços da amostra de forma × lead se perdem. Use `REPLACE(TO_BASE64(...),'\n','')`:
o `TO_BASE64` do MySQL quebra a linha a cada 76 chars e destrói o TSV.

O lado das legendas do PocketBase (para os 647 com `code`) sai da prod por leitura de superuser —
ver memória `pb-superuser-access`; use a URL pública e **um User-Agent explícito**, senão o
Cloudflare devolve 403. Ele acrescenta persona, fala e catálogo de origem; a legenda em si já veio
do yesbot.

- [x] **Passo 6: gerar o relatório e commitar a evidência**

```bash
python3 scripts/lead_report/extract.py > docs/plans/evidence/lead-report-$(date +%F).tsv
python3 scripts/lead_report/join.py  docs/plans/evidence/lead-report-$(date +%F).tsv
git add scripts/lead_report scripts/__tests__/test_lead_report.py docs/plans/evidence
git commit -m "feat(atribuicao): relatorio de lead por code, com janela D+7 e D+14"
```

## Tarefa 1.4 — o resolvedor roda sozinho

**Files:**
- Modify: crontab do root em `82.197.65.46`

**Convenção do host (verificada em 21/08):** jobs periódicos são linhas de crontab do root
chamando scripts em `/usr/local/bin` (ex.: `yesbot-funnel-snapshot.sh`, 5h, read-only, que já
grava um CSV de funil em `/var/log/yesbot-funnel.csv`). O cabeçalho desse script registra a
armadilha: **o deploy roda `git reset --hard`**, então nada que viva solto em `/var/www/yesbot`
sobrevive. Nosso resolvedor **está commitado no repo**, logo sobrevive — e `tsx` já é dependência
do projeto (os workers PM2 rodam por ele).

- [x] **Passo 1: agendar de hora em hora**

O story id só existe depois que o post está no ar; um job horário mantém a coluna preenchida sem
tocar no caminho de publicação.

```bash
ssh root@82.197.65.46 '(crontab -l; echo "37 * * * * cd /var/www/yesbot && /usr/bin/npx tsx scripts/resolve-story-ids.ts >> /var/log/yesbot-story-ids.log 2>&1") | crontab -'
```

Minuto 37 de propósito: fora dos minutos 0/2/5/17/23 já ocupados por outros jobs do host.

- [x] **Passo 2: provar que rodou sozinho**

Na hora seguinte:

```bash
ssh root@82.197.65.46 'tail -5 /var/log/yesbot-story-ids.log'
```

E 24h depois, `SELECT COUNT(*) FROM yb_autopost_items WHERE status='published' AND fb_story_id IS NULL`
deve ficar perto de zero.

- [x] **Passo 3: registrar o job**

Acrescentar a linha ao inventário de crons do host onde os outros já estiverem documentados, e
commitar a mudança de doc.

---

# FASE 2 — encanamento (a doutrina fica trocável)

**Origem:** era o PF-10. O objetivo mudou: **não** é "fazer a doutrina valer para tudo", é
**fazer a doutrina ser trocável e medível**. Estas cinco tarefas valem sob qualquer doutrina e
não dependem da Fase 1 — podem rodar em paralelo com ela.

**Medido antes de começar** (`ESTUDO-LEGENDAS-2026-08-21.md`): 85% das 2.860 legendas de prod
saíram do espelho Python congelado; a trava de drift está vermelha e **só compara `hook`, nunca
`cta`**; um único CTA cobre 11% da produção; 27% das legendas se repetem.

| Tarefa | Era | O que faz |
|---|---|---|
| 2.1 | PF-10 T1 | o `title` do reel para de depender de "¿…?" |
| 2.2 | PF-10 T2 | catálogo vira `src/lib/captionDoctrine.json` — dado único, lado JS |
| 2.3 | PF-10 T3 | o importador Python lê o mesmo JSON; a trava de drift passa a cobrir o **CTA** |
| 2.4 | PF-10 T7 + parte da T8 | cliente pareia por índice ecoado, para de falhar em silêncio, e `api/captionRules.js` nasce **só com dedupe** |
| 2.5 | PF-10 T9 | legenda guardada em partes (`hook`/`cta`/`hashtags`) no PocketBase |

**Por que a dedupe entra aqui e a doutrina não:** repetir CTA é ruim sob qualquer doutrina — não
depende de medição. Rejeitar um CTA por não obedecer à PF-1 depende, e por isso fica na Fase 3.

**Ordem obrigatória:** 2.1 antes de 2.2 (o pool de CTA do Python só sorteia CTAs **em pergunta**
porque o título sai do primeiro "¿…?"; os 47 CTAs da PF-1 não têm `?`, então trocar o catálogo
antes esvazia o pool e quebra o título de 1.500 reels). 2.2 antes de 2.3. 2.4 e 2.5 independentes.

> **Detalhe passo a passo:** o corpo das cinco tarefas — testes, código e comandos — está em
> `docs/plans/archive/PF10-legendas-doutrina-unica.plan.md`, Tarefas 1, 2, 3, 7 e 9, que
> permanecem válidas **com duas correções obrigatórias**:
> 1. onde o texto disser "Instagram", é **Facebook** (ver Global Constraints);
> 2. a Tarefa 7 do PF-10 cria `api/captionRules.js` já com `ctaViolations`; nesta fase o arquivo
>    nasce **apenas** com `dedupeCtas` — `ctaViolations` é da Fase 3.
>
> Não recopiei o corpo aqui de propósito: duplicar 40 KB de passos em dois arquivos é como o
> `docs/plans/` chegou a 78 arquivos. O arquivo morto é fonte de consulta, não de verdade — o
> **estado** de cada tarefa vive neste plano.

---

# FASE 3 — calibração medida (travada)

🔒 **Gate:** só começa quando a Tarefa 1.3 tiver produzido um relatório com **pelo menos 200 posts
com `fb_story_id` e comentário**. Antes disso, qualquer número aqui é chute com aparência de rigor.

**Por que travada:** as decisões desta fase foram calibradas com a régua errada ou sem régua
nenhuma. A doutrina de CTA nunca produziu um número nosso: veio da leitura dos cabeçalhos do
Weuker (*"+62.000 comentários analisados"*), sobre o corpus antigo dele — o mesmo modelo que ele
**abandonou** por dar menos resultado. O A/B do plano 010 fechou em 13/08 **sem coleta** e sem
grupo de controle.

| Tarefa | Era | Decisão que o dado precisa responder |
|---|---|---|
| 3.1 | PF-10 T4 + T5 | **onde o Facebook corta** → `HOOK_MAX` nos dois idiomas (JS e Python), travado por golden fixture |
| 3.2 | PF-10 T6 | o servidor **rejeita** ou apenas **marca** o CTA fora da doutrina? |
| 3.3 | PF-10 T8 | quanto de variedade de CTA vale — e se a memória entre lotes muda o lead |
| 3.4 | PF-10 T10 | prompt para colar no ChatGPT/Flow + exigência de construção figurada |
| 3.5 | 🆕 | **unificar o caminho 4** (`montar_manifesto.py`) com a fonte única da Fase 2 |

### 3.1 já tem candidato, e não é o 110

O `montar_manifesto.py` — o caminho que está no ar — usa **teto de 155 chars**, declarado como
"cabe antes do 'Ver mais' do FB". É a régua do Facebook, escrita por quem monta os lotes. A tarefa
**não é adotar 155**, é **testá-lo**: medir `leads_d7` por faixa de comprimento e ver se o corte
real bate com 155, com algo menor, ou com nada. Os três resultados são publicáveis.

### 3.5 — o quarto caminho tem de entrar na fonte única

Hoje a doutrina que vai ao ar é editada **à mão, por lote**, num bloco `LOTE` dentro de um script
Python do repo do yesbot. Isso é rápido e está funcionando — e é exatamente o defeito que
criticamos no Weuker (doutrina num lugar, legenda produzida em outro), agora do nosso lado, com o
agravante de estar em **outro repositório**. Depois da Fase 2, `montar_manifesto.py` deve ler
`captionDoctrine.json` em vez de carregar o catálogo no corpo do script. **Não fazer isso antes da
Fase 2** — hoje ele é o único caminho que produz, e mexer nele sem a fonte única pronta é trocar
uma cópia por outra.

**Regras de decisão, escritas antes de ver o dado** (para não escolher a hipótese depois do fato):

- **`HOOK_MAX`:** medir `leads_d7` contra o comprimento em faixas de 20 chars. Se as faixas curtas
  não ganharem das longas com folga, **não mexer no comprimento** — e registrar isso como achado,
  não como fracasso.
- **Rejeitar × marcar (3.2):** se os CTAs que violam a PF-1 renderem **menos** lead que os que
  obedecem, o servidor rejeita. Se renderem igual ou mais, ele **só marca** — e a doutrina PF-1
  passa a ser revista, não reforçada. Esta é a tarefa que o plano antigo errava: transformava em
  contrato de servidor uma regra sem nenhuma evidência própria.
- **3.3:** comparar `leads_d7` dos posts cujo CTA aparece ≤2× na produção contra os do CTA mais
  repetido (hoje 11% da produção inteira).

**O item 6 do estudo de legendas (desenho em blocos para atribuição) sai de pauta.** Ele era um
jeito de conseguir atribuição sem ter atribuição: CTA fixo por bloco de 25, variando só o corpo,
para inferir depois qual bloco rendeu. Com a Fase 1 pronta, a atribuição é **por post**, direta —
não vale mais trocar variedade por inferência. Fica registrado como recusado, com motivo.

**O que já sabemos e não precisa de medição para valer:** a variedade de CTA dele é melhor que a
nossa (3% no CTA mais frequente contra os nossos 11%, top-10 cobrindo 50%) — a dedupe da Tarefa 2.4
ataca isso sem depender do gate.

---

# FASE 4 — imagens e convite ao grupo

**Medido em 21/08:** `autopost_group_cta.enabled = false`; **0** posts com `group_cta=1`; **0**
legendas com `http`; **0** posts `photo` em 1.123. O convite **nunca saiu** — não há nada para
desfazer, e as legendas históricas são limpas.

A preocupação do Alex ("legenda fica grande, passa a conter link") é válida como decisão de
projeto, e o próprio código do yesbot registra o porquê: post de página com link externo costuma
ter alcance penalizado, e repetir a mesma chamada em todos os posts é sinal clássico de spam para
a Meta. A ideia dele — **o convite migra para a imagem, o vídeo fica limpo** — é boa e barata de
medir. Só esbarra num fato: **nunca publicamos uma imagem.**

**E a causa é conhecida e pequena:** o export de imagem (`ImageStudio.jsx:254`,
`handleExportImageJson`) emite `production_date` e **não** emite `datetime` nem `type` — e o
parser do yesbot **exige `datetime`**. Ou seja, o manifesto de imagem nunca foi legível para o
autopost. Todo o acervo de `/imagens` (500 prompts, 190 cenas, 168 roupas por arquétipo) está
parado por dois campos.

| # | Item | Depende de |
|---|---|---|
| **4.1** | **PF-9 — dois campos no export de imagem** (`datetime` a partir de `production_date` + slot, `type: 'photo'`) | nada. ⚡ **O lado do yesbot já está pronto**: `manifest.ts` aceita `type: 'reel' \| 'photo'`, normaliza `datetime` e tem `inferPostType()` |
| **4.2** | **Publicar o primeiro lote de imagem** e ver chegar em `yb_autopost_items` com `post_type='photo'` | 4.1 + PF-7 (Fase 5.1) |
| **4.3** | **Convite só na imagem** — `enabled:true` com o rodízio restrito ao caminho de foto; o reel nunca leva link | 4.2 |
| **4.4** | **Medir o convite** — `group_cta` já é gravado por post; com a Fase 1 pronta, o A/B sai do mesmo relatório, sem instrumentação nova | Fase 1 + 4.3 |

**Recomendação:** não ligar o convite nos reels só para medir antes da hora — é exatamente o risco
que o Alex levantou. Esperar 4.2 e nascer no formato certo.

---

# FASE 5 — o resto do débito (auditado ao vivo em 21/08)

Quatro tarefas do MASTER_PLAN seguem abertas. Cada linha foi conferida hoje no código ou no banco —
não é herança de doc.

| # | O que é | Verificação de 21/08 | Prioridade |
|---|---|---|---|
| **5.1** | **PF-7 — a "bomba de manifesto"**: `listManifests()` trata **qualquer** `.json`/`.csv` do Drive como manifesto candidato | inalterado no yesbot: `files.filter((f) => /\.(json\|csv)$/i.test(f.name))`. Um `videos-<data>.json` na pasta vigiada é lido como manifesto | ⚠️ **1ª — risco vivo, e é o único sem plano escrito** |
| **5.2** | **PF-8 — style-guide congelado + revisor desligado** | `ai_reviewer_config.enabled = false`, `provider_id` vazio; o refresh aponta para `https://pb.institutosintonia.com.br` (**domínio morto**) e o timer não está instalado em host nenhum | 2ª — é a única barreira de qualidade que temos |
| **5.3** | **PF-5 — fé no vídeo**: as 520 falas campeãs não chegam ao vídeo | PB de prod: **520** falas com `emotion_category='fé'`; os 5 `posting_slots` de vídeo pedem conexão/vulnerabilidade, curiosidade, romance, sedução — **`fé` não está em nenhum** | 3ª — conteúdo, não bloqueia medição |
| **5.4** | **Automatizar a higienização** | o script **existe, está em morgana e rodou hoje** (59 vídeos, 0 falhas) — falta **cron/timer**: hoje é manual | 4ª — funciona à mão |

**A PF-6 não está aqui porque não está aberta.** Ver o Mapa do estado real: o higienizador existe,
está implantado e processou 59 vídeos em 21/08. Sobra só a automação (5.4).

**A PF-9 não está aqui porque virou a Tarefa 4.1** — ela é o bloqueio da Fase 4, não débito solto.

---

## Inventário completo — débito, aberto, não feito, não planejado

Varredura de 21/08 em: `docs/plans/`, `.planning/todos/pending/`, `~/projects/yesbot/BACKLOG.md`,
`TODO`/`FIXME` no código dos dois repos, bancos de prod e os três hosts. **Taxonomia:**
✅ feito · 🟡 aberto **com** plano escrito · 🔴 aberto **sem** plano · 💡 não planejado (ideia
nova, sem desenho) · ⚪ decisão parqueada.

### prompt-factory

| | Item | Estado | Verificação de 21/08 |
|---|---|---|---|
| PF-5 | Fé no vídeo (520 falas campeãs) | 🟡 | 520 falas no PB; **nenhum** dos 5 slots de vídeo pede `fé` |
| PF-6 | Higienizador | ✅ | script em morgana, 59 vídeos / 0 falhas em 21/08. Falta só automação → **5.4** |
| PF-7 | Bomba de manifesto no Drive | 🔴 | `listManifests()` inalterado — aceita qualquer `.json`/`.csv`. **Único item sem plano** |
| PF-8 | Style-guide congelado + revisor desligado | 🟡 | `enabled=false`; refresh aponta para domínio morto; timer não instalado |
| PF-9 | Export de imagem sem `datetime`/`type` | 🟡 | virou a Tarefa **4.1**; lado do yesbot já pronto |
| PF-10 | Doutrina de legenda | ✅ absorvido | virou as Fases 2 e 3 |
| 001 | Tag-gating da prod | ⚪ | prod sobe o `main` HEAD sem trava |
| 010 | A/B "fala como legenda" | ✅ resolvido | a Fase 1 mede retroativamente 1.500 posts |
| — | Click-through versionado (Playwright devDep, ~115 MB) | ⚪ | vive só no scratchpad |
| — | G-2 sem teste de integração (último admin ativo) | ⚪ | exigiria prod com um admin só |
| — | MODEL-04 UAT | 🔴 bloqueado | precisa de 2ª API key não-OpenAI |
| — | `.planning/todos/29` e `/30` | ✅ **fechado 22/08** (Tarefa 0.3) | conferido item a item: WR-02 (`e807f76`), WR-03 (bate com a decisão D-13, sem mudança), WR-04+WR-05 (`532e563`), WR-04 do 30 (`c142031`), `max_repetition_days` (`7881a00`). O `HANDOFF.md` estava **certo no mérito** e incompleto na prova. Arquivos movidos para `.planning/todos/done/` com a tabela de prova dentro |
| — | Custo do revisor fixo em `gpt-4o-mini` na UI | ⚪ parqueado | o provider real é o **OpenCode Go** (`ai_providers`), logo o custo exibido não corresponde. Item pequeno, sem trilha — registrado em `.planning/todos/done/30-*` |
| — | Fetch de config do revisor sem auth | ⚪ parqueado | só vira problema numa mudança futura de rule; idem `done/30-*` |
| — | 4× `TODO(alex)` em `deploy/migration/{cleanup-legacy,regen-pool}.js` | 🔴 | allowlist explícita de persona legada nunca definida; hoje é heurística por prefixo de IA e arquétipo vazio |
| — | Arquivos sem versionar na raiz (`AGENTS.md`, `DESPACHO-PF1.md`, `.context/`, `docs/PERSONAGEM_SOL_*.md`, `docs/plans/DESPACHO-PF2.md`, `docs/plans/REVISAO-CODIGO-PF-2026-08-15.md`) | ⚪ decisão pendente nº 4 | `__pycache__` ✅ resolvido em 22/08 (Tarefa 0.2: `.gitignore` + saiu do índice). Os seis soltos estão listados em `docs/plans/README.md` § **A decidir** |

### yesbot

| | Item | Estado | Verificação de 21/08 |
|---|---|---|---|
| — | **Retry de Reel reconstrói a URL de upload com a versão ERRADA** | 🔴 **aberto, medido** | `start=…/v26.0/…` × `reconstructed=…/v23.0/…` em **40 de 40** publicações. O log existe justamente para detectar isso (`facebook-publish.ts:184`). O caminho de retry pula o `start` e reconstrói — pode reenviar para uma sessão que não existe |
| — | `/data-deletion`: formulário público apaga por PSID **sem verificar identidade** | 🔴 | qualquer um apaga o registro de qualquer PSID conhecido; o escopo maior da correção de 18/08 aumentou o estrago possível |
| — | Substituir o Botcake pelo comment→DM nativo | ⚪ represado | o gate de opt-in já está mergeado e dormante; virou ativo em agosto (9.815 leads por `comment`) — **o contexto do backlog está desatualizado e precisa ser reescrito** |
| — | Automação da higienização (cron/timer) | 💡 | → Tarefa **5.4** |

### Trabalho não mergeado (varredura de branches — 21/08)

Onde mais se esconde débito, e **não estava em lista nenhuma**.

| Repo | Item | Estado |
|---|---|---|
| prompt-factory | ~~**`main` 8 commits à frente da `origin/main`**~~ | ✅ **pushado 21/08** — conferido em 22/08: `git rev-list --count origin/main..main` = 0 antes da Fase 0 |
| prompt-factory | `plan-009-import-colega` (worktree em `.claude/worktrees/plan-009`) | ⚪ **stale, não débito** — 25 commits fora da `main`, mas o diff *remove* arquivos que a `main` já tem. Segue de pé: apagar exige remover o worktree antes |
| prompt-factory | ~~6 ponteiros de branch já mergeados~~ | ✅ **apagados 22/08** (Tarefa 0.4) — `pf-1-doutrina-cta`, `pf-2-fix13`, `pf-3-daughter`, `pf-3b-family-moment`, `pf-3c-voz-acompanhante`, `pf3c-review-base`, todos com 0 commits fora da `main` |
| yesbot | **`master` local 1 commit à frente da `origin/master`** | 🔴 **novo, medido em 22/08** — `7c535ee feat(autopost): lote de 22/08 na grade padrão + conserta o contador de ações da CTA`. A `origin/master` é a fonte que o PM2 reseta em prod: **enquanto não for pushado, não está no ar** |
| yesbot | **`template-staging` está 2 commits à frente do `master`** | 🔴 **a prod está atrás do staging** — inclui `fa55553 fix(autopost): ledger colapsa em uma linha`. Promoção pendente |
| yesbot | `feat/system-user-tokens` | 🔴 **17 commits fora** — UI self-service de System User + guardrail de página ativa em >1 usuário |
| yesbot | `fix/a3-clique-broadcast` | 🔴 **6 commits fora** — ingestão de clique do rotador; o próprio doc diz "o que falta para ligar" |
| yesbot | `fix/guard-disco-e-teste-rollback` | 🔴 2 commits — guard de disco não protegia instalação nova + teste do kill-switch |
| yesbot | `fix/migration-order` | 🔴 1 commit — **cria tabelas antes dos `ADD COLUMN`** (evita `ER_NO_SUCH_TABLE` em banco novo). Encosta direto na Tarefa 1.1, que acrescenta coluna |
| yesbot | `feat/autopost-janela-upload` | 🟡 2 commits, **só design/plano** da janela noturna de upload — nunca implementada |

⚠️ **A `fix/migration-order` importa para a Fase 1.** A Tarefa 1.1 acrescenta `fb_story_id` à lista
de `COLUMN_MIGRATIONS`. Se a ordem de migração estiver quebrada em algum ambiente, a coluna nova é
justamente o tipo de coisa que falha lá. Conferir essa branch **antes** de executar a 1.1.

### Documentação que mente (a corrigir na Fase 0)

Não é doc velha por idade — é doc que afirma o contrário do que foi medido.

| Documento | O que afirma | O que é |
|---|---|---|
| `ESTUDO-LEGENDAS-2026-08-21.md` (de **hoje**) | §1 "Superfície: **Instagram Reels**" | é **Facebook** |
| idem | §1.1 "temos **três** caminhos de legenda" | são **quatro** (falta o `montar_manifesto.py`) |
| idem | §6 "**falta a fonte de métrica** do nosso lado" | a fonte existe; falta a **junção** (video_id ≠ story_id) |
| idem | §6 "a dobra do **Instagram** … ~125 chars" | plataforma errada; a régua do Facebook é 155 |
| `HANDOFF.md` (15/08) | "GSD follow-ups: **TODOS FEITOS**" | os arquivos seguem em `.planning/todos/pending/` → Tarefa **0.3** |
| `HANDOFF.md` | trata a validação do 010 como dependente de "dado de engajamento do **Instagram**" | plataforma errada, e a Fase 1 resolve sem depender de terceiro |
| `~/projects/yesbot/BACKLOG.md` | item do Botcake: "**0 via `comment`**, 67.970 via `scan`" (15/07) | em agosto: **9.815 via `comment`**. O caminho nativo deixou de ser código morto — a premissa do item mudou |
| `docs/plans/README.md` | descreve convenção | não é índice de estado → Tarefa **0.1** |

**Regra adotada:** doc superada **não se apaga e não se reescreve em silêncio** — ganha uma nota de
correção no topo apontando para quem a superou. Foi assim que o `CLAUDE.md` sobreviveu a três
correções de webhook sem perder o histórico do erro.

### rotador e autoblog

| Repo | Item | Estado |
|---|---|---|
| autoblog | branch `feat/ingest-rotador` | 🔴 **5 commits fora da `main`** |
| autoblog | schedule de geração de artigos | ⏸️ **pausado desde mai/2026** — aguarda definição de cadência editorial |
| rotador | `sub` ausente nos cliques de **broadcast** | 🟡 o trabalho é no **yesbot** (re-submeter template), com a armadilha do `utility_not_approved` mapeada |
| rotador | plano `2026-08-12-zerar-pendencias.md` | 🟡 em `yes/rotador/docs/superpowers/plans/` — fora do escopo deste plano |
| brain | `projects/prompt-factory/` desatualizado (2 arquivos, README de **26/06**) | 🔴 → Tarefa **0.6** |

### Esteira (`ESTEIRA-COMPARATIVO-2026-08-19.md`)

| | Item | Estado |
|---|---|---|
| P1 | Classificar erro permanente na publicação | 🟡 |
| P2 | Higienizador | ✅ (falta automação) |
| P3 | Publicação automática do manifesto (hoje é download no browser + upload à mão no Drive) | 🔴 → ver 💡 **B** abaixo |
| P4, P5 | (ver §6 do comparativo) | 🟡 |
| P6 | Retorno por `code` | ✅ absorvido pela **Fase 1** |
| D1 | Destino dos 378 GB de `business` | ⚪ cópia confirmada por amostragem; falta conferência de volume/idade |
| D3 | Ordem da fila P1..P6 | ✅ este plano responde: Fase 1 primeiro |

---

## 💡 Não planejado — as duas evoluções levantadas pelo Alex (21/08)

Ainda **sem desenho**. Entram aqui para virar tarefa depois de discutidas, não para serem
codadas agora.

### A. Identidade de arquivo por hash, antes e depois da higienização

**O problema, verificado no script real:** `higienizar.sh` **não calcula hash nenhum**. Ele
preserva o nome e acrescenta `_h<timestamp>` — e timestamp **não é identidade de conteúdo**:
rodar o mesmo arquivo duas vezes gera dois nomes diferentes, e não existe forma de provar que um
arquivo publicado é a higienização de um original específico. O plano PF-6 previa `sha256` para
idempotência; a implementação usou o timestamp.

**A ideia do Alex:** gravar o **sha256 antes e depois**, e usar isso como controle. O que ganha:

1. **Idempotência de verdade** — não re-higieniza o que já passou (hoje só o nome protege).
2. **Cadeia de custódia completa:** `sha256(original)` → `sha256(higienizado)` → `file_name`
   publicado → `fb_story_id` → comentários → leads. Fecha o elo que a Fase 1 abre.
3. **Resolve o ponto cego dos 476 posts** — hoje só os 647 `c_<id>` ligam ao PocketBase; com hash
   do original, qualquer arquivo volta à sua origem mesmo sem o código no nome.
4. **Detecta reuso e perda** — o mesmo vídeo publicado duas vezes vira o mesmo hash de origem.

**A decidir antes de virar tarefa:** onde o par de hashes é gravado (coluna nova em
`yb_autopost_items`? arquivo `.sha` ao lado? tabela própria?), se o nome do arquivo passa a
**conter** o hash curto em vez do timestamp, e o que fazer com os 1.123 já publicados
(recalcular o hash do que ainda existe em disco é possível; do que não existe, não).

### B. Legenda fora do JSON — direto no banco, ou forma mais eficiente

**O problema:** a legenda faz um caminho de papel. O prompt-factory gera `legenda-<data>.json`
como **download no browser** (`Blob` + `<a download>` em `src/lib/exportUtils.js`); alguém leva o
arquivo à mão para a pasta do Google Drive; o yesbot varre a pasta, lê o JSON e grava a legenda em
`yb_autopost_items.caption`. **É o único ponto de contato entre os dois sistemas, e é manual.**

Isso é a causa de três coisas que já nos morderam: a bomba de manifesto (PF-7 — qualquer `.json`
na pasta é lido), o export de imagem inválido que só se descobre lá na frente (PF-9), e a legenda
que sai do browser materializada com a doutrina da aba aberta (memória
`legenda-materializada-no-browser`).

**A decidir antes de virar tarefa:** o yesbot lê do PocketBase direto? O prompt-factory publica no
yesbot por API (`POST /api/autopost/items`)? Ou o manifesto continua existindo, mas escrito por
código em vez de download? Se a legenda passar a viver só no banco, some o formato de transporte —
e some junto a chance de mandar o arquivo errado. **Encosta na P3 da esteira** ("publicação
automática do manifesto"), que já tinha essa direção, e **mataria a PF-7 de raiz** em vez de
remendá-la.

---

## A operação inteira — rotador, autoblog e onde este plano se encaixa

Este plano cobre um pedaço. O funil completo tem mais duas peças que **não** são do prompt-factory
e que precisam estar no mapa para o trabalho nelas não virar ruído.

```
prompt-factory → vídeo → higienização (morgana) → autopost (yesbot) → Facebook
                                                         ↓ comentário
                                                    DM (yesbot)
                                                         ↓ link
                                                  ROTADOR (historiaclara.com)
                                                         ↓ destino
                                                  AUTOBLOG (WordPress)
```

### Rotador — encurtador/rotacionador de links próprio

**Papel:** protege o link de destino (o destino real nunca vai exposto na Meta), rotaciona entre
destinos, encurta e **é a nossa fonte de dado de tráfego**.

| | Medido |
|---|---|
| Onde | produção em `historiaclara.com`, painel em `/painel` |
| Fonte | `~/projects/yes/rotador` · ADR [`0004-l4-dominio-rotador`](../../brain/decisions/) |
| Escala (20/08) | **10 slugs ativos, 35 destinos**, 100% dos links do yesbot apontando para cá |
| Tráfego | **8.411 cliques acumulados, 3.980 na semana** |
| Atribuição por pessoa | **117 de 802 cliques (24h) carregam `sub`** — ~15%, **todos** de comment→DM |
| Cano de volta | `READ_TOKEN` desde 19/08; o A3 do yesbot puxa `GET /api/clicks` — **1.092 cliques na primeira janela** |

**O buraco conhecido:** nenhum clique de **broadcast** carrega `sub`. Os 39 templates com
`sub={{1}}` aprovado estão na página *El Caballero*, que é justamente a única que **não** dispara
broadcast; as 8 páginas que carregam ~107k envios/48h têm URL estática na Meta. **O trabalho é no
yesbot, não no rotador** — e a armadilha está mapeada: entre o `DELETE` e a nova aprovação a página
fica sem template e a campanha aborta com `utility_not_approved`.

🔗 **Onde encosta neste plano:** o rotador mede **clique**; a Fase 1 mede **lead**. São dois
estágios do mesmo funil e ambos já resolvem por pessoa (`sub` lá, `commenter_id` aqui). Depois da
Fase 1, dá para ligar **legenda → comentário → lead → clique → destino** de ponta a ponta. Nenhuma
tarefa deste plano depende do rotador; a leitura conjunta é o ganho.

### Autoblog — motor de blogs (destino do funil)

| | Medido |
|---|---|
| Papel | gera artigos WordPress para os blogs de destino |
| Fonte / infra | `~/projects/autoblog` · druska (Coolify), Python + Docker Compose, multi-LLM |
| Destinos | `app.realconsulte.com` (principal, broadcasts jrnetwork) e `app.yourgoodnews.info` (BotCake) |
| Estado | ⏸️ **schedule pausado desde mai/2026**, aguardando definição de cadência editorial. Os artigos existentes seguem sendo destino dos slugs |
| Integração | `feat(publisher): registra o link no rotador após publicar` (Task C2) — já em `main` |
| 🔴 Débito | branch **`feat/ingest-rotador` com 5 commits fora da `main`** |

### 🧠 O plano central já existe: `~/projects/brain`

Não precisamos criar um — precisamos **usar** o que está de pé e atualizado (último commit 20/08):

```
brain/
├── decisions/     ADRs numerados (0001..0006) — inclui a do domínio do rotador
├── domains/       frentes de negócio
├── projects/      autoblog · rotador · prompt-factory · yesbot · jrnetwork · …
├── shared/        o que é reusado por vários projetos
├── index.md       índice humano
└── SESSION_CONTEXT.md   handoff entre sessões (cobre 18→20/08)
```

**E é aqui que está o ruído.** Comparando o que cada projeto mantém lá:

| Projeto | Arquivos no brain | Último commit |
|---|---:|---|
| yesbot | 33 | 20/08 |
| rotador | 6 (backlog, runbook, handoff, script) | 13/08 |
| autoblog | 2 | 15/08 |
| **prompt-factory** | **2** | **16/08** — e o `README.md` diz "Atualizado: 2026-06-26" |

O README do prompt-factory no brain tem **dois meses** e não menciona doutrina de legenda, esteira,
atribuição ou qualquer coisa das últimas semanas. Todo o conhecimento que produzimos de 18 a 21/08
ficou **dentro** do repo, invisível para quem olha a operação de cima. **É esse o ruído.**

### E o padrão de "doc validada" também já existe

`~/projects/yesbot/docs/ESTADO.md` (32 KB, atualizado hoje às 22:41) abre assim:

> *"Esta é a ÚNICA documentação de estado válida. Handoffs, specs e planos em `docs/superpowers/`
> descrevem como uma entrega foi feita e continuam valendo como histórico. Memórias e planos fora
> do repo não são fonte de estado — se divergirem daqui, daqui é que vale.*
> ***Regra de uso: nada entra nesta tabela sem o comando que prova.***"

É exatamente o que o Alex pediu: **doc nova validada, doc velha arquivada.** O prompt-factory não
tem esse arquivo — tem o `HANDOFF.md`, que acabamos de provar que mente em três pontos. As Tarefas
0.5 e 0.6 corrigem isso adotando o padrão que já funciona no repo ao lado, em vez de inventar outro.

---

## Cobertura: o que do inventário NÃO tem fase (e por quê)

Checagem de completude do plano — todo item 🔴/🟡 do inventário ou está numa fase, ou está aqui
com motivo. Sem terceira opção.

| Item do inventário | Onde está | Motivo |
|---|---|---|
| PF-5, PF-7, PF-8, automação da higienização | **Fase 5** | — |
| PF-9 | **Fase 4.1** | é o bloqueio da fase |
| PF-6, P2, P6, A/B do 010, item 6 do estudo | ✅/absorvidos | ver "Removido de propósito" |
| Branches não mergeadas do prompt-factory, push da `main` | **Fase 0.4** | higiene, não muda comportamento |
| Docs que mentem | **Fase 0.5** | idem |
| `.planning/todos/pending/29` e `/30` | **Fase 0.3** | idem |
| `__pycache__`, arquivos soltos na raiz | **Fase 0.2** + Decisão 4 | idem |
| 💡 hash de arquivo, 💡 legenda fora do JSON | **sem fase** | 🟡 **de propósito: falta spec.** São as duas frentes que entram no ciclo de especificação a seguir |
| 🔴 **yesbot: retry de Reel com versão errada** | **sem fase** | outro repo, outro ciclo de release. **Mas é bug medido em 40/40 publicações** — precisa de dono e data, não de silêncio |
| 🔴 **yesbot: `/data-deletion` sem verificação de identidade** | **sem fase** | idem — risco de privacidade, decisão do Alex |
| 🔴 **yesbot: 6 branches não mergeadas** (incl. `template-staging` à frente do `master`) | **sem fase** | mergear é decisão de produto no host de maior risco da esteira, não higiene |
| 🔴 autoblog `feat/ingest-rotador`, schedule pausado | **sem fase** | outro repo, outra frente — listado para não ficar invisível |
| 🟡 rotador: `sub` no broadcast, plano de zerar pendências | **sem fase** | o trabalho é no yesbot/rotador; a leitura conjunta com a Fase 1 é o ganho |
| 🔴 brain desatualizado | **Fase 0.6** | é o ruído que o Alex apontou |
| ⚪ 001 tag-gating, click-through, G-2, MODEL-04, D1, P1/P4/P5 | **sem fase** | parqueados por decisão registrada; nenhum bloqueia as Fases 0–5 |

**A conclusão honesta:** este plano cobre a esteira de **geração e medição de legenda**. Ele **não**
cobre o débito do yesbot como produto — e isso não é lacuna acidental, é fronteira. O que não podia
ficar era o débito do yesbot **invisível**, e agora ele está listado com medição.

---

## Framework de especificação (o ciclo a partir daqui)

Antes de escrever spec, fica registrado **como** se escreve, para não inventarmos um formato por
frente.

**O ciclo é o do superpowers, e ele já está instalado:**

```
brainstorming  →  spec escrita  →  auto-revisão  →  Alex revisa  →  writing-plans  →  execução
```

1. **Classificar antes de perguntar** — o `brainstorming` obriga a dizer em voz alta qual dos três
   caminhos é: **Spike** (pergunta de viabilidade, resposta é um achado, sem doc), **Bounded**
   (mudança pequena em fluxo que já existe — design em 3 parágrafos no chat, sem arquivo) ou
   **Architectural** (subsistema novo ou mudança de interface — spec escrita). Na dúvida entre
   dois, **pega o mais pesado**; a escalada é de mão única.
2. **Portão de aprovação** — nada de implementação antes do "pode ir" do Alex. O portão não
   diminui com o tamanho da tarefa; o que diminui é a cerimônia.
3. **Auto-revisão da spec** — varredura de placeholder, contradição, ambiguidade e escopo antes
   de mostrar. O skill traz um prompt de revisor próprio (`spec-document-reviewer-prompt.md`).
4. **Só então `writing-plans`** — o plano cita a spec no cabeçalho (`**Spec:**`) e argumenta a
   partir dela; os dois viajam juntos.

**Classificação já atribuída às duas frentes 💡:**

| Frente | Caminho | Por quê |
|---|---|---|
| **A — identidade por hash** | **Architectural** | muda o contrato de identidade de arquivo entre três sistemas (higienizador, autopost, atribuição) e mexe em dado já publicado |
| **B — legenda fora do JSON** | **Architectural** | troca a interface entre os dois repos; hoje é arquivo + Drive + mão |

**Onde a spec mora — DECIDIDO (Alex, 21/08): separada dos planos.**

E a forma certa de separar não é inventar um diretório: é **adotar a convenção que os outros repos
da operação já usam**. `~/projects/yes/rotador` guarda planos em `docs/superpowers/plans/` e o
yesbot guarda runbooks em `docs/superpowers/runbooks/` — que é também o default do skill. O
prompt-factory é o único fora do padrão, com `docs/plans/`.

| tipo | onde | por quê |
|---|---|---|
| **spec** | `docs/superpowers/specs/YYYY-MM-DD-<topico>-design.md` | default do skill **e** convenção dos outros repos |
| **plano** | `docs/plans/` (fica onde está) | 78 arquivos de histórico; mover agora é churn sem ganho |
| **estado** | `docs/ESTADO.md` | fonte única validada (Tarefa 0.5) |
| **histórico** | `docs/plans/archive/` | superado, nunca fonte de verdade |

Assim a spec nasce já no padrão da casa, e o `README.md` da Tarefa 0.1 indexa os quatro.

---

## Removido de propósito (com motivo)

Não é esquecimento — é decisão registrada.

| O que | Por que sai |
|---|---|
| **A/B do plano 010** (fala como legenda, 20 posts `quote`) | ✅ **resolvido pela Fase 1, não pela espera**: com lead por `code`, a hipótese fica medível **retroativamente** sobre os 1.500 posts que já saíram nesse formato. A janela original fechou em 13/08 sem coleta e sem controle — continuar esperando nunca produziria resposta |
| **Item 6 do estudo de legendas** — desenho fatorial em blocos (CTA fixo por bloco de 25) | era atribuição por inferência; a Fase 1 dá atribuição direta por post. Trocaria variedade por nada |
| **Comparação "colega × nosso" por dia** (8,69 × 4,98 leads/post) | **rótulos errados** (os `NNN_*` são nossos vídeos higienizados) **e** confundida por tempo e por acúmulo de alcance. Descartada — ver o Mapa do estado real |
| **`HOOK_MAX = 110`** como valor a implantar | régua do feed do **Instagram**. O candidato passa a ser **155** (dobra do Facebook, usada pelo `montar_manifesto.py`), e mesmo ele **entra como hipótese a testar**, não como constante a adotar |
| **Repo `~/projects/higienizador`** previsto na PF-6 | nunca precisou existir: o script vive em `yesbot/scripts/higienizar.sh` e roda em morgana |
| **Fundir a geração dentro do yesbot** | recusado com fundamento em `ESTEIRA-COMPARATIVO-2026-08-19.md` §3 (custo, raio de explosão, cadências opostas) |

---

## Decisões pendentes (precisam do Alex, não são tarefas)

1. **Backfill das 2.436 legendas antigas em prod.** Seguem com CTA multi-ação e gancho longo.
   Corrigir é PATCH por registro (o `code` `c_<id>` permite, sem refazer lote). Só faz sentido
   **depois** da Fase 3 — hoje não se sabe para qual forma corrigir.
2. **Trocar "Instagram" por "Facebook" nos 7 pontos do motor** (`api/server.js` 298, 499, 580, 622,
   777, 890, 1035 + os marcadores em `src/lib/exportUtils.js`). É correção de fato errado, **mas
   muda o texto que o modelo gera** — deve entrar como mudança medida na Fase 3, nunca como `sed`.
3. **Aplicar a migration da Tarefa 2.5** em staging e prod.
4. **Arquivos sem versionar na raiz do repo** (`AGENTS.md`, `DESPACHO-PF1.md`, `.context/`,
   `docs/PERSONAGEM_SOL_GATINHA_PSICOLOGA_2026-08-05.md`, `scripts/__pycache__/`): entram, saem ou
   viram `.gitignore`? O `__pycache__` deveria ser `.gitignore` de qualquer forma.
5. **Ligar o revisor (5.2) antes ou depois da Fase 3?** Ligá-lo antes muda o texto que sai — e
   portanto contamina a medição em curso. Recomendação: **depois**, ou ligado só em staging.

---

## Verificação final da Fase 1 (o critério de aceite deste plano)

```bash
# 1. a juncao fecha
ssh root@82.197.65.46 'cd /var/www/yesbot && set -a && . ./.env && set +a && \
 mysql -u"$DATABASE_USER" -p"$DATABASE_PASSWORD" "$DATABASE_NAME" -e "
 SELECT COUNT(*) FROM yb_autopost_items i WHERE i.fb_story_id IS NOT NULL
   AND EXISTS (SELECT 1 FROM yb_comment_automation_logs l WHERE l.post_id=i.fb_story_id);"'
# esperado: > 200

# 2. o relatorio existe e tem lead por code
head -3 docs/plans/evidence/lead-report-*.tsv
# esperado: colunas code / leads_d7 / leads_d14 preenchidas

# 3. nada quebrou dos dois lados
for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done
python3 -m pytest scripts/__tests__ -q
cd ~/projects/yesbot && npx vitest run
```

**A prova de que o objetivo foi atingido:** conseguir responder, com número, "esta legenda deu
quantos leads" — a pergunta que hoje não tem resposta.
