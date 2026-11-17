# ESTADO DO PROMPT-FACTORY — fonte única

> **Esta é a ÚNICA documentação de estado válida deste repo.** Planos, specs, handoffs e estudos
> em `docs/plans/` descrevem *como uma entrega foi feita* e valem como **histórico**, não como
> estado. Tudo em `docs/plans/archive/` é histórico por definição. Memórias e docs fora do repo
> **não** são fonte de estado — se divergirem daqui, daqui é que vale.
>
> **Regra de uso:** *nada entra nesta tabela sem o comando que prova.* Antes de afirmar qualquer
> coisa desta página numa conversa, **rode o comando da linha**. Um fato daqui com mais de duas
> semanas é suspeito, não verdade.
>
> Padrão copiado de `~/projects/yesbot/docs/ESTADO.md`, que é o que está funcionando.
>
> **Pendências não ficam aqui:** a lista única é o [`BACKLOG.md`](BACKLOG.md).

**Última verificação completa: 2026-10-30** (a anterior foi 11/10) — banco do yesbot em produção,
PocketBase de produção, Coolify do Contabo, druska (só staging) e o repo. Só leitura. **Não refeita
nesta passada:** visualizações por post (Graph API) e higienização (morgana, §5) — valem os fatos de
11/10 até nova conferência. **Reconferência parcial em 01/11:** fila do yesbot, lote de novembro no
PB, deploys de 31/10, backup (D7) e crons da druska (D8), cruzando com a sessão do agente do yesbot.

---

## ▶ Onde estamos (01/11)

**(17/11) Horários e falas trocados para o lote 17–23/11 (ordem do Alex).** Base: estudo de desempenho
em `~/projects/yesbot/docs/estudos/08-desempenho-videos-2026-11.md`. Decisão: manter as páginas ativas, ~70%
das falas sem pergunta e nenhuma isca de engajamento.
- **`posting_slots`:**
  - 08:00 confissão/fé [1,2];
  - 11:00 conexão emocional, que são as perguntas reflexivas [2];
  - 14:00 confissão [2,3];
  - 17:00 fé/conexão emocional [2,3];
  - 20:00 confissão [2,3].

  Antes: curiosidade, nostalgia, romance e sedução leve.
- **`speeches`:**
  - +166 ativas (`CF17-*` 80 confissão, `FE17-*` 23 fé, `RF17-*` 47 pergunta reflexiva, `MAE17-*` 16
    `speech_role=mother`), conteúdo em `~/projects/yesbot/docs/dados/falas-2026-11-17.json`;
  - 15 falas de fé não usadas e com isca ("¿Confirmas hoy tu promesa?", "¿Declaras…?") foram para `inactive`.
- **Estoque apertado:** as 80 confissões servem 08, 14 e 20h (~80 na semana). Se acabarem, o gerador cai na
  camada 4 e pega qualquer fala ativa não usada, inclusive nostalgia/curiosidade com pergunta.
- **Rollback:** `~/projects/yesbot/docs/dados/pf-backup-2026-11-17.json` (slots de antes, ids das 15
  desativadas e das 166 criadas).
- Prova: `GET /api/collections/posting_slots/records`; `speeches?filter=speech_code~'CF17-'`.

**(09/11) Lote 11–16/11:** o BulkGenerator gerou **214 prompts para 8 páginas**, porque 256
(Relaciones), 276 (Para Mujeres) e 280 (Amores que Renacen) seguiam `active` no PF, mas estão
suspensas no yesbot. Correção, com aprovação do Alex:
- **Drive** (`11-11/` na raiz do autopost): os dois manifestos foram refeitos só com as 5 páginas
  ativas (**124 linhas**). Os originais e os **87 vídeos das páginas desligadas** foram para
  `11-11/_fora-do-lote/`; nada foi apagado. Na raiz ficam 122 vídeos: **faltam 2**, ambos da página
  254 em 11/11 (`c_rxriglta31uhp42` 08:00 e `c_a7o0lozor1ashhd` 11:00). O dia 16/11 está incompleto
  (254: 1, 277: 0, 279: 0). | `rclone lsf --drive-root-folder-id=1d5UlLrobzgxcHJXUIq3gukNEYaRX3vXT gdrive:11-11`
- **PB:** `pages` 0zgqj2uavt2iio4, c2c48c4t5f0mwo7 e 3ryfhr1cicbwyms passaram para `status=inactive`
  (antes `active`); agora há **5 ativas**. Rollback: PATCH `{"status":"active"}`. | GET `pages`
  com `filter=status="active"` → 5
- **Agendado em 09/11** pela receita do yesbot (batismo, acústico, higienização, manifesto 34 antes da
  mídia): **122 `staged`** (ids 3317–3438), 0 falhas. 8 legendas repetem posts antigos (a fala do
  vídeo); o Alex decidiu manter, porque os vídeos são novos. Detalhe e provas no
  `~/projects/yesbot/docs/ESTADO.md` (entrada de 09/11).
- **No PB, os 122 estão `video_ready`**, com `copied_for_flow_at = 2026-11-08 19:12:50Z` (horário do export,
  o mesmo que a Fila gravaria ao copiar). Ficam `generated` os 90 das páginas desligadas e os 2 sem
  vídeo. O `posted` com `used_at` entra quando o yesbot publicar (PB10/B04). | GET `generated_prompts`
  com `filter=production_date>="2026-11-11"` → 122 `video_ready` + 92 `generated`

**(07/11, 20:53)** Fila do yesbot: 05–07/11 `published` (23/dia), 08–10/11 `staged` (23/dia, todos
`c_`), último post 10/11 20:16. **PB: 0 prompts com `production_date>="2026-11-11"`**: o lote de 11/11
em diante ainda não foi gerado (o Alex gera em 08 ou 09/11). Chave do provider `key.status:"ok"`. |
mesmas consultas abaixo, com `scheduled_time>='2026-11-05'` e `curl -s -A pf/1.0 https://prompt-factory.readclarito.com/api/health`

✅ **Fila do yesbot coberta até 10/11.** O lote de novembro já está no yesbot: **161 `staged` de
04 a 10/11, 23/dia, todos com código `c_`** (antes: 43 `staged` até 03/11). A cadência sobe de
15/dia para **23/dia a partir de 04/11**. | `PRODSQL "SELECT DATE(scheduled_time) d, status, COUNT(*),
SUM(file_name REGEXP '^c_') FROM yb_autopost_items WHERE scheduled_time>='2026-11-01' GROUP BY d, status"`

Como chegou aqui (30/10 → 01/11):
1. **A geração parou em 21/10** por **chave do OpenCode expirada** (`api_key_expired`, de dentro do
   container de prod). O `/api/health` ficou verde o tempo todo, porque não testa a chave (A07 do
   plano Veo/Flow, ver G2). Foram 9 dias sem nenhum aviso.
2. **31/10:** chave renovada na env do Coolify + redeploy por API. **Lote 04–10/11 gerado pelo
   BulkGenerator**: 161 prompts = 23/dia × 7 (254, 258, 277, 279 a 5/dia + 367 a 3/dia), 0 sem
   legenda, nenhuma pedindo ação. Owner trocado de `pf-api@pf.local` para o usuário do Alex: a Fila
   filtra `owner = <usuário logado>` (`ProductionQueue.jsx:155`) e escondia o lote dele. | GET
   `generated_prompts` com filtro `production_date>="2026-11-04"` → `161`
3. **01/11:** o Alex fez os 161 vídeos no Flow a partir do **export** (pasta `04-11` no Drive); o
   agente do yesbot pareou 161/161, higienizou na morgana e subiu o manifesto. O registro desse lado
   está no `~/projects/yesbot/docs/ESTADO.md`.

- ⚠️ **O PB não sabe que o lote virou vídeo nem que foi ao ar:** os 161 seguem `generated`, com
  `copied_for_flow_at` vazio (os vídeos saíram do export, não da Fila) e `reviewer_pass=false` (o
  revisor IA não rodou). PB10 e A6 continuam valendo.
- ⚠️ **Legenda repetida contra o histórico:** 4 das 161 legendas são idênticas a posts já
  publicados (uma já tinha ido ao ar duas vezes), achado do agente do yesbot em 01/11. O gerador só
  evita repetição dentro do lote (161 únicas); nada compara com o que já foi publicado, e **nenhum
  item do plano Veo/Flow cobre isso** (o G10 trata só das fotos).
- **Comentários: a resposta passou para a automação nativa da Meta em 27/10, às 10:00** (decisão do
  Alex; o yesbot fica com a sequência de 24h e o broadcast). Por isso o
  `yb_comment_automation_logs` **zera a partir de 28/10 — não é defeito**. Os leads por comentário
  continuam (`yb_subscribers.source='comment'`: 3.570 em 28/10, 2.526 em 29/10, 1.253 em 30/10).
  **O que se perde é a medição de comentários por post (L7, L9), que vinha desse log**; outra fonte
  ainda não foi verificada.
- **Deploy:** push em `main` deploya a prod por webhook (TODO-DEPLOY-01 §1–§3, 21–22/10). Prod roda
  `5503425`. Cada commit **só de docs** também redeploya (4 deploys em 16h em 31/10) — inofensivo,
  mas rebuild e restart à toa.
- **Rotação:** 5 páginas (254, 258, 277, 279, 367). A 276 saiu do bot; 256, 257 e 280 seguem
  desligadas. Outubro ainda foi gerado para 6 páginas; **novembro já sai com 5**.
- **Volume de leads:** outubro 25.757 (setembro 61.318, agosto 44.447). Mês mais fraco, recuperando:
  26–30/10 entre 1,4k e 3,8k/dia.
- `api_keys` continua com 0 chaves (a API de leitura segue sem uso).

### ✅ Ciclo "melhorias dos colegas" — ENCERRADO em 11/10 (decisão do Alex)

O ciclo começou em 31/07 para trazer as melhorias dos colegas: os 2.000 prompts do colega (plano
009), as falas de fé do Weuker e o padrão de legenda (010), os gestos das imagens. Tudo entrou no PB
em 02/08. A ferramenta de import foi apagada em 11/10 (recuperável pelo git: `git show 0f68f8d:scripts/colleague_import/`).

**O que ficou pendente deste ciclo e dos outros está no [`BACKLOG.md`](BACKLOG.md)** (lista única
desde 07/11). Mudança no que vai ao ar só com número de antes e depois (comentário ou lead por post).

---

## Atalhos usados nesta página

```bash
# banco de produção do yesbot (host 82.197.65.46)
PRODSQL() { ssh root@82.197.65.46 'cd /var/www/yesbot && set -a && . ./.env && set +a && mysql -h"$DATABASE_HOST" -u"$DATABASE_USER" -p"$DATABASE_PASSWORD" "$DATABASE_NAME" -t -e "'"$1"'"' 2>&1 | grep -v Warning; }

# PocketBase de produção (User-Agent obrigatório: o Cloudflare bloqueia Python-urllib com 1010)
set -a; . ~/.secrets/pb-superuser-prod.env; set +a
PBTOK=$(curl -s -A 'pf-estado/1.0' -X POST "https://prompt-factory-pb.readclarito.com/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$PB_SUPERUSER_EMAIL\",\"password\":\"$PB_SUPERUSER_PASSWORD\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
```

⚠️ O `PB_URL` dentro do `.env` é **IP interno do container** — só funciona de dentro do Contabo.
De fora, use o domínio, como acima. ⚠️ `ssh contabo` limita conexões seguidas: junte tudo numa chamada.

---

## 1. Plataforma

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| P1 | **Facebook, não Instagram.** Nenhuma tabela de Instagram no banco do yesbot | `PRODSQL "SHOW TABLES LIKE '%insta%'"` → vazio |
| P2 | **(30/10)** 11 páginas cadastradas, **5** com `bot_enabled=1`: 254, 258, 277, 279, 367. **A 276 saiu do bot** desde 11/10; 256, 257, 280, 394, 395 desligadas | `PRODSQL "SELECT id, page_name, bot_enabled FROM yb_pages ORDER BY id"` |
| P3 | O motor do PF ainda **diz "Instagram"** em 18 linhas de 8 arquivos (era 14/5) — texto herdado, não plataforma | `grep -ri instagram src/ api/ --include=*.js --include=*.jsx \| wc -l` → `18` |

---

## 2. Publicação

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| PB1 | **(30/10)** 2.881 publicados: 2.880 `reel` + a mesma 1 `photo` (id 2561, pág 395, 14/09) | `PRODSQL "SELECT post_type, COUNT(*) n FROM yb_autopost_items WHERE status='published' GROUP BY post_type"` |
| PB2 | **(01/11)** **193 `staged` até 10/11** (lote 04–10/11 subido em 01/11: 161 = 23/dia × 7). Em 30/10 eram 58 até 03/11 | `PRODSQL "SELECT status, COUNT(*) n, MAX(scheduled_time) FROM yb_autopost_items WHERE scheduled_time>=NOW() GROUP BY status"` |
| PB3 | Convite ao grupo desligado: 0 `group_cta=1`; **1** legenda com link (o mesmo post 2561) | `... WHERE status='published' AND group_cta=1` → `0`; `caption REGEXP 'https?://'` → `1` |
| PB4 | **(30/10)** 133 de 133 publicados de 15–30/10 têm nome `c_<id>`; a série mensal segue 100% desde 08/09 | `PRODSQL "SELECT DATE_FORMAT(scheduled_time,'%Y-%m') m, COUNT(*) n, SUM(file_name REGEXP '^c_') c FROM yb_autopost_items WHERE status='published' GROUP BY m"` |
| PB5 | O sufixo do higienizador (`_h17…`) aparece em **todo dia de 21/08 a 11/10** | `... SUM(file_name LIKE '%_h17%') ... GROUP BY DATE(scheduled_time) HAVING ...>0` |
| PB7 | **(30/10)** Cadência caiu com o estoque: 43/dia (08–14/09) → 24–28/dia (19/09–14/10) → 10–19/dia na 3ª semana de outubro → **15/dia estável 25–30/10** | `PRODSQL "SELECT DATE(scheduled_time) d, COUNT(*) FROM yb_autopost_items WHERE scheduled_time>='2026-10-15' AND status='published' GROUP BY d"` |
| PB9 | O yesbot **não** fala com o PB do PF nem com a API v1; o casamento é por `code` (`c_<id>`) no manifesto | `grep -rn "prompt-factory\|api/v1" ~/projects/yesbot/src` → só comentário em `manifest.ts:84` |
| PB10 | **(01/11)** ⚠️ o `status` dos prompts no PB continua sem virar `posted`: 0 desde 01/09. O lote 04–10/11 já está `staged` no yesbot e segue `generated` no PB, com `copied_for_flow_at` vazio nos 161: os vídeos saíram do export, não da Fila | GET `generated_prompts` com filtro `production_date>="2026-11-04"` e `fields=status,copied_for_flow_at` |

---

## 3. Lead e atribuição

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| L1 | **(30/10)** Leads por mês: **ago 44.447 · set 61.318 · out 25.757** (mês mais fraco; recuperando no fim: 26–30/10 entre 1,9k e 3,7k/dia) | `PRODSQL "SELECT DATE_FORMAT(created_at,'%Y-%m') m, COUNT(*) FROM yb_subscribers GROUP BY m"` |
| L2 | **94% vêm de comentário** (30 dias: 34.927 de 36.998) | `... GROUP BY source` na janela de 30 dias |
| L3/L4 | Junção por `fb_post_id` segue dando 0; o log traz `<page>_<story>` e a publicação grava `video_id` | consultas originais (histórico) |
| L5 | ✅ **`fb_story_id` em 2.650 de 2.652.** O resolvedor está no **master** do yesbot e roda **no worker** `yesbot-autopost` a cada 10 min (`reconcileStoryIdsWorker`, `src/workers/autopost.ts`). Sem cron, sem branch pendente | `git -C ~/projects/yesbot grep -n reconcileStoryIdsWorker`; `pm2 logs yesbot-autopost \| grep reconcil` |
| L7 | Desde 25/08, **1.150 de 1.409** posts receberam comentário. **Medida congelada em 27/10:** vinha do `yb_comment_automation_logs`, que parou quando a resposta foi para a automação da Meta (L11) | `SUM(EXISTS(... l.post_id=i.fb_story_id))` |
| L9 | **Alocação (30 dias até 30/10; mesma fonte do L7, congelada em 27/10):** comentários/post — 258 = 263 · 279 = 224 · 254 = 176 · 277 = 69 · 367 = 3,3. A **276 (30 fãs) ainda recebe 108 de 761 posts (14%) para 5 comentários**. 256/257/280 desligadas desde 16/09 (a 280 fez 206/post nos 19 posts do período). Medido por SQL (o `medir_alocacao.py` citado antes **não existe**) | join `yb_autopost_items` × `yb_comment_automation_logs` por `page_id`, 30 dias |
| L10 | CTA ainda não é atribuível. Em 30d só 126 de 761 posts pediam palavra; **desde 08/10, 0 posts com "Comenta"** | `COUNT(DISTINCT UPPER(REGEXP_SUBSTR(caption,"'[^']+'")))` + `caption LIKE '%Comenta%'` por dia |
| L11 | **(01/11)** A queda de 02–09/10 **não se confirmou** (21–26/10 voltou a 2k–6,2k/dia). O log zera em 28/10 (último registro 1.329 em 27/10) **porque a resposta aos comentários passou para a automação nativa da Meta em 27/10 às 10:00** (decisão do Alex; o yesbot fica com a sequência de 24h e o broadcast). **Não é defeito:** os leads `source=comment` continuam (3.570 · 2.526 · 1.253 em 28–30/10). Perde-se a contagem de comentários por post | `PRODSQL "SELECT DATE(created_at) d, source, COUNT(*) FROM yb_subscribers WHERE created_at>='2026-10-26' GROUP BY d, source"` |
| L6 | Atribuir lead por **dia** mente | consequência de L3/L4 |

---

## 4. Legenda

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| C1 | **(30/10)** 4.846 prompts no total; 1.466 com data ≥ 01/09 | GET paginado de `generated_prompts` com `fields=production_date` |
| C2 | **(30/10)** Outubro fechou com **588 = 3 lotes de 196 (28/dia, dias 01–21)** — **nada gerado depois do dia 21** (G2). Meses anteriores: jun 1.395 · jul 705 · ago 1.280 · set 878 | GET `generated_prompts` filtrado por mês |
| C3 | **O caminho no ar é o export JSON do PF** (lote 08–14/10, códigos `c_<id>`, legenda do PB, inclui a 367), subido com `subir_manifesto.ts` do yesbot. O `montar_manifesto.py` **não** monta mais esse lote: fixa 8 páginas × 5 slots, exclui a 367 e o `valida()` dele exige CTA com verbo de ação — a doutrina proibida em 08/10 | manifesto 31 no Drive; `grep -n "def valida\|ACOES" ~/projects/yesbot/scripts/montar_manifesto.py` |
| C4 | ✅ **Apagado em 11/10:** o espelho Python (`scripts/colleague_import/captions.py`, com a doutrina proibida) e a trava de drift vermelha (`47 == 37`) saíram junto com a ferramenta de import do colega. A legenda só existe no motor JS | `git ls-files scripts/colleague_import` → vazio |
| C5 | A divisão "por IA / pelo importador" não é mais mensurável: a reescrita de 08/10 trocou a legenda dos 3.845 não-`posted` — **incluindo os de setembro já publicados** (ver PB10), então a legenda do PB não bate com a que foi ao ar | — |
| C6 | **(01/11)** ⚠️ **Legenda repetida contra o histórico:** 4 das 161 legendas do lote 04–10/11 são idênticas a posts já publicados (uma já tinha saído duas vezes). Dentro do lote são 161 únicas; nada compara com o que já foi ao ar. Não coberto pelo plano Veo/Flow (G10 é só foto) | achado do agente do yesbot em 01/11 (`~/projects/yesbot/docs/ESTADO.md`); comparar `caption` do PB × `yb_autopost_items.caption` publicados |

---

## 5. Higienização

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| H1 | Roda em **morgana** (`~/higien/`), igual ao repo do yesbot (hash `683749c2…`, script mudou em 07/10, `b9ea925`) | `ssh morgana 'sha256sum ~/higien/higienizar.sh'` × `sha256sum ~/projects/yesbot/scripts/higienizar.sh` |
| H2 | ~1.105 vídeos `[ok]` em 7 rodadas desde 22/08, **0 falhas** (última: 191 em 07/10) | `ssh morgana 'for f in ~/higien/higien*.log; do echo "$f: $(grep -c "^\[ok\]" $f)"; done'` |
| H3 | 🔴 **Sem automação:** sem cron nem timer. Morgana também tem `batizar.py`, `afp_repo.py`, `gerar_ledger_lote*.py` — tudo manual | `ssh morgana 'crontab -l; systemctl --user list-timers'` |
| H4 | Morgana tem `ffmpeg` e `exiftool`; druska não | `ssh morgana 'which ffmpeg exiftool'` |

---

## 6. Deploy e ambientes

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| D1 | **(01/11)** **Prod é webhook de push em `main`**. Em 31/10 (UTC): `5194dd7` webhook 00:46–00:47 · mesma revisão por **API** 03:26–03:27 (env da chave nova) · `6a9039a` webhook 03:56 · `5503425` webhook 16:50. **Nenhuma sobreposição** (o `updated_at` 03:26:59 do primeiro é só registro tardio; o último log dele é 00:47:54). Commit só de docs também redeploya | `ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='6' ORDER BY created_at DESC LIMIT 5\""` |
| D2 | **(02/11)** Prod roda `2a8aa8a` (A07, webhook, `finished`); 1 container, app 200 | `ssh contabo "docker ps \| grep marv90lu59ix8894wbjzqaqe"` |
| D3 | **(30/10)** Sem staging, **executado em 21–22/10**: apps `nlcuerhphhsx5colix4qteam`/`s85n1n1l759rw79ochoq813f` **exited** na druska e nenhum container de staging de pé; túnel/DNS removidos conforme TODO-DEPLOY-01 §3 (`.planning/todos/done/deploy-01-push-main-prod.md`) (não refeito aqui) | `ssh druska-ts "docker ps -a --format '{{.Names}} {{.Status}}' \| grep -iE 'nlcuer\|s85n1\|prompt' \|\| echo nenhum"` |
| D4 | 🚨 Nunca push + API no **mesmo app** no mesmo ciclo | `~/projects/CLAUDE.md` |
| D5 | **(30/10)** Prod app 200 · prod PB 200 | `curl -s -A pf/1.0 -o /dev/null -w '%{http_code}' https://prompt-factory.readclarito.com/prompt-factory/` e `https://prompt-factory-pb.readclarito.com/api/health` |
| D6 | **(30/10)** ✅ `release.yml` **apagado** em `85e6126d` (22/10); tag `v*` não deploya nada | `git ls-files .github/workflows` → vazio |
| D7 | Backup: PB nativo no Contabo (03:00 UTC, 7 zips); **artur-1 puxa e valida todo dia** (**01/11:** último PASS 04:30Z, 7 diários; 3 FAIL na história, o último em 07/10, zip sem `data.db` em quarentena). Sem canal de alerta | `ssh artur 'cat ~/backups/prompt-factory/logs/last-status'`; `deploy/backup/RUNBOOK.md` |
| D8 | Crons do PF na druska: **(01/11)** os 3 seguem **comentados** desde 25/09 | `ssh druska-ts 'crontab -l \| grep -i prompt'` |

---

## 7. Repositório

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| R1 | **(30/10)** `main` reconciliada com `origin/main` (o local tinha ficado 2 commits atrás da virada de deploy de 22/10; rebase sem conflito). Após o push da atualização deste arquivo, `git rev-list --count origin/main..main` → `0` | `git rev-list --count origin/main..main`; `git worktree list` |
| R3 | Suíte JS: 22 arquivos (`src/lib`, `src/shared`, `api`), **0 falhas** | `for t in src/lib/__tests__/*.test.js src/shared/__tests__/*.test.js api/__tests__/*.test.js; do node "$t" >/dev/null 2>&1 \|\| echo FAIL $t; done` |
| R4 | Suíte Python: **9 passam, 0 falhas** (só `test_lead_report`; os testes do import do colega saíram com ele em 11/10) | `python3 -m pytest scripts/__tests__ -q` |
| R5 | **(30/10)** Working tree limpo; as pendências de 11/10 (docs da auditoria 22/10, agentes GSD, dotcontext) foram commitadas | `git status --short` → vazio |

---

## 8. Gerador — provider e doutrina

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| G1 | **Provider: OpenCode Go, modelo `minimax-m3`**, `generation_type=all`, sem fallback | `curl -s -A pf/1.0 https://prompt-factory.readclarito.com/api/health` (o caminho é `/api/health`, não `/prompt-factory/api/health`) |
| G2 | **(30/10)** 🔴 **Chave expirada** (`api_key_expired`) **no container de prod e em `~/.secrets/opencode-zen.key`** — geração quebrada desde 21/10. O `/api/health` retorna `provider.ok:true` **sem validar a chave** (verde falso — defeito A07 do plano 22/10). **(31/10) ✅ Renovada:** nova chave aplicada ao env do Coolify + `~/.secrets/opencode-zen.key` e redeploy por API; cota mensal 7%, semanal 4% **(02/11) ✅ A07 no ar (`2a8aa8a`):** o servidor autentica a chave com `GET <base_url>/models` ao subir e a cada 6h; chave recusada (401/403) → aviso no Telegram (bot do yesbot; lembrete a cada 24h, ✅ quando volta) e faixa vermelha no app. O `/api/health` ganhou `key` e o `provider.ok` vira false com a chave recusada | `curl -s -A pf/1.0 https://prompt-factory.readclarito.com/api/health` → `key.status:"ok"` e `checked_at` recente; `curl -s -H "Authorization: Bearer $(head -1 ~/.secrets/opencode-zen.key)" https://opencode.ai/zen/go/v1/usage` → `status: ok` |
| G3 | `minimax-m3` emite `<think>`; desde `bd38bf5` (28/09) o servidor tira o `<think>` antes do `JSON.parse`. A lista antiga de "modelos que quebram" está velha para esse modelo | `git show bd38bf5 --stat` |
| G5 | Spec de vídeo campeã segue (`OUT OF FRAME`, sem `ONE arm`) | GET `technical_specs` "Standard Veo3 Selfie" |
| G6b | ✅ **08/10: fala e legenda SEM PEDIDO DE AÇÃO** (decisão do Alex). `ai_prompts/speeches` (`wsgob7wdmjii9an`) tem `PROHIBIDO PEDIR ACCIONES`; legenda = gancho + hashtags | GET `ai_prompts/records/wsgob7wdmjii9an` |
| G7 | `VALID_CTA_TYPES` (`api/server.js:203`) aceita só `pergunta_ab\|opiniao_direta\|desafio` e descarta o resto **sem logar o motivo**. Mitigado desde 08/10: até 3 lotes extras completam a contagem. Em prod, 75% das falas estão fora da lista (legado/importadas; o filtro só vale para saída nova da IA) | `grep -n "VALID_CTA_TYPES" api/server.js` |
| G8 | `validateAndFilterCaptions` só checa string não-vazia; a rota de legendas agora **descarta** legenda que pede ação (`pedeAcao`). A premissa da PF-1 ("o CTA tem de nomear a ação") é hoje o **oposto** da doutrina | `api/server.js:280`, l.715–726 |
| G9 | Metas no PF: 7 páginas com 5/dia + El Caballero com 3. **Na prática outubro gera só para 254, 258, 276, 277, 279 (5) e 367 (3) = 28/dia.** **(30/10)** os 3 lotes de outubro mantêm 6 páginas (5×105 + 63) — a saída da 276 do bot não mudou a geração do PF **(01/11)** o lote 04–10/11 já sai com **5 páginas, 23/dia** (254, 258, 277, 279 a 5 + 367 a 3), sem a 276 | GET `pages`; `generated_prompts` de outubro por `page_id` |

---

## 9. API de leitura para os agentes (plano 011) — no ar desde 09/10

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| A1 | `/api/v1` de pé na prod e fechado sem chave | `curl -s -A pf-estado/1.0 -o /dev/null -w '%{http_code}' https://prompt-factory.readclarito.com/api/v1` → `401` |
| A2 | Chaves geradas na tela **Chaves de API** (`/prompt-factory/api-keys`); só o hash fica em `api_keys`. **(30/10)** continua 0 chaves cadastradas | superuser: `GET .../api/collections/api_keys/records?fields=name,key_prefix,last_used_at` |
| A3 | O servidor lê o PB com o usuário de serviço `pf-api@pf.local` (admin); envs runtime `PB_API_*` | `ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT key,is_runtime,is_buildtime FROM environment_variables WHERE key LIKE 'PB_API_%' AND is_preview=false\""` |
| A4 | Verificado por conteúdo em 09/10: `/prompts` de El Caballero em 08/10 = 3 itens, mesmos `code` e legendas do PB | ver `docs/API.md` |
| A6 | Revisor IA e scripts de import (`PB_REVIEWER_*`) consertados em 11/10: apontavam para `smoke@example.com`, inexistente (login 400); agora usam `pf-api@pf.local` (login 200). **Fluxo inteiro do revisor ainda não testado**; **(01/11)** não rodou no lote de novembro (`reviewer_pass=false` nos 161) | `ssh contabo` → `docker exec <app> node -e` login com `PB_REVIEWER_*` → `200` |

---

## O que este arquivo **não** cobre

- **yesbot** como produto (bug do retry de Reel, `/data-deletion`) → `~/projects/yesbot/docs/ESTADO.md`.
- **Rotador e autoblog** → Trilha T7 em `docs/plans/PLANO-GERAL-OPERACAO.md`.
- **O que fazer com tudo isso** → `docs/plans/PLANO-GERAL-OPERACAO.md` (trilhas, de 22/08 —
  **parte das premissas mudou**, ver acima).
