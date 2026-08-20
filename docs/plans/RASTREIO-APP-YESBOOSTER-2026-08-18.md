# Rastreio página por página do app do Weuker (yesmidia / yesbooster)

**Data:** 2026-08-18 · **Método:** leitura direta no servidor + cópia dos fontes para análise local.
**Nada foi escrito, movido ou disparado.** Continuação de `ESTUDO-YESBOOSTER-2026-08-18.md` §10.

**Fontes lidas:** `webapp/app.py` (890 l.), `webapp/core.py` (601 l.), `webapp/static/app.js` (1337 l.),
`webapp/auto_worker.py`, `webapp/sync_scheduled.py`, `webapp/sync_published.py`,
`facebook/legendas.py`, `templates/*.html`, `GUIA-Duplicar-Sistema.md`, crontab, banco
`data/yesmidia.db` (somente leitura), logs de cron e de jobs.

---

## 0. Resumo em cinco linhas

O app é **melhor engenharia do que eu esperava** — multi-tenant de verdade, fila de jobs com teto e
reaping por PID, cache SQLite, autorização checada no servidor em todo endpoint. O achado de maior
valor não é o código: é o `GUIA-Duplicar-Sistema.md`, uma **spec portátil escrita para outro Claude
reconstruir tudo**, com uma seção de armadilhas comprada com prejuízo. O defeito de verdade é que
**o que já foi escrito não está ligado** — três correções no `core.py` sem endpoint, e o piloto
automático desligado com o painel mostrando "ativo" em verde.

> **Correções do Alex (18/08), depois da primeira versão:** (a) **"Postar agora" é decisão testada**,
> mais eficiente nos testes em andamento — não contorno; (b) a **fila vazia é ele testando postagem
> esta semana**, não falha; (c) **o foco é o nosso app** — este doc é fonte de padrão e de
> contraexemplo, não plano de trabalho no app dele; (d) a separação mensageria/postagem tem uma
> razão melhor que as minhas: **ffmpeg da higienização come CPU e atrapalha a mensageria**;
> (e) **o System User não traz comentários**. §4.3, §5 e §6 foram reescritos.

---

## 1. Inventário por tela

Arquitetura: Flask serve um shell (`dashboard.html`) com o nome da aba num `data-tab`; o `app.js`
tem um `ROUTES` que despacha para um `render<Aba>()`, que monta a tela inteira em `innerHTML` e
conversa por `fetch` com `/api/*`. **Uma URL por aba** (`/agendar`, `/legendas`…), sem framework,
sem build step. Menus de admin decididos **no servidor** (`is_admin` no template), não por CSS.

| # | Tela | Endpoints | O que escreve no disco / banco |
|---|---|---|---|
| 1 | **Visão geral** `/` | `GET /api/overview` | Nada de dados — **mas tem efeito colateral**: `list_jobs()` chama `reap_zombie_jobs()` (muda status na tabela `jobs`) e `pump_queue()` (**sobe processos de verdade**). Abrir a home promove a fila. |
| 2 | **Enviar conteúdo** `/enviar` | `POST /api/upload/<idioma>`, `POST /api/foto-multi` | `conteudo/[@espaço/]<idioma>/[coleção]/<arquivo>`; foto-multi grava em `data/tmp_upload/<ns>_<nome>` e dispara job. Cria linha em `jobs` + processo `higienizar_seguro.sh`. |
| 3 | **Conteúdo** `/conteudo` | `GET /api/conteudo`, `POST /api/higienizar/<idioma>` | Linha em `jobs` + processo. Indiretamente: `conteudo_processado/…` (saída do ffmpeg) e remoção da fonte. |
| 4 | **Legendas** `/legendas` | `GET/POST /api/legendas/<idioma>` | `legendas/[@espaço/]<idioma>.txt` (append com dedupe contra pool **e** usadas; `\n` escapado). |
| 5 | **Agendar** `/agendar` | `POST /api/agendar`, `GET /api/colecoes`, `POST /api/paginas/<id>/idioma`, polling em `/api/jobs` e `/api/jobs/<id>/log` | 1 linha em `jobs` **por página**; cada job roda `fb_agendar.py`, que consome legenda (`<idioma>.txt` → `_usadas.txt`), move a mídia para `conteudo_agendado/` e grava em `scheduled_posts`. Também `UPDATE pages SET idioma`. |
| 6 | **Páginas** `/paginas` | `GET /api/paginas`, `POST /api/paginas/sync/<conta>`, `POST /api/paginas/<id>/idioma`, `POST /api/contas/<conta>/isolamento` | `pages` (upsert vindo da Graph API); `facebook/accounts/<conta>/config.json` (flag `isolado`). |
| 7 | **Publicações** `/publicacoes` | `GET /api/publicacoes` | Nada — só lê `published_posts`. Grade de 7 dias × página, ordenada com as paradas no topo. |
| 8 | **Contas Facebook** `/contas` | `GET /api/contas/detalhes`, `POST/PUT/DELETE /api/contas`, `POST .../isolamento`, `GET /fb/connect/<conta>`, `GET /fb/callback` | `facebook/accounts/<id>/config.json`; `.fb_token` com **chmod 600**; `pages`; no DELETE também limpa `users.accounts`. |
| 9 | **Automático** `/automatico` | **nenhum** | **Nada. HTML 100% estático.** Ver §4.2. |
| 10 | **Usuários** `/usuarios` | `GET/POST /api/usuarios`, `PUT/DELETE /api/usuarios/<id>` | `users`. Protege contra excluir a si mesmo e contra rebaixar/excluir o último admin. |

**Estado real medido hoje:** 5 contas, **151 páginas**, 5 usuários. Mapa de acesso lido da tabela
`users` (`accounts`) e dos `config.json`:

| Conta | Páginas | Quem enxerga | Pool de legendas |
|---|---|---|---|
| **`solange`** | **8** | só admins (**`alex`**, `admin`) | **equipe** (`isolado:false`) |
| `denise` | 41 | usuário `weuker` | equipe (`isolado:false`) |
| `anapost` | 39 | usuário `Gabriel` | próprio (`@anapost`) |
| `yesviral` | 37 | usuário `Gabriel` | próprio (`@yesviral`) |
| `alessandro` | 26 | ninguém atribuído | equipe (`isolado:false`) |

> ⚠️ **Nenhuma dessas contas é operação real do Alex** *(corrigido em 2026-08-19)*. As quatro
> primeiras são da operação do Weuker e da equipe dele; `solange`, a única ligada ao Alex, é
> **conta de teste** — não abastece publicação real e não consome o pool de legendas da equipe.
>
> Duas versões anteriores erraram aqui: a primeira listou `alessandro` como item de ação do Alex;
> a segunda concluiu, da flag `isolado:false`, que `solange` beberia do pool envenenado do §4.5 e
> que havia um prazo correndo. **As duas estavam erradas** — a segunda por inferir consequência
> operacional de uma flag de configuração sem confirmar se a conta publica. Ver o §8, retirado.
>
> O mapa acima continua válido como retrato do app dele. Só não há, nele, item de ação nosso.

---

## 2. O que vale a pena aproveitar

Em ordem de valor, e só o que eu consigo defender com o código na mão.

### 2.1 ⭐ O `GUIA-Duplicar-Sistema.md` inteiro
É o achado mais valioso do rastreio e não estava no radar. 13KB, escrito explicitamente como
*"documento técnico para reproduzir o sistema do zero em outra VPS, com outro Claude"* — inclui
até um §8 "Prompt sugerido para o Claude dele". A §5, **"Armadilhas críticas (aprendidas na
prática)"**, é uma lista de nove erros com o custo real de cada um. Amostra:

- **5.1** ffmpeg concorrente com o mesmo temporário → **~4.700 vídeos corrompidos** (só cabeçalho).
- **5.3** `created_time` da Graph API vem em UTC → posts de 21h–23h50 contavam no dia seguinte.
- **5.4** o agendador começava depois do *último* post da fila → um post solto lá na frente
  travava tudo em "0 agendados". Correção: buscar **todos** os horários ocupados e preencher os
  livres com tolerância de ±30 min — o que **também torna o reagendamento idempotente**.
- **5.5** inverter a lógica do retry: repetir **tudo** exceto erros claramente permanentes
  (190 token, 200 permissão, 100 parâmetro). E tratar o falso-negativo: *o Facebook às vezes
  retorna erro mas cria o post* — conferir antes de contar falha.
- **5.9** app em modo Development cria o post mas **não distribui** (invisível ao público) —
  "foi um dia perdido nisso".

**Isto é conhecimento comprado com prejuízo.** Vale adotar a §5.5 (retry por lista de
*permanentes*, não de transitórios) e a §5.4 (idempotência por preenchimento de buracos) mesmo
onde a gente não mexe com Facebook — são padrões, não detalhes de Graph API.

### 2.2 ⭐ Fila de jobs do `core.py`
A parte mais bem-feita do código. Vale copiar o desenho quase inteiro:

- **`_pid_alive()`** com o comentário mais honesto do repo: o veredito não pode depender do
  `waitpid`, porque quem pergunta (gunicorn, cron) quase nunca é o pai — estado `Z` já é prova de
  término. Até 14/08 o `return False` estava **dentro do try**, a exceção pulava para o `pass`, e
  a função respondia "vivo" — travando a fila para sempre.
- **Exit code num arquivo `.exit`** escrito por um wrapper `bash -c '"$@"; echo $? > …'`. É o que
  permite distinguir `done` / `error` / `interrupted` sem parsear log.
- **Teto de concorrência** (`MAX_CONCURRENT_JOBS=5`) com status `queued` e `pump_queue()` FIFO.
  Nasceu de um incidente datado: 41 páginas viravam 41 Popen simultâneos contra a Graph API.
- **`has_running_job(kind,target)`** contando `queued` como ocupado — antiduplicata por alvo.

### 2.3 Upload em massa do `app.js`
`uploadBatches()`: lotes de 4, 3 lotes em paralelo, **retry por lote** (3 tentativas com backoff),
barra de progresso com `ok / já existiam / falhas` separados, `beforeunload` guard durante o envio,
e **"pular se já existe" por nome** — o que faz "reenviar tudo depois de uma queda" subir só o que
falta. ~60 linhas, sem dependência. Direto aproveitável no `/imagens`.

### 2.4 Mensagens de erro que dizem o que fazer
O padrão de erro do `fb_agendar.py` é melhor que o nosso:

> `RuntimeError: Não foi possível obter o token da página 981061915092661: Application has been
> deleted. (HTTP 400, code 190). Provável APP/TOKEN INVÁLIDO — reconecte a conta no painel
> (Contas → Conectar via Facebook). Se o app foi banido pela Meta, crie um app novo antes de
> reconectar.`

Erro técnico + diagnóstico + **a aba exata onde se resolve** + o plano B. Custa uma f-string.

### 2.5 Coisas menores que valem a cópia
- **Cache-busting por mtime** (`app.js?v={{ js_v }}`) — nasceu de CSS/JS cacheado por dias no
  Cloudflare (guia §5.8). Nosso deploy já tropeçou nisso (ver `verificar-deploy-por-conteudo`).
- **`clean_colecao()`**: regex `[A-Za-z0-9À-ÿ][A-Za-z0-9À-ÿ _-]{0,39}` bloqueando `/`, `.` e `@`
  — path traversal **e** colisão com as pastas de espaço `@conta` no mesmo validador.
- **Espaços de conteúdo** (`""` = equipe, `@conta` = isolado) como uma dimensão só, atravessando
  mídia *e* legendas, com `require_space()` em todo endpoint. Desenho de multi-tenancy barato e
  coerente.
- **Nunca chamar a API na renderização**: tudo sai do SQLite (~0,3s vs ~30s), sincronizado por
  cron e logo após agendar.

---

## 3. O que ignoramos

| Item | Por quê |
|---|---|
| A camada Flask/`innerHTML` inteira | Nosso app é React+Vite sobre PocketBase. Copiar tela não faz sentido; copiar **padrão** faz. |
| O modelo de legenda em arquivo `.txt` | O pool FIFO em texto plano é a raiz de dois defeitos dele (§4.5 e o `[POEMA` do estudo anterior). Nosso PocketBase já resolve com registro + campo. |
| A aba "Automático" | Não faz nada. É um cartaz. |
| O prompt do ChatGPT hardcoded no frontend | Já documentado no estudo anterior. Nós temos gerador com provider real (`ai_providers`); copiar o copy-paste manual seria andar para trás. |
| `sync_scheduled.py` como está | O `DELETE` antes do refetch é um defeito de desenho (§4.4), não um padrão. |

---

## 4. Defeitos verificados no app dele

Tudo abaixo foi **medido hoje**, não inferido.

### 4.1 🚨 A correção do incidente de 13/08 foi escrita e nunca ligada
O `core.py` tem `jobs_by_ids()` com um docstring que descreve o incidente com precisão:

> *"**Não use 'os últimos N' para acompanhar lote.** Um lote maior que N deixa os jobs mais antigos
> de fora, eles nunca saem do conjunto de pendentes e a tela de execução espera para sempre. Foi o
> incidente de 13/08: 41 páginas contra o teto de 30, painel parado em 'rodando 30/41' enquanto as
> 41 já tinham publicado."*

**Não existe nenhum chamador.** `grep -rn jobs_by_ids` em todo o `/opt/yesmidia` devolve só a
própria definição. E o `app.js` continua fazendo exatamente o que o docstring proíbe:

```js
// app.js:775 — dentro do loop de acompanhamento do lote
const jobs = await api("/api/jobs");     // → user_jobs(30): os ÚLTIMOS 30
```

Com 151 páginas e um botão "Selecionar todas" bem à vista, **o bug continua vivo e é fácil de
alcançar**. A correção existe, testada em pensamento, a um endpoint de distância.

Mesma história para **`failed_jobs_since()`** — cujo docstring diz *"alimenta a faixa de atenção
da visão geral"* — e **`list_scheduled_posts()`** (o rastreio mídia→post por `media_name`).
Nenhum dos dois tem endpoint. A faixa de atenção da visão geral só mostra páginas paradas e fila
baixa; e a pergunta "que arquivo virou esta publicação?" não é respondível pela UI, embora o dado
esteja gravado.

### 4.2 🚨 A aba "Automático" mente
`renderAutomatico()` é HTML estático: três linhas com `<span class="badge ok">ativo</span>`
cravado no código. Não há fetch, não há endpoint, não há como ligar ou desligar nada pela tela.

A realidade, medida:

```
$ cat /opt/yesmidia/data/auto_config.json
(NÃO EXISTE)                     → auto_worker cai no DEFAULTS {"enabled": False}

$ tail -6 /opt/yesmidia/data/cron_auto.log
[auto] desabilitado (data/auto_config.json)      ← ×6, a cada 10 min
```

O **"Piloto automático" está desligado** e o painel exibe "ativo" em verde. A única coisa que o
cron faz de fato é `pump_queue()`, que roda **antes** do check de `enabled` (de propósito, e o
comentário explica bem: um lote enfileirado precisa andar mesmo com o automático desligado).

O bloco "Configuração do cron" da mesma aba também está desatualizado: mostra 3 crons; o crontab
real tem **6** do yesmidia (faltam `backup_yesmidia.py`, `limpar_agendado.py` e
`notificar_falhas.py`).

### 4.3 O painel não acompanhou a mudança de modo de operação
> **Correção do Alex (18/08), depois da primeira versão deste doc:** o que eu tinha escrito aqui
> como "o motor está sendo contornado" **estava errado**. **"Postar agora" tem se mostrado mais
> eficiente nos testes em andamento** — é decisão medida, não gambiarra. E a fila vazia é o Alex
> **testando postagem esta semana**, não o sistema falhando. Corrigido abaixo; o que sobra de
> defeito é só o painel.

```
últimos 400 jobs 'agendar':  333 usaram "Postar agora" (83%)  ·  67 agendaram de fato
tabela scheduled_posts:      0 linhas
```

A operação está rodando no botão **⚡ Postar agora** (publica 1 mídia por página, ignora data e
grade) — por escolha, e com teste rodando. O defeito real é que **toda a camada de monitoramento
foi desenhada em cima da fila agendada**, e nada disso foi revisto:

- KPI "Agendados no Facebook" → **0**
- `fila_baixa` = páginas com fila < 5 → **as 151**, então a faixa de atenção vira ruído permanente
- "⚠️ Acabando em breve" → vazio

Ou seja: as duas telas de monitoramento (Visão geral e metade da Agendar) medem uma coisa que a
operação deixou de usar. **A lição que interessa ao nosso app: quando o modo de operação muda, o
painel precisa mudar de métrica junto — senão ele não fica errado, fica irrelevante.**

### 4.4 `sync_scheduled.py` apaga antes de saber se consegue reescrever

```python
conn.execute("DELETE FROM scheduled_posts WHERE page_id=?", (page_id,))   # apaga primeiro
...
r = requests.get(url, params=params, timeout=60)
if not r.ok:
    break                    # ← falhou: sai calado, e o DELETE fica de pé
```

`DELETE` incondicional seguido de refetch que pode falhar em silêncio, sem transação envolvendo os
dois. Qualquer instabilidade da Graph API zera o cache da fila daquela página até o próximo cron
(3h depois). Hoje o efeito prático está mascarado pelo §4.3 (a fila está vazia de qualquer jeito),
mas o desenho é uma armadilha esperando o momento.

### 4.5 🚨 Aviso para dar a ele: 1.000 legendas `[POEMA NNNN]` na frente da fila
O estudo anterior levantou o prefixo publicável. **Medi o risco hoje e ele é concreto:**

```
legendas/espanhol.txt        (pool da EQUIPE)  1248 linhas · 1000 com prefixo [POEMA
legendas/espanhol_usadas.txt (já consumidas)    752 linhas ·    0 com prefixo [POEMA
```

Contas que comem desse pool (`isolado=false`): **alessandro, denise, solange** — `denise` é a
conta do próprio Weuker, com 41 páginas, e publicou 850 posts nos últimos 7 dias.

Como o pool é FIFO e as 752 já consumidas não tinham o prefixo, as **248 legendas limpas estão na
frente e as 1.000 sujas logo atrás**. Não é hipótese: é uma data. Quando as 248 acabarem, a
primeira publicação sai com `[POEMA 0001]` literal no Facebook. `consume_caption()` só desescapa
`\n` — não há nada no caminho que remova o prefixo.

### 4.6 A conta `alessandro` está morta há 9 dias e ninguém agiu
26 páginas, todas devolvendo `code 190 — Error validating application. **Application has been
deleted.**` Último post: **2026-08-09**. O alerta funciona (o Telegram disparou "avisado: 41
falhas"), o erro é claríssimo e diz o que fazer — mas o painel, que é onde a pessoa olha, **não
mostra falha de job em lugar nenhum** (§4.1). 313 jobs `agendar` falharam em 7 dias (~18%).

### 4.7 Miudezas
- **UI de 4 idiomas para uma operação monolíngue.** `IDIOMAS` tem PT/EN/ES/FR; o diretório
  `legendas/` só tem espanhol. A aba Legendas mostra 3 cards eternamente em "crítico" (meta 500),
  e o prompt do ChatGPT é hardcoded em `ESPAÑOL` com a instrução manual "ajuste quantidade/idioma".
- **Usuário fantasma:** `jefter` é `is_admin=0` com `accounts=[]` → `user_spaces()` devolve vazio
  → cai no `SEM_ACESSO` em toda tela. Login que funciona e não mostra nada.
- **`GET /api/overview` sobe processos.** `pump_queue()` no caminho de um GET é deliberado e está
  comentado, mas é um GET com efeito colateral de spawn — vale saber antes de copiar o padrão.

---

## 5. A tese: levar nossas ideias para o app dele, ou reconstruir?

**Levar para o app dele.** E com uma ressalva que muda a prioridade.

**A favor de aproveitar:** a fundação está de pé e é boa — multi-tenant real com autorização
checada no servidor em todos os endpoints, fila de jobs com teto/reaping/exit-code, cache SQLite
que responde em 0,3s, OAuth do Facebook fechado com `state`, token em 0600, backup diário rodando
(vi os `.db` de 16, 17 e 18/08). Reconstruir isso seria repagar as nove armadilhas da §5 do guia,
uma das quais custou 4.700 vídeos.

**Contra reconstruir:** nada aqui é gargalo de arquitetura.

**A ressalva:** o que trava aquele app não é falta de funcionalidade — é que **o que já existe não
está ligado** (§4.1, §4.2). Somar feature antes de fechar esse buraco é molhar o chão.

### O que isso vira no NOSSO app
> **Direção do Alex (18/08):** o foco é o prompt-factory. O rastreio serve como fonte de padrão e
> de contraexemplo — não como plano de trabalho no app dele.

O que atravessa para cá, em ordem de valor:

1. **A §5 do `GUIA-Duplicar-Sistema.md`** (armadilhas) — retry por lista de erros **permanentes**,
   operação idempotente por preenchimento de buracos, validação da saída antes de apagar a fonte.
   São padrões, não detalhes de Graph API. Entra na PF-6 junto com a receita de higienização.
2. **A fila de jobs do `core.py`** (§2.2) — teto de concorrência, `queued` + `pump_queue()` FIFO,
   exit-code em arquivo, antiduplicata por alvo. É o desenho que a nossa geração em lote pede.
3. **O upload em massa do `app.js`** (§2.3) — lotes com retry, "pular se já existe", guard de
   saída. Direto para o `/imagens`.
4. **A lição do §4.3 como regra nossa:** painel que mede o modo de operação antigo não fica
   errado, fica irrelevante. Vale conferir se as nossas telas medem o que a operação usa **hoje**.
5. **A assimetria a explorar:** ele copia-e-cola prompt no ChatGPT; nós temos provider
   configurado, doutrina versionada por migration e catálogo em banco. A vantagem é nossa e é onde
   ela deve ser aprofundada.

**Contrapartida honesta, e é o único ponto em que o método dele ganha do nosso:** o desenho
fatorial em blocos (estudo §4, geração C) permite **atribuir desempenho** a molde, CTA ou emoji
separadamente. Nosso catálogo sorteia de pools — mais variedade, atribuição zero. Isso é dívida
nossa, não dele.

---

## 6. Mensageria × postagem: separar por desenho ou por herança?

**Separar. Três razões, e a mais forte é a do Alex.**

A origem é herança: `yesmidia` (Python/Flask/SQLite/arquivos `.txt`) e `yesbot` (Node/MariaDB
`yb_templates`, em outro host, via PM2) nunca se encontraram — stacks, hosts e modelos de dados
diferentes, sem uma linha de DM no `webapp/`. Mas herança não é argumento; estes três são:

1. **Recurso (razão do Alex, e é a decisiva).** A higienização é **ffmpeg em lote** — CPU cheia,
   por minutos, em rajada. Mensageria é I/O curto e latente, que precisa responder na hora.
   Rodar os dois no mesmo host faz o vídeo atrasar a DM. Não é hipótese: o próprio guia dele já
   trata o sintoma com `nice -n 19 taskset -c 0,1` (§5.7) — ou seja, **a contenção já é conhecida
   e hoje é mitigada com paliativo**. Separar host resolve na raiz o que o `taskset` só ameniza.
2. **Raio de explosão.** Postagem falha barulhento e barato (313 jobs em erro, nada quebrado,
   dá para reprocessar). Mensageria falha caro: o staging do yesbot tem **7 páginas com
   `bot_enabled=1` e tokens válidos** — manda DM de verdade para pessoa de verdade. Não devem
   dividir processo, banco nem fila.
3. **Fronteira de credencial.** **O System User não traz comentários** (fato do Alex). Então o
   caminho comentário → DM depende de webhook de página, não do token de publicação: são
   superfícies de autenticação distintas, e forçar um sistema só obrigaria a concentrar
   credenciais que hoje vivem separadas — piorando também o item 2.

**Recomendação:** separados no runtime — e agora com razão de capacidade, não só de risco.
Unificar apenas a **camada de conteúdo** (legenda e template de DM saindo do mesmo repertório, com
a mesma doutrina e o mesmo versionamento) e a **observabilidade** (um lugar só onde falha
aparece). Fundir os executores não compra nada e mistura CPU, risco e credencial de uma vez.

---

## 7. O que NÃO foi verificado

- **`fb_agendar.py` e `higienizar/*.sh` linha a linha** — li o que os chamadores usam e o que o
  guia documenta, não o código inteiro. A `GRADES` e o jitter vieram do estudo anterior.
- **`sync_published.py`** — só confirmei que roda e alimenta `published_posts`.
- **`style.css`** (22KB) — não avaliei o visual, só a estrutura.
- **A fila do lado do Facebook** — sei que `scheduled_posts` (cache local) tem 0 linhas; não
  confirmei o estado no Facebook, porque isso exigiria usar o token de lá (fora da regra de
  conduta deste levantamento). **Respondido pelo Alex:** a fila está vazia porque ele está
  **testando postagem esta semana**; "Postar agora" tem se mostrado mais eficiente nos testes.
- **`alfred_db`** (métricas) — segue sem cruzamento com legenda, como no estudo anterior.

---

## 8. ~~O único item que é do Alex~~ — RETIRADO (corrigido em 2026-08-19)

> ⚠️ **Este parágrafo estava errado e foi removido.** A versão original afirmava que a conta
> `solange` era do Alex, era `isolado:false` e por isso consumiria o pool `legendas/espanhol.txt`
> — onde 1.000 das 1.248 legendas carregam o prefixo literal `[POEMA NNNN]` — e que em poucos dias
> uma publicação sairia com esse prefixo no Facebook.
>
> **Correção do Alex (19/08):** `solange` naquele app é **conta de teste**. Ela não abastece
> publicação real e não "bebe" daquele pool. Não há relógio correndo, e não havia item de ação
> dele neste levantamento.
>
> **O erro de raciocínio, para não repetir:** eu inferi consequência operacional a partir de uma
> flag de configuração (`isolado:false`) sem confirmar se a conta estava em uso real. Configuração
> descreve o que *aconteceria* se a conta publicasse — não prova que ela publica.
>
> O achado técnico sobre o pool (as 1.000 legendas com prefixo, §4.5) continua válido **como fato
> do app dele**, e segue sendo assunto da operação do Weuker — não nosso.

**Conclusão revisada do rastreio:** nenhum item aqui é ação do Alex. Todo o valor do levantamento é
como fonte de padrão e de contraexemplo para o **nosso** app — consolidado em
`ESTEIRA-COMPARATIVO-2026-08-19.md`, que compara a esteira inteira item a item e decide a topologia.
