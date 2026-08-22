# Estudo — atribuição de leads por post: o que já existe, o que está quebrado

**Data:** 2026-08-21 · **Perímetro:** a métrica que decide qualquer discussão de legenda — **lead por
post**. **Método:** leitura dos bancos do `yesbot` (`82.197.65.46`, `yesbot_db`) e do `yesmidia`
(`207.180.234.253`), autorizada pelo Alex em 21/08. **Nenhuma escrita.**
**Precede:** `ESTUDO-LEGENDAS-2026-08-21.md` (que declarou "falta a fonte de métrica" — errado,
ver §2) e `ESTEIRA-COMPARATIVO-2026-08-19.md` §2.6 / P6.

> **Resumo em uma linha:** o dado de lead existe e é grande (**9.815 leads em agosto, todos vindos
> de comentário**), a ligação pessoa↔comentário fecha em **100%** — mas a ligação **post↔legenda
> está quebrada por um erro de namespace de id**, e por isso **nenhuma pergunta sobre legenda é
> respondível hoje**.

---

## 0. Correção de fato que motivou o estudo

O motor diz **Instagram** em 7 pontos (`api/server.js` linhas 298, 499, 580, 622, 777, 890, 1035 e
os marcadores `**legenda_instagram:**` / `**📱 LEGENDA PARA O REELS:**` em `src/lib/exportUtils.js`).
**Não existe conta de Instagram na operação** (Alex, 21/08). Tudo é **Facebook**, formato reel
(`yb_autopost_items.post_type ENUM('reel','photo')`), publicado por `/{page}/video_reels`.

Consequência direta no PF-10: o `HOOK_MAX = 110` da Tarefa 4 foi calibrado pela dobra de ~125 chars
do **feed do Instagram**. É régua da plataforma errada.

---

## 1. O que o dado de lead é, e quanto ele é

**Definição oficial** (a mesma que o dashboard do yesbot usa, `src/app/api/dashboard/route.ts:62`):
lead = linha em **`yb_subscribers`**.

| | n |
|---|---:|
| subscribers totais | 72.283 |
| … de `source='scan'` (varredura, não veio de post) | 54.978 |
| … de **`source='comment'`** (veio de comentário em post) | **9.814** |
| … de `messenger` / `sync` | 4.255 / 3.236 |
| leads de comentário em **julho** | 4 |
| leads de comentário em **agosto** | **9.815** |

A máquina de comentário→DM começou a produzir em agosto. **É o número que interessa.**

**A ligação pessoa↔comentário fecha 100%:**

```
11.919 commenter_id distintos em yb_comment_automation_logs
11.919 casam com yb_subscribers.subscribe_id     ← 100%
```

---

## 2. 🚨 O elo quebrado: video_id ≠ post_id

O estudo de legendas disse "falta a fonte de métrica". **Está errado — a fonte existe.** O que
falta é uma junção, e ela não fecha por um motivo específico:

| lado | coluna | formato | exemplo |
|---|---|---|---|
| publicação | `yb_autopost_items.fb_post_id` | **video_id** puro | `936926788748417` |
| comentário | `yb_comment_automation_logs.post_id` | **`<page_id>_<story_id>`** | `888059647733117_122148349485236314` |

O reel é publicado por `POST /{pageId}/video_reels`, que devolve **`video_id`**
(`src/lib/facebook-publish.ts:74,89`) — e é esse id que vira `fb_post_id`. O webhook de comentário
reporta o **story id do feed**, que é outro número. Resultado medido:

```
1.123 posts publicados  ×  376 posts com comentário  →  0 casamentos
```

**Zero.** Não é amostra ruim, é namespace diferente. Enquanto isso não for costurado, **não existe
lead por post, nem comentário por post, nem A/B de legenda.**

---

## 3. 🪤 A armadilha do dia (por que a comparação óbvia mente)

A tentação é atribuir por dia: "neste dia só saiu conteúdo A, então os leads do dia são de A".
Rodei, e o resultado parece conclusivo:

| grupo | dias-página | posts | leads | leads/post |
|---|---:|---:|---:|---:|
| posts do prompt-factory (`c_*`) | 40 | 200 | 996 | 4,98 |
| posts do colega (`NNN_*`) | 90 | 476 | 4.137 | **8,69** |

**Não use este número.** Ele é confundido por tempo e por acúmulo, e a série diária mostra por quê:

| dia | posts | leads |
|---|---:|---:|
| 25/07 – 07/08 | só `c_*` (40/dia) | 0 → 423 (rampa) |
| 08/08 – 17/08 | só `NNN_*` (~40/dia) | 96 → 1.080 |
| **18/08** | **0** | **547** |
| **19/08** | **0** | **1.864** |
| **20/08** | **0** | **2.189** |

**Os três maiores dias de lead não tiveram post nenhum.** A operação estava parada. Em 20/08,
**166 posts distintos** receberam comentário no mesmo dia — reel acumula alcance por dias e
semanas. Portanto:

1. Lead do dia **não é** do post do dia.
2. A rampa de agosto (4 leads em julho → 9.815 em agosto) domina qualquer comparação temporal — o
   grupo que rodou depois ganha por ter rodado depois.
3. Atribuição **só funciona por post, com janela acumulada**. Não há atalho.

---

## 4. O yesmidia não tem essa tela

Verificado: a palavra "lead" aparece **0 vezes** em `app.py`, `core.py`, `static/app.js` e
`templates/dashboard.html` do yesmidia. O `/api/overview` dele é **operacional** (fila, páginas
paradas, inventário) e o `/api/publicacoes` conta **posts por dia**, sem engajamento.
O yesmidia **não manda DM** — não teria de onde tirar lead.

A tela de leads que existe é a do **yesbot** (`/api/dashboard`): leads hoje/ontem/7d/mês e **por
página** — exatamente o dado da §1, e **sem quebra por post**.

---

## 5. O que fazer, em ordem

| # | Item | Como | Esforço |
|---|---|---|---|
| 1 | **Costurar video_id → story_id** | para cada `fb_post_id`, `GET /{video_id}?fields=post_id` com o `page_access_token` (as 9 páginas têm token no banco). Gravar numa coluna nova (`fb_story_id`). Backfill de 1.123 itens + passar a gravar na publicação | baixo |
| 2 | **Tabela de resultado por `code`** | junta `c_<id>` → `file_name` → `fb_story_id` → `yb_comment_automation_logs` → comentários, comentaristas, leads. É o P6 do comparativo da esteira | baixo |
| 3 | **Janela de maturação** | contar lead por post em D+7 e D+14, não no dia. Sem isso o post recente sempre perde | baixo |
| 4 | **Só então** calibrar legenda | `HOOK_MAX`, doutrina de CTA, rejeitar-ou-marcar na PF-10 T6 — tudo passa a ter resposta medida | — |
| 5 | **Trocar Instagram→Facebook** nos 7 pontos do motor | é correção de fato, mas **muda o texto gerado** — merece medição, não `sed` | baixo |

**Ruído a controlar na análise:** o yesbot **acrescenta convite ao grupo em rodízio** na legenda
antes de publicar (`src/lib/autopost/group-cta.ts`). A legenda publicada ≠ a nossa. O rodízio é
determinístico por id, então dá para reconstruir — e vira um segundo eixo de A/B de graça.

---

## Anexo — como reproduzir (read-only)

```bash
ssh root@82.197.65.46 'cd /var/www/yesbot && set -a && . ./.env && set +a && \
  mysql -u"$DATABASE_USER" -p"$DATABASE_PASSWORD" "$DATABASE_NAME" -e "<query>"'
```

Prova do elo quebrado:

```sql
SELECT COUNT(*) FROM yb_autopost_items i
 WHERE EXISTS (SELECT 1 FROM yb_comment_automation_logs l
               WHERE l.post_id LIKE CONCAT('%_', i.fb_post_id));   -- → 0
```
