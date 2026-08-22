# A operação do Weuker (mentor) — o que dá para aprender

> **Escopo e limite.** O servidor `207.180.234.253` (`yesbooster`) é do **Weuker**, mentor do Alex
> neste processo. Este documento é **leitura para ideias**, não plano de adoção: nada aqui deve ser
> incorporado ao nosso processo sem decisão explícita do Alex, e o domínio (páginas, acervo,
> monetização) é dele.
>
> **Lido em 2026-08-22**, direto do servidor: `/opt/yesmidia` (painel + engine),
> `/var/www/higienizador_web` (higienizador web), `/var/www/adops` (motor de anúncio) e o
> `GUIA-Duplicar-Sistema.md`, que é a descrição escrita do próprio sistema dele.

---

## 1. O que existe lá

| App | Onde | O que é |
|---|---|---|
| **yesmidia** (`/studio`) | `/opt/yesmidia`, systemd + gunicorn | painel que recebe mídia, higieniza, agenda em Reels/fotos e monitora — **a esteira inteira num app só** |
| **higienizador_web** | `/var/www/higienizador_web`, Flask | upload → higieniza → devolve `.zip`. Usa o mesmo núcleo (`hygiene_core.py`) do processamento em lote |
| **adops** (`cascade-dashboard`) | `/var/www/adops`, Next 14, PM2 :3099 | painel de **monetização**: 22 publishers, cascata de piso de preço no Google Ad Manager |
| **alfred**, **blog-yesbooster**, **prompt-factory-api** | mesma VPS | métricas, blog e a cópia congelada do nosso prompt-factory |

**Escala declarada no guia dele:** ~70 páginas, 2 contas, 4 idiomas, ~7 posts/dia/página,
6.000+ mídias higienizadas. Nós: 9 páginas, 1 idioma, 5 posts/dia/página, 102 vídeos higienizados.

---

## 2. A relação direta com o nosso processo

### 2.1 A monetização — o site é nosso, a plataforma é dele

`app.realconsulte.com`, para onde o nosso rotador manda a maior parte dos cliques, **é do Alex** —
e está cadastrado como um dos 22 publishers do AdOps do Weuker. **O GAM é dele**, e é nele que
todos os parceiros rodam; ele repassa o faturamento descontando a comissão. `realconsulte.com` e
os demais subdomínios **não** são do Alex.

| | `app.realconsulte.com` (dele) | `app.yourgoodnews.info` (nosso) |
|---|---|---|
| Rede GAM | `/22992748231/` | `/23341739847/` |
| Motor | `adops.yesbooster.app/api/core.js` — cascata | GAM puro |
| Piso de preço | `startValue 800`, `retryDecay 0.78`, até 10 tentativas, piso mínimo 100 | fixo |
| Rewarded | sim (piso 80) | não |
| Offerwall | sim, com cooldown de 1h e textos no idioma do site | não |

**A ideia, em uma frase:** ele não pede um preço ao leilão, ele pede **dez**, começando alto e
baixando 22% a cada não-preenchimento — e quando nada preenche, ainda oferece um anúncio
recompensado ou um offerwall em vez de mostrar página sem anúncio.

### 2.2 A higienização — a nossa receita **é** a dele

O `higienizar.sh` que roda na morgana é a receita do guia dele (§6): `crop` ~5% → `scale` lanczos →
`eq` → `noise` → `unsharp` → `libx264 crf 20` → `exiftool` injetando câmera. Isso confirma que a
portamos certo. As diferenças que sobraram são deliberadas nossas (não gravamos copyright de
marca) ou de versão (ele usa Samsung A25 no app web e iPhone no guia).

**O que ele tem e nós não:**

| Proteção dele | Por que existe (ele apanhou) | Nosso estado |
|---|---|---|
| `flock` global — 1 higienização por vez | ffmpeg concorrente com o **mesmo temporário** corrompeu **~4.700 vídeos** | não temos trava; rodamos 3 lotes à mão em 21–22/08 |
| Temporário único por processo (`$$`+`$RANDOM`) | idem | não temos |
| **Validação com `ffprobe`** antes de aceitar a saída e antes de apagar a fonte | vídeo corrompido é aceito pelo Facebook e **nunca publica** | não validamos |
| Nome de saída `_h<nanossegundos>` | evitar colisão | ✅ temos (foi de lá que veio) |
| `nice -n 19 taskset -c 0,1` | não derrubar os outros sites da VPS | não temos (morgana é dedicada, o risco é menor) |
| Job morto detectado por **PID** | job "rodando para sempre" bloqueando a fila | não temos fila |
| Fallback em 3 níveis (re-encode → só metadado → cópia) | nunca falhar de vez | não temos |
| Imagem também higienizada, e **1 foto → N versões** (crop/ruído/hue diferentes) | reaproveitar a mesma foto em vários idiomas sem duplicata perceptual | não fazemos foto |

### 2.3 Onde o processo dele é mais simples que o nosso

- **Não existe manifesto.** O painel agenda direto na Graph. Nós montamos um `.json` à mão,
  subimos para o Drive e um worker o ingere — três passos e um risco (qualquer `.json` na pasta
  vira lote) que o desenho dele não tem.
- **Legenda é pool consumível.** Ao usar, a legenda sai de `<idioma>.txt` e vai para
  `<idioma>_usadas.txt`; nunca repete até acabar o pool. Nós temos 4 caminhos de legenda, doutrina
  escrita em **comentário de código** e 27% de legendas repetidas.
- **Um app, um banco.** Painel + higienização + agendamento + monitoramento em Flask/SQLite. O
  nosso processo atravessa 4 repos, 4 hosts, o Drive e SSH manual.
- **Cache no SQLite:** consultar a Graph a cada visita levava ~30 s para 70 páginas; lendo do banco,
  0,3 s. É a evidência de que "falta superfície, não fonte" — o mesmo diagnóstico que o nosso doc
  de refundação levantou.

### 2.4 Armadilhas dele que **nós já pagamos ou vamos pagar**

| Armadilha (guia §5) | Nosso caso |
|---|---|
| **5.3 Fuso UTC nas estatísticas** — `created_time` vem em UTC e joga posts da noite para o dia seguinte | já nos mordeu na leitura de lotes por dia |
| **5.4 Agendamento travado por 1 post solto** — o agendador começava depois do último item da fila; a correção é **preencher os horários livres** | nosso `sync` distribui por grade; vale conferir se um item preso à frente trava o lote |
| **5.5 Retry invertido** — repetir **tudo** menos erro claramente permanente (190/200/100), 3 tentativas com espera crescente; e checar **falso-negativo** (a Meta erra mas cria o post) | temos bug de retry de Reel medido em **40/40** publicações |
| **5.9 A Meta cancela agendamento** — vídeo corrompido cria o post que nunca publica; exclusão em massa dispara anti-spam | já batemos no limite de app apagando 40 agendamentos seguidos |
| **Modo Development não distribui** — o post é criado e fica invisível ao público | vale conferir o modo dos nossos dois apps |

---

## 3. O que eu levaria daqui (só como ideia, para o Alex decidir)

1. **Trava + validação na higienização.** `flock`, temporário único e `ffprobe` na saída. É a
   diferença entre 102 vídeos e 4.700 corrompidos, e custa poucas linhas.
2. **Retry invertido no publicador.** Repetir tudo, menos erro permanente — e conferir se o post
   existe antes de contar falha. Ataca um bug nosso já medido.
3. **Pool consumível de legenda.** Resolve a repetição com **dado**, não com doutrina.
4. **Modo prévia/dry-run desde o primeiro dia** em qualquer coisa que publique.
5. **A cascata de piso de preço no nosso próprio destino.** `app.yourgoodnews.info` roda GAM puro;
   o dele roda cascata + rewarded + offerwall. É a única ideia daqui que mexe em **receita**, e
   também a mais delicada — o motor é dele.
6. **Uma superfície só para o operador.** O guia dele mostra que o painel único é o que torna a
   operação tocável por outra pessoa. Hoje seis das nossas quatorze etapas exigem SSH ou editar
   um `.py`.

---

## 4. O que este levantamento NÃO viu (correção do Alex, 22/08)

A operação dele é maior do que os quatro apps que eu li. Ele também tem:

- **servidor de mensageria**, semelhante ao nosso yesbot;
- **legendas geradas no ChatGPT**, à mão — e estávamos justamente tentando automatizar isso;
- **app de gerar prompts de vídeo** — não se sabe se ainda usa ou se voltou a fazer no chat;
- **uma versão do autoblog que o próprio Alex construiu para ele**.

➡️ Quando o mapa for discutido, a pergunta em aberto é: **automatizar do nosso jeito ou do jeito
dele?** Em legenda e prompt, ele foi na direção oposta à nossa — tirou da máquina e pôs na mão.
Isso não é descuido dele; é uma escolha que precisa ser entendida antes de a nossa ser confirmada.

---

**O que eu NÃO levaria:** a injeção de copyright de marca no arquivo (decisão nossa, deliberada),
e a adoção da stack dele por imitação — Flask/SQLite é excelente para o problema dele, mas o
nosso já tem dois produtos rodando em outra pilha.
