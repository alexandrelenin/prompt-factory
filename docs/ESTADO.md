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

**Última verificação completa: 2026-10-11** (a anterior foi 22/08) — banco do yesbot em produção,
PocketBase de produção, Coolify dos dois hosts, morgana, artur-1 e o repo. Só leitura. A parte de
visualizações por post (Graph API) **não** foi refeita.

---

## ▶ Onde estamos (11/10)

O prompt-factory **gera**; quem publica é o yesbot. **A geração voltou para o app:** o lote de
08–14/10 (manifesto 31, 196 linhas = 28/dia × 7) saiu do export JSON do PF com códigos `c_<id>`, e
**não** do `montar_manifesto.py`, que nem consegue mais montá-lo (C3). A legenda no ar desde 08/10 é a
doutrina **sem pedido de ação** (fala + hashtags, sem "Comenta").

- **Rotação:** 6 páginas (254, 258, 276, 277, 279, 367). As 256, 257 **e 280** (a melhor do PF11)
  estão desligadas no yesbot desde 16/09 (L9).
- **Volume de leads:** agosto 44.447, setembro 61.318, outubro (1–11) 6.002. 94% vêm de comentário.
- 🔴 **Os comentários estão caindo:** o log diário foi de ~11k (30/09) para 2–3k (02–09/10) e 1,6k
  (10/10). Coincide com a legenda sem "Comenta" (08/10), mas os posts são recentes e de 15–29/09 também
  não havia "Comenta" com volume alto — **não prova causa** (L11).
- ✅ **Espelho Python da legenda apagado** (11/10, C4): era a ferramenta de import do colega, já
  usada; levava junto a doutrina proibida e o único teste vermelho.
- **Sem staging** (D3). Prod no Contabo; deploy pela API.

### ✅ Ciclo "melhorias dos colegas" — ENCERRADO em 11/10 (decisão do Alex)

O ciclo começou em 31/07 para trazer as melhorias dos colegas: os 2.000 prompts do colega (plano
009), as falas de fé do Weuker e o padrão de legenda (010), os gestos das imagens. Tudo entrou no PB
em 02/08. A ferramenta de import foi apagada em 11/10 (recuperável pelo git: `git show 0f68f8d:scripts/colleague_import/`).

**Parqueado — nada disto está em andamento.** Não comece nenhum sem o Alex escolher; mudança no que
vai ao ar só com número de antes e depois (comentário ou lead por post).

| Item | Ref. | Natureza |
|---|---|---|
| Queda de comentários × legenda sem "Comenta" (o padrão do colega era "Comenta AMÉN") | L11, G6b | **decisão do Alex**; medir antes |
| Alocação: 276 com 14% dos posts; 280 desligada no yesbot | L9, G9 | decisão do Alex |
| `status` dos prompts no PB não vira `posted` | PB10 | débito |
| `montar_manifesto.py` do yesbot exige a doutrina velha | C3 | outro repo (yesbot) |
| Staging na druska ainda sobe a cada push; túnel e DNS | D3 | limpeza |
| `release.yml` e secrets não conferidos | D6 | limpeza |
| Revisor IA sem teste ponta a ponta pela tela | A6 | conferir |
| yesbot puxar legenda pela API | A2, PB9 | estrutural |
| Higienização sem automação | H3 | estrutural |
| Backup sem canal de alerta | D7 | estrutural |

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
| P2 | **11 páginas** cadastradas, **6** com `bot_enabled=1`, **10** já publicaram. Novas: 367 "El Caballero", 395 "Instituto Sintonia 2"; 394 "Men of Honor" sem posts | `PRODSQL "SELECT COUNT(*) paginas, SUM(bot_enabled=1) bot_on FROM yb_pages"` → `11 / 6` |
| P3 | O motor do PF ainda **diz "Instagram"** em 18 linhas de 8 arquivos (era 14/5) — texto herdado, não plataforma | `grep -ri instagram src/ api/ --include=*.js --include=*.jsx \| wc -l` → `18` |

---

## 2. Publicação

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| PB1 | **2.652 publicados: 2.651 `reel` + 1 `photo`** (id 2561, pág 395, 14/09, workshop) | `PRODSQL "SELECT post_type, COUNT(*) n FROM yb_autopost_items WHERE status='published' GROUP BY post_type"` |
| PB2 | `staged 96 · published 2.652 · canceled 5` | `PRODSQL "SELECT status, COUNT(*) n FROM yb_autopost_items GROUP BY status"` |
| PB3 | Convite ao grupo desligado: 0 `group_cta=1`; **1** legenda com link (o mesmo post 2561) | `... WHERE status='published' AND group_cta=1` → `0`; `caption REGEXP 'https?://'` → `1` |
| PB4 | 1.575 de 2.652 publicados têm nome `c_<id>`. **Desde 08/09, 100%** (outubro 290/290) | `PRODSQL "SELECT DATE_FORMAT(scheduled_time,'%Y-%m') m, COUNT(*) n, SUM(file_name REGEXP '^c_') c FROM yb_autopost_items WHERE status='published' GROUP BY m"` |
| PB5 | O sufixo do higienizador (`_h17…`) aparece em **todo dia de 21/08 a 11/10** | `... SUM(file_name LIKE '%_h17%') ... GROUP BY DATE(scheduled_time) HAVING ...>0` |
| PB7 | Cadência: 43/dia (08–14/09), buraco em 16–17/09, **24–28/dia desde 19/09** | `PRODSQL "SELECT DATE(scheduled_time) d, COUNT(*) FROM yb_autopost_items WHERE scheduled_time>='2026-09-05' GROUP BY d"` |
| PB9 | O yesbot **não** fala com o PB do PF nem com a API v1; o casamento é por `code` (`c_<id>`) no manifesto | `grep -rn "prompt-factory\|api/v1" ~/projects/yesbot/src` → só comentário em `manifest.ts:84` |
| PB10 | ⚠️ **O `status` dos prompts no PB parou de ser atualizado:** 0 `posted` desde setembro (os 805 `posted` são antigos); outubro inteiro está `generated`, com `copied_for_flow_at`/`used_at` vazios, embora agendado no yesbot | GET `generated_prompts` com filtro `status="posted" && production_date>="2026-09-01"` → `0` |

---

## 3. Lead e atribuição

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| L1 | Leads por mês: **agosto 44.447 · setembro 61.318 · outubro (1–11) 6.002** (o "11.437" antigo era agosto até 22/08) | `PRODSQL "SELECT DATE_FORMAT(created_at,'%Y-%m') m, COUNT(*) FROM yb_subscribers GROUP BY m"` |
| L2 | **94% vêm de comentário** (30 dias: 34.927 de 36.998) | `... GROUP BY source` na janela de 30 dias |
| L3/L4 | Junção por `fb_post_id` segue dando 0; o log traz `<page>_<story>` e a publicação grava `video_id` | consultas originais (histórico) |
| L5 | ✅ **`fb_story_id` em 2.650 de 2.652.** O resolvedor está no **master** do yesbot e roda **no worker** `yesbot-autopost` a cada 10 min (`reconcileStoryIdsWorker`, `src/workers/autopost.ts`). Sem cron, sem branch pendente | `git -C ~/projects/yesbot grep -n reconcileStoryIdsWorker`; `pm2 logs yesbot-autopost \| grep reconcil` |
| L7 | Desde 25/08, **1.150 de 1.409** posts receberam comentário | `SUM(EXISTS(... l.post_id=i.fb_story_id))` |
| L9 | **Alocação (30 dias):** comentários/post — 258 = 263 · 279 = 224 · 254 = 176 · 277 = 69 · 367 = 3,3. A **276 (30 fãs) ainda recebe 108 de 761 posts (14%) para 5 comentários**. 256/257/280 desligadas desde 16/09 (a 280 fez 206/post nos 19 posts do período). Medido por SQL (o `medir_alocacao.py` citado antes **não existe**) | join `yb_autopost_items` × `yb_comment_automation_logs` por `page_id`, 30 dias |
| L10 | CTA ainda não é atribuível. Em 30d só 126 de 761 posts pediam palavra; **desde 08/10, 0 posts com "Comenta"** | `COUNT(DISTINCT UPPER(REGEXP_SUBSTR(caption,"'[^']+'")))` + `caption LIKE '%Comenta%'` por dia |
| L11 | 🔴 **Comentários caindo:** log diário ~11.394 (30/09) → 2–3k (02–09/10) → 1.612 (10/10). Posts de 08–10/10 com 229–343 comentários/dia de postagem, contra 1,4–3,9k no início de outubro. **Coincide com a legenda sem "Comenta" — não prova causa** | `PRODSQL "SELECT DATE(created_at) d, COUNT(*) FROM yb_comment_automation_logs WHERE created_at>='2026-09-25' GROUP BY d"` |
| L6 | Atribuir lead por **dia** mente | consequência de L3/L4 |

---

## 4. Legenda

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| C1 | **4.650 prompts, 4.350 com legenda** (os 300 sem legenda são de junho) | GET paginado de `generated_prompts` com `fields=production_date,caption` |
| C2 | Por mês: jun 1.395 · jul 705 · ago 1.280 · **set 878 · out 392** (até 14/10). Setembro 43/dia, outubro 28/dia | mesma varredura |
| C3 | **O caminho no ar é o export JSON do PF** (lote 08–14/10, códigos `c_<id>`, legenda do PB, inclui a 367), subido com `subir_manifesto.ts` do yesbot. O `montar_manifesto.py` **não** monta mais esse lote: fixa 8 páginas × 5 slots, exclui a 367 e o `valida()` dele exige CTA com verbo de ação — a doutrina proibida em 08/10 | manifesto 31 no Drive; `grep -n "def valida\|ACOES" ~/projects/yesbot/scripts/montar_manifesto.py` |
| C4 | ✅ **Apagado em 11/10:** o espelho Python (`scripts/colleague_import/captions.py`, com a doutrina proibida) e a trava de drift vermelha (`47 == 37`) saíram junto com a ferramenta de import do colega. A legenda só existe no motor JS | `git ls-files scripts/colleague_import` → vazio |
| C5 | A divisão "por IA / pelo importador" não é mais mensurável: a reescrita de 08/10 trocou a legenda dos 3.845 não-`posted` — **incluindo os de setembro já publicados** (ver PB10), então a legenda do PB não bate com a que foi ao ar | — |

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
| D1 | **Prod é só API** (sem fonte GitHub no Coolify). Últimos: `ffbfee9` 11/10, `892e9b6` 09/10, `f3b6096` 08/10 | `ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='6' ORDER BY created_at DESC LIMIT 5\""` |
| D2 | Prod roda o código do `main` (só commits de doc depois) | `git diff --stat <commit da prod> origin/main -- src api deploy scripts Dockerfile package.json` → vazio |
| D3 | **Sem staging** (Alex, 11/10). Sobras na druska: o app `nlcuerhphhsx5colix4qteam` **ainda sobe a cada push** (GitHub App, `is_auto_deploy_enabled=t`); o PB `s85n1n1l…` está `exited:unhealthy` (503); as regras `staging-prompt-factory*` seguem no `~/.cloudflared/config.yml` (linhas 82–91) | `ssh druska-ts "docker exec coolify-db psql -U coolify -tAc \"SELECT is_auto_deploy_enabled FROM applications WHERE uuid='nlcuerhphhsx5colix4qteam'\""` |
| D4 | 🚨 Nunca push + API no **mesmo app** no mesmo ciclo | `~/projects/CLAUDE.md` |
| D5 | Prod app 200 · prod PB 200 | `curl -s -A pf/1.0 -o /dev/null -w '%{http_code}' https://prompt-factory.readclarito.com/prompt-factory/` e `https://prompt-factory-pb.readclarito.com/api/health` |
| D6 | `release.yml` ainda existe: tag `v*` = deploy de prod (se os secrets existirem). **Secrets não conferidos** (`gh` sem login) | `gh auth login`, depois `gh secret list -R alexandrelenin/prompt-factory` |
| D7 | Backup: PB nativo no Contabo (03:00 UTC, 7 zips); **artur-1 puxa e valida todo dia** (último PASS 11/10 04:30Z). Sem canal de alerta | `deploy/backup/RUNBOOK.md` |
| D8 | Crons do PF na druska: os 3 seguem **comentados** desde 25/09 | `ssh druska-ts 'crontab -l \| grep -i prompt'` |

---

## 7. Repositório

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| R1 | `main` = `origin/main`; 1 worktree; sem branches locais além de `main` | `git rev-list --count origin/main..main` → `0`; `git worktree list` |
| R3 | Suíte JS: 22 arquivos (`src/lib`, `src/shared`, `api`), **0 falhas** | `for t in src/lib/__tests__/*.test.js src/shared/__tests__/*.test.js api/__tests__/*.test.js; do node "$t" >/dev/null 2>&1 \|\| echo FAIL $t; done` |
| R4 | Suíte Python: **9 passam, 0 falhas** (só `test_lead_report`; os testes do import do colega saíram com ele em 11/10) | `python3 -m pytest scripts/__tests__ -q` |
| R5 | Working tree com `package.json`/`package-lock.json` alterados e `.claude/`, `.mcp.json` soltos — **não são de nenhuma feature**, ninguém commitou | `git status --short` |

---

## 8. Gerador — provider e doutrina

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| G1 | **Provider: OpenCode Go, modelo `minimax-m3`**, `generation_type=all`, sem fallback | `curl -s -A pf/1.0 https://prompt-factory.readclarito.com/api/health` (o caminho é `/api/health`, não `/prompt-factory/api/health`) |
| G2 | Cota do plano Go: mensal **34%**, semanal 11% (reseta 12/10) | `curl -s -H "Authorization: Bearer $(head -1 ~/.secrets/opencode-zen.key)" https://opencode.ai/zen/go/v1/usage` |
| G3 | `minimax-m3` emite `<think>`; desde `bd38bf5` (28/09) o servidor tira o `<think>` antes do `JSON.parse`. A lista antiga de "modelos que quebram" está velha para esse modelo | `git show bd38bf5 --stat` |
| G5 | Spec de vídeo campeã segue (`OUT OF FRAME`, sem `ONE arm`) | GET `technical_specs` "Standard Veo3 Selfie" |
| G6b | ✅ **08/10: fala e legenda SEM PEDIDO DE AÇÃO** (decisão do Alex). `ai_prompts/speeches` (`wsgob7wdmjii9an`) tem `PROHIBIDO PEDIR ACCIONES`; legenda = gancho + hashtags | GET `ai_prompts/records/wsgob7wdmjii9an` |
| G7 | `VALID_CTA_TYPES` (`api/server.js:203`) aceita só `pergunta_ab\|opiniao_direta\|desafio` e descarta o resto **sem logar o motivo**. Mitigado desde 08/10: até 3 lotes extras completam a contagem. Em prod, 75% das falas estão fora da lista (legado/importadas; o filtro só vale para saída nova da IA) | `grep -n "VALID_CTA_TYPES" api/server.js` |
| G8 | `validateAndFilterCaptions` só checa string não-vazia; a rota de legendas agora **descarta** legenda que pede ação (`pedeAcao`). A premissa da PF-1 ("o CTA tem de nomear a ação") é hoje o **oposto** da doutrina | `api/server.js:280`, l.715–726 |
| G9 | Metas no PF: 7 páginas com 5/dia + El Caballero com 3. **Na prática outubro gera só para 254, 258, 276, 277, 279 (5) e 367 (3) = 28/dia.** 256 e 280 seguem `active` no PF mas sem prompts em outubro; 257 inativa | GET `pages`; `generated_prompts` de 10/10 por `page_id` |

---

## 9. API de leitura para os agentes (plano 011) — no ar desde 09/10

| # | Fato (11/10) | Como reconferir |
|---|---|---|
| A1 | `/api/v1` de pé na prod e fechado sem chave | `curl -s -A pf-estado/1.0 -o /dev/null -w '%{http_code}' https://prompt-factory.readclarito.com/api/v1` → `401` |
| A2 | Chaves geradas na tela **Chaves de API** (`/prompt-factory/api-keys`); só o hash fica em `api_keys`. Nenhuma chave cadastrada ainda | superuser: `GET .../api/collections/api_keys/records?fields=name,key_prefix,last_used_at` |
| A3 | O servidor lê o PB com o usuário de serviço `pf-api@pf.local` (admin); envs runtime `PB_API_*` | `ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT key,is_runtime,is_buildtime FROM environment_variables WHERE key LIKE 'PB_API_%' AND is_preview=false\""` |
| A4 | Verificado por conteúdo em 09/10: `/prompts` de El Caballero em 08/10 = 3 itens, mesmos `code` e legendas do PB | ver `docs/API.md` |
| A6 | Revisor IA e scripts de import (`PB_REVIEWER_*`) consertados em 11/10: apontavam para `smoke@example.com`, inexistente (login 400); agora usam `pf-api@pf.local` (login 200). **Fluxo inteiro do revisor ainda não testado** | `ssh contabo` → `docker exec <app> node -e` login com `PB_REVIEWER_*` → `200` |

---

## O que este arquivo **não** cobre

- **yesbot** como produto (bug do retry de Reel, `/data-deletion`) → `~/projects/yesbot/docs/ESTADO.md`.
- **Rotador e autoblog** → Trilha T7 em `docs/plans/PLANO-GERAL-OPERACAO.md`.
- **O que fazer com tudo isso** → `docs/plans/PLANO-GERAL-OPERACAO.md` (trilhas, de 22/08 —
  **parte das premissas mudou**, ver acima).
