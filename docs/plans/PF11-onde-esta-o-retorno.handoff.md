# PF-11 — Onde está o retorno (medição de 2026-09-05)

> **Status:** levantamento fechado, **nada implementado**. Aguarda portão de aprovação do Alex.
> **Regra desta página:** toda linha tem o comando que a prova. Fato com mais de duas semanas
> aqui é suspeito, não verdade.

## TL;DR

1. O provider de IA está **certo** e o modelo **obedece** a doutrina PF-1 quando é chamado.
2. As legendas que vão ao ar **não vêm do app nem do PocketBase** — vêm do `montar_manifesto.py`,
   que já tem **validador de doutrina** (melhor que o app, que não tem).
3. O canal **ligou em 25/08**: 90.807 comentários em 12 dias (era 0 até 24/08). O `ESTADO.md`
   L7/L8 ("ninguém comenta", System User) está **obsoleto**.
4. **O maior retorno não é legenda: é alcance.** As duas maiores páginas concentram **51% da
   audiência** e entregam **5% dos comentários**, e ~75% desse buraco é **distribuição**, não CTA.

---

## 1. Provider de IA — o que está configurado

| | |
|---|---|
| Endpoint | `https://opencode.ai/zen/go/v1` (plano **Go = cota**, não pay-per-token) |
| Modelo | `mimo-v2.5-pro` |
| Chave | env `OPENCODE_GO_API_KEY` |
| Escopo | `generation_type=all` → falas, legendas, cenários, looks, cenas de imagem e revisor |
| Prod | `ai_providers` id `yyqhceoea3jxrwv` ("OpenCode Zen (Alex)"), único registro, ativo |
| Staging | mesmo modelo, registro "OpenCode Go" |

```bash
curl -s -A 'pf/1.0' https://prompt-factory.readclarito.com/prompt-factory/api/health
curl -s -A 'pf/1.0' https://staging-prompt-factory.readclarito.com/api/health
# → provider.ok=true, model=mimo-v2.5-pro, fallback=false nos dois
curl -s -H "Authorization: Bearer $(head -1 ~/.secrets/opencode-zen.key)" \
     https://opencode.ai/zen/go/v1/usage
# → {"rolling":11%,"weekly":9%,"monthly":57%} (05/09, reset 12/09)
```

Os prompts de sistema vivos vêm da coleção `ai_prompts` do PB e **são a doutrina PF-1**,
idênticos ao código. O servidor está correto.

Dois defeitos de código confirmados:
- `validateAndFilterCaptions` (`api/server.js`) **só checa string não-vazia** — a regra dura
  ("o CTA tem de conter comenta/comentario/escríbeme") **não tem validador**.
- `estimateCostUsd()` ainda tem preço do gpt-4o-mini cravado — custo exibido está errado
  (e no plano Go nem se aplica).

## 2. Varredura de modelos do OpenCode Go

Prompts reais de prod, `max_tokens` real do app, **serial** (em paralelo tudo degrada:
`mimo-v2.5` foi de 6,7s para 152s com 24 chamadas concorrentes).

| modelo | ok | latência | tokens saída | doutrina |
|---|---|---|---|---|
| `mimo-v2.5-pro` (atual) | ✅ | 13-15s | 439-626 | 5/5 |
| `mimo-v2.5` | ✅ **mais barato** | **6,7s** | **398** | 4/5 (errou "nomear a ação" 1×) |
| `deepseek-v4-flash` | ✅ 4/4 | 30-84s | **2.710-7.681** | 10/10 |
| `glm-5.3-flash` | ⚠️ 1 de 2 truncou | 25-65s | 1.307-3.500 | 5/5 |
| `qwen3.8-flash` / `qwen3.8-max` | ⚠️ lento | 47-131s | 2,3k-6,6k | 5/5 |
| `glm-5.2`, `glm-5.3`, `deepseek-v4-pro`, `kimi-k2.6`, `hy4-preview` | ❌ | 39-72s | queimam o teto (3.500) **só raciocinando** → JSON truncado → 500 |
| `minimax-m3` | ❌ | 36s | emite `<think>` no corpo → JSON inválido |
| `grok-4.6` | ❌ | 0,3s | `401 Model not supported for format oa-compat` |
| `gpt-5.6-luna` | ❌ | 1,8s | `500` do gateway |

**Veredito sobre o deepseek-v4-flash:** qualidade excelente (10/10 em todas as regras), mas
**5 a 12× mais tokens** e 2-6× mais lento que o mimo. Como o plano é cota, ele é a opção **cara**.
Ficar no `mimo-v2.5-pro`. Ele é o plano B de qualidade, não de custo.

🪤 **Timeout intermitente ~70s no endpoint.** O `mimo-v2.5-pro` falhou 1 de 2 chamadas assim.
Como o cliente usa `maxRetries` default (2), o sintoma real é a chamada travar **~210s**.
Fixar `timeout`/`maxRetries` em `getProviderClient()`.

## 3. Falas e vídeos — seguem o padrão dos 500 campeões?

Lote de setembro em prod: 260 registros (01 a 07/09).

- **Prompts de vídeo: sim, 100%.** 260/260 com mãos 100% fora do quadro, close-up chest-up,
  7s, 9:16, zero anéis, *filmed on iPhone*, todos `tipo: solo` — o padrão do
  `COPIAR_500_PROMPTS_VIDEO_CAMPEOES_SEM_MAO_2026-07-25.md`. (Julho ainda era mão ancorada:
  563/705. A virada foi em agosto.)
- **Falas: sim na forma, não na variedade.** 260/260 são mini-poema + CTA embutido (agosto 58%,
  julho 4%). Mas só **67 falas distintas** (cada uma reusada ~4×) e **22 CTAs**, sendo que
  3 cobrem **62%**. 47 das 67 batem literalmente com os docs dos 500; as outras 20 são
  recombinação (corpo de um doc + CTA colado).
- **Legendas do PocketBase: não seguem — e não importam.** 250/260 usam o catálogo do importador
  Python (37 CTAs); **zero** usam o catálogo do motor JS (47, doutrina PF-1) — e isso vale para
  **todos os meses**. Os dois catálogos são **disjuntos** (interseção 0).
  **Porém:** essas legendas **não são as publicadas** (ver §4).

## 4. O que realmente é publicado

`~/projects/yesbot/scripts/montar_manifesto.py` — e ele **já implementa a doutrina com validador**
(`valida()`): teto 155 chars visíveis, **1 ação por CTA**, verbo de ação obrigatório, lista de
proibidos, e o CTA tem de terminar em "?" ou conter palavra-chave entre aspas.

Medido em 416 posts publicados de 25/08 a 05/09:
- **415 de 416** com legenda < 150 chars (o CTA nunca cai abaixo do "ver mais");
- **416 de 416** pedem uma palavra específica entre aspas;
- **0** no formato proibido.

➡️ **Consequência que corrige a recomendação anterior:** "fechar a rota" entre `promptEngine.js`
e `colleague_import/captions.py` **não mudaria nada do que vai ao ar**. Aquele par alimenta as
legendas do PB, que não são publicadas.

## 5. O canal ligou — e o gargalo mudou de lugar

```bash
PRODSQL "SELECT DATE(i.scheduled_time) d, COUNT(DISTINCT i.id) posts, COUNT(l.id) comentarios
         FROM yb_autopost_items i LEFT JOIN yb_comment_automation_logs l ON l.post_id=i.fb_story_id
         WHERE i.status='published' AND i.scheduled_time>='2026-08-20' GROUP BY d ORDER BY d DESC"
```

| até 24/08 | a partir de 25/08 |
|---|---|
| **0 comentários** em 144 posts | **90.807 comentários**, 9.975 leads só em setembro |

O `ESTADO.md` L7/L8 (System User, "não há o que calibrar") está **obsoleto**. Agora há sinal.

**Captura do bot: 100%.** Conferido contra a Graph API em 100 posts: o que o Facebook mostra e o
que `yb_comment_automation_logs` grava batem 100-101%. Não há vazamento de instrumentação.

## 6. 🔴 Onde está o dinheiro

| pág | nome | fãs | %fãs | comentários | %com | views/post | views/fã | coment/1k views |
|---|---|---|---|---|---|---|---|---|
| 280 | Amores que Renacen 40+ | 9.007 | 12,6% | 32.620 | 35,9% | 2.277 | 0,25 | 45,6 |
| 277 | Lo Que Un Hombre Siente | 7.174 | 10,1% | 19.789 | 21,8% | 2.261 | 0,32 | **71,0** |
| 279 | Mensajes de un Hombre Real | 9.244 | 13,0% | 22.971 | 25,3% | — | — | — |
| 254 | 40+ y Buscando Amor | 3.650 | 5,1% | 7.880 | 8,7% | — | — | — |
| 258 | Cartas de un Caballero | 6.091 | 8,5% | 2.776 | 3,1% | — | — | — |
| **256** | Relaciones para mayores de 40 | **19.905** | **27,9%** | 3.430 | **3,8%** | 941 | **0,05** | 32,9 |
| **257** | Renacimientos románticos 40+ | **16.240** | **22,8%** | 1.340 | **1,5%** | 580 | **0,04** | 34,5 |
| 276 | Para Mujeres que Merecen Más | 28 | 0,0% | 1 | 0,0% | — | — | — |

Todas recebem **os mesmos 52 posts** no período.

**Decomposição do buraco (257 vs 280, 5,2× de diferença por post):**
- alcance: 580 vs 2.277 views/post = **3,9×**
- conversão: 34,5 vs 45,6 coment/1k views = **1,3×**

➡️ **~75% do buraco é distribuição, ~25% é conversão** (que é onde vive o CTA).

Três alvos concretos, em ordem de valor:

1. **Páginas 256 e 257** — 51% da audiência, 5,3% dos comentários. Se rendessem como a 277,
   a operação **mais que dobraria**. A causa está no alcance (0,04-0,05 views/fã contra 0,25-0,32),
   não na legenda. Investigar: origem dos seguidores (scan/comprados?), restrição de página,
   histórico de alcance.
2. **Página 276** — 28 fãs e recebe 52 posts (**12,5% de toda a produção**) para 1 comentário.
   Realocar essa fatia para 280/277 é ganho imediato e sem risco.
3. **Página 277 é a melhor conversora** (71 coment/1k views, 55% acima da 280). É o **controle
   interno** para estudar CTA — comparação dentro da casa, sem confundir com alcance.

## 7. Por que hoje não dá para atribuir CTA

196 CTAs distintos em 416 posts (~2 por CTA), distribuídos sem balanceamento entre 8 páginas cujas
linhas de base diferem até 30×. Sob esse desenho, nenhuma mudança de legenda é mensurável.
O concorrente (@yesviral) resolve com **desenho fatorial**: 6 moldes × 25 variações, CTA fixo por
bloco. Ver `docs/plans/ESTUDO-YESBOOSTER-2026-08-18.md`.

## 8. Fila proposta (nada iniciado)

| # | Ação | Esforço | Retorno esperado |
|---|---|---|---|
| A | Realocar a cota de posts da 276 (28 fãs) para 280/277 | baixo | +12,5% de produção útil, imediato |
| B | Diagnosticar alcance das 256/257 (51% da audiência, 5% do retorno) | médio | potencial de **dobrar** a operação |
| C | Desenho fatorial de CTA (6 CTAs fixos, rotação balanceada por página/dia) na 277 | médio | torna o CTA mensurável pela 1ª vez |
| D | Validador de "nomear a ação" no `validateAndFilterCaptions` + `timeout`/`maxRetries` no cliente | baixo | fecha dois defeitos reais do app |
| E | Fonte única JS↔Python de CTA | médio | **NÃO fazer agora** — não afeta o que é publicado (§4) |

## Comandos usados

```bash
PRODSQL() { ssh root@82.197.65.46 'cd /var/www/yesbot && set -a && . ./.env && set +a && \
  mysql -h"$DATABASE_HOST" -u"$DATABASE_USER" -p"$DATABASE_PASSWORD" "$DATABASE_NAME" -t -e "'"$1"'"'; }

# páginas, fãs e tokens
PRODSQL "SELECT id, page_name, page_id, fan_count, bot_enabled FROM yb_pages ORDER BY id"
# comentários por página desde 25/08
PRODSQL "SELECT page_id, COUNT(*) n FROM yb_comment_automation_logs WHERE created_at>='2026-08-25' GROUP BY page_id ORDER BY n DESC"
# views por post (o único insight que responde; post_impressions* dá erro 100)
# GET /{story_id}/insights?metric=post_video_views
```

---

# Diagnóstico das páginas 256/257 (05/09, read-only)

**Resposta:** não são páginas "com problema de alcance" — são **audiências mortas**. O número de
fãs delas é herança que não converte, e a operação trata todas as páginas como iguais.

```bash
# metadados (talking_about_count é o revelador)
GET /{page_id}?fields=name,fan_count,followers_count,is_published,talking_about_count,category
# engajamento e crescimento diários
GET /{page_id}/insights?metric=page_post_engagements&period=day
GET /{page_id}/insights?metric=page_daily_follows_unique&period=day
# alcance por post (post_impressions* dá erro 100; este é o que responde)
GET /{story_id}/insights?metric=post_video_views
```

| pág | nome | fãs | engaj/dia | novos seg/dia | engaj por 1k fãs | coment/post |
|---|---|---|---|---|---|---|
| 280 | Amores que Renacen 40+ | 9.020 | 24.520 | **875** | **2.718** | 627 |
| 277 | Lo Que Un Hombre Siente | 7.202 | 8.001 | 391 | 1.111 | 381 |
| 279 | Mensajes de un Hombre Real | 9.255 | 4.757 | 217 | 514 | 442 |
| 258 | Cartas de un Caballero | 6.094 | 3.562 | 342 | 585 | 53 |
| 254 | 40+ y Buscando Amor | 3.651 | 1.182 | 44 | 324 | 152 |
| **256** | Relaciones para mayores de 40 | **19.928** | 1.384 | 89 | **69** | 66 |
| **257** | Renacimientos románticos 40+ | **16.240** | 724 | **9** | **45** | 26 |
| 276 | Para Mujeres que Merecen Más | 28 | — | — | — | 0,02 |

Três leituras:

1. **Engajamento por 1.000 fãs: 2.718 (280) contra 45 (257) — 60×.** As duas maiores páginas são
   as duas piores por fã, com folga.
2. **Crescimento:** a 280 ganha **875 seguidores/dia**; a 257 ganha **9**. Uma composta, a outra
   está parada.
3. **Categoria e `talking_about_count`** acompanham: 256/257 são "Fan page" com
   `talking_about/fãs` de 0,48 e 0,13; 277/280 são "Digital creator" com 6,5 e 8,2.

**A alocação está invertida.** `~/projects/yesbot/scripts/montar_manifesto.py:46` define
`PAGINAS` como lista simples de 8 nomes, e o manifesto é
`len(dias) × len(PAGINAS) × len(SLOTS)` — ou seja, **5 posts/dia para cada página, sem peso
nenhum**. Hoje: 51% da audiência (256+257) recebe 25% da produção e devolve 5,3% dos comentários;
a 276, com 28 fãs, consome 12,5% da produção.

## Proposta de realocação (mesmo volume: 40 posts/dia)

| pág | coment/post | hoje | proposta |
|---|---|---|---|
| 280 | 627 | 5 | **9** |
| 279 | 442 | 5 | **8** |
| 277 | 381 | 5 | **8** |
| 254 | 152 | 5 | 5 |
| 258 | 53 | 5 | 4 |
| 256 | 66 | 5 | 3 |
| 257 | 26 | 5 | 2 |
| 276 | 0,02 | 5 | 1 |

Modelo linear: 8.731 → **13.445 comentários/dia (+54%)**, sem publicar um post a mais.

⚠️ **O modelo linear é otimista** — dobrar a frequência numa página canibaliza alcance por post.
Por isso a proposta é **rampa medida**, não salto: aplicar por uma semana, medir `coment/post` por
página antes e depois, e só então decidir a segunda rodada. O piso de 1-3 nas páginas fracas
existe para continuar medindo em vez de cegar.

**Estado:** proposta escrita, **nada aplicado**. Mexer em `PAGINAS` é mudança em produção do
yesbot e depende de aprovação explícita do Alex.

---

# APLICADO em 05/09/2026 — rampa 1

Mudanças no repo **`~/projects/yesbot`** (branch `feat/analytics-janela-serie`, **não commitadas**;
essa branch já tinha trabalho em andamento do Alex em `src/lib/autopost/metricas.ts` e
`tests/lib/metricas.test.ts`, que **não foram tocados**).

| arquivo | o que é |
|---|---|
| `scripts/montar_manifesto.py` *(modificado)* | `PAGINAS` + `SLOTS` viraram **`GRADE`** — dict página → horários. `POR_DIA` = 40 (inalterado). `TOM[si]` virou `TOM_POR_HORA[hora]`. |
| `scripts/test_montar_manifesto.py` *(novo)* | 40 asserts, sem dependência: `python3 scripts/test_montar_manifesto.py` |
| `scripts/medir_alocacao.py` *(novo)* | medição antes/depois por página, com corte de maturação |

**Por que o tom mudou de índice para horário:** `TOM[si]` só funcionava porque toda página tinha
os mesmos 5 slots. Com grade ponderada, o índice 2 da 280 é **09:30** e o índice 2 da 256 é
**20:00** — o mesmo índice em momentos opostos do dia. Há teste cobrindo exatamente isso.

**A curva emocional foi preservada** em todas as 8 páginas: toda página começa em `leve`
(ou entra depois das 11h) e termina em `sedutor`.

## Linha de base congelada (rodada em 05/09, maturação 3 dias)

```
scripts/medir_alocacao.py --antes 2026-08-25:2026-09-05
```

| pág | página | posts | comentários | /post | mediana |
|---|---|---|---|---|---|
| 280 | Amores que Renacen | 40 | 28.511 | **713** | 183 |
| 279 | Mensajes Hombre Real | 40 | 21.133 | 528 | 120 |
| 277 | Lo Que Un Hombre Siente | 40 | 16.387 | 410 | 158 |
| 254 | 40+ y Buscando Amor | 40 | 5.305 | 133 | 47 |
| 256 | Relaciones 40+ | 40 | 2.882 | 72 | 27 |
| 258 | Cartas de un Caballero | 40 | 2.244 | 56 | 19 |
| 257 | Renacimientos 40+ | 40 | 905 | 23 | 19 |
| 276 | Merecen Más | 40 | **0** | **0** | 0 |
| | **TOTAL** | **320** | **77.367** | **242** | |

A 276 fez **40 posts e zero comentários** — não é "pouco", é nada.

Nota de método: com o corte de maturação a 280 sobe de 627 para **713** coment/post. Os posts
novos puxavam a média para baixo por idade, não por desempenho — é a armadilha 3 do script.

## O que falta para a rampa entrar no ar

1. **A fila até 06/09 está montada na grade antiga** (40/dia uniformes, `staged`). Nada em voo
   foi mexido — a rampa começa no lote de **07/09**.
2. **O próximo lote precisa da forma nova.** O montador agora **recusa** o lote antigo com
   mensagem explícita. Legendas por página, por dia:

   | página | legendas/dia |
   |---|---|
   | Amores que Renacen 40+ | **9** |
   | Mensajes de un Hombre Real | **8** |
   | Lo Que Un Hombre Siente y No Dice | **8** |
   | 40+ y Buscando Amor | 5 |
   | Cartas de un Caballero | 4 |
   | Relaciones para mayores de 40 años | 3 |
   | Renacimientos románticos 40+ | 2 |
   | Para Mujeres que Merecen Más | 1 |

   Total por dia continua **40** — mesma quantidade de vídeos e de codes de sempre.
3. **Uma semana depois**, fechar a rampa 1:
   ```
   scripts/medir_alocacao.py --antes 2026-08-25:2026-09-05 --depois 2026-09-07:2026-09-14
   ```
   Ler o **total da operação** (coment/post agregado), não a página isolada: coment/post cair
   numa página que ganhou volume é canibalização esperada.

---

# 🔴 BLOQUEIO DE INSUMO para a semana de 07/09 (medido 05/09)

A grade ponderada está pronta e commitada. **O que impede a próxima semana não é o manifesto —
é que os dois insumos acabaram.** 7 dias × 40 = **280** de cada.

| insumo | disponível | preciso | comando que prova |
|---|---|---|---|
| **vídeo** | **2** (`verificar/499`, `500`) | 280 | prefixos `NNN_` já usados em `yb_autopost_items` vs pool E26 (081..500 sem 273/380) |
| **fala** | **66** de 521 | 280 | 8-gramas de `010-falas-fe-weuker.json` contra `SELECT DISTINCT caption` |

```bash
# vídeo: quanto sobrou do pool do E26
ssh root@82.197.65.46 '... SELECT file_name FROM yb_autopost_items' \
  | grep -oP '^\d{3}' | sort -u   # -> 498 prefixos usados, maior = 498
# pool 081..500 sem 273 e 380 = 418 números; usados 416; LIVRES = 499 e 500

# fala: quanto sobrou do pack 010
# 455 das 521 já saíram -> 66 livres
```

A fila em produção está montada **até 06/09** (40/dia, grade antiga, `staged`). Depois disso,
sem insumo novo, **a esteira para** — e o alerta de cobertura (E31) vai disparar.

## O que destrava cada um

**Fala — destravável hoje, pelo app.** O provider está de pé e obedece a doutrina (medido nesta
sessão): `mimo-v2.5-pro`, 13-15s por chamada, 5/5 nas regras de CTA. `/api/generate-speeches`
gera em lotes de 15. Faltam ~214 falas; são ~15 chamadas. A coleção `speeches` do PB de prod
ainda tem 3.004 registros, dos quais boa parte nunca virou legenda — pode ser fonte antes de
gerar do zero.

**Vídeo — é o gargalo duro.** Renderização é manual no Flow (A5/E10c: o prompt-factory emite
`code: c_<id>` e nunca conheceu a numeração `NNN` do acervo). 280 vídeos novos não saem em um dia.
Três saídas, todas decisão do Alex:

1. **Reduzir o horizonte** — montar 2-3 dias em vez de 7, e repor conforme o Flow entrega.
2. **Reciclar vídeo antigo** com quarentena, do jeito que a spec de 28/08
   (`docs/superpowers/specs/2026-08-28-pool-video-legenda-design.md`) já propõe para legenda.
   Rompe a regra de "inédito" que vem sendo mantida desde E22/E26 — precisa ser decisão explícita.
3. **Baixar a cadência** de 40/dia enquanto o acervo repõe.

⚠️ A rampa ponderada **não muda o consumo**: continua 40/dia. Ela redistribui, não economiza.

## Sequência para montar, quando houver insumo

```bash
cd ~/projects/yesbot && git checkout feat/grade-ponderada
scripts/hashes_publicados.sh > publicados.json
ssh root@82.197.65.46 '... SELECT DISTINCT caption ...' > captions_hist.txt
# lote na FORMA NOVA: 9/8/8/5/4/3/2/1 legendas por página, por dia
scripts/montar_manifesto.py --legendas docs/dados/legendas-<janela>.json \
    --so-validar --captions-historico captions_hist.txt      # 1) valida sem codes
scripts/montar_manifesto.py --legendas docs/dados/legendas-<janela>.json \
    --codes codes.json --publicados publicados.json \
    --captions-historico captions_hist.txt                   # 2) gera os schedules
scripts/subir_midia.ts codes.json <dir> --aplicar            # 3) mídia
scripts/subir_manifesto.ts <arquivo>.json --slot <fileId>    # 4) manifesto
```

---

# Gerador destravado em 05/09 — duas escritas em PROD (autorizadas pelo Alex)

Backup dos registros antes de escrever:
`/tmp/.../scratchpad/backup-prod-20260905/{technical_specs,ai_prompts}.json`
*(volátil — copiar para fora se quiser guardar).*

## Escrita 1 — `technical_specs` / `Standard Veo3 Selfie` (id `s3ybgm11xi2p139`)

O registro estava com a doutrina **"mão ancorada"** (`ONE arm fully extended`), enquanto os
lotes de agosto e setembro — os que geraram os vídeos campeões — foram materializados com a
doutrina **"mãos fora do quadro"**. Gerar hoje sairia fora do padrão.

Restaurado, **byte a byte**, o texto que 260/260 dos prompts de setembro materializaram
(852 chars, sha1 do bloco `b6d5da4a`):

> `Aspect ratio: 9:16. Duration: 7 seconds. CRITICAL MANDATORY RULE: Intimate close-up to medium
> chest-up framing ONLY (head, neck, and upper chest). Hands MUST be 100% COMPLETELY OUT OF FRAME
> at all times... filmed on iPhone.`

🪤 **Lição de forma, e ela é geral:** `final_prompt` é **materializado** na geração, como a
legenda ([[legenda-materializada-no-browser]]). O que está no registro hoje **não prova** o que
foi gerado ontem — e aqui o registro tinha sido revertido sem que nada acusasse. Em agosto
conviviam **5 textos técnicos distintos** (740× o campeão, 500× outro, 32× o ancorado);
setembro convergiu para 1. Para saber a doutrina de um lote, leia o lote, não a coleção.

## Escrita 2 — `ai_prompts` / `speeches` (id `wsgob7wdmjii9an`)

A doutrina não descrevia o formato campeão (*mini-poema + `Comenta 'PALAVRA' si...`*) em
lugar nenhum. Acrescentado o bloco **FORMATO CAMPEÓN**, com a regra de conteo e precedência
sobre o MODO FOCO EN COMENTARIOS e sobre PADRÕES DO CONCORRENTE.

🚨 **Detalhe que teria matado a entrega em silêncio:** `VALID_CTA_TYPES`
(`api/server.js:178`) só aceita `pergunta_ab | opiniao_direta | desafio`, e
`validateAndFilterSpeeches` **descarta sem avisar** qualquer outro valor. Se o formato campeão
tivesse ganhado um `cta_type` próprio (`palavra_chave`), **toda fala campeã seria filtrada
fora** e o lote voltaria vazio sem erro nenhum. A regra manda declarar `opiniao_direta`.

`content` e `default_content` foram gravados iguais (o invariante que já existia), 4.290 chars.

## Medição — ajuste por medida, não por convicção

Formato campeão por lote de 12 falas, `mimo-v2.5-pro`, prompts reais de prod:

| doutrina | commentFocus ON | commentFocus OFF |
|---|---|---|
| antes (sem a regra) | **1/12** | — |
| com a regra, sem precedência | 5, 4, 3 /12 | 4, 9 /12 |
| **com precedência (atual)** | **9, 8, 9 /12** | **9, 11, 10 /12** |

Em todas as rodadas: **palavras-chave 100% distintas** e **zero `cta_type` inválido**
(nada é descartado em silêncio).

➡️ **Use `commentFocus` DESLIGADO** para falas campeãs: o formato campeão já É um gatilho de
baixo esforço, e os 6 formatos concorrentes do modo só disputam com ele. Ligado dá ~8-9/12;
desligado, ~10/12.

## Rollback

```bash
# texto técnico anterior (mão ancorada) e doutrina anterior estão no backup:
#   backup-prod-20260905/technical_specs.json  -> item name='Standard Veo3 Selfie'
#   backup-prod-20260905/ai_prompts.json       -> item key='speeches'
# PATCH de volta em technical_specs/records/s3ybgm11xi2p139 e ai_prompts/records/wsgob7wdmjii9an
```

## Estado do gerador agora

| ponta | estado |
|---|---|
| Provider | ✅ `mimo-v2.5-pro`, 13-15s/chamada, obedece a doutrina |
| Prompt de vídeo | ✅ doutrina campeã restaurada em `Standard Veo3 Selfie` |
| Fala | ✅ ~10/12 no formato campeão (com `commentFocus` desligado) |
| Insumo para montar | 597 cenários · 210 looks · 11 personas · 3.004 falas |
| Export para o Flow | ✅ `exportAsJson` / `buildVideosJson`, template `sem-pag-sem-leg` (default) |
| Grade ponderada | ✅ commitada em `yesbot@feat/grade-ponderada` |

⚠️ **Antes de gerar lote: hard refresh (Ctrl+Shift+R).** O motor roda no browser e materializa
o prompt com o que a aba carregou — aba velha gera com a doutrina velha, sem sinal de erro.

---

# PASSO A PASSO — gerar e agendar uma semana

Ordem fixa. Cada passo diz **onde erra** — os erros abaixo já aconteceram, não são hipóteses.

### 0. Abrir a aba com hard refresh — `Ctrl+Shift+R`
`https://prompt-factory.readclarito.com/prompt-factory/`

🪤 O motor roda no **browser** e materializa o prompt com o que a aba carregou. Aba aberta antes
das correções de hoje gera com a doutrina velha, **sem sinal de erro**. Foi assim que 40 legendas
saíram erradas em 16/08.

### 1. Conferir que a doutrina certa está no ar (1 min, evita gerar 280 prompts errados)

| onde | o que tem de aparecer |
|---|---|
| `/technical` → `Standard Veo3 Selfie` | `Hands MUST be 100% COMPLETELY OUT OF FRAME` |
| `/ai-prompts` → key `speeches` | `FORMATO CAMPEÓN` |
| `curl -s -A pf/1.0 https://prompt-factory.readclarito.com/prompt-factory/api/health` | `mimo-v2.5-pro`, `"fallback":false` |

Se o técnico disser `ONE arm fully extended`, **pare** — é a doutrina antiga.

### 2. Alinhar as metas por página com a grade ponderada ⚠️

Hoje as 8 páginas ativas estão com `daily_video_goal = 5` (grade antiga). O `/bulk` usa esse
campo para saber quantos prompts gerar por página — deixando como está, ele gera 5 para cada.

| página | goal hoje | goal correto |
|---|---|---|
| Amores que Renacen 40+ | 5 | **9** |
| Mensajes de un Hombre Real | 5 | **8** |
| Lo Que Un Hombre Siente y No Dice | 5 | **8** |
| 40+ y Buscando Amor | 5 | 5 |
| Cartas de un Caballero | 5 | **4** |
| Relaciones para mayores de 40 años | 5 | **3** |
| Renacimientos románticos 40+ | 5 | **2** |
| Para Mujeres que Merecen Más | 5 | **1** |

⚠️ **`El Caballero` está `active` no prompt-factory com goal=3**, mas está **fora do rodízio** no
yesbot (E13b — a identidade da Solange não a alcança). Gerar para ela é produzir prompt que nunca
publica. Marcar como `inactive` ou desmarcar no `/bulk`.

### 3. Gerar falas + prompts — `/bulk`

- Datas alvo: os 7 dias. Páginas: as 8 do rodízio.
- **Gere ~20% a mais** do que precisa: a doutrina rende ~10 falas campeãs em 12, e a ponte do
  passo 7 descarta o resto.

🪤 **Não use a tela `/speeches` para isso.** Lá o `commentFocus` vem **LIGADO por padrão**, e
medido hoje ele *piora*: 8-9/12 no formato campeão contra ~10/12 desligado — os 6 formatos de
gatilho do modo competem com o formato campeão. O `/bulk` chama a API **sem** esse modo, que é o
caminho bom.

### 4. Conferir uma amostra ANTES de exportar

Abra 5-10 prompts em `/history` ou `/queue` e confira:
- `**technical_specifications:**` contém `100% COMPLETELY OUT OF FRAME` e `chest-up`;
- a fala termina em `Comenta/Escribe 'PALAVRA' si|para ...`.

Se a amostra estiver errada, **o lote inteiro está** — regenerar agora custa minutos; depois do
Flow, custa 280 vídeos.

### 5. Exportar o JSON para o Flow — `/queue`

O botão de exportar JSON usa `buildVideosJson`: 8 campos canônicos
(`codigo, titulo, persona, cenario, wardrobe, speech, technical, negative`), ordenados por
página → data → slot.

### 6. Vídeos voltam do Flow → batismo e higienização

- **Batismo na origem** (E22): o cru é nomeado `NNN_<h1>.mp4` (`h1` = sha256[:16]) **ANTES** de
  higienizar. Sem isso a identidade se perde no reencode e o cruzamento com o histórico mente —
  foi assim que 27 vídeos já publicados voltaram como "inéditos" em 24/08.
- **Higienizar na morgana** (`~/higien/`, ~15 s/vídeo). O druska não tem ffmpeg nem exiftool.

### 7. Falas → lote — `scripts/lote_de_falas.py` *(a ponte nova)*

```bash
cd ~/projects/yesbot && git checkout feat/grade-ponderada
scripts/lote_de_falas.py --falas falas.json --inicio 2026-09-07 --dias 7 --descartar
```
Corta a fala em (mini-poema, CTA), escolhe o emoji pelo tom do horário, distribui na grade
ponderada e valida com o **mesmo** `valida()` do montador. Sem `--descartar` ele falha alto e
nomeia quem reprovou; com a flag, pula e consome a próxima (por isso a folga do passo 3).

### 8. Montar o manifesto — validar primeiro, sempre

```bash
scripts/hashes_publicados.sh > publicados.json
ssh root@82.197.65.46 '... SELECT DISTINCT caption FROM yb_autopost_items' > captions_hist.txt

scripts/montar_manifesto.py --legendas docs/dados/legendas-<janela>.json \
    --so-validar --captions-historico captions_hist.txt     # 1) sem codes, só doutrina
scripts/montar_manifesto.py --legendas docs/dados/legendas-<janela>.json \
    --codes codes.json --publicados publicados.json \
    --captions-historico captions_hist.txt                  # 2) gera os schedules
```
As **duas travas são obrigatórias**: `--publicados` (vídeo repetido) e `--captions-historico`
(legenda repetida). Sem a segunda, o montador se recusa a rodar — é a trava que faltava quando
40 legendas de 25/08 foram republicadas em 27/08.

### 9. Subir

```bash
scripts/subir_midia.ts codes.json <dir> --aplicar
scripts/subir_manifesto.ts <arquivo>.json --slot <fileId>
```
🚨 **Só manifesto pode cair na pasta do autopost.** Qualquer `.json` ali é tratado como
manifesto: um `videos-*.json` perdido manda o lote inteiro para `_Erros`.

### 10. Uma semana depois — fechar a rampa 1

```bash
scripts/medir_alocacao.py --antes 2026-08-25:2026-09-05 --depois 2026-09-07:2026-09-14
```
Leia o **total da operação**, não a página isolada.

---

# Rollback autocontido — o texto ANTERIOR dos registros de prod

Gravado aqui para não depender do scratchpad da sessão (volátil).

## `technical_specs` / `Standard Veo3 Selfie` (`s3ybgm11xi2p139`) — texto ANTES de 05/09

```
Aspect ratio: 9:16. Duration: 7 seconds. Camera style: Natural lo-fi authentic handheld selfie — realistic iPhone 17 Pro Max or Samsung Galaxy S26 Ultra, 4K UHD. The person holds the device with ONE arm fully extended in front at a slightly elevated angle, classic selfie pose. The other hand rests naturally at the side, on a surface, in a pocket, on a fence, saddle or truck — NEVER gesticulating, NEVER waving, NEVER pointing, NEVER raised. The person speaks directly to camera at close range with warm direct eye contact. Realistic human skin with natural pores and imperfections. Natural subtle micro-movements: slight head tilts, genuine blinks, breathing rhythm. NEVER show any phone or device in frame. NEVER add text, subtitles, captions or overlay. NEVER add rings, bands, watches or accessories on fingers or wrists. NEVER show both hands gesturing or moving. NEVER add background music, soundtrack or audio overlay. Speech must sound like real human conversation — natural pacing, warm tone, authentic emotion — NEVER robotic, NEVER synthesized, NEVER monotone.
```

A doutrina anterior de `ai_prompts/speeches` é o texto atual **menos** o bloco
`FORMATO CAMPEÓN ... PRECEDENCIA DEL FORMATO CAMPEÓN`, que foi inserido inteiro logo antes
de `BAJO ESFUERZO (OBLIGATORIO):`. Remover esse bloco devolve o registro ao estado de 05/09.
