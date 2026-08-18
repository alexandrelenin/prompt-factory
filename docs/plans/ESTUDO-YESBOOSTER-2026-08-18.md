# Estudo do yesbooster (operação do Weuker) — achados e o que vale adotar

**Data:** 2026-08-18 · **Método:** leitura direta no servidor, **somente leitura**, nada escrito.
**Objetivo:** entender o padrão de mensagens e a esteira dele para decidir o que aproveitamos.

> **Este documento é a base para a próxima tarefa:** rastreio página por página do app dele,
> para decidir entre (a) aproveitar o que ele tem, ou (b) levar nossas ideias para o app dele —
> e, em qualquer caso, avaliar **separar a mensageria das postagens** (ver §8).

---

## 1. Acesso e regra de conduta

- `ssh yesbooster` (IP `207.180.234.253`; chave instalada 12/08 — ver `~/.secrets/yesbooster-server.env`).
- Painel: `https://yesbooster.app/studio/`.
- **Tudo o que está aqui foi obtido só com leitura.** É produção de outra pessoa: nada de
  escrever, mover, disparar job ou tocar em token. Se precisar medir, copie para o seu lado.

---

## 2. A esteira, em três estágios

```
conteudo/<idioma>/            → higienizar/processar_conteudo.sh → conteudo_processado/<idioma>/
conteudo_processado/ + legendas/<idioma>.txt → facebook/fb_agendar.py → agenda no Facebook
```

Base: `/opt/yesmidia/`. Diretórios: `conteudo/`, `conteudo_processado/`, `conteudo_agendado/`,
`legendas/`, `higienizar/`, `facebook/`, `webapp/`, `scripts/`, `data/`.

O publicador, por slot livre: **reivindica** a mídia (`claim_media`, evita dois jobs pegarem a
mesma) → **consome** uma legenda do pool (FIFO: sai do `.txt`, entra no `_usadas.txt`, recicla
quando esgota) → agenda reel ou foto. Conta com `isolado: true` usa pool próprio em
`legendas/@<conta>/`.

**Cadência (espanhol):** 7 slots/dia — 10, 14, 16, 18, 20, 22, 23:50 — com **jitter de ±0-12 min**
por post e tolerância de ±30 min para considerar horário ocupado (`GRADES` em `fb_agendar.py:43`).

---

## 3. ⭐ Receita de higienização — adotar quase inteira na PF-6

`/opt/yesmidia/higienizar/processar_conteudo.sh`

**Vídeo:**
```
ffmpeg -map_metadata -1 -map_chapters -1 \
  -vf "crop=trunc(iw*0.95/2)*2:trunc(ih*0.95/2)*2,scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos,
       eq=contrast=1.02:saturation=1.03,noise=alls=6:allf=t+u,unsharp=5:5:0.30:5:5:0.0" \
  -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -movflags +faststart
exiftool -api QuickTimeUTC=1 -Keys:Make="Apple" -Keys:Model="iPhone 15 Pro" -Keys:Copyright="© YesMídia"
```

**Foto:** igual com `crop=0.97`, `noise=alls=7:allf=t`, `-q:v 2`, e EXIF (`-EXIF:Make/Model/Copyright`).

**As proteções valem tanto quanto a receita:**
- `flock` global com timeout de 2h — uma higienização por vez;
- temporário único por processo (`.tmp_$$_${RANDOM}`);
- **validação `ffprobe` antes de aceitar a saída E antes de apagar a fonte** (vídeo: duração > 0.5s
  e > 10KB; foto: largura legível e > 5KB);
- nome de saída `_h<nanossegundos>` — nunca colide;
- `higienizar_seguro.sh`: `nice -n 19` + `taskset -c 0,1` para não comer a VPS.

**`higienizar_foto_multi.sh` — 1 foto → N versões perceptualmente distintas, uma por idioma.**
Varia `crop` (0.97 − i*0.008), `noise` (6+i) e `hue` (i*1.5 − 2) pelo índice do idioma. Resolve
reuso da mesma mídia em várias contas sem duplicata perceptual. **É a ideia mais reaproveitável
do lote depois da receita em si.**

---

## 4. Padrão das legendas — três gerações distintas

Estrutura comum: `<corpo> <emojis>` + linha em branco + `<CTA de uma linha>`.
No arquivo, cada legenda é UMA linha com `\n` escapado; `consume_caption` desescapa na hora de usar.

| | Origem | Volume | Mediana | Emojis | CTAs distintos | Marca registrada |
|---|---|---|---|---|---|---|
| **A** | prompt do app (ChatGPT) | 289 no pool + 1.082 publicadas (@anapost) | **107** chars | 2 | 40 / 122 | acentuação correta |
| **B** | externa, sem rastro | 1.000 | **173** | 1 | 59 | prefixo `[POEMA 0001]`, corpo sempre "Yo…", **acentos perdidos** ("aprendi", "sabiduria") |
| **C** | externa, sem rastro (@yesviral) | 163 | **221** | 2 | **5** | 6 moldes fixos × 25 variações |

**Geração C é desenho fatorial em blocos de 25** — 6 moldes de abertura, cada um com 25 variações
só da metáfora e fecho literal repetido; CTAs em blocos de 25; pares de emoji em blocos de 10.
Isso **permite atribuir desempenho** a molde, CTA ou emoji separadamente. Nosso catálogo sorteia de
pools: variedade maior, atribuição zero. *(Não verifiquei se ele de fato mede — existe um
`alfred_db` com `daily_metrics`/`placement_metrics` no mesmo servidor, não cruzado com legenda.)*

**Distribuição de ação (@anapost, 1.082 publicadas):** termina em pergunta 438 (~40%),
menciona/etiqueta 53, comparte 49, guarda 40, "cuéntame tu historia" 22 (~2%), seta 👇 **zero**.

---

## 5. ⭐ O prompt dele — e o defeito medido

Vive no **frontend do próprio app**: `/opt/yesmidia/webapp/static/app.js:485`, bloco
"📖 Gerar com o ChatGPT", com botão de copiar. O fluxo é manual: cola no ChatGPT → copia a
resposta separada por `---` → cola no campo → **Cadastrar** (dedupe automático, `add_captions`).

```
Genera 200 legendas ÚNICAS en ESPAÑOL para publicaciones de Facebook dirigidas a mujeres de 40+.

FORMATO OBLIGATORIO de cada legenda:
1. Un POEMA corto de MÁXIMO 2 líneas, escrito en PRIMERA PERSONA por un hombre maduro que le
   habla directamente a una mujer de 40+, terminando con DOS emojis.
2. Una línea en blanco.
3. Un "hook" de UNA sola línea: una pregunta o llamada a la interacción (comentar, etiquetar, reaccionar).

REGLAS:
- IMPORTANTE: debe ser un POEMA de verdad — lenguaje poético, metáforas, comparaciones, ritmo.
- Separa cada legenda con una línea que contenga solo: ---
- Ninguna legenda puede repetirse.
- Tono: romántico, respetuoso, admiración por la madurez. Nada vulgar.
- Temas variados: admiración, madurez, deseo romántico, promesas de hombre serio, recomenzar,
  vida cotidiana, autoestima de ella, humor ligero.

EJEMPLO:
No me enamoré de tus años, me enamoré de la mujer que construiste con ellos. 🌹🔥

¿Sigues creyendo en el amor verdadero?
---
Eres como el buen vino: cada año más irresistible. 🍷😍

Etiqueta a una amiga que mejora con el tiempo.
```

### 🚨 O exemplo vaza e vira o padrão

O hook do EXEMPLO — *"¿Sigues creyendo en el amor verdadero?"* — é **o CTA mais frequente de
toda a operação**: 37× no pool da equipe e 31× nas publicadas do @anapost. O corpo do exemplo
("buen vino") também reaparece literal.

**Aplicar a nós:** a nossa doutrina também usa exemplos dentro dos prompts. Vale medir se o mesmo
vazamento acontece — se acontecer, o exemplo está funcionando como molde, não como ilustração.

---

## 6. ⭐ O que eu sugeri adotar (em ordem de valor)

1. **A receita de higienização inteira, com as proteções** → PF-6. Está medida e em produção há
   meses; derivar de novo é desperdício. (§3)
2. **`higienizar_foto_multi.sh`** — N versões perceptualmente distintas da mesma mídia. (§3)
3. **Desenho em blocos para poder atribuir desempenho** — segurar uma variável e variar outra, em
   vez de sortear tudo. É a diferença de método mais relevante entre as duas operações. (§4)
4. **Medir vazamento de exemplo nos nossos prompts.** (§5)
5. **Comparar o tamanho das nossas legendas** com a mediana de 107-108 chars da conta de volume.
   *(Sugerido, não executado.)*
6. **Jitter no horário de postagem** (±0-12 min) — detalhe barato que evita padrão cravado. (§2)

---

## 7. Defeitos observados na operação dele (não são nossos, mas dá para avisar)

- **`[POEMA NNNN]` é publicável.** 1.000 das 1.289 legendas do pool **compartilhado da equipe**
  têm o prefixo, e **nada no código o remove** (`consume_caption` só desescapa `\n`). Os pools das
  contas que publicam de verdade não têm nenhum — então hoje ninguém foi mordido, mas quem
  consumir do pool da equipe publica `[POEMA 0034]` literal no Facebook.
- **Acentuação perdida** na geração B (espanhol sem acento em volume).

---

## 8. Mensageria × postagem — o dado que interessa para a decisão

**Na operação dele isso já é separado, em servidores diferentes:**

| | Postagem | Mensageria |
|---|---|---|
| Sistema | `yesmidia` (`/opt/yesmidia`, yesbooster) | `yesbot` (app `jrnetwork` no Coolify do druska = staging; prod em `82.197.65.46` via PM2) |
| Conteúdo | legendas em arquivo `.txt`, pool FIFO | templates no MariaDB (`yb_templates`) |
| Padrão | corpo + emojis + CTA, 7 posts/dia | drip nomeado `S<semana>_D<dia>_<hora>` — 2 msgs/dia (09h e 21h), 2 semanas |

O drip de DM tem **26 templates**: semana 1 completa (14), semana 2 com **dois buracos**
(`S2_D4_21` e `S2_D7_21` não existem). Padrão: texto curto e íntimo + 1-2 botões com link
(`yesly.cc/te-escribi`, `yesly.cc/mensaje-hoy`); manhã = curiosidade em lista ("5 hábitos",
"3 frases"), noite = intimidade ("léelo antes de dormir", "en voz baja").

*(Dados lidos do banco do STAGING no druska, que carrega snapshot de produção; o prod do yesbot
não foi tocado.)*

---

## 9. O que NÃO foi verificado

- Se ele mede desempenho por legenda (o `alfred_db` existe; o cruzamento não foi checado).
- O app página por página — **é a próxima tarefa**.
- A origem das gerações B e C (não há prompt, log ou arquivo delas no servidor).
- Rastro de geração de **vídeo**: apareceram nomes como
  `PROMPT-467-FALA-DE-7S-Yo-descubri-que-la-vida-me-e…` e uma coleção "Close-Up Atlético
  Romântico", além de `Man_touching_chin_speaking_Spanish_202608181729` (mão ancorada, de 18/08).
  Não investigado.

---

## 10. Brief da próxima tarefa (rastreio página por página)

Objetivo: percorrer o app dele tela a tela (`webapp/app.py` + `webapp/static/app.js`, abas
`enviar`, `conteudo`, `legendas`, `agendar`, `paginas`, …) e produzir:

1. inventário de funcionalidades por tela, com o que cada uma escreve no disco/banco;
2. o que **aproveitamos** (código, receita ou ideia) e o que ignoramos;
3. avaliação da tese: **vale mais levar nossas ideias para o app dele** do que reconstruir?
4. decisão sobre **separar mensageria de postagem** — na casa dele já são dois sistemas; a
   pergunta é se a separação é boa por desenho ou só herança histórica.
