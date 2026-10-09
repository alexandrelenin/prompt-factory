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

**Última verificação completa: 2026-08-22** — banco do yesbot em produção, PocketBase de produção,
Graph API do Facebook, Coolify dos dois hosts, morgana e o repo.

---

## ▶ Onde estamos

O prompt-factory **gera**; quem publica é o yesbot. A geração pelo app está **parada por decisão
de teste**: os lotes de agosto saem do **montador de manifesto** (`montar_manifesto.py`, no repo do
yesbot), escrito à mão por lote — e é esse o caminho que está no ar hoje.

O elo post↔lead **foi costurado em 22/08** (T1): `fb_story_id` preenchida em 1.147 de 1.147
publicados, relatório de lead por post gerado, resolvedor rodando de hora em hora. E foi
justamente a costura que revelou o gargalo real:

> ⚠️ **Este bloco está SUPERADO desde 25/08** (medido em 05/09). Ficava aqui: *"a esteira publica,
> mas ninguém comenta — 199 reels, 0 comentários, 0 likes; a causa é o autopost assinar como
> System User"*. **A causa foi corrigida**: desde 25/08 a publicação sai por OAUTH/SolangePost e
> o canal produziu **90.807 comentários em 12 dias** (9.975 leads só em setembro).
>
> 🔴 **O gargalo mudou de lugar: agora é ALOCAÇÃO.** As duas maiores páginas concentram 51% da
> audiência e devolvem 5,3% dos comentários; a página de 28 fãs consumia 12,5% da produção.
> ~75% do buraco é **distribuição**, ~25% é CTA. Ver **L9/L10** abaixo e
> `docs/plans/PF11-onde-esta-o-retorno.handoff.md`.

**Já há o que calibrar** — a frase antiga ("não há o que calibrar: qualquer teste mede zero contra
zero") valia só enquanto o canal estava mudo. O que falta hoje não é sinal, é **desenho**: com 196
CTAs distintos em 416 posts, nada é atribuível (L10).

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
De fora, use o domínio, como acima.

---

## 1. Plataforma

| # | Fato (22/08) | Como reconferir |
|---|---|---|
| P1 | **Facebook, não Instagram.** Nenhuma tabela de Instagram no banco do yesbot | `PRODSQL "SHOW TABLES LIKE '%insta%'"` → vazio |
| P2 | **9 páginas** cadastradas, **8** com `bot_enabled=1`, **9** já publicaram | `PRODSQL "SELECT COUNT(*) paginas, SUM(bot_enabled=1) bot_on FROM yb_pages"` → `9 / 8` |
| P3 | O motor do PF ainda **diz "Instagram"** em 14 pontos de 5 arquivos — texto herdado, não plataforma | `grep -ri instagram src/ api/ --include=*.js --include=*.jsx \| wc -l` → `14` |

---

## 2. Publicação

| # | Fato (22/08) | Como reconferir |
|---|---|---|
| PB1 | **1.139 posts publicados, todos `reel`.** `photo` = **0**, sempre | `PRODSQL "SELECT post_type, COUNT(*) n FROM yb_autopost_items WHERE status='published' GROUP BY post_type"` → só a linha `reel \| 1139` |
| PB2 | **40 posts `staged`** agora — o lote de 22/08, ainda não publicado | `PRODSQL "SELECT status, COUNT(*) n FROM yb_autopost_items GROUP BY status"` → `staged 40 · published 1139 · canceled 5` |
| PB3 | Convite ao grupo **desligado**: 0 posts com `group_cta=1`, 0 legendas com link | `PRODSQL "SELECT COUNT(*) FROM yb_autopost_items WHERE status='published' AND group_cta=1"` → `0`; idem com `caption REGEXP 'https?://'` → `0` |
| PB4 | **647** publicados têm nome `c_<id>` (ligam ao PocketBase); **492** não têm | `PRODSQL "SELECT COUNT(*) total, SUM(file_name REGEXP '^c_') com_code FROM yb_autopost_items WHERE status='published'"` → `1139 / 647` |
| PB5 | ⚠️ **Correção do que o plano dizia:** só **40** publicados carregam o sufixo do higienizador (`_h<ts>`), e **todos são o lote de 21/08** — não "476". Os outros 452 sem `c_` são `NNN_hash_hash.mp4`, sem marca de origem | `PRODSQL "SELECT DATE(scheduled_time) d, COUNT(*) n, SUM(file_name LIKE '%_h17%') com_h FROM yb_autopost_items WHERE status='published' AND scheduled_time>='2026-08-15' GROUP BY d"` → só `2026-08-21 \| 40 \| 40` |
| PB6 | **Os lotes de agosto não gravam `c_<id>`** — 0 em todos os dias desde 10/08. É por isso que o elo está partido justamente no dado novo | `PRODSQL "SELECT DATE(scheduled_time) d, COUNT(*) n, SUM(file_name REGEXP '^c_') com_code FROM yb_autopost_items WHERE scheduled_time>='2026-08-10' GROUP BY d"` → coluna `com_code` inteira em `0` |
| PB8 | **(07/09) Semana 08–14/09 pronta para postar: 301 prompts, 301 vídeos no Drive** (`0-VideosFlow/agendar/novos`), 324 mp4 no total (os outros 23 são do dia 07/09), **zero duplicado**. Os 301 foram marcados `video_ready` no PB de prod em 07/09 (301 PATCH, 0 erro) — antes disso a fila mostrava tudo como "Aguardando Veo3" | `rclone lsf "gdrive:0-VideosFlow/agendar/novos" --drive-shared-with-me \| grep -c '\.mp4$'` → `324`; filtro de data no PB de prod → `Counter({'video_ready': 301})` |
| PB9 | O status do PocketBase **não** afeta o autopost — o yesbot não fala com o PB do PF; o casamento é por `code` (`c_<id>`) no manifesto do Drive. Verificado pela sessão `yesbot-a2` em 07/09 (única menção a "prompt-factory" no `src/` dele é um comentário em `src/lib/autopost/manifest.ts:84`) | `grep -rn "prompt-factory" ~/projects/yesbot/src` |
| PB7 | Cadência: 40 posts/dia, **com buraco em 18–20/08** | mesma consulta de PB6 — 10 a 17/08 e 21/08 têm linha; 18, 19 e 20/08 **não existem** |

---

## 3. Lead e atribuição

| # | Fato (22/08) | Como reconferir |
|---|---|---|
| L1 | **11.437 leads em agosto** (eram 9.815 em 21/08) | `PRODSQL "SELECT COUNT(*) FROM yb_subscribers WHERE created_at >= '2026-08-01'"` |
| L2 | **92% vêm de comentário** — `comment` 10.478 · `messenger` 760 · `scan` 163 · `sync` 36. *(Não é "todos", como se dizia.)* | `PRODSQL "SELECT source, COUNT(*) n FROM yb_subscribers WHERE created_at >= '2026-08-01' GROUP BY source ORDER BY n DESC"` |
| L3 | **Como era ANTES da costura (histórico):** a junção por `fb_post_id` dava **0 casamentos** em 19.154 logs de comentário de agosto, sobre 376 posts distintos | `PRODSQL "SELECT COUNT(*) FROM yb_comment_automation_logs l JOIN yb_autopost_items i ON i.fb_post_id = l.post_id WHERE l.created_at >= '2026-08-01'"` → `0` |
| L4 | **A causa, vista lado a lado:** o log traz `1073635869173351_122118181221315308` (`<page>_<story>`), a publicação grava `1036018262397491` (`video_id` puro, igual em `fb_post_id` e `fb_video_id`) | `PRODSQL "SELECT post_id FROM yb_comment_automation_logs ORDER BY id DESC LIMIT 3"` × `PRODSQL "SELECT fb_post_id, fb_video_id FROM yb_autopost_items WHERE status='published' ORDER BY id DESC LIMIT 3"` |
| L5 | ✅ **`fb_story_id` existe e está preenchida em 1.147 de 1.147 publicados** (22/08). **Só o dado está em prod** — o resolvedor vive na branch `feat/fb-story-id` (não mergeada) e a cron foi removida em 22/08 por rodar de arquivo não versionado | `PRODSQL "SELECT COUNT(fb_story_id) preenchidos, COUNT(*) publicados FROM yb_autopost_items WHERE status='published'"` → `1147 / 1147` |
| L7 | ✅ **SUPERADO em 05/09 — o canal ligou em 25/08.** Eram 0 comentários em 144 posts até 24/08; de 25/08 a 05/09 são **90.807 comentários** em 416 posts, e **364** posts nossos receberam comentário (era 1). O texto antigo desta linha ("só 1 post em 1.147") valia para o período do System User | `PRODSQL "SELECT DATE(i.scheduled_time) d, COUNT(DISTINCT i.id) posts, COUNT(l.id) coments FROM yb_autopost_items i LEFT JOIN yb_comment_automation_logs l ON l.post_id=i.fb_story_id WHERE i.status='published' AND i.scheduled_time>='2026-08-20' GROUP BY d ORDER BY d DESC"` — a virada é visível entre 24 e 25/08 |
| L8 | ✅ **SUPERADO — a causa foi corrigida.** Era o autopost assinando como System User; desde 25/08 sai por OAUTH/SolangePost. ⚠️ **Não repita que "ninguém comenta"** — e não repita que "não há o que calibrar": há sinal desde 25/08 | ver **E30** e **A8** em `~/projects/yesbot/docs/ESTADO.md` |
| L9 | 🔴 **O gargalo agora é ALOCAÇÃO, não identidade** (medido 05/09). As 2 maiores páginas por fãs (256+257 = **51% da audiência**) entregam **5,3%** dos comentários; a 276 tem **28 fãs** e consome 12,5% da produção para **0** comentários. Decomposição do buraco (257 vs 280, 5,2× por post): **alcance 3,9× · conversão 1,3×** → ~75% é distribuição, ~25% é CTA | `docs/plans/PF11-onde-esta-o-retorno.handoff.md` §6; `scripts/medir_alocacao.py --antes 2026-08-25:2026-09-05` no repo do yesbot |
| L10 | **Não dá para atribuir CTA no desenho atual**: 196 CTAs distintos em 416 posts (~2 cada), sem balanceamento entre páginas cujas linhas de base diferem 30× | mesma fonte de L9 |
| L6 | Atribuir lead por **dia** mente: as duas pontas existem, mas a ponte não | consequência direta de L3+L4 |

---

## 4. Legenda — os quatro caminhos

| # | Fato (22/08) | Como reconferir |
|---|---|---|
| C1 | **2.860 legendas** vivem no PocketBase de prod, em 3.640 `generated_prompts` | `curl -s -A 'pf-estado/1.0' -H "Authorization: $PBTOK" "https://prompt-factory-pb.readclarito.com/api/collections/generated_prompts/records?perPage=1" \| python3 -c 'import sys,json;print(json.load(sys.stdin)["totalItems"])'` → `3640`; as com `caption` não-vazia são 2.860 |
| C2 | Distribuição por `production_date`: jun 1.395 · jul 705 · ago 1.280 · **set 260** | varredura paginada de `generated_prompts` com `fields=production_date` |
| C3 | **O caminho que está no ar é o 4** — `~/projects/yesbot/scripts/montar_manifesto.py`, escrito à mão por lote, **teto de 155 chars** ("cabe antes do 'Ver mais' do FB") | `grep -n 'TETO = 155' ~/projects/yesbot/scripts/montar_manifesto.py` → linha 155 |
| C4 | 🔴 **A doutrina está em duas cópias que já divergiram:** o motor JS tem **47** hooks, o espelho Python tem **37** | `python3 -m pytest scripts/__tests__/test_captions.py -q` → falha `assert 47 == 37`. **É a única falha conhecida da suíte** e é a trava de drift funcionando |
| C5 | O split "424 por IA / 2.436 pelo importador Python" vem do estudo de 21/08 e **não foi reconferido hoje** — o total (2.860) bate | `docs/plans/archive/ESTUDO-LEGENDAS-2026-08-21.md` (histórico) |

---

## 5. Higienização

| # | Fato (22/08) | Como reconferir |
|---|---|---|
| H1 | Roda em **morgana**, em `~/higien/`, **byte a byte igual ao repo** do yesbot (`951d5d2f…`) | `ssh morgana 'sha256sum ~/higien/higienizar.sh'` × `sha256sum ~/projects/yesbot/scripts/higienizar.sh` |
| H2 | **102 vídeos, 0 falhas** em três rodadas (59 em 21/08 16:24, 21 em 21/08 23:51, 22 em 22/08 00:11) | `ssh morgana 'for f in ~/higien/higien*.log; do echo "$f: $(grep -c "^\[ok\]" $f) ok"; done'` |
| H3 | 🔴 **Sem automação:** não há cron nem timer — alguém roda à mão | `ssh morgana 'crontab -l \| grep -c higien; systemctl list-timers --all \| grep -c higien'` → `0` e `0` |
| H4 | O host está certo: morgana tem `ffmpeg` e `exiftool`; druska não tem nenhum dos dois | `ssh morgana 'which ffmpeg exiftool'` |

---

## 6. Deploy e ambientes

| # | Fato (22/08) | Como reconferir |
|---|---|---|
| D1 | **Staging auto-deploya no push** (GitHub App, invisível em `gh api .../hooks`). Último: `bcddf54`, `is_webhook=t`, `finished`, **07/09 15:38Z** | `ssh alex@druska "docker exec coolify-db psql -U coolify -tAc \"SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='11' ORDER BY created_at DESC LIMIT 3\""` |
| D1b | 🪤 **Dois pushes seguidos (20s) geraram 2 deploys CONCORRENTES do mesmo commit** `bcddf540` — `is_webhook=t` nos dois, 1s de diferença. É a corrida duplicadora; desta vez **convergiu sem 503** (1 container de pé, app e PB em 200), mas é sorte, não garantia. **Push, e depois espere terminar antes de pushar de novo** | fila acima; saúde por `docker ps \| grep nlcuerhphhsx5colix4qteam` (1 linha) + `curl` nos dois domínios |
| D2 | **Prod é API-only** — todos os deploys `is_api=t`. Último: `66c1bbe`, **05/09 23:06Z**, disparado por mim pela API | idem no `contabo`, `application_id='6'` |
| D3 | **Prod está 2 commits atrás da `main` — mas o código é o mesmo.** Os 2 são doc-only | `git log --oneline 66c1bbe..origin/main \| wc -l` → `2`; `git diff --stat 66c1bbe origin/main -- src api deploy scripts Dockerfile package.json` → **vazio** |
| D4 | 🚨 **Nunca pushe e chame a API no mesmo ciclo** — é o par que já derrubou staging (503). Pushou? Deixe o webhook trabalhar | `~/projects/CLAUDE.md`, seção do Coolify |
| D5 | Os quatro endpoints respondem | `curl -o /dev/null -w '%{http_code}'` em cada um da tabela abaixo |

| Ambiente | Domínio | uuid Coolify | id na fila |
|---|---|---|---|
| **prod app** (Contabo) | `https://prompt-factory.readclarito.com/prompt-factory/` → **200** | `marv90lu59ix8894wbjzqaqe` | `6` |
| **prod PB** (Contabo) | `https://prompt-factory-pb.readclarito.com/api/health` → **200** | `liz97qc5hfu9gnvm12fk4qtd` | `5` |
| **staging app** (druska) | `https://staging-prompt-factory.readclarito.com/` → **302** (redireciona para o login; app de pé) | `nlcuerhphhsx5colix4qteam` | `11` |
| **staging PB** (druska) | `https://staging-prompt-factory-pb.readclarito.com/api/health` → **200** | `s85n1n1l759rw79ochoq813f` | `12` |

---

## 7. Repositório

| # | Fato (07/09) | Como reconferir |
|---|---|---|
| R1 | `main` = `origin/main`, nada preso na máquina. A limpeza de 07/09 (itens 1..7 da fila) está pushada | `git rev-list --count origin/main..main` → `0` |
| R2 | ✅ **Branch `plan-009-import-colega` e o worktree de 24 MB apagados em 07/09** (item 1 da fila). Antes disso, a única coisa dela que ainda valia — a trava de drift do espelho de aparência — foi portada para `scripts/__tests__/test_persona_text.py`, agora importando do `builder.py`. A outra metade do arquivo original (espelho do `sanitize`) **não** veio: não há mais contraparte Python (`grep -rni sanitize scripts/` → vazio) | `git branch -vv` · `git worktree list` |
| R3 | Suíte JS: **1.079 asserts, 0 falhas** | `for t in src/lib/__tests__/*.test.js; do node "$t" \| tail -1; done` |
| R4 | Suíte Python: **56 passam, 1 falha** (os 2 novos são a trava portada no item 1). A falha é a trava de drift das legendas — e a medição de 07/09 mostrou que **não é um buraco de 10 templates: 35 dos 37 hooks compartilhados têm CTA diferente**, o espelho Python carrega a doutrina **pré-PF-1** ("comenta tu historia", "etiqueta a alguien"). 🪤 A trava só compara **contagem**, por isso os 35 nunca acenderam luz. Adiado (item 7), vira débito da Fase 2 | `cd scripts && python3 -m pytest __tests__ -q` · detalhe em `docs/plans/README.md` § item 7 |
| R5 | ✅ **Nada mais solto na raiz.** Em 07/09: apagados `DESPACHO-PF1.md` (item 3), `AGENTS.md` (item 4) e `docs/omniroute-providers-reference.md` (item 5 — este estava versionado, entrou no `5e753e5`; recuperável com `git show 5e753e5:docs/…`); do `.context/` entraram os **11 arquivos com conteúdo** (`docs/` + `config/`) e os 24 scaffolds `unfilled` (`agents/`, `skills/`) ficaram ignorados | `git status --short` (limpo) · `git ls-files .context \| wc -l` → 12 |
| R6 | Limpeza de 07/09: `fix/bulk-data-invalida` (já absorvida) **apagada**; `docs/pf11-retorno-e-gerador` **mergeada** (`a6cdcbb`, zero conflito) e apagada; a remota `origin/pf-1-doutrina-cta` (ancestral da `main`, 0 exclusivo) **apagada** — item 2 da fila resolvido. Sobrou **só a `main`** local; remotas `origin/main` e `weuker/main` | `git branch -vv` · `git branch -r` |
| R7 | ✅ **Fila de higiene encerrada em 07/09: 6 resolvidos, 1 adiado.** O adiado é o item 7 (trava das legendas), que não era higiene e virou débito da Fase 2 — ver R4, em `docs/plans/README.md` § A decidir | `grep -n "^Estado:" -A2 docs/plans/README.md` |

---

## 8. Gerador — provider e doutrina (medido 05/09)

| # | Fato (05/09) | Como reconferir |
|---|---|---|
| G1 | **Provider é OpenCode Zen Go**, `mimo-v2.5-pro`, env `OPENCODE_GO_API_KEY`, `generation_type=all` (serve falas, legendas, cenários, looks, imagens e revisor). Prod e staging iguais, `fallback=false` | `curl -s -A 'pf/1.0' https://prompt-factory.readclarito.com/prompt-factory/api/health` |
| G2 | **O plano Go é COTA, não pay-per-token.** Em 05/09: mensal 57% | `curl -s -H "Authorization: Bearer $(head -1 ~/.secrets/opencode-zen.key)" https://opencode.ai/zen/go/v1/usage` |
| G3 | **`deepseek-v4-flash` funciona e a qualidade empata**, mas gasta **5-12× mais tokens** e é 2-6× mais lento → no plano de cota, é a opção CARA. Modelos que **quebram** no app (queimam o teto só raciocinando → JSON truncado → 500): `glm-5.2`, `glm-5.3`, `deepseek-v4-pro`, `kimi-k2.6`, `hy4-preview`; `minimax-m3` emite `<think>`; `grok-4.6` recusa `oa-compat`; `gpt-5.6-luna` dá 500 | tabela completa em `docs/plans/PF11-onde-esta-o-retorno.handoff.md` §2 |
| G4 | 🪤 **Timeout intermitente ~70s no endpoint.** Com `maxRetries` default (2), a chamada trava **~210s** antes de estourar | medido: `mimo-v2.5-pro` falhou 1 de 2 chamadas de captions |
| G5 | ✅ **Doutrina do vídeo restaurada em 05/09.** `technical_specs / Standard Veo3 Selfie` estava com "mão ancorada" (`ONE arm fully extended`); voltou para a campeã (`100% COMPLETELY OUT OF FRAME`, chest-up) | `curl … /api/collections/technical_specs/records/s3ybgm11xi2p139` → tem `OUT OF FRAME`, não tem `ONE arm fully extended` |
| G6 | ~~✅~~ **SUBSTITUÍDO pelo G6b em 08/10.** **Doutrina da fala ganhou o FORMATO CAMPEÓN em 05/09** (`ai_prompts/speeches`, id `wsgob7wdmjii9an`). Rendimento medido: **1/12 antes → ~10/12 depois** (com `commentFocus` DESLIGADO; ligado dá 8-9/12) | `curl … /api/collections/ai_prompts/records/wsgob7wdmjii9an` → contém `FORMATO CAMPEÓN` |
| G6b | ✅ **08/10/2026 — fala e legenda SEM PEDIDO DE AÇÃO (decisão do Alex; substitui o G6).** Instagram pune engagement bait. **Dados (PB prod, gravados e conferidos 1 a 1):** 1.082 de 3.302 `speeches` reescritas por agentes (pedido → pergunta pura ou removido); nos 3.845 `generated_prompts` não-`posted`, a fala do `final_prompt` foi trocada em 1.632 e **todas** as `caption` viraram `fala + .\n.\n.\n + hashtags`; `ai_prompts/speeches` e `/captions` (`content` e `default_content`) receberam as constantes novas. Backups e as listas antes→depois: `~/backups/prompt-factory/2026-10-08-sem-pedido/` (laptop do Alex; desfazer = PATCH do `antes`). **Código** (`a3e364e`): detector `src/lib/semPedido.js` (cópia travada em `api/server.js`), falas com pedido são descartadas na geração e o lote completa com até 3 extras, `REGLA_FINAL_SEM_PEDIDO` anexada depois do prompt do banco (o banco não a sobrescreve), `generateCaption` = gancho + hashtags. **Prod do app:** ver linha de deploy abaixo. ⚠️ 18 falas do pool são falso positivo do detector ("Dios escribe historias") — nelas a legenda cai no gancho de template. ⚠️ `competitor-style-guide.json` ainda traz "Déjame un 'hola'"; a regra final anula | `curl … /api/collections/ai_prompts/records/wsgob7wdmjii9an` → contém `PROHIBIDO PEDIR ACCIONES` e não contém `Comenta '` · `for t in src/lib/__tests__/*.test.js; do node $t; done` |
| G7 | 🚨 **`VALID_CTA_TYPES` (`api/server.js:178`) só aceita `pergunta_ab\|opiniao_direta\|desafio`** e `validateAndFilterSpeeches` **descarta em silêncio** o resto. Um `cta_type` novo faria toda fala campeã sumir sem erro | `grep -n "VALID_CTA_TYPES = " api/server.js` |
| G8 | ⚠️ **`validateAndFilterCaptions` só checa string não-vazia** — a regra dura da PF-1 ("o CTA tem de nomear a ação") **não tem validador**. Já o `montar_manifesto.py` do yesbot **tem** validador de doutrina — o caminho que publica é mais rígido que o app | `grep -n -A8 "function validateAndFilterCaptions" api/server.js` |
| G9 | **Metas por página ainda na grade antiga**: as 8 ativas com `daily_video_goal=5`, e `El Caballero` está `active` mesmo estando fora do rodízio do yesbot (E13b) | `curl … /api/collections/pages/records?perPage=30` |

## O que este arquivo **não** cobre

- **yesbot** como produto (bug do retry de Reel, `/data-deletion`, branches não mergeadas) →
  `~/projects/yesbot/docs/ESTADO.md`.
- **Rotador e autoblog** → Trilha T7 em `docs/plans/PLANO-GERAL-OPERACAO.md`.
- **O que fazer com tudo isso** → `docs/plans/PLANO-GERAL-OPERACAO.md` (trilhas) e
  `docs/plans/PLANO-LEAD-E-LEGENDA.md` (passo a passo).

---

## API de leitura para os agentes (plano 011) — no ar desde 2026-10-09

| # | Fato (09/10) | Como reconferir |
|---|---|---|
| A1 | `/api/v1` de pé na prod e fechado sem chave | `curl -s -A pf-estado/1.0 -o /dev/null -w '%{http_code}' https://prompt-factory.readclarito.com/api/v1` → `401` |
| A2 | Chaves são geradas na tela **Chaves de API** (`/prompt-factory/api-keys`); só o hash fica em `api_keys` | superuser: `GET $B/api/collections/api_keys/records?fields=name,key_prefix,last_used_at` |
| A3 | O servidor lê o PB com o usuário de serviço `pf-api@pf.local` (admin), envs runtime `PB_API_EMAIL`/`PB_API_PASSWORD` no app de prod | `ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT key,is_runtime,is_buildtime FROM environment_variables WHERE key LIKE 'PB_API_%' AND is_preview=false\""` → runtime `t`, buildtime `f` |
| A4 | Verificado por conteúdo em 09/10: `/prompts` de El Caballero em 08/10 = 3 itens, mesmos `code` e legendas do PB | ver `docs/API.md` |
| A5 | ⚠️ PB de **staging** fora do ar (`exited:unhealthy`, sem container) em 09/10 — a API não foi testada lá | `ssh alex@druska-ts "docker exec coolify-db psql -U coolify -tAc \"SELECT status FROM applications WHERE uuid='s85n1n1l759rw79ochoq813f'\""` |
| A6 | ⚠️ O `PB_REVIEWER_EMAIL` da prod aponta para um e-mail `@example.com` que não existe no PB de prod → revisor IA provavelmente quebrado | `ssh contabo` + `docker inspect` do app (grep `PB_REVIEWER_EMAIL`) e buscar o e-mail em `users` |
