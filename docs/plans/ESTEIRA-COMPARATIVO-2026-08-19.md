# A esteira, item a item: o app do Weuker × o nosso — comparativo e topologia

**Data:** 2026-08-19 · **Perímetro:** a esteira inteira — prompt-factory (prompts e legendas) →
vídeo → higienização → agendamento/postagem → mensageria → métricas.
**Método:** leitura de código dos dois lados + medição ao vivo dos três hosts. **Nada escrito,
movido ou disparado em servidor nenhum.**
**Precedentes:** `ESTUDO-YESBOOSTER-2026-08-18.md` (esteira e prompt dele) e
`RASTREIO-APP-YESBOOSTER-2026-08-18.md` (rastreio tela a tela do app dele).

> **Fronteira que este documento usa, definida pelo Alex:** o **yesbot** faz mensagens e
> postagem; o **prompt-factory** gera prompts e legendas. Tudo aqui é medido contra essa divisão.

---

## 0. O que este documento decide

1. **Onde cada estágio da nossa esteira roda** — e por quê (§4).
2. **O que copiamos do app dele, item a item**, com veredito por linha (§2 e apêndices).
3. **Se vale fundir a geração dentro do yesbot** ou apenas fechar a costura entre os dois (§3).
4. **Em que ordem fazer** (§6) — a fila que vira plano de implementação.

O que ele **não** decide: nada no app dele. O app do Weuker entra como fonte de padrão e de
contraexemplo. Não há nesta rodada nenhuma ação proposta sobre a operação dele.

---

## 1. Base de evidência

**Lido no app dele hoje** (`ssh yesbooster`, `/opt/yesmidia`, somente leitura) — exatamente as
lacunas que o rastreio de 18/08 havia deixado em aberto no §7:

| Arquivo | Linhas | Por que importa |
|---|---|---|
| `facebook/fb_agendar.py` | 806 | O estágio de agendamento/postagem inteiro. **Nós não tínhamos lido.** |
| `higienizar/processar_conteudo.sh` | 125 | A higienização — estágio que **não existe** do nosso lado. |
| `higienizar/higienizar_seguro.sh` | 16 | O invólucro de contenção de CPU. |
| `higienizar/higienizar_foto_multi.sh` | 63 | Higienização de foto em lote. |
| `webapp/sync_published.py` | 80 | Coleta do que de fato foi publicado. |
| `webapp/sync_scheduled.py` | 105 | Cache do que está agendado. |
| `scripts/notificar_falhas.py` | 263 | Aviso ativo de falha (Telegram). |
| `scripts/limpar_agendado.py` | 111 | Limpeza do que já saiu. |
| `scripts/backup_yesmidia.py` | 95 | Backup diário. |

**Lido do nosso lado:** `~/projects/yesbot` (`ecosystem.config.js`, `src/lib/queue.ts`,
`src/lib/autopost/*` — 22 arquivos, `src/workers/autopost.ts` 1164 l., `src/workers/index.ts`
1343 l., `src/lib/facebook-publish.ts`) e `~/projects/prompt-factory` (21 páginas, `api/server.js`,
`src/lib/*`, migrations do PocketBase até `1700000021`).

**Medido ao vivo nos três hosts, 2026-08-19 ~13h20:**

| Host | Papel | CPU / RAM | Load (1/5/15) | Disco livre |
|---|---|---|---|---|
| `82.197.65.46` | **yesbot** — postagem + mensageria (nosso) | 8 vCPU / 23 GB | 0.32 / 0.30 / 0.27 | 178 GB de 194 GB |
| `207.180.234.253` | **yesmidia** — app dele (higieniza + posta) | 6 vCPU / 11 GB | 0.42 / 0.28 / 0.27 | 75 GB de 97 GB |
| `druska` (`10.0.0.6`) | staging/laboratório (nosso) | 4 vCPU / 15 GB | 0.40 / 0.29 / 0.32 | **812 GB** de 916 GB |

No host do yesbot, os três processos PM2 (`yesbot`, `yesbot-worker`, `yesbot-autopost`) estavam a
**0% de CPU e ~64 MB cada**. O druska **não tem ffmpeg nem exiftool instalados**.

---

## 2. A esteira, estágio a estágio

Seis estágios. Em cada um: o que ele faz, o que nós fazemos, o veredito e a máquina.

### 2.1 Repertório e doutrina de conteúdo

**Ele:** legendas em arquivo texto — `legendas/[@espaço/]<idioma>.txt`, uma por linha, `\n`
escapado, com dedupe no append contra o pool e contra o arquivo de usadas. Consumo é destrutivo:
`consume_caption()` tira a linha do pool e escreve em `<idioma>_usadas.txt`. O texto nasce fora do
sistema — ele cola prompt no ChatGPT e cola o resultado de volta.

**Nós:** catálogo em PocketBase (personas, cenários, falas, figurinos, specs técnicas, slots), com
a **doutrina do gerador versionada em migration** (`1700000010`…`1700000021`), provider de IA
configurado no app (`ai_providers`) e revisor. A geração é do sistema, não do operador.

**Veredito:** **já temos melhor, com folga.** Nada a copiar aqui. Vale registrar a assimetria: ele
opera um repertório, nós operamos uma doutrina — e é essa a vantagem a aprofundar.

**Máquina:** Contabo (prod do prompt-factory). Sem mudança.

### 2.2 Geração de prompt e de mídia

**Ele:** não existe no app. Prompt vem do ChatGPT à mão; o vídeo entra pelo upload.

**Nós:** `PromptGenerator`, `BulkGenerator` (1158 l.) e `ImageStudio` (564 l. + 5 painéis) geram
prompt de vídeo, prompt de imagem e legenda, com 6 endpoints de IA no Express
(`/api/generate-speeches`, `-captions`, `-scenarios`, `-image-scenes`, `-outfits`,
`/api/review-pending`). O lote roda **dentro do browser**, em `Promise.allSettled` por blocos.

**Veredito:** **capacidade só nossa** — mas o *lote* é frágil onde o dele é sólido: sem teto de
concorrência, sem reserva de item, sem retomada, e fechar a aba mata a execução. Copiar dele o
desenho de fila (§5.1) e o de claim (§5.2).

**Máquina:** Contabo. Sem mudança.

### 2.3 Higienização

**Ele:** `processar_conteudo.sh` — ffmpeg (`crop 5%` + `scale` + `eq` + `noise` + `unsharp`,
`libx264 crf 20`, AAC, `+faststart`) e `exiftool` forjando `Apple / iPhone 15 Pro`. As proteções
são o que vale:

- **flock global** (`data/higienizar.lock`, espera até 2h) — uma higienização por vez;
- **temp único por processo** (`.tmp_$$_$RANDOM`) — a armadilha 5.1 do guia dele, a que custou
  ~4.700 vídeos corrompidos;
- **`ffprobe` valida a saída ANTES de apagar a fonte** (duração > 0,5 s e tamanho > 10 KB) — e
  valida de novo no destino antes do `rm` da origem;
- **nome de saída único por nanossegundos** (`_h<nanos>`) — nunca colide;
- **contenção de CPU** no invólucro: `nice -n 19 taskset -c 0,1`.

**Nós:** **não existe.** É o PF-6, ainda em estado de plano.

**Veredito:** **copiar a espinha inteira** — e corrigir os 6 furos já mapeados no PF-6 (crop
permanente que encolhe o vídeo, duração fixa de 8,000 s, `encoder=Lavf` contradizendo o iPhone
forjado, áudio só transcodificado, parâmetros idênticos em todo arquivo virando assinatura, duas
identidades de câmera conflitantes no projeto). As **proteções** dele entram sem alteração; a
**receita** de ffmpeg é que muda.

**Máquina:** 🔴 **própria, e nunca no host do yesbot.** É a única decisão de máquina que este
documento realmente força — ver §4.

### 2.4 Legenda e pareamento com a mídia

**Ele:** `fb_agendar.py` consome uma legenda do pool no momento do agendamento e move a mídia de
`conteudo_processado/` para `conteudo_agendado/`. O pareamento é por ordem de fila — legenda e
vídeo se encontram por acaso, não por identidade.

**Nós:** o pareamento é **por identidade**: o `code` do manifesto é `c_<id do PocketBase>`, que
amarra legenda ↔ vídeo de ponta a ponta (é o que permite corrigir uma legenda com PATCH em vez de
refazer o lote).

**Veredito:** **já temos melhor.** Nada a copiar. O `code` é, de quebra, o identificador que torna
possível a atribuição de desempenho (§6, P6).

### 2.5 Agendamento e postagem

Aqui o código dele é bom de verdade, e é onde temos o que aprender.

**Ele:**
- **Classificação de erro:** `PERMANENT_ERROR_CODES = {190, 200, 100}` — erro permanente falha na
  hora, sem gastar retry. Transitório vai por `RETRY_WAITS = [20, 40, 60] s`.
- **Falso-negativo:** antes de desistir, `post_exists(post_id)` confere se o post nasceu apesar do
  erro — e conta como sucesso se nasceu.
- **A regra mais fina de todas:** erro de rede **sem `post_id`** não é repetido. O comentário no
  código diz o porquê melhor do que eu diria: *"o Facebook pode tê-lo criado. Repetir às cegas
  DUPLICA publicação — melhor falhar alto."*
- **Claim atômico de mídia:** reserva por `rename` para `.claim_<pid>_<nome>`; recuperação de
  órfão por **idade (30 min) OU PID morto**; `os.utime` no claim para o arquivo não nascer velho e
  ser recolhido na hora; e `retain_confirmed_claim()`, que **não devolve ao pool** mídia cuja
  publicação já foi aceita — renomeia para `.published_<id>_<ts>_<nome>` e deixa para conferência.
- **Slots:** grade por idioma, tolerância de ±30 min para considerar horário ocupado, jitter de
  0–12 min.
- **Token:** renovação de long-lived com margem de 7 dias, escrita atômica em arquivo `0600`.

**Nós (yesbot):**
- **Fila BullMQ** com 4 filas separadas (`broadcast`, `comment-automation`, `autopost`,
  `utility-submit`), `attempts: 3` com backoff exponencial, retenção de concluídos e falhos.
- **Prioridade explícita dentro da fila do autopost:** `publish = 1`, `stage = 10` — para o
  download de um mp4 não segurar uma publicação com hora marcada.
- **Idempotência forte (D7):** o `videoId` é persistido **antes** do upload; um retry reconhece
  que já saiu em vez de republicar.
- **Worker dedicado** (`yesbot-autopost`), concurrency 4, separado da mensageria.
- Além disso: jitter, guardrails, checagem de cobertura com alerta, ledger, GC de mídia com piso
  de disco livre, alertas de falha em texto pensado para ser lido às 3h da manhã.

**Veredito, linha a linha:**

| Padrão dele | Temos? | Veredito |
|---|---|---|
| `PERMANENT_ERROR_CODES` + falha rápida | **Não** (grep confirma: nenhuma classificação) | 🟢 **Copiar** — hoje um token morto (190) gasta 3 tentativas com backoff e só então vira alerta |
| `post_exists()` — falso-negativo | Não | 🟢 **Copiar** — barato e evita marcar como falha o que publicou |
| Não repetir erro de rede sem id | Parcial — o D7 cobre o Reel por outro caminho (id persistido antes) | 🟡 **Avaliar** — a regra dele é mais geral e cobre também foto/link |
| Claim atômico + recuperação de órfão | Não (mídia nossa vem do Drive, não de pool compartilhado) | 🟡 **Copiar para o lote do prompt-factory**, onde o problema existe |
| Grade + tolerância + jitter | **Sim** | ⚪ Já temos |
| Renovação de token com margem | **Sim** (`checkTokenHealth`) | ⚪ Já temos |
| Fila com prioridade e worker dedicado | **Sim** — e ele **não** tem | ⚪ Nós ganhamos |

**Máquina:** host do yesbot (`82.197.65.46`). Sem mudança — ver §4.

### 2.6 Mensageria, métricas e aviso de falha

**Ele:** mensageria **não existe** no yesmidia (o app dele não manda uma DM sequer). Em
compensação tem duas coisas que nós não temos direito:

- **`sync_published.py`** (cron `25 * * * *`): varre `published_posts` de cada página nos últimos
  14 dias e guarda em cache. Guarda **epoch UTC** e converte para fuso local só na exibição — a
  armadilha 5.3 do guia dele.
- **`notificar_falhas.py`** (cron de hora em hora): aviso ativo por Telegram, **uma mensagem
  agrupada por rodada, não uma por falha** (o comentário explica: token morto derruba as 41
  páginas de uma conta de uma vez, e isso viraria 41 avisos para um problema só), com estado
  persistido para não repetir o mesmo aviso, teto de 10 itens na lista, e modos `--dry-run` e
  `--teste`. Nasceu de um número: em 48h houve **254 falhas contra 257 sucessos** sem ninguém
  saber.

**Nós:** o yesbot tem alerta de falha bem feito (`src/lib/autopost/alerts.ts` — inclusive escapando
HTML porque erro de Graph API vem cheio de `<` e `>` e o Telegram devolveria 400 justamente no
alerta mais importante) e checagem de cobertura. **O prompt-factory não tem aviso nenhum** — falha
de geração morre na tela de quem estava olhando.

**Veredito:** 🟢 **Copiar o padrão de aviso agrupado para o prompt-factory** (não há nada lá hoje).
🟢 **Copiar `sync_published`** como fundação de atribuição — nosso `code` faz o que o dele não
consegue: ligar o post publicado de volta à peça que o gerou.

---

## 3. Fundir a geração no yesbot, ou apenas ligar os dois?

**Recomendação: ligar, não fundir.** E a costura que falta é pequena e concreta.

**O que existe hoje entre os dois:** o prompt-factory gera três arquivos por dia —
`legenda-<data>.json` (o manifesto que o autopost lê), `videos-<data>.json` e
`image-prompts-<data>.json`. A exportação é um **download no browser** (`Blob` +
`<a download>` em `src/lib/exportUtils.js`), e alguém leva o arquivo até a pasta do Google Drive
que o yesbot vigia. **É um passo manual, e é o único ponto de contato entre os dois sistemas.**

**A favor de fundir:** um login só, um deploy só, e a atribuição de desempenho ficaria natural.

**Contra, e é o que pesa:**

1. **Custo real.** As 21 telas são React Router + Vite; o yesbot é Next.js App Router, com **30
   rotas de UI e 45 de API** já dele. Somar a geração ali é migrar as **20 coleções** do PocketBase para
   MariaDB — incluindo a doutrina, que hoje viaja em **22 migrations versionadas** — e reescrever
   as telas. Nada disso produz um post a mais.
2. **Raio de explosão.** O host do yesbot é o de maior risco da esteira: a mensageria manda DM real
   para pessoa real. O deploy de lá é `git reset --hard origin/master && npm ci && npm run build &&
   pm2 reload all` — um build só. Hoje, um deploy quebrado do prompt-factory **não toca** a
   mensageria; depois da fusão, tocaria.
3. **Cadência oposta.** A geração muda toda semana (doutrina, catálogo, spec nova). Mensageria é
   infraestrutura: muda pouco e quer mudar pouco. Fundir amarra as duas ao mesmo ciclo de deploy —
   e é a de menor risco que passaria a ditar o ritmo da de maior risco.
4. **O ganho que sobra é pequeno.** Os dois ganhos citados não exigem fusão: o passo manual some
   com um push automático do manifesto, e a atribuição precisa apenas que o yesbot devolva o
   resultado **por `code`** — identificador que **já existe** dos dois lados.

**O que fazer em vez disso** (vira P3 e P6 na fila do §6):

- **Publicação automática do manifesto:** o prompt-factory passa a entregar o
  `legenda-<data>.json` direto — via API do yesbot ou escrita no Drive por service account — em vez
  de download + upload à mão. Isso **também mata a bomba do PF-7**: se o manifesto é publicado por
  código, o `videos-*.json` nunca cai por engano na pasta vigiada.
- **Retorno por `code`:** o yesbot devolve, para cada `code`, o que aconteceu (publicado / falhou /
  quando / `post_id`). É o que fecha o laço de atribuição.

**Quando reconsiderar a fusão:** se aparecer um terceiro consumidor do catálogo, ou se a operação
passar a exigir que geração e postagem subam juntas em um mesmo release. Nenhum dos dois é o caso
hoje.

---

## 4. Topologia proposta

**Decisão do Alex (19/08), incorporada:** higienização em máquina própria; postagem e mensageria
permanecem juntas.

| Estágio | Onde roda | Muda? |
|---|---|---|
| Geração (prompts, legendas, catálogo, IA) | **Contabo** — prompt-factory + PocketBase | Não |
| Vídeo (Veo3/Flow) | Fora da nossa infra | Não |
| **Higienização (ffmpeg + exiftool)** | **`morgana`** (`10.0.0.160`) — máquina dedicada | 🔴 **Sim — é o novo** |
| Agendamento e postagem | `82.197.65.46` (`yesbot-autopost`) | Não |
| Mensageria | `82.197.65.46` (`yesbot`, `yesbot-worker`) | Não |

**Por que postagem e mensageria continuam juntas, com número:** o host tem 8 vCPU e 23 GB, estava
com load **0.32** e os três processos PM2 a **0% de CPU / 64 MB cada**. As duas cargas são I/O
curto — esperar a Graph API, não calcular. Elas já estão separadas **onde a separação compra
alguma coisa**: filas BullMQ distintas, processo PM2 dedicado e prioridade explícita
(`publish=1 / stage=10`) para download não atrasar publicação. Separar host aqui gastaria uma VPS
para resolver uma contenção que a medição não mostra.

**Por que a higienização exige host próprio:** ffmpeg é o **único** consumidor real de CPU da
esteira inteira, e em rajada. A prova está do lado dele: o app do Weuker precisa envolver a
higienização em `nice -n 19 taskset -c 0,1` para não atrapalhar o resto da VPS — ou seja, a
contenção é conhecida e hoje é tratada com paliativo. Pôr ffmpeg no host do yesbot seria importar
esse problema para a máquina que manda DM.

**Escolha da máquina: `morgana`** — decidido em 19/08 depois de medir o parque inteiro.

| Máquina | CPU | RAM | Disco livre | Load (1/5/15) | Por que sim / não |
|---|---|---|---|---|---|
| **morgana** `10.0.0.160` | **i5-4300M @2,6 GHz** (35 W), 4 t | 8 GB (2×4, máx. 16) | 358 GB, HDD **7200 rpm** | **0,01 / 0,03 / 0,00** | ✅ **Escolhida.** CPU mais rápida em carga sustentada e disco mais rápido das máquinas de casa; a única que não disputa com nada |
| druska `10.0.0.6` | i5-4200U @1,6 GHz (15 W ULV), 4 t | 15 GB | 812 GB, HDD 5400 rpm | 0,40 | ❌ Disputaria com os **40 containers** do staging; ULV cai muito em encode longo |
| artur `10.0.0.42` | i5-7200U, 4 t | 11 GB | 171 GB (**81% cheio**), HDD 5400 rpm | 3,25 → ver nota | ❌ Disco lento e quase cheio; era o mais carregado do parque |
| desklime `10.0.0.227` | i3-2120, 4 t | 11 GB | 362 GB, HDD 7200 rpm | 0,15 | ❌ CPU mais fraca; consta como aposentado, mas **está no ar** |
| runcloud `54.39.18.229` | Xeon D-2141I, 16 t | 31 GB | 406 GB | 0,08 | ❌ **É máquina do Weuker**, outros projetos. Fora de cogitação apesar de ser a mais forte |
| Contabo `82.197.64.29` | 6 vCPU EPYC | 11 GB | 157 GB | **2,46** | ❌ É a prod do prompt-factory e já roda 23 containers a ~40% |
| yesbot `82.197.65.46` | 8 vCPU | 23 GB | 178 GB | 0,32 | ❌ Vetado por desenho — é a máquina que manda DM real (§4, acima) |

**Requisitos para pôr a morgana em serviço:** instalar `exiftool` (o `ffmpeg` **já está lá**, 6.1.1);
manter `nice -n 19 taskset -c 0,1` mesmo sendo máquina dedicada, porque ela tem sessão gráfica
ativa; e — a condição que evita a estagnação — **o aviso de falha do P4 aponta para ela**. Máquina
com trabalho invisível vira máquina esquecida; ver a nota do artur logo abaixo.

**Por que a modéstia da morgana não é problema:** higienizar um clipe de 8 s em 720×1280 com
`x264 crf 20 preset medium` leva poucos segundos. Mesmo um lote diário grande é ordem de minutos de
CPU por dia. A escolha de host aqui **não é sobre potência — é sobre não atrapalhar mais nada.**

**Memória:** a morgana é um ThinkPad T440p (`20AW0004US`), 2 slots SODIMM **DDR3L-1600
(PC3L-12800S)**, hoje 2×4 GB, máximo oficial **16 GB** (2×8 GB — os dois pentes precisam ser
trocados). Para a higienização, porém, **memória não é gargalo**: ffmpeg em clipes curtos usa
centenas de MB. Só vale investir se a morgana for receber outros papéis.

**Sobre GPU:** um vídeo com placa de ≤1 GB não ajuda aqui. Encode por hardware (NVENC/VAAPI) rende
qualidade pior por bitrate que o x264 em CPU e — o que importa mais para este uso — **deixa a
assinatura do próprio encoder** no bitstream, que é exatamente o tipo de marca uniforme que a
higienização existe para não deixar. Se um desktop novo entrar, o que interessa nele é a CPU.

> 🔍 **Nota de campo (artur, 19/08) — o contraexemplo dentro de casa.** O artur aparecia como
> "subutilizado" e a medição mostrou o contrário: load **3,25** sustentado, com o container
> `jellyfin` a **108% de CPU e 5,3 GB de RAM por 15 dias ininterruptos**. O log mostrou a causa:
> laço infinito de refresh de metadados sobre uma biblioteca IPTV de arquivos `.strm`
> (`/media/Series_IPTV/…`) batendo em `SQLite Error 5: database is locked` — ele nunca converge.
> Parado com autorização do Alex; precisou de `SIGKILL` (exit 137), não conseguia nem encerrar.
> Na mesma máquina, o container `minidlna` acumulava **46.731 reinícios** em laço
> (`MiniDLNA is already running. EXITING.`).
>
> **A lição, que vale como regra da esteira:** duas falhas rodando há semanas numa máquina que
> ninguém olhava, ambas invisíveis porque nada avisa. É a mesma doença do §4.2 do rastreio (a aba
> "Automático" dele mostrando verde com o piloto desligado) — e é o argumento mais forte a favor do
> **P4** (aviso ativo de falha). Nenhum host novo desta esteira entra em serviço sem alarme.

## 5. Capacidades transversais

O que atravessa todos os estágios — é aqui que o código dele é bom independentemente de Facebook.

### 5.1 Fila de trabalho
**Ele:** fila em SQLite com teto de concorrência, estado `queued` + `pump_queue()` FIFO, reaping de
zumbi por PID, exit-code gravado em arquivo, antiduplicata por alvo.
**Nós:** BullMQ com prioridade e worker dedicado — **melhor** — mas **só no yesbot**. No
prompt-factory, o lote roda no browser sem fila nenhuma.
**Veredito:** 🟢 o desenho dele é o molde para o lote do prompt-factory. Não precisamos de Redis
para isso: o padrão (teto, estado persistido, retomada) é que importa.

### 5.2 Retry e idempotência
**Ele:** erro classificado em permanente × transitório; falso-negativo verificado; recusa explícita
de repetir o que não dá para verificar; claim atômico com recuperação de órfão por idade **ou** PID.
**Nós:** idempotência forte no Reel (D7, id persistido antes do upload), mas **retry cego** — 3
tentativas para qualquer erro.
**Veredito:** 🟢 copiar a classificação (P1). É o item de melhor relação custo/benefício do
documento inteiro.

### 5.3 Multi-tenant e autorização
**Ele:** autorização checada no servidor em todo endpoint, menus de admin decididos no template
(não por CSS), isolamento de pool por conta, proteção contra excluir a si mesmo e contra remover o
último admin.
**Nós:** API rules do PocketBase + `userGuards.js` (com a mesma proteção de último admin).
**Veredito:** ⚪ empate. Nada a copiar.

### 5.4 Observabilidade e aviso
**Ele:** aviso ativo agrupado com estado persistido; cache do publicado; backup diário.
**Nós:** alertas bons no yesbot; **zero** no prompt-factory.
**Veredito:** 🟢 copiar o padrão de aviso para o prompt-factory (P4).

### 5.5 Fronteira de credencial
**Ele:** token de página em arquivo `0600`, escrita atômica, OAuth fechado com `state`.
**Nós:** tokens no banco, System User; e um fato que restringe o desenho — **o System User não traz
comentários**, então o caminho comentário → DM depende de webhook de página. São superfícies de
autenticação distintas.
**Veredito:** ⚪ nada a copiar; registrar que essa distinção é mais uma razão para não fundir os
runtimes de postagem e de geração num só lugar.

---

## 6. A fila: o que vira plano de implementação

Ordenada por (valor ÷ custo), com o estágio e a máquina de cada item.

| # | Item | Estágio | Onde | Por que primeiro |
|---|---|---|---|---|
| **P1** | Classificar erro permanente × transitório na publicação; falso-negativo via `post_exists`; não repetir erro de rede sem id | 2.5 | yesbot | Mudança pequena e localizada; hoje token morto queima 3 tentativas antes de virar alerta |
| **P2** | **PF-6 — higienizador próprio**, com as proteções dele (flock, temp único, ffprobe antes de apagar, nome único) e os 6 furos corrigidos | 2.3 | **morgana** | É o estágio que simplesmente não temos, e o único que decide topologia |
| **P3** | Publicação automática do manifesto (fim do download + upload à mão) — mata junto a bomba do PF-7 | 3 | prompt-factory → yesbot | Tira o único passo manual da esteira e um risco conhecido de uma vez |
| **P4** | Aviso ativo de falha no prompt-factory, agrupado e com estado (modelo `notificar_falhas.py` + `alerts.ts`) | 2.6 | Contabo | Hoje falha de geração só existe para quem está com a tela aberta |
| **P5** | Lote do prompt-factory com fila de verdade: teto de concorrência, reserva de item, retomada, "pular o que já existe" | 2.2 / 5.1 | Contabo | Resolve a fragilidade diária do trabalho em lote |
| **P6** | Atribuição: yesbot devolve resultado por `code`; prompt-factory registra proveniência (molde, CTA, emoji) | 2.6 | ambos | A única frente em que o método dele ainda ganha do nosso |

Cada item vira um plano próprio. **P1 e P2 são independentes entre si** e podem andar em paralelo.
**P6 depende de P3** (sem manifesto publicado por código, não há laço para fechar).

---

## 7. Riscos e o que ficou em aberto

- **A medição de carga é um instantâneo.** Load 0.32 às 13h20 de um dia. Se a postagem concentra
  rajada em horário de grade, o pico não aparece nessa foto. Antes de tratar "postagem e mensageria
  juntas" como definitivo, vale um `sar`/`pidstat` cobrindo 24h. **Isso não muda a decisão da
  higienização**, que é sobre CPU sustentada de ffmpeg, não sobre pico de I/O.
- **`fb_agendar.py` foi lido nas partes que importam** (erro/retry, claim, slots, publicação,
  token), não nas 806 linhas inteiras.
- **`limpar_agendado.py` e `backup_yesmidia.py`** foram copiados mas não analisados a fundo — não
  mudam nenhuma conclusão deste documento.
- **A receita de ffmpeg do PF-6 continua a decidir**: as *proteções* dele entram sem alteração, a
  *receita* precisa ser reescrita (os 6 furos). O plano do PF-6 é onde isso se resolve.
- **Correção registrada:** o §8 do rastreio de 18/08 (a conta `solange` bebendo do pool de legendas
  envenenado) **está errado e foi retirado** — `solange` naquele app é conta de teste e não consome
  aquele pool. Nenhum item deste documento depende daquele achado.

---

## Apêndice A — As 10 telas do app dele, com veredito

| # | Tela dele | O que faz | Veredito para nós |
|---|---|---|---|
| 1 | **Visão geral** | Painel; `list_jobs()` ainda promove a fila como efeito colateral de abrir a home | ⚪ Não copiar. Nosso Dashboard já cobre; e efeito colateral em GET é o contraexemplo |
| 2 | **Enviar conteúdo** | Upload simples e multi-foto; dispara job de higienização | 🟡 O **upload em massa do `app.js`** (lotes com retry, "pular se já existe", guard de saída) vale para o `/imagens` |
| 3 | **Conteúdo** | Lista o que está por higienizar e dispara o lote | 🟢 Vira a tela de operação do PF-6 (P2) |
| 4 | **Legendas** | Pool em `.txt`, append com dedupe | ⚪ Já temos melhor (catálogo em banco, doutrina versionada) |
| 5 | **Agendar** | 1 job por página; consome legenda, move mídia, grava agendamento | 🟢 Os padrões internos (§2.5) — não a tela |
| 6 | **Páginas** | Sincroniza páginas da Graph API; idioma por página; isolamento por conta | ⚪ Nosso `Pages` + o autopost do yesbot cobrem |
| 7 | **Publicações** | Grade de 7 dias × página, do cache de publicados | 🟢 O **cache de publicados** (`sync_published.py`) é a base da atribuição (P6) |
| 8 | **Contas Facebook** | OAuth com `state`, token `0600`, config por conta | ⚪ Já temos (System User + tokens no banco) |
| 9 | **Automático** | **HTML 100% estático** — mostra "ativo" em verde com o piloto desligado | 🔴 **Contraexemplo.** Vira regra nossa: nenhuma tela exibe estado que não leia da fonte |
| 10 | **Usuários** | CRUD com proteção de último admin | ⚪ Já temos, com a mesma proteção (`userGuards.js`) |

**Fora das telas, o que mais vale do app dele:** o `GUIA-Duplicar-Sistema.md`, em especial a §5
("Armadilhas críticas aprendidas na prática") — nove erros com o custo real de cada um. Os padrões
gerais (retry por lista de erros permanentes, operação idempotente por preenchimento de buracos,
validar a saída antes de apagar a fonte) entram no P1 e no P2.

## Apêndice B — As 21 telas do prompt-factory, com o que falta

| # | Nossa tela | Rota | O que faz | Correspondente nele | O que trazer |
|---|---|---|---|---|---|
| 1 | **Dashboard** | `/` | Produção por página no dia | Visão geral | — |
| 2 | **PromptGenerator** | `/generator` | Prompt de vídeo unitário | — (ele usa ChatGPT à mão) | — |
| 3 | **ImageStudio** | `/imagens` | Imagem: único, lote, fila, slots | — | 🟡 Upload/lote em blocos com retry e "pular se já existe" (P5) |
| 4 | **BulkGenerator** | `/bulk` | Lote de vídeo + legenda (1158 l.) | — | 🟢 Fila com teto, reserva de item e retomada (P5) |
| 5 | **ProductionQueue** | `/queue` | Fila de produção e exportação (1012 l.) | Agendar (parcial) | 🟢 Publicar o manifesto por código, sem download manual (P3) |
| 6 | **ProductionCalendar** | `/calendar` | Calendário de produção | Publicações (parcial) | 🟢 Marcar o que **de fato** saiu, do retorno por `code` (P6) |
| 7 | **Slots** | `/slots` | Slots de publicação | Grade `GRADES` do `fb_agendar` | ⚪ Equivalente |
| 8 | **Pages** | `/pages` | Páginas de destino | Páginas | ⚪ Equivalente |
| 9 | **Personas** | `/personas` | Catálogo de personas | — | — |
| 10 | **Scenarios** | `/scenarios` | Catálogo de cenários | — | — |
| 11 | **Speeches** | `/speeches` | Falas (+ geração por IA) | Legendas (`.txt`) | — |
| 12 | **Outfits** | `/outfits` | Figurinos | — | — |
| 13 | **TechnicalSpecs** | `/technical` | Specs técnicas | — | — |
| 14 | **GeneratedPrompts** | `/history` | Histórico do que foi gerado | — | 🟢 É onde a proveniência de cada peça deve morar (P6) |
| 15 | **AIPrompts** | `/ai-prompts` | Doutrina do gerador (versionada em migration) | — | — |
| 16 | **AIProviders** | `/ai-providers` | Provider de IA | — | — |
| 17 | **AIReviewer** | `/ai-reviewer` | Revisor automático | — | — |
| 18 | **ExportTemplates** | `/export-templates` | Templates de exportação | — | — |
| 19 | **Usuarios** | `/usuarios` | Gestão de usuários | Usuários | ⚪ Equivalente |
| 20 | **MinhaConta** | `/minha-conta` | Conta própria | — | — |
| 21 | **Login** | `/login` | Autenticação | Login | ⚪ Equivalente |

**Transversal a todas:** 🟢 aviso ativo de falha (P4) — hoje nenhuma dessas 21 telas avisa alguém
que não esteja com ela aberta.

