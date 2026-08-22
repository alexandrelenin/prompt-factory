# O PROCESSO — mapa do que a operação faz hoje

> **O que este documento é:** a descrição do **processo**, atividade por atividade, do começo
> (decidir o que publicar) ao fim (o dinheiro). Não é plano, não é backlog, não é estado de
> sistema. Ele responde *"o que a operação faz, quem faz, e com o quê"* — e é a base de onde
> saem requisitos, PRD e especificação.
>
> **Como foi levantado:** lendo os sistemas rodando em 2026-08-22 (banco de produção do yesbot,
> PocketBase de produção, Graph API do Facebook, SQLite do rotador e do autoblog, hosts morgana /
> `82.197.65.46` / Contabo / druska, e os repos). **Nenhum documento foi usado como fonte** — só
> como pista a conferir. Toda linha tem a evidência ao lado.
>
> **Como usar:** o Alex corrige. O que estiver errado aqui está errado por eu ter inferido do
> sistema em vez de saber do processo — e é exatamente isso que precisa ser corrigido antes de
> qualquer requisito. Ver **§9 — o que eu não sei**.
>
> **Versão editável do mapa:** os diagramas em Mermaid estão em [`PROCESSO.mmd`](PROCESSO.mmd)
> (o fluxo do processo) e [`PROCESSO-APPS.mmd`](PROCESSO-APPS.mmd) (a divisão por app). Cole em
> `mermaid.live` ou no editor de sua preferência para corrigir. **Corrigiu o diagrama? Corrija
> também a seção correspondente aqui** — esta prosa é a fonte, o diagrama é a vista.
>
> **Fontes de estado (não repetir aqui):** `docs/ESTADO.md` (prompt-factory) e
> `~/projects/yesbot/docs/ESTADO.md` (yesbot).

---

## 1. O processo em uma frase

Publicamos reels em 9 páginas de Facebook em espanhol; quem comenta recebe uma DM automática e
vira lead; o lead recebe mensagens recorrentes com um link; o link passa por um rotador e cai
num site de artigos — e é lá que o tráfego vira dinheiro.

```
  DECIDIR       PRODUZIR         PREPARAR        PUBLICAR       CAPTURAR      NUTRIR      MONETIZAR
  o que sai  →  o vídeo      →   o post      →   no Facebook →  o lead    →   o lead  →   o clique
  (§2)          (§3)             (§4-§5)         (§6)           (§7)          (§8)        (§8.3)
```

**Volume medido hoje (22/08):** 40 posts/dia · ~12.400 leads captados em agosto ·
~55.000 mensagens/dia entregues · ~500–900 cliques/dia no rotador.

---

## 2. Etapa 1 — decidir o que sai

| Atividade | Quem faz | Como é hoje | Evidência |
|---|---|---|---|
| Definir as páginas e o público | pessoa | 9 páginas, 8 ligadas ao bot; público falante de espanhol, 40+, temas de relacionamento e fé | `yb_pages` (9 linhas, 8 com `bot_enabled=1`) |
| Definir persona / cenário / roupa / fala do vídeo | pessoa, no prompt-factory | catálogos no PocketBase: `personas`, `scenarios`, `outfits`, `speeches`, `technical_specs` | 25 coleções no PB de prod |
| Definir a grade horária | pessoa, por lote | 5 posts/página/dia, janela 08:00–22:00, espaçamento mínimo 60 min, jitter ±25 min | `yb_autopost_sources` id 8 (`per_day=5`, `window 08-22`, `min_spacing=60`) |
| Definir o tema/CTA do lote | pessoa, escrevendo no fonte | o bloco `LOTE` do `montar_manifesto.py` é editado a cada lote | `~/projects/yesbot/scripts/montar_manifesto.py` (`DIA = "2026-08-23"`) |

**Veredito:** decisão humana, a cada lote, sem contrato. Nada aqui é automático.

---

## 3. Etapa 2 — produzir o vídeo

Existem **dois caminhos**, e o que está no ar não é o nosso.

### 3.1 Caminho A — nosso (prompt-factory → Flow)

| Passo | Quem | O que produz |
|---|---|---|
| gerar o prompt Veo3 | app prompt-factory | registro em `generated_prompts` |
| copiar o prompt para o Google Flow | **pessoa, à mão** | marca `copied_for_flow_at` |
| gerar o vídeo no Flow / Veo3 | ferramenta externa | arquivo `.mp4` no computador |
| baixar e nomear | **pessoa, à mão** | arquivo solto |

**Funil medido no PocketBase de produção (22/08):** 3.640 prompts gerados → **844** copiados para
o Flow (23%) → 105 marcados `video_ready` → 805 `posted`. **2.730 prompts (75%) nunca saíram do
app.**

### 3.2 Caminho B — o que está no ar (acervo do colega)

Os lotes de agosto usam vídeos de um **acervo importado do Weuker**, numerados
`NNN_<hash>_<hash>.mp4`. As falas-base das legendas vêm do mesmo pacote (`COPIAR_500`).

**Evidência:** a pasta do autopost no Drive lista 57 arquivos, todos no padrão `NNN_hash_hash`;
o `montar_manifesto.py` declara a origem das falas (`010-falas-fe-weuker.json`, 521 falas;
`009-import-colega.draft.json`, 1.120 falas).

**Veredito:** a produção de vídeo **é externa e manual** nos dois caminhos. O caminho A está
praticamente parado; o B é o que alimenta a esteira.

---

## 4. Etapa 3 — higienizar o vídeo

Reencodar/alterar o arquivo para que ele não seja lido pela Meta como cópia do original.

| Item | Como é hoje | Evidência |
|---|---|---|
| Onde roda | **morgana**, em `~/higien/`, disparado à mão por SSH | `ssh morgana 'ls ~/higien'` — pastas `in`/`out`, `in2`/`out2`, `in3`/`out3` (uma por lote) |
| O que faz | crop 5% → scale lanczos → `eq`/`noise`/`unsharp` → reencode x264 → `exiftool` forjando `Apple/iPhone 15 Pro` | `scripts/higienizar.sh` (versionado no yesbot, byte a byte igual ao de morgana) |
| Volume | 102 vídeos, 0 falhas, em 3 rodadas (21–22/08) | logs `higien*.log` |
| Automação | **nenhuma** — sem cron, sem timer | `crontab -l` → 0 linhas; `systemctl list-timers` → 0 |
| Marca no arquivo | acrescenta `_h<timestamp>` ao nome | nomes na pasta do Drive |
| Implementação anterior | applet **PurifyMedia** (repo `alexandrelenin/PurifyMedia`, privado, React+Vite, saída na pasta `higieniz` do Drive) — só zerava metadado, pixel intacto | repo criado 21/08; `E10b` do ESTADO do yesbot |

**Veredito:** existe, funciona, roda numa máquina só, **é disparado por uma pessoa**, e **onde
essa capacidade deve morar ainda não está decidido** (script no repo do yesbot, app próprio, ou
dentro de um dos dois produtos).

---

## 5. Etapa 4 — preparar o post

### 5.1 Escrever a legenda

Quatro caminhos existem; **só um produz**.

| # | Caminho | Onde vive | Produziu |
|---|---|---|---|
| 1 | IA (`CAPTIONS_FACTORY`) | `api/server.js` do prompt-factory | 424 legendas (jun/jul) |
| 2 | Piso sem IA (`generateCaption`) | `src/lib/promptEngine.js` | **0** |
| 3 | Importador Python (espelho congelado) | `scripts/colleague_import/captions.py` | 2.436 (85% do acervo) |
| 4 | **Montador de manifesto — à mão, por lote** | `~/projects/yesbot/scripts/montar_manifesto.py` | **os lotes de agosto** |

O caminho 4 traz a régua que os outros não têm: **teto de 155 caracteres**, declarado como
"cabe antes do 'Ver mais' do Facebook". A doutrina (uma ação por CTA, resposta de 1 a 3 palavras,
sem link, sem pedir história) está escrita **no comentário do fonte**, não em dado.

### 5.2 Montar e entregar o manifesto

| Passo | Quem | Detalhe |
|---|---|---|
| montar o `.json` do lote | `montar_manifesto.py`, rodado à mão | uma linha por post: `code`, `page`, `datetime`, `type`, legenda, título |
| subir para o Drive | `subir_manifesto.ts`, rodado à mão | pasta `AUTOPOST_DRIVE_FOLDER_ID` |
| subir a mídia | **pessoa, à mão** | mesma pasta |

⚠️ **Risco conhecido do desenho:** o yesbot trata **qualquer** `.json`/`.csv` da pasta como
manifesto candidato (`listManifests` filtra só pela extensão). Um arquivo alheio na pasta vigiada
é lido como lote.

---

## 6. Etapa 5 — publicar no Facebook

| Passo | Como é hoje | Evidência |
|---|---|---|
| Ingerir o manifesto | worker `yesbot-autopost` lê a pasta do Drive e cria os itens | `yb_autopost_items`, `last_synced_at = 22/08 11:46` |
| Distribuir na grade | 5/página/dia, 08:00–22:00, espaçamento 60 min, jitter ±25 min | `yb_autopost_sources` id 8 |
| Aprovar | grade de aprovação no app | `approveItems` |
| Baixar a mídia | `stage-item` traz o arquivo do Drive para o disco | `AUTOPOST_DIRECT_PUBLISH=1` no `.env` de prod |
| Publicar | publicação direta, no minuto do slot (~15 s de latência) | idem |
| Registrar | grava `fb_post_id` = **video_id** do reel | `yb_autopost_items` |

**Volume:** 1.147 publicados, **todos reel**; 56 na fila. Nenhuma foto, nunca.

### 6.1 🔴 O ponto onde o processo quebra — a identidade de quem publica

O autopost assina a publicação com o token de **System User** (`publishing_token`). Um teste de
18–20/08 publicou 123 reels variando **só a identidade** — mesmo conteúdo, mesmas páginas, mesmos
horários. Ninguém tinha fechado a conta porque o teste gravou o `video_id` e os comentários chegam
pelo `story_id`. **Resolvi os 123 pela Graph em 22/08:**

| Identidade | Quem assina | Posts | Comentários | Posts com comentário | Média |
|---|---|---:|---:|---:|---:|
| **OAUTH** (`page_access_token`, app AlfaBot) | a Solange, via app de mensageria | 67 | **6.914** | 56 (84%) | **103,2** |
| **SOLANGE** (token de usuária, app SolangePost) | a Solange, via app de publicação | 37 | **473** | 24 (65%) | 12,8 |
| **SU** (System User, `op1-poster`) | robô do Business | 19 | **0** | 0 | **0,0** |

E o autopost, que publica **sempre como SU**: **1 post com comentário em 1.147**.

> **Consequência para o processo:** hoje a esteira publica 40 reels/dia numa identidade que não
> gera comentário — e comentário é a única entrada de lead (92% dos leads vêm de `source=comment`).
> **Os ~12.400 leads de agosto não vieram da esteira; vieram de um punhado de posts de teste.**
> Dois posts sozinhos (páginas 280 e 277, identidade OAUTH) somam **5.320 comentários**.

---

## 7. Etapa 6 — capturar o lead

| Passo | Como é hoje | Evidência |
|---|---|---|
| Gatilho | **qualquer** comentário em **qualquer** post da página (`trigger_type=any`) | `yb_comment_automations`: 9 automações, todas ativas |
| Resposta | DM privada com botão de opt-in **"▶️ RECIBIR AHORA"** | mesma tabela |
| Resultado | o clique no botão cria/marca o `subscriber` | `yb_subscribers` |
| Volume | 12.407 leads em agosto; 92% por comentário, 6% por messenger | consulta por `source` |
| Base | 66.522 registros, 10.670 inscritos ativos | `yb_subscribers` |

**Veredito:** automático e funcionando. É a única etapa da esteira que não depende de pessoa.

---

## 8. Etapa 7 — nutrir, levar ao link e monetizar

### 8.1 Disparo recorrente

Uma campanha ativa — *"Utility 6x/dia — 39 templates"* — dispara mensagens UTILITY para a base:
48 disparos/dia (6 slots × 8 páginas), **~55.000 entregues/dia**, 351 templates aprovados.

### 8.2 O rotador

O link da mensagem aponta para `historiaclara.com` (Go + SQLite, no Contabo), que sorteia o
destino por peso: **18 slugs, 66 destinos ativos**.

**Tráfego medido:** 9.846 cliques no total; 4.676 nos últimos 7 dias; **442 (4,5%) carregam o
`sub`** que identifica quem clicou — contra 1,4% em 18/08, ou seja, a atribuição começou a
funcionar depois do conserto de 21/08.

### 8.3 O destino — onde o dinheiro entra

Os cliques caem em **artigos** de dois sites, e o mecanismo de receita é o mesmo nos dois:
**anúncio via Google Ad Manager** na página do artigo. Medido em 22/08 no HTML servido:

| Destino | Site é de quem | Rede GAM (medida no HTML) | Motor de anúncio |
|---|---|---|---|
| `app.realconsulte.com` | **do Alex** (por enquanto) | `/22992748231/` | **cascata AdOps** — carrega `adops.yesbooster.app/api/core.js` (`price_rule`, `retryDecay`), com rewarded e offerwall |
| `app.yourgoodnews.info` | **do Alex** (Contabo) | `/23341739847/` | GAM **puro**, sem cascata, sem rewarded, sem offerwall |

⚠️ **`realconsulte.com` e os demais subdomínios dele NÃO são do Alex** — só o `app.`.

**Quem recebe (informado pelo Alex, 22/08):** o **GAM é do Weuker**, e é nele que todos os
parceiros rodam. Ele **repassa o faturamento descontando a comissão dele**. Os dois sites acima
são do Alex; a conta que fatura, não.

> Consequência direta: **não temos visibilidade própria da receita.** O número chega repassado.
> É a origem do requisito de dashboard (§10.1).

O **autoblog** é o sistema que deveria alimentar esses artigos — e está **vazio**: 1 blog
cadastrado (`StjViral`), **0 artigos publicados, 0 na fila, 0 agendamentos, 0 jobs**.

> ⚠️ **O que ainda não sei:** quem recebe a receita de cada destino e como ela é dividida. O
> mecanismo está medido; o acordo comercial, não. Ver §9.1.

**Comparação com a operação do Weuker** (mentor, domínio dele — leitura para ideias, não para
incorporar): `docs/COMPARATIVO-WEUKER-2026-08-22.md`.

---

## 9. O que eu NÃO sei — e preciso que você corrija

Estas são as lacunas do **processo**, não dos sistemas. Cada uma muda requisito.

1. **Qual é a meta de receita, e como ela é conferida.** O mecanismo está medido (§8.3) e o
   arranjo comercial está respondido (GAM do Weuker, repasse menos comissão). Falta o alvo:
   **o que é sucesso — RPM, sessão, clique?** E **como conferimos o repasse** sem acesso próprio
   ao faturamento.
2. **Quem faz cada etapa.** Descrevi "pessoa" em 9 atividades. **É você em todas? Existe
   funcionário? O que o Weuker faz e o que é dele nesse processo** (o acervo de vídeo e as falas
   são dele).
3. **De onde deve vir o vídeo daqui pra frente** — do prompt-factory (Veo3/Flow) ou do acervo?
   Hoje 75% dos prompts que geramos nunca viraram vídeo.
4. **O papel do autoblog.** Ele deveria produzir os artigos de destino e está zerado. **Isso é
   uma etapa parada do processo, ou o destino passou a ser outro?**
5. **Se a etapa de publicação deve mudar de identidade.** Está medido que SU não gera comentário.
   Trocar mexe no código de maior risco da esteira e é decisão sua.
6. **Onde a higienização deve morar** — script no yesbot, app próprio (PurifyMedia refeito), ou
   dentro do produto de geração. O mapa só diz que a atividade existe e é manual.
7. **Se há etapas que eu não vi por não terem sistema** — negociação com as páginas, moderação,
   suporte a quem responde a DM, controle de bloqueio/ban da Meta.

---

## 10. Requisito já declarado pelo Alex (22/08)

### 10.1 — Painel único de gestão da operação

> *"preciso ter uma tela de dashboard ou um app de gestão geral, que busca dados dos servidores e
> apps para monitoramento, incluindo os dados do GAM que eu tiver a chave."*

**Por que ele nasce agora:** o levantamento mostrou que os dados existem e a superfície não. Para
responder "a operação foi bem hoje?" hoje é preciso abrir 4 hosts, 3 bancos, a Graph, o SQLite do
rotador e esperar o repasse do Weuker. **Falta superfície, não fonte.**

**Fontes que o painel teria de ler** (todas já medidas neste documento):

| Fonte | O que traz | Onde está |
|---|---|---|
| MariaDB do yesbot | posts publicados, leads, entrega de mensagem, comentários | `82.197.65.46` |
| PocketBase | prompts gerados, legendas, o que virou vídeo | Contabo |
| SQLite do rotador | cliques, atribuição por `sub`, destinos | Contabo |
| Graph API | comentários e alcance por post | Meta |
| morgana | fila e resultado da higienização | morgana |
| Coolify / PM2 | o que está de pé e qual versão | 4 hosts |
| **Google Ad Manager** | receita, RPM, preenchimento — **onde houver chave** | rede do Weuker |
| autoblog | artigos publicados no destino | druska |

**Fica registrado como requisito, não como tarefa** — o desenho (app novo, tela dentro de um
produto existente, ou só relatório) é decisão da spec.

---

## 11. Resumo do processo — o que é automático e o que é pessoa

| # | Atividade | Automático? | Onde |
|---|---|---|---|
| 1 | decidir páginas, tema e grade | ❌ pessoa | — |
| 2 | gerar o prompt do vídeo | ✅ app | prompt-factory |
| 3 | gerar o vídeo | ❌ pessoa + ferramenta externa | Flow/Veo3, ou acervo |
| 4 | higienizar | ❌ pessoa dispara | morgana |
| 5 | escrever a legenda | ❌ pessoa, editando o fonte | montar_manifesto.py |
| 6 | montar e subir o manifesto | ❌ pessoa roda o script | Drive |
| 7 | ingerir, agendar, aprovar | ✅ worker | yesbot |
| 8 | publicar | ✅ worker | yesbot → Facebook |
| 9 | capturar o lead | ✅ automação | yesbot |
| 10 | nutrir e disparar | ✅ campanha recorrente | yesbot |
| 11 | rotear o clique | ✅ rotador | Contabo |
| 12 | produzir o artigo de destino | ⛔ parado | autoblog (vazio) |
| 13 | monetizar | ❓ desconhecido | — |
| 14 | medir e atribuir | 🟡 parcial | relatório por `code`; `sub` em 4,5% dos cliques |

**Seis das quatorze etapas dependem de uma pessoa a cada lote.** Uma está parada. Uma é
desconhecida. E a etapa 8, que é automática, publica com a identidade que não produz comentário —
o que faz as etapas 9 a 14 funcionarem *apesar* da esteira, não por causa dela.
