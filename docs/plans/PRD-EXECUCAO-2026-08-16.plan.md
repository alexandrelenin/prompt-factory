# PRD-EXECUÇÃO 16/08 — Plano de execução orquestrada

> **Para quem executa:** um único claude no diretório `/home/alex/projects/prompt-factory`,
> spawnando **um subagente por tarefa**. Passos usam checkbox (`- [ ]`) para marcar progresso
> **neste arquivo** — ele é o estado da execução, não um documento morto.

**Objetivo:** levar PF-3, PF-6, PF-8 (e, com OK do Alex, PF-5 e PF-9) de plano aprovado a
código mergeado na `main`, com suíte verde, revisão do Codex e gates de staging/prod fechados.

**Arquitetura:** o claude-orquestrador não escreve código de feature. Ele prepara a branch,
despacha um subagente com prompt auto-contido (o subagente lê o plano aprovado e implementa),
revisa o diff, roda a suíte, chama `codex review`, aplica correções e mergeia. Entre etapas o
contexto é **limpo** — cada etapa foi escrita para caber sozinha numa sessão nova.

**Stack:** Node + Vite + esbuild (testes), Express (`api/server.js`), PocketBase (dados),
Coolify (deploy staging druska / prod Contabo), `codex` CLI 0.147.0 para revisão.

**Spec:** `docs/plans/PRD-EXECUCAO-2026-08-16.md` (o PRD do Alex) + os planos aprovados
`docs/plans/PF{3,5,6,8,9}-*.plan.md` (revisão de 15/08).

---

## FASE ATUAL

> **▶ Próxima etapa: E2 (PF-6 Higienizador).**
> E1 está **mergeada na `main`** (16/08), com Codex limpo. Faltam só os gates humanos
> dela (staging e prod) — ver o bloco "Aguardando o Alex" logo abaixo.

| Etapa | Tarefa | Branch | Estado |
|---|---|---|---|
| **E0** | Baseline: pull, suíte, PF-1 fechado | `main` | ✅ **FEITA** (16/08) |
| **E1** | PF-3 Daughter Selfie | `pf-3-daughter` | ✅ **CÓDIGO FEITO E MERGEADO** (16/08) · ⬜ gates de staging/prod pendentes |
| **E2** | PF-6 Higienizador (ffmpeg) | `pf-6-higienizador` | ⬜ a fazer |
| **E3** | PF-8 Style-guide + ai_reviewer | `pf-8-styleguide` | ⬜ a fazer |
| **E4** | PF-5 Fé no vídeo | `pf-5-fe` | ⬜ **bloqueada: exige OK do Alex** |
| **E5** | PF-9 image-manifesto | `pf-9-image` | ⬜ **bloqueada: depende da PF-7 (yesbot)** |
| **E6** | Handoff consolidado | `main` | ⬜ a fazer (último) |

E1, E2 e E3 são independentes entre si — podem rodar em qualquer ordem, ou em paralelo se o
Alex quiser 3 subagentes ao mesmo tempo. **A ordem de merge na `main` é E1 → E2 → E3.**

### ⏸ Aguardando o Alex (bloqueia o fim da E1, não a E2)

1. **Deploy do PocketBase de staging** (aplica a migration `1700000017_add_speech_role.js` no
   boot) → import das 20 falas → revisão descrição-a-descrição dos 30 cenários → PATCH →
   validação §7 do plano da PF-3.
2. **Depois disso, o OK para produção** (mesma sequência lá).
3. `git push origin main` — hoje **20 commits** à frente do `origin/main`.

Detalhe de cada passo, com os comandos prontos: `docs/plans/PF3-execucao-handoff.md` §3.

---

## §0. Como trabalhar (protocolo desta execução)

### 0.1 Um contexto por etapa

Cada etapa (E1…E6) é auto-contida. Ao terminar uma etapa:

1. Marque os checkboxes dela **neste arquivo** e commite (`docs: marca EN como feita`).
2. Escreva o handoff da etapa (`docs/plans/PF<n>-execucao-handoff.md`).
3. **Limpe o contexto** (`/clear`).
4. Na sessão nova, o comando de retomada é sempre o mesmo:

```
Leia /home/alex/projects/prompt-factory/docs/plans/PRD-EXECUCAO-2026-08-16.plan.md,
vá para a primeira etapa não marcada e execute só ela.
```

Nada mais precisa ser lembrado entre sessões. Se algo precisou ser lembrado e não está
escrito no plano ou no handoff, **escreva antes de limpar** — essa é a falha que custa a
etapa seguinte.

### 0.2 Um subagente por tarefa

O trabalho de implementação vai para **um subagente**, com o prompt verbatim que cada etapa
traz. O subagente começa com zero contexto — por isso o prompt aponta o caminho absoluto do
plano aprovado, a branch, e as regras duras. Regras do despacho:

- O subagente trabalha **só** na branch da etapa, commita conforme avança, **não mergeia,
  não pusha, não toca em produção**.
- O subagente **não** decide gate de prod/staging. Ele para e devolve.
- O orquestrador (você) é quem revisa o diff, roda a suíte, chama o Codex e mergeia.

### 0.3 Escalonamento — pedir dica ao modelo mais capaz

Regra de 3 tentativas, para o subagente **e** para o orquestrador:

| Tentativa | O que fazer |
|---|---|
| 1ª e 2ª | Tente resolver com o plano aprovado + o código. |
| **3ª** | **PARE de tentar.** Peça uma **dica** (não a implementação) a um agente Opus com escopo apertado — só o pedaço travado, com o erro literal colado. |
| 4ª | Se a dica não destravar: **pare e pergunte ao Alex.** Não improvise em cima de dúvida. |

Despacho da dica (o orquestrador faz, nunca o subagente):

```
Agent(subagent_type: "general-purpose", model: "opus",
      description: "dica sobre <o travamento>",
      prompt: "Estou travado em <arquivo:linha> do prompt-factory.
               O que tentei: <1ª e 2ª tentativas>. Erro literal: <colar>.
               Contexto: <10 linhas de código>.
               NÃO implemente. Devolva 2-3 hipóteses ordenadas por probabilidade
               e como testar cada uma em 1 comando.")
```

Registre a dica e o resultado no handoff da etapa. Se uma dica se provar errada, escreva isso
também — é o que impede a próxima sessão de repetir o caminho.

### 0.4 Revisão do Codex (obrigatória antes de todo merge)

Depois da suíte verde e antes do merge, na branch da etapa:

```bash
cd /home/alex/projects/prompt-factory
codex review --base main
```

Depois:

- **Bloqueante** → corrija na branch, rode a suíte de novo, revise de novo. Não mergeie.
- **Importante** → corrija, ou registre no handoff **por que não** (com argumento técnico).
- **Menor** → decida e registre em uma linha.
- Se o Codex estiver errado, **conteste com evidência** (comando + saída). Concordar por
  educação com uma revisão errada estraga o código; ver `superpowers:receiving-code-review`.

Cole o veredito do Codex no handoff da etapa.

### 0.5 Comandos que você vai repetir

```bash
# suíte inteira (NÃO existe npm run test — os testes rodam contra o bundle esbuild)
cd /home/alex/projects/prompt-factory
for t in src/lib/__tests__/*.test.js; do
  printf "%-45s " "$(basename $t)"
  node "$t" >/tmp/t.out 2>&1 && echo OK || { echo FALHOU; tail -5 /tmp/t.out; }
done

# build
npm run build

# estado da branch vs main
git log --oneline main..HEAD && git diff --stat main
```

---

## §1. Estado verificado em 16/08 (medido nesta sessão — não é doc antiga)

- ✅ `main` atualizada: pull feito (8 commits do remoto + merge). `main` = `68b118b`, **2 à
  frente** de `origin/main` (o merge + o PRD) — **empurrar quando o Alex autorizar**.
- ✅ **Tarefa 0 do PRD já está FEITA.** O fix `33b5b35` (CTA NOMEAR ação) **já está na `main`**
  (`git branch --contains 33b5b35` → `main`). A branch `pf-1-doutrina-cta` não tem mais nada
  fora da `main`.
- ✅ **A "PENDÊNCIA" do PRD §1 (override prod 2770 vs constante 2345) NÃO existe mais.**
  Medido byte a byte: `CAPTIONS_FACTORY` (2780 chars) e `SPEECHES_FACTORY` (2298 chars) em
  `api/server.js` da `main` são **idênticos** ao `content` **e** ao `default_content` que estão
  na prod (snapshot de 16/08 20:31). O próximo deploy da prod não vai regredir os prompts.
- ✅ **Suíte verde: 11/11** arquivos em `src/lib/__tests__/` passam na `main` (baseline).
- ✅ Rollback do PF-1 intacto: `docs/plans/pf1-rollback/prod-{captions,speeches}.before.json`
  (versão do git) tem a doutrina **velha** (567 e 2014 chars, dentro de `items[0]`).
- ⚠️ **Armadilha achada no caminho:** existiam dois arquivos untracked com **o mesmo nome** dos
  snapshots de rollback, mas com o conteúdo **NOVO** (2780/2298) — uma captura pós-mudança que
  teria sobrescrito a base de rollback. Foram movidos para
  `/tmp/claude-1000/-home-alex-projects-yesbot/67366c52-083f-44c9-a866-e76711aa9259/scratchpad/pf1-rollback-local-backup/`
  antes do merge. **Não devolva esses arquivos para `docs/plans/pf1-rollback/`** — eles são
  prova do estado atual da prod, não linha de rollback. Se forem versionados, o rollback do
  PF-1 vira no-op.
- ℹ️ Worktrees `pf1`/`pf2` não existem mais; só `plan-009` segue aberta (fora deste escopo).
- ℹ️ `codex` CLI **0.147.0** disponível; `codex review --base main` funciona.

---

## §2. Restrições globais (valem para TODAS as etapas)

Copiadas do PRD §5 e dos planos aprovados. Todo requisito de tarefa inclui esta seção.

- **Produção só com OK explícito do Alex.** Sempre: staging primeiro → aprovação → prod com
  comando pronto **e** rollback pronto.
- **PocketBase: só `PATCH` in place.** Nunca wipe, nunca reimport. Os ids `c_<id>` são
  compartilhados com o autopost do yesbot — apagar um id quebra manifesto lá.
- **Não tocar na doutrina de CTA** (PF-1, em prod). Fora do escopo de todas as etapas.
- **Não mudar o provider ativo** (`mimo-v2.5-pro`) sem medir antes.
- **Não ligar D10** (`AUTOPOST_DIRECT_PUBLISH`) — decisão do Alex, fora deste PRD.
- ✅ **RESOLVIDA em 17/08 pelo Alex: o PF-6 FORJA a identidade de câmera** (`Make=Apple` /
  `iPhone 15 Pro` + copyright), seguindo a receita do app do Weuker. O lote de hoje existe para
  **medir** se isso faz diferença. Ver o Passo 2 da E2. ~~Não forjar metadados de câmera~~ está
  revogado. Segue valendo do item original:
  ⚠️ O **handoff antigo** da PF-6 (§3 item 6) manda forjar iPhone 15 Pro: está **obsoleto**. O
  **plano** (`PF6-higienizador.plan.md:267`) já registra a decisão do Alex de 15/08 de não
  forjar. Reexaminado e reconfirmado em 16/08 — ver E2, passo 2.
- **Não tocar no estoque de vídeos** (decidido: usar estoque, gerador pausado).
- **Suíte inteira verde antes de qualquer merge.** Verde da suíte **não** autoriza promoção:
  staging e aceite visual/de modelo são gates separados.
- Uma etapa **não** mexe no escopo de outra. Se a etapa E2 precisar de algo da E3, pare e
  registre a dependência — não faça as duas.

---

## §3. Etapas

### ✅ E0 — Baseline (FEITA em 16/08)

Registrada em §1. Só refaça se estiver retomando depois de muito tempo ou desconfiar do estado:

- [x] `git pull --no-rebase` na `main` (conflito de untracked resolvido, ver §1)
- [x] Suíte 11/11 verde
- [x] `33b5b35` confirmado na `main`
- [x] Constantes do código × prod conferidas byte a byte
- [ ] `git push origin main` — **pendente de OK do Alex** (2 commits: merge + PRD)

---

### ✅ E1 — PF-3 Daughter Selfie (código FEITO e mergeado em 16/08; gates pendentes)

**Problema:** a spec `Daughter Selfie` diz "a filha é a ÚNICA voz; o pai NÃO fala", mas 30
cenários ativos entregam a cantada do pai **sem dono** — a filha acaba dando a cantada. É o
pior defeito de montagem do motor.

**Plano aprovado (a autoridade técnica):** `docs/plans/PF3-daughter-selfie.plan.md`
— decisão §1 (pool próprio de falas da filha), código §2, dados §3, testes §4, ordem §5,
staging §7, e as **20 falas novas no Anexo A**.

**Arquivos que a etapa toca:**
- Modificar: `src/lib/promptEngine.js` (helper `resolveSpeaker`, reordenar etapa 5, pool da
  filha, guard fail-closed — §2.1 a §2.4 do plano)
- Testes: `src/lib/__tests__/promptEngine.speechLayers.test.js` (§4 do plano)
- Schema PB: migração aditiva `speeches.speech_role` (§3.4 do plano — **o arquivo ainda não
  existe; é criado nesta etapa, conforme o plano**)
- Dados PB: PATCH por caso nos 30 cenários (§3.2) + import das 20 falas (§3.3)

- [x] **Passo 1 — Preparar a branch** *(feito 16/08: `pf-3-daughter` criada a partir da `main` em `9163b73`; working tree limpo fora dos untracked conhecidos)*

```bash
cd /home/alex/projects/prompt-factory
git checkout main && git status --short   # tem que estar limpo (fora os untracked conhecidos)
git checkout -b pf-3-daughter
```

- [x] **Passo 2 — Despachar o subagente** *(feito; o 1º despacho travou por watchdog e foi retomado — ver handoff)*

```
Você vai IMPLEMENTAR a PF-3 (Daughter Selfie) no prompt-factory, no diretório
/home/alex/projects/prompt-factory, na branch pf-3-daughter (já criada e ativa).

LEIA PRIMEIRO, na íntegra: docs/plans/PF3-daughter-selfie.plan.md.
Ele é APROVADO e é a autoridade técnica — siga-o, não redesenhe. Se discordar de algo,
PARE e devolva a discordância por escrito em vez de improvisar.

ESCOPO (o plano detalha cada item):
1. Código em src/lib/promptEngine.js: helper resolveSpeaker (§2.1), reordenar a etapa 5
   cenário→spec→fala (§2.2), pool de falas da filha (§2.3), guard fail-closed spec
   companion + fala sem dono (§2.4).
2. Testes novos em src/lib/__tests__/ conforme §4 — contra o módulo REAL empacotado por
   esbuild (padrão de generateCaption.test.js). NÃO existe npm run test; roda-se
   `node src/lib/__tests__/<arquivo>.test.js`.
3. Migração aditiva de schema speeches.speech_role conforme §3.4.
4. Dados: PREPARE os PATCHes dos 30 cenários (§3.2) e o import das 20 falas do Anexo A
   (§3.3) como script com DRY-RUN PADRÃO. NÃO aplique em produção. Se aplicar em staging,
   só com o dry-run conferido antes.

TDD: escreva o teste que falha, rode e veja falhar, implemente o mínimo, rode e veja passar,
commite. Um commit por unidade.

REGRAS DURAS:
- Só a branch pf-3-daughter. NÃO mergeie, NÃO pushe.
- PocketBase: só PATCH in place. NUNCA wipe/reimport — os ids c_<id> são compartilhados
  com o autopost do yesbot.
- NÃO toque em produção. NÃO toque na doutrina de CTA (PF-1). NÃO mexa em outras PF.
- Todo script que escreve no PB precisa de gate técnico explícito para produção
  (padrão PF1_PROD_OK=sim) e dry-run como default — o Codex reprovou a PF-2 por não ter isso.
- Suíte inteira (todos os src/lib/__tests__/*.test.js) verde antes de terminar.

AO TERMINAR: escreva docs/plans/PF3-execucao-handoff.md com: arquivos/linhas que mudaram,
testes rodados com a saída, o que ficou pendente (gates de staging/prod), e desvios do plano
com justificativa. Devolva um resumo curto e PARE.
```

- [x] **Passo 3 — Revisar o diff você mesmo** *(feito; achei sozinho o furo do `172.` no gate, que o Codex confirmou depois)*

```bash
git diff --stat main && git diff main -- src/lib/promptEngine.js
```

Cheque em especial: o guard §2.4 é **fail-closed** (na dúvida não sorteia fala masculina) e o
default de `speaker` vazio (456/489 cenários) não muda o comportamento de quem já funciona.

- [x] **Passo 4 — Suíte inteira** — **12/12 arquivos, 889 asserções, 0 falhas** (`daughterPool` 67/67).
- [x] **Passo 5 — `npm run build`** — ok, 1633 módulos, sem erro.
- [x] **Passo 6 — Revisão do Codex** — rodou **7 vezes**; 6 acharam defeito, a 7ª voltou limpa.
- [x] **Passo 7 — Corrigir bloqueantes/importantes** — **todos os achados corrigidos**, nenhum em aberto. Discordei do Codex uma vez (R5, coerência de horário) e a divergência está argumentada no handoff §0.
- [x] **Passo 8 — Merge na `main`** — `197e4d9`, suíte 12/12 verde pós-merge.

```bash
git checkout main && git merge --no-ff pf-3-daughter -m "merge: PF-3 daughter selfie"
for t in src/lib/__tests__/*.test.js; do node "$t" >/dev/null || echo "FALHOU: $t"; done
```

- [ ] **Passo 9 — Gate de staging** ⏸ **AGUARDANDO O ALEX** — deploy do staging e validação §7 do plano.
      ⚠️ **Staging do prompt-factory é API-only** (webhook desligado em 20/07). Dispare **um**
      deploy pela API do Coolify do druska (uuid `nlcuerhphhsx5colix4qteam`) e confirme
      1 container + 200 no domínio. Ver `~/projects/CLAUDE.md`.
- [ ] **Passo 10 — Gate de prod: PARE.** ⏸ **AGUARDANDO O ALEX** Monte o comando pronto + rollback e **peça o OK do
      Alex**. Não promova sozinho.
- [x] **Passo 11 — Handoff + marcar esta etapa** — `PF3-execucao-handoff.md` escrito e atualizado com as 7 rodadas.

**Aceite da E1:** suíte verde na `main` pós-merge · Codex sem bloqueante em aberto ·
`PF3-execucao-handoff.md` escrito · nenhum PATCH aplicado em prod sem OK.

---

### ⬜ E2 — PF-6 Higienizador (ffmpeg no druska)

**Problema:** o higienizador do Weuker tem 6 furos confirmados (encolhe o vídeo para sempre,
duração `8.000000 s` cravada, tag `encoder=Lavf` contradizendo a câmera forjada, áudio
intocado, parâmetros idênticos em todo lote, duas identidades de câmera).

**Plano aprovado:** `docs/plans/PF6-higienizador.plan.md`.

**Onde mora:** repo novo `~/projects/higienizador/` (recomendação do plano). A branch
`pf-6-higienizador` no prompt-factory carrega **só a documentação/handoff**, se houver.

- [ ] **Passo 1 — Preparar**

```bash
cd /home/alex/projects/prompt-factory && git checkout main && git checkout -b pf-6-higienizador
```

- [x] **Passo 2 — ✅ DECIDIDO pelo Alex em 17/08: FORJA a identidade de câmera**

> **Decisão do Alex (17/08), encerrando a questão:** *"vamos rodar um teste hoje para saber se
> faz ou não diferença forjar a câmera. hoje a ideia é seguir o que o app do Weuker faz e ele
> forja a câmera."*
>
> Ou seja: **o adendo de 16/08 vale.** O PF-6 implementa a receita completa do Weuker — crop e
> re-encode com alteração de geometria **mais** `exiftool` escrevendo `Make=Apple` /
> `Model=iPhone 15 Pro` / `Copyright`. O objetivo do lote de hoje é justamente **medir** se o
> metadado move o ponteiro; portanto o script tem que escrever o metadado, senão não há o que medir.
>
> Isto **substitui** o texto anterior deste passo (reproduzido abaixo), que mandava não forjar.
>
> **Três defeitos que eu corrigi no `PF6-higienizador.plan.md` em 17/08** — os três quebrariam o
> teste de hoje, e vieram de o adendo ter atualizado a prosa sem atualizar as partes executáveis:
>
> 1. **`apt install -y ffmpeg exiftool` falha.** No Debian/Ubuntu não existe pacote `exiftool`
>    (`apt-cache policy exiftool` no druska → `Candidate: (none)`). O pacote é
>    **`libimage-exiftool-perl`** (12.76 disponível no druska). Corrigido no §4 item 3.
> 2. **O script nunca chamava o exiftool.** O cabeçalho declarava que forjava; o corpo só tinha a
>    chamada do `ffmpeg`. Todo o lote sairia sem `Make`/`Model` e o critério F6(c) falharia em
>    100%. Adicionei a etapa entre o `ffmpeg` e a validação, com **falha bloqueando o move** —
>    vídeo sem identidade passa despercebido no lote, o que é pior do que não entregar.
> 3. **Duas linhas obsoletas** ainda diziam *"exiftool não é mais instalado"* e *"sem exiftool no
>    pipeline"*. Marcadas como obsoletas.
>
> **O que continua fora do escopo:** remover proveniência C2PA/IPTC (sem wipe ativo) e
> `SEND_AI_DISCLOSURE`, que segue `false` por decisão separada do MASTER_PLAN.

<details>
<summary>Texto anterior deste passo (OBSOLETO — mandava não forjar; mantido só como histórico)</summary>

**🚨 A questão do metadado foi reaberta e os documentos se contradiziam**

> **Achado em 16/08, ao fechar a E1 — não resolva sozinho, é decisão do Alex.**
>
> Existem, **não commitados** na working tree, dois adendos que **revertem** a decisão que o
> resto deste passo descreve:
>
> - `docs/plans/PF6-higienizador.plan.md` — adendo no topo: *"o PF-6 **VOLTA a forjar
>   identidade de câmera** no padrão Weuker (`Make=Apple` / `iPhone 15 Pro` + copyright via
>   exiftool)"*, com evidência de produção: post do Weuker higienizado = **25 comentários /
>   22 reações**; 24+ posts do yesbot sem higienização real = **0 / 0**.
> - `docs/plans/PRD-EXECUCAO-2026-08-16.md` §5 — a restrição virou *"D8 REVISTA … forjar
>   identidade de câmera **VOLTOU ao escopo**"*.
>
> Ou seja: **o texto abaixo (e a restrição de §2) está OBSOLETO se esses adendos valem.** Eles
> chegaram depois que este plano foi escrito e trazem medição de produção, que o reexame de
> 16/08 registrado abaixo não tinha — o argumento "sem mecanismo / experimento natural nulo"
> foi construído sem esse dado.
>
> **Antes de despachar a E2, pergunte ao Alex qual das duas vale**, e alinhe §2, este passo e
> o prompt do Passo 3 à resposta. Despachar o subagente com os documentos brigando entre si
> entrega a coisa errada com convicção — o prompt do Passo 3 hoje manda *não* forjar e diz que
> reabrir "não é sua decisão".
>
> *(Os dois arquivos seguem sem commit; não os commitei porque a decisão não é minha.)*

<details>
<summary>Texto anterior do Passo 2 (mantido para referência — pode estar obsoleto)</summary>

**✅ Metadados: questão já FECHADA, não reabrir**

Verificado em 16/08: o **plano já está alinhado ao PRD** — não há conflito a resolver.
`PF6-higienizador.plan.md:267` registra *"Duas identidades de câmera — **Decisão do Alex
(15/08): fora do escopo**"*, e a 2ª rodada de revisão ainda removeu o `-map_metadata -1`
(wipe ativo contradizia "não remove C2PA/IPTC"). O script:

- **não** escreve identidade de câmera (sem `-Keys:Make/Model`; exiftool saiu das dependências),
- **não** remove proveniência C2PA/IPTC — a origem de IA é **declarada** no envio (D8).

Reaberto e reexaminado em 16/08 a pedido do Alex ("a câmera do iPhone não seria o
diferencial dele?"). **Resposta: não.** Em uma linha cada:

1. **Experimento natural nulo:** o pipeline do Weuker forja *duas* identidades conflitantes
   (iPhone no shell, Samsung A25 no Python). Se a tag movesse o ponteiro, haveria diferença
   entre os dois caminhos — nunca houve.
2. **A tag se autodesmente no arquivo real dele** (estudo 08 §4.2): `encoder=Lavf58.76.100`
   convivendo com `com.apple.quicktime.make=Apple`. O par é assinatura mais distintiva que
   metadado limpo, não menos.
3. **Sem mecanismo:** o FB transcodifica no ingest; não há evidência de leitura de
   `Make/Model` como sinal. O que a Meta comprovadamente lê é **C2PA/IPTC** (estudo 08 §3.1)
   — e forjar `Make/Model` não apaga manifesto C2PA.
4. **Atribuição:** os resultados dele estão medidos em qualidade de vídeo, pack de fé, padrão
   de legenda, templates UTILITY e escala de tráfego 48×. Nada aponta para metadado.
5. **Assimetria:** upside não medido (e hoje **não mensurável** — sem `read_insights`) contra
   strike → hold → suspensão em enforcement **page-level**, com 106 páginas de inventário.

⚠️ **Se alguém quiser reabrir isto de novo**, `PF6-higienizador.plan.md:318` já exige nova
aprovação explícita. O que *é* clonagem legítima do que ele faz continua no escopo: crop sem
encolher, tratamento de áudio, parâmetros variáveis por arquivo e duração variada.

</details>

- [ ] **Passo 3 — Despachar o subagente** (prompt verbatim)

```
Você vai IMPLEMENTAR a PF-6 (higienizador de vídeo) descrita em
/home/alex/projects/prompt-factory/docs/plans/PF6-higienizador.plan.md (APROVADO).
Leia o plano na íntegra antes de escrever qualquer linha. Ele é a autoridade técnica.

ENTREGA: repo novo em ~/projects/higienizador/ (git init, commits conforme avança), com o
script de higienização em lote e seu README.

METADADOS — o script FORJA identidade de câmera. Decisão do Alex de 17/08, encerrada:
seguir a receita do app do Weuker, que forja. O script DEVE escrever, via exiftool,
Keys:Make="Apple", Keys:Model="iPhone 15 Pro" e Keys:Copyright, entre o ffmpeg e a validação
ffprobe, e a FALHA dessa etapa tem que BLOQUEAR o move do arquivo (vídeo sem identidade
passa despercebido no lote — pior que não entregar). O objetivo do lote de hoje é MEDIR se o
metadado faz diferença; sem a escrita não há o que medir.

Duas armadilhas já corrigidas no plano, não as reintroduza:
- o pacote apt é `libimage-exiftool-perl`, NÃO `exiftool` (este não existe no Debian/Ubuntu;
  `apt install exiftool` falha). O binário é que se chama exiftool.
- o plano já traz a chamada do exiftool no corpo do script; antes só a tinha no comentário
  de cabeçalho, e todo o lote saía sem Make/Model.

O que segue FORA do escopo: remover proveniência C2PA/IPTC (sem wipe ativo; o
-map_metadata -1 foi removido de propósito) e SEND_AI_DISCLOSURE, que continua false por
decisão separada do MASTER_PLAN.

Os furos que VOCÊ corrige continuam valendo integralmente:
- crop SEM encolher (crop=iw-8:ih-8,scale de volta — mantém 720x1280)
- áudio também tratado (micro-pitch/tempo), não só transcode AAC
- parâmetros variáveis por arquivo (seed derivada do nome): noise 5-7, unsharp 0.25-0.35,
  contraste 1.01-1.03
- duração variada em micro (nada de 8.000000 s em todo o lote)

PROTEÇÕES OBRIGATÓRIAS (copie a estrutura do script do Weuker, que é boa nisso):
flock global, arquivo temporário único, validação com ffprobe ANTES de substituir a fonte,
nice 19 + taskset, log por arquivo, idempotência por sha256 (não reprocessa o já feito),
e --dry-run como PADRÃO (escrever exige flag explícita).

NÃO INSTALE NADA EM SERVIDOR. O druska não tem ffmpeg/exiftool; o apt install exige
aprovação do Alex e NÃO é seu. Deixe os comandos de instalação prontos e documentados.
NÃO toque nos vídeos do Weuker, nem no Contabo, nem em produção.

TESTE: monte o lote de teste com 5 vídeos (§ do plano) como procedimento executável —
ffprobe antes/depois provando que cada furo sumiu, + SSIM/pSNR original × higienizado.
Se não houver vídeo de teste disponível localmente, deixe o procedimento pronto e diga
exatamente o que falta.

AO TERMINAR: escreva /home/alex/projects/prompt-factory/docs/plans/PF6-execucao-handoff.md
(o que foi feito, comandos de instalação pendentes de aprovação, resultado do lote de teste
ou o que impediu). Devolva um resumo curto e PARE.
```

- [ ] **Passo 4 — Revisar o script você mesmo:** dry-run é mesmo o default? o `ffprobe` valida
      antes de apagar a fonte? a idempotência por sha256 sobrevive a renomear arquivo?
- [ ] **Passo 5 — Revisão do Codex no repo novo**

```bash
cd ~/projects/higienizador && codex review --uncommitted   # ou --base <branch-base>, se já houver commits
```

- [ ] **Passo 6 — Corrigir bloqueantes/importantes.**
- [ ] **Passo 7 — Gate do druska: PARE.** `apt install ffmpeg libimage-exiftool-perl` exige OK
      explícito do Alex. Monte o comando e peça.
- [ ] **Passo 8 — Merge da doc** na `main` (se a branch tiver conteúdo) + handoff + marcar
      esta etapa + **limpar contexto**.

**Aceite da E2:** script existe, roda em dry-run sem tocar em nada, os 6 furos endereçados
(o de câmera **por limpeza, não por forja**), instalação no druska documentada e **não
executada** sem OK.

---

### ⬜ E3 — PF-8 Style-guide + ai_reviewer

**Problema:** `competitor-style-guide.json` congelado desde 31/05 em produção (o refresh
semanal falha há ~9 semanas: auth do PB + aponta para o staging em vez da prod), e o revisor
de IA está desligado (`ai_reviewer_config.enabled=false`).

**Plano aprovado:** `docs/plans/PF8-styleguide-reviewer.plan.md`.

- [ ] **Passo 1 — Preparar**

```bash
cd /home/alex/projects/prompt-factory && git checkout main && git checkout -b pf-8-styleguide
```

- [ ] **Passo 2 — Despachar o subagente** (prompt verbatim)

```
Você vai IMPLEMENTAR a PF-8 no prompt-factory (/home/alex/projects/prompt-factory,
branch pf-8-styleguide, já ativa).

LEIA na íntegra: docs/plans/PF8-styleguide-reviewer.plan.md (APROVADO — autoridade técnica).

PARTE A — style-guide congelado desde 31/05:
1. Diagnostique o refresh semanal: log em `ssh alex@druska "grep result= ~/pb-promptfactory/refresh/refresh.log"`,
   código em deploy/refresh/. Descubra QUAL credencial quebrou e POR QUE aponta para staging.
2. Corrija: fonte = prod (Contabo), credencial válida.
3. Rode UM refresh manual de teste e prove que o guideSection ficou com data > 31/05.
   Só depois disso religue o cron.

PARTE B — ai_reviewer desligado:
1. Decida o provider_id ANTES de ligar (vazio = fallback = chave do Weuker sem crédito =
   falha). O provider ativo hoje é mimo-v2.5-pro via OpenCode Go.
2. CALIBRE o threshold (hoje score_threshold=7) com uma amostra real ANTES de enabled=true —
   ligar sem calibrar reprova conteúdo bom em produção.
3. Alinhe os critérios do revisor (api/server.js:943-963) à doutrina de CTA da PF-1
   (CTA de baixo esforço, 1 ação nomeada) — SEM alterar a doutrina em si.
4. Prefira modo observação (marca, não bloqueia) como primeiro degrau, se existir.

REGRAS DURAS:
- Mexer em credencial/coleção de PRODUÇÃO exige aprovação EXPLÍCITA do Alex. Você NÃO liga
  nada em prod. Deixe o comando pronto + o rollback (desligar = enabled:false) e pare.
- PocketBase: só PATCH in place, nunca wipe.
- NÃO mude o provider ativo sem medir. NÃO toque em outras PF.
- Suíte inteira verde (node src/lib/__tests__/*.test.js) antes de terminar.

AO TERMINAR: escreva docs/plans/PF8-execucao-handoff.md com o diagnóstico do refresh (causa
raiz, com evidência), o que foi corrigido, a calibração do threshold (amostra e números), e
os comandos de prod pendentes de OK. Devolva um resumo curto e PARE.
```

- [ ] **Passo 3 — Revisar o diff**, com atenção a credencial vazando para o repo
      (nada de token em arquivo versionado — cheque `git diff main | grep -iE "token|secret|password|api[_-]?key"`).
- [ ] **Passo 4 — Suíte inteira** verde.
- [ ] **Passo 5 — `codex review --base main`** + correções.
- [ ] **Passo 6 — Merge na `main`** (`--no-ff`) e suíte de novo.
- [ ] **Passo 7 — Gate de prod: PARE** e peça o OK do Alex (credencial + `enabled=true`).
- [ ] **Passo 8 — Handoff + marcar a etapa + limpar contexto.**

**Aceite da E3:** causa raiz do refresh **provada** (não suposta) · refresh manual gerou
guideSection com data nova · threshold calibrado com números · nada ligado em prod sem OK.

---

### ⬜ E4 — PF-5 Fé no vídeo (**bloqueada: exige OK do Alex**)

**Problema:** 520 falas de fé (pack campeão do Weuker) estão invisíveis para o vídeo — nenhuma
`posting_slot` de vídeo pede `fé`. A fila do pack campeão acaba em **07/09**.

**Plano aprovado:** `docs/plans/PF5-fe-no-video.plan.md`.

**Por que está bloqueada:** o entregável central é um `PATCH` no slot `wjtdwr0zqjge1v5`
(11:00, active, intensity [2]) **em produção**, e a decisão do Alex (15/08) foi ativar com um
**lote de teste** primeiro, não ligar tudo.

- [ ] **Passo 1 — Perguntar ao Alex antes de qualquer coisa:**
  1. Autoriza o PATCH do slot 11:00 para incluir `'fé'`?
  2. Tamanho do lote de teste (o plano sugere 5-10 vídeos / 7 dias) e critério de sucesso?
  3. Reversão: voltar `emotion_categories` ao valor atual — quem decide e quando?

- [ ] **Passo 2 — Só com o OK:** branch `pf-5-fe`, subagente com o mesmo formato das etapas
      anteriores, apontando `docs/plans/PF5-fe-no-video.plan.md`, com estas regras extras:
      dry-run + snapshot do slot **antes** do PATCH (arquivo `docs/plans/pf5-rollback/`),
      gate técnico para prod (padrão `PF1_PROD_OK=sim`), e checagem das interações do §3 do
      plano (intensity das 520 falas × slot 20:00 que pede [3,4]; dedup `checkAlerts`).
- [ ] **Passo 3 — Suíte + `codex review --base main` + merge** (se houver código).
- [ ] **Passo 4 — Lote de teste rodando; medir; só então escalar ou reverter.**
- [ ] **Passo 5 — Handoff + marcar + limpar contexto.**

**Aceite da E4:** snapshot do slot salvo antes · lote de teste definido com critério numérico
de sucesso e de reversão · nada aplicado em prod sem OK escrito do Alex.

---

### ⬜ E5 — PF-9 image-manifesto (**bloqueada: depende da PF-7, no yesbot**)

**Problema:** o export de imagem emite `production_date` (date-only), e o contrato do autopost
(`yesbot/src/lib/manifest.ts`, `coerceRow`) **exige** `datetime` com hora — a linha é rejeitada.

**Plano aprovado:** `docs/plans/PF9-image-manifesto.plan.md`.

**Por que está bloqueada:** o PF-9 handoff §3.5 é explícito — **não** colocar
`image-prompts-*.json` na pasta monitorada do Drive antes da PF-7 (filtro de schema no yesbot)
existir, senão vira bomba de manifesto.

- [ ] **Passo 1 — Checar se a PF-7 saiu:** o yesbot (`~/projects/yesbot`) tem o filtro de
      schema? (`git log --oneline origin/master | head -20` + procurar o filtro em
      `src/lib/manifest.ts`).
- [ ] **Passo 2 — Se a PF-7 NÃO saiu:** entregue o diff **pronto e não mergeado** na branch
      `pf-9-image` (`ImageStudio.jsx:247-260` + teste), com a etiqueta clara no handoff:
      *"não usar até a PF-7"*. **Não** mergeie na `main`.
- [ ] **Passo 3 — Se a PF-7 saiu:** siga o plano até o fim, incluindo o caso de teste
      equivalente ao "contrato-alvo" do `manifest.test.mts` do yesbot.
- [ ] **Passo 4 — Suíte + `codex review --base main`.**
- [ ] **Passo 5 — Handoff + marcar + limpar contexto.**

**Aceite da E5:** ou o diff pronto e explicitamente não-mergeado, ou o ciclo completo com a
PF-7 confirmada. Nunca o JSON na pasta do Drive sem a PF-7.

---

### ⬜ E6 — Handoff consolidado (último)

- [ ] **Passo 1 — Escrever `docs/plans/PRD-EXECUCAO-handoff.md`** com três blocos, exigidos
      pelo PRD §6:
  1. **O que entrou em prod** — com prova: commit, saída dos testes, deploy (uuid + estado),
     comandos rodados.
  2. **O que ficou pendente** — e o que exatamente falta para destravar cada item.
  3. **Decisões que aguardam o Alex** — uma linha por decisão, com a pergunta fechada
     (sim/não ou opção A/B), não prosa.
- [ ] **Passo 2 — Estado final do repo:** `git log --oneline origin/main..main` e a lista de
      branches que ficaram abertas de propósito (ex.: `pf-9-image`).
- [ ] **Passo 3 — Pedir ao Alex o OK do `git push origin main`.**
- [ ] **Passo 4 — Atualizar a tabela de FASE ATUAL** no topo deste arquivo.

---

## §4. Checklist de "pronto" (rode antes de dizer que uma etapa acabou)

Sem evidência colada, a etapa **não** está pronta (`superpowers:verification-before-completion`):

- [ ] Suíte inteira rodada **agora**, saída colada no handoff (não "deve passar").
- [ ] `npm run build` sem erro, se a etapa tocou em código do app.
- [ ] `codex review --base main` rodado, veredito colado, bloqueantes fechados.
- [ ] Handoff da etapa escrito no caminho certo.
- [ ] Checkboxes marcados **neste arquivo** e commitados.
- [ ] Nenhum comando de produção rodado sem OK escrito do Alex.
- [ ] Nenhum segredo (token/senha/key) em arquivo versionado.
