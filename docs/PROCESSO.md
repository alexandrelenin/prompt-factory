# O PROCESSO — modelo da operação, em três níveis

> **O que este documento é:** a descrição do **processo** — o que a operação faz, em que ordem, e
> o que cada etapa precisa para funcionar. Não é plano, não é backlog, não é estado de sistema.
> É a base de onde saem requisitos, PRD e especificação.
>
> **Três níveis, de propósito.** O nível 1 e o 2 descrevem a operação de qualquer tamanho; só o
> nível 3 fala das nossas máquinas e dos nossos números — e é o único que envelhece.
>
> | Nível | O que descreve | Envelhece quando |
> |---|---|---|
> | **1 · Etapas** ([`processo/N1-etapas.mmd`](processo/N1-etapas.mmd)) | o modelo: 7 etapas + 2 trilhas de apoio | o negócio muda |
> | **2 · Passos** ([`processo/N2-passos.mmd`](processo/N2-passos.mmd)) | o que precisa acontecer dentro de cada etapa | o jeito de operar muda |
> | **3 · Instância** ([`processo/N3-instancia-hoje.mmd`](processo/N3-instancia-hoje.mmd)) | quem faz cada passo hoje, em que máquina, com que número | trocamos de host, app ou volume |
>
> **Como foi levantado:** lendo os sistemas rodando em 2026-08-22 — banco de produção do yesbot,
> PocketBase, Graph API do Facebook, SQLite do rotador e do autoblog, API de receita do
> `metrics.yesmonetize.network`, quatro hosts e os repos. **Nenhum documento foi usado como
> fonte.** Toda linha do nível 3 tem a evidência ao lado.
>
> **A prosa é a fonte; os diagramas são a vista.** Corrigiu um `.mmd`? A correção precisa vir para
> a seção correspondente aqui.
>
> **Fontes de estado (não repetir aqui):** [`../docs/ESTADO.md`](ESTADO.md) e
> `~/projects/yesbot/docs/ESTADO.md`.

---

## 1. O modelo, em uma frase

**Conteúdo vira audiência; audiência vira lead; lead vira visita; visita vira anúncio.** O ciclo só
existe se, antes dele, houver uma propriedade habilitada a monetizar — e só melhora se, depois
dele, alguém medir e realimentar a pauta.

```
        A · HABILITAR (uma vez por propriedade)
                       │
   B produzir → C distribuir → D capturar → E relacionar → F levar → G monetizar
                       │                                                   │
                       └──────────  H · medir e atribuir  ─────────────────┘
                                    I · governar (atravessa tudo)
```

**Duas condições que decidem se o ciclo funciona:**

1. **A publicação precisa gerar interação.** Sem interação pública não há captura — o ciclo para
   em C e nada do que vem depois acontece.
2. **Cada etapa precisa carregar o identificador da anterior.** Sem isso o ciclo roda, mas ninguém
   sabe o que deu certo — e a pauta volta a ser decidida por opinião.

Hoje **as duas estão quebradas**: a esteira publica com uma identidade que não gera comentário
(§4), e a corrente de identificadores só foi costurada até o meio (§9).

---

## 2. Etapa A — habilitar a monetização

> **No modelo:** antes de qualquer post existir, é preciso ter onde a visita virar dinheiro.
> Feito uma vez por propriedade, não a cada lote.

| Passo | O que é | Como está hoje |
|---|---|---|
| **A1** | ter conta de anúncio | **GAM do Weuker** (ele é o dono; todos os parceiros rodam nele e ele repassa o faturamento menos a comissão) + **AdSense próprio** do Alex |
| **A2** | ter a propriedade | `app.realconsulte.com` e `app.yourgoodnews.info` **são do Alex**. `realconsulte.com` e `usa.realconsulte.com` **não são** — embora apareçam na mesma conta de publisher |
| **A3** | aprovar a propriedade na rede | feito: 3 sites ativos, status `otimizando` |
| **A4** | instalar as tags | `app.realconsulte.com` carrega a **cascata AdOps** (`adops.yesbooster.app/api/core.js`); `app.yourgoodnews.info` roda **GAM puro** |
| **A5** | configurar a estratégia de preço | cascata: piso começa em 800 e cai 22% a cada não-preenchimento, até 10 tentativas, mais rewarded e offerwall. **Só no site que usa o motor dele** |
| **A6** | ligar a fonte de artigos | 🔵 **cumprido e pausado por decisão.** O estoque de artigos foi escrito pelo autoblog **e pelo Alex, à mão**; a operação está agora na fase de lead, então a geração não roda. O banco vazio é do ambiente de staging, não prova de que o papel não foi cumprido |
| **A7** | ligar a medição de receita | ✅ **API de leitura**, `metrics.yesmonetize.network` — chave criada em 22/08 |

**Evidência:** `GET /api/v1/sites` e `/api/v1/revenue/by-site` do metrics · HTML servido pelos dois
destinos · `data/publishers.json` do AdOps · banco do autoblog.

### A receita que a chave enxerga — e de quem ela é

⚠️ **Correção do Alex, 22/08: "não tenho anúncio nenhum; você deve estar olhando coisa do
Weuker."** Ele está certo, e o erro foi meu: eu li a API e chamei o número de "nossa receita" sem
verificar de quem é a conta. **A conta é do publisher `Pr Junior`**, com os três domínios
`realconsulte`. O que segue é o que a chave mostra, não o que entra para nós:

| | `app.realconsulte.com` | outros 2 sites da conta |
|---|---:|---:|
| Receita no mês | US$ 185,41 | US$ 0,003 |
| Impressões | 9.671 | 6 |
| eCPM | US$ 19,17 | — |
| CTR | 14,9% | — |

**O que sabemos do nosso lado, medido no `ads.txt` público:** `app.yourgoodnews.info` declara
`google.com, pub-2245596624036768, DIRECT` e serve a tag do Google. Ou seja, **há inventário
declarado no domínio que é do Alex** — quanto rende e para qual conta cai, nenhuma fonte que eu
tenha acesso responde.

⚠️ **O eCPM está caindo enquanto as impressões sobem:** ~US$ 27–33 entre 9 e 13/08, ~US$ 10–14
entre 20 e 22/08. Fica registrado como observação, não como diagnóstico.

⚠️ **Este número não é a receita inteira da operação** — o AdSense do `app.yourgoodnews.info` não
está nesta API. Os outros dois domínios da conta **não são receita do Alex** (confirmado por ele
em 22/08); aparecem no mesmo publisher, e isso não muda o dono.

### Cadência: passo pausado não é passo quebrado

Correção do Alex, 22/08 — e ela vale para o modelo, não só para o dado. As etapas **A** e **G**
rodam **por onda**: escreve-se um estoque de artigos, habilita-se uma propriedade, e aquilo fica
parado até a próxima onda. As etapas **B a F** rodam **a cada lote**. Um passo episódico parado
entre ondas é funcionamento normal — só é falha quando a onda seguinte devia ter começado e não
começou.

---

## 3. Etapa B — produzir o conteúdo

> **No modelo:** transformar uma pauta em um lote pronto para publicar — mídia, texto e o código
> que vai permitir reconhecer esse post lá na frente.

| Passo | O que é | Como está hoje |
|---|---|---|
| **B1** | definir a pauta | ✋ pessoa, escrevendo à mão num bloco `LOTE` dentro de um script Python |
| **B2** | gerar o prompt do vídeo | ⚙️ **prompt-factory** — 3.640 prompts gerados |
| **B3** | gerar o vídeo | ✋ pessoa cola no Flow/Veo3 (**844** de 3.640 chegaram lá; **105** viraram vídeo) — **ou** usa o acervo do Weuker, que é o que está no ar |
| **B4** | gerar a legenda e o CTA | ✋ hoje são **frases prontas do Weuker**, cortadas e remontadas à mão. **O sistema deveria fazer** — os dois caminhos do prompt-factory existem e estão parados |
| **B5** | higienizar a mídia | ✋ pessoa dispara por SSH — 102 vídeos, 0 falhas, **sem cron, sem trava de concorrência e sem validação da saída** |
| **B6** | empacotar o lote | ✋ pessoa roda dois scripts: monta o `.json` e sobe para o Drive |

**Cinco dos seis passos dependem de uma pessoa a cada lote.** E o único automático (B2) produz
para uma gaveta: três quartos do que ele gera nunca virou vídeo.

⚠️ **Risco do desenho atual:** a pasta do Drive trata **qualquer** `.json` como manifesto — o
filtro é só a extensão.

---

## 4. Etapa C — distribuir

> **No modelo:** escolher quem assina, colocar na grade, publicar e **guardar o identificador do
> post** — que é o que liga esta etapa a todas as seguintes.

| Passo | Como está hoje |
|---|---|
| **C1 · identidade** | 🔴 **System User** — a identidade que não gera comentário |
| **C2 · grade** | ⚙️ 5 por página/dia, janela 08h–22h, espaçamento 60 min, jitter ±25 min |
| **C3 · aprovação** | ⚙️ grade de aprovação no app |
| **C4 · publicar** | ⚙️ publicação direta, ~15 s entre o slot e o post no ar · **40/dia, 1.147 no total, todos reel** |
| **C5 · registrar o id** | 🔴 grava o **id do vídeo**, e o comentário chega pelo **id do post** — a costura foi feita em 22/08, por fora do caminho de publicação |

### 🔴 O ponto onde o processo morre

Um teste de 18–20/08 publicou 123 reels variando **só quem assina a chamada** — mesmo conteúdo,
mesmas páginas, mesmos horários. O resultado nunca tinha sido fechado, porque o teste também
gravou o id do vídeo. **Resolvido pela Graph em 22/08:**

| Identidade | Quem assina | Posts | Comentários | Média |
|---|---|---:|---:|---:|
| **OAUTH** | a Solange, pelo app de mensageria | 67 | **6.914** | **103,2** |
| **SOLANGE** | a Solange, pelo app de publicação | 37 | 473 | 12,8 |
| **System User** | robô do Business — *o que a esteira usa* | 19 | **0** | **0,0** |

E a esteira, que publica sempre como System User: **1 post com comentário em 1.147.**

### ⚠️ O que NÃO se deve concluir daqui (correção do Alex, 22/08)

*"Sua informação sobre comentários está erradíssima — se olhar no Face tem milhares. Pensa um
pouco: só tem lead se comentar."* **Ele está certo, e a frase que eu escrevi estava errada.** As
páginas têm milhares de comentários — 12.407 leads em agosto provam isso sozinhos. O que é zero
não são "os nossos comentários": é **o que a esteira gera**.

Remedido na Graph em 22/08, para não depender do log da automação:

| Medição | Resultado |
|---|---|
| 40 posts recentes da esteira, comentários e reações direto na Graph | **0 e 0**, em 40 de 40 |
| últimos 25 posts da página 280, somando tudo | **545 comentários** |
| quantos desses 545 estavam em post da esteira | **0** |
| posts de fora, mesma página, mesmos dias | de 6 a 102 comentários cada |

Os dois tipos de post são **estruturalmente idênticos** na Graph: `is_published=true`,
`is_hidden=false`, `privacy=EVERYONE`, `status_type=added_video`, ambos reels. A diferença não
está no post.

### O alcance, medido — e a correção de um erro meu

Eu havia escrito que não dava para medir alcance por falta de `read_insights`. **Falso** — isso
veio de um doc desatualizado. O `debug_token` mostra que o page token tem
`read_insights`, e o próprio yesbot já tem a rota que usa (`/api/analytics/reels`). Medido em
22/08, comparando posts da **mesma página, dos mesmos dias** (20 e 21/08):

| | mediana de `fb_reels_total_plays` | comentários |
|---|---:|---:|
| publicados **pela esteira** (n=5) | **79** | **0** |
| publicados **por fora** (n=22) | **792** | **733** |

**O post da esteira é distribuído** — a hipótese "não sai do lugar" está descartada. Mas alcança
**10× menos**. E o efeito não é só alcance: o melhor post da esteira teve **876 plays e 0
comentários**, enquanto posts de fora com ~800 plays tiveram 13 a 15. Nos dois níveis — quanto
entrega e quanto converte — o caminho da esteira perde.

Como os posts "de fora" desses dias são, em boa parte, os do teste de identidade (mesmo acervo,
mesma página, publicados um por minuto pelo script), a comparação é entre **os mesmos vídeos
assinados por identidades diferentes**. É o resultado mais forte que temos, e ele diz que a
identidade afeta **a distribuição**, não só o engajamento.

> **Consequência que se mantém:** os ~12.400 leads de agosto **não vieram da esteira** — vieram de
> posts publicados por fora, à mão, durante a semana em que a geração saiu do app. Trocar a
> identidade mexe no código de maior risco da operação; nada foi alterado.

---

## 5. Etapa D — capturar a audiência

| Passo | Como está hoje |
|---|---|
| **D1 · detectar** | ⚙️ **qualquer** comentário em **qualquer** post da página |
| **D2 · responder em público** | ⚪ desligado |
| **D3 · convidar para o privado** | ⚙️ DM com botão de opt-in **"▶️ RECIBIR AHORA"** |
| **D4 · registrar o lead** | ⚙️ **12.407 leads em agosto** — 92% por comentário, 6% por messenger. Base de 66.522, com 10.670 inscritos ativos |

**É a única etapa inteira que não depende de pessoa nenhuma.**

---

## 6. Etapa E — relacionar

| Passo | Como está hoje |
|---|---|
| **E1 · segmentar** | ⚙️ por página — 8 ativas |
| **E2 · mensagem permitida** | ⚙️ 351 templates UTILITY aprovados |
| **E3 · disparar** | ⚙️ 6× por dia por página — 48 disparos, **~55 mil mensagens entregues/dia** |
| **E4 · falha e retry** | 🔴 lista de erros transitórios curta demais; **bug de retry medido em 40 de 40 publicações** |

---

## 7. Etapa F — levar ao destino

| Passo | Como está hoje |
|---|---|
| **F1 · link rastreável** | 🟡 o identificador do lead chega em **4,5%** dos cliques (era 1,4% em 18/08 — está melhorando) |
| **F2 · rotear** | ⚙️ rotador próprio, 18 slugs e 66 destinos ativos, com peso e verificação |
| **F3 · registrar o clique** | ⚙️ **~600 cliques/dia**, 9.846 acumulados |

---

## 8. Etapa G — monetizar o destino

| Passo | Como está hoje |
|---|---|
| **G1 · servir o artigo** | ⚙️ WordPress nos dois destinos |
| **G2 · leiloar o espaço** | ⚙️ ~500 impressões/dia · cascata só no site que usa o motor do Weuker |
| **G3 · formato extra** | ⚙️ rewarded e offerwall — **só em `app.realconsulte.com`** |
| **G4 · apurar** | 🟣 apuração na conta do Weuker; chega para nós **repassada**, e agora também pela API de leitura |

---

## 9. Etapas H e I — medir e governar

### H · medir e atribuir

| Passo | Como está hoje |
|---|---|
| **H1 · costurar identificadores** | 🟡 post↔lead **costurado em 22/08**; clique↔receita **não existe** |
| **H2 · saúde de cada etapa** | 🔴 espalhada por 4 hosts e 3 bancos |
| *a tela que já existe* | `/dashboard/analytics` mostra, **por página e só dos últimos 7 dias**, plays · alcance · tempo médio · curtidas · comentários · compartilhamentos. Lê ao vivo da Graph, guarda 30 min em memória e **não persiste nada** — janela fixa no código (`since = agora − 7 dias`, `period_days: 7`), e só posts com vídeo entram. 🐛 **Bug confirmado em 22/08:** Alcance e Tempo aparecem `0` porque a Meta devolve a mesma métrica repetida (períodos diferentes, o primeiro é o real) e o código monta um `Map` por nome — **o último, que é 0, sobrescreve o primeiro**. No post de exemplo o valor real era 651 pessoas únicas e 15,1 s. Correção: preservar a primeira ocorrência (`src/app/api/analytics/reels/route.ts`, dois pontos) |
| *por que não havia dado de comentário* | O yesbot registra só o comentário **que a automação processou** (`yb_comment_automation_logs` é log de evento, não censo por post): post com zero comentário simplesmente não gera linha. A capacidade de contar existe — `/api/ranking/snapshot` busca `likes.summary` e `comments.summary`, e `/api/analytics/reels` busca plays — mas **nunca rodou**: `yb_ranking_snapshots` e `yb_ranking_periods` estão com **0 linhas**, e a tela de reels é sob demanda, com cache em memória de 30 min, sem persistir nada. **O app sabe ler; nada nunca guardou.** |
| **H3 · superfície única** | 🔴 **não existe** — é o painel pedido em 22/08 (§11) |
| **H4 · decidir com o número** | 🔴 não acontece: a pauta volta a ser decidida por opinião |

### I · governar

| Passo | Como está hoje |
|---|---|
| **I1 · contas e identidades** | 9 páginas, 2 apps de Facebook, 3 identidades de publicação |
| **I2 · tokens** | renovação manual; um token de usuária permanente |
| **I3 · limites da plataforma** | janela de 24h da mensagem, cota do app, anti-spam da Meta |
| **I4 · backup** | banco do yesbot em cron diário |

---

## 10. O funil inteiro, com o dinheiro no fim (agosto)

| Etapa | Volume |
|---|---:|
| posts publicados pela esteira | 1.147 |
| comentários que a esteira gerou | **~0** |
| leads captados (de posts fora da esteira) | 12.407 |
| mensagens entregues | ~1,2 milhão |
| cliques no rotador | ~14.700 |
| impressões e receita | **não medidas do nosso lado** |

> A linha da receita fica em branco de propósito. A única API a que temos leitura é de outra
> conta (§2), e o `yourgoodnews` — que é o domínio do Alex — não tem nenhuma medição ligada.
> **Este é o buraco que o painel do §11 existe para tapar:** hoje a operação inteira é medível até
> o clique, e cega a partir dali.

---

## 11. Requisito já declarado pelo Alex (22/08)

### 11.1 — Painel único de gestão da operação

> *"preciso ter uma tela de dashboard ou um app de gestão geral, que busca dados dos servidores e
> apps para monitoramento, incluindo os dados do GAM que eu tiver a chave."*

**Por que ele nasce:** os dados existem e a superfície não. Para responder "a operação foi bem
hoje?" é preciso abrir 4 hosts, 3 bancos, a Graph, o SQLite do rotador e a API de receita.
**Falta superfície, não fonte.**

| Fonte | O que traz | Onde está |
|---|---|---|
| MariaDB do yesbot | posts, leads, entrega, comentários | `82.197.65.46` |
| PocketBase | prompts, legendas, o que virou vídeo | Contabo |
| SQLite do rotador | cliques e atribuição por lead | Contabo |
| Graph API | comentários e alcance por post | Meta |
| morgana | fila e resultado da higienização | morgana |
| Coolify / PM2 | o que está de pé e em que versão | 4 hosts |
| metrics do Weuker | receita da conta dele — **referência, não a nossa** | API de leitura ✅ |
| **conta de anúncio do Alex** | **a receita que é nossa** | ⚠️ **sem integração — e é a que falta** |
| autoblog | artigos publicados no destino | druska |

Fica como **requisito**, não como tarefa — o desenho (app novo, tela dentro de um produto
existente, ou relatório) é decisão da spec.

---

## 12. O que eu NÃO sei — e preciso que você corrija

1. **Como leio a receita da sua conta?** Confirmado por você: o `pub` que estiver no
   `app.realconsulte.com` ou no `app.yourgoodnews.info` é seu — logo `pub-2245596624036768`
   (declarado no `ads.txt` do yourgoodnews) é seu. Falta o acesso de leitura: sem ele a etapa G
   segue sem número **nosso**, e a meta (RPM? sessão? clique?) segue sem régua.
2. **Quem faz cada passo.** Marquei "pessoa" em nove passos. É você em todos? Existe funcionário?
   O que é do Weuker no processo — o acervo de vídeo e as falas são dele.
3. **De onde deve vir o vídeo daqui pra frente** — do prompt-factory ou do acervo?
4. **A publicação deve mudar de identidade?** Está medido que System User não gera comentário.
5. **Onde a higienização deve morar** — script, app próprio, ou dentro de um produto existente?
6. **Que passos existem sem sistema** e por isso eu não vi — negociação com as páginas, moderação,
   suporte a quem responde a DM, compra e aprovação de novos blogs.
7. **Por que a operação de referência desautomatizou** legenda e prompt de vídeo, voltando a fazer
   no ChatGPT à mão. Antes de automatizarmos do nosso jeito, vale entender a escolha dele.

---

## 13. Resumo — onde está a pessoa, onde está a máquina

| Etapa | Passos | Roda sozinho | Pessoa a cada lote | Pausado por decisão | Quebrado / não existe |
|---|---:|---:|---:|---:|---:|
| A · habilitar | 7 | 4 | 2 | 1 | — |
| B · produzir | 6 | 1 | 5 | — | — |
| C · distribuir | 5 | 3 | — | — | 2 |
| D · capturar | 4 | 3 | — | — | 1 |
| E · relacionar | 4 | 3 | — | — | 1 |
| F · levar ao destino | 3 | 3 | — | — | — |
| G · monetizar | 4 | 3 | — | — | 1 |
| H · medir | 4 | — | — | — | 4 |
| I · governar | 4 | 1 | 2 | — | 1 |
| **total** | **41** | **21** | **9** | **1** | **10** |

**O padrão que a tabela mostra:** a metade de baixo do ciclo (capturar, relacionar, levar,
monetizar) roda sozinha e bem. A metade de cima (produzir e distribuir) é feita à mão a cada lote
— e a trilha que fecharia o ciclo, **medir**, não existe em nenhum passo: é a única etapa com
zero na coluna "roda sozinho".
