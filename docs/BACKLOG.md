# BACKLOG DO PROMPT-FACTORY — lista única

> **Esta é a única lista de pendências do repo** (consolidada em 07/11/2026). Ela substitui a
> tabela "Parqueado" do `ESTADO.md`, os "planos não executados" de `docs/plans/README.md` e o
> TODO-DEPLOY-01 do `CLAUDE.md`. O estado de cada coisa continua no [`ESTADO.md`](ESTADO.md), com
> o comando que prova; aqui fica só **o que falta fazer**.
>
> **Regras:**
> - Pendência nova entra aqui, numa linha só. Não abra lista paralela em plano, handoff ou CLAUDE.md.
> - Item feito **sai daqui**, e o fato vai para o `ESTADO.md` com o comando que prova.
> - Decisão é **um item por vez**: o Alex escolhe, a execução vem depois, sem empacotar vários itens.
> - O código entre parênteses é a referência de origem (ESTADO, plano Veo/Flow, TODO antigo), útil
>   para achar o histórico.

## Ativos, em ordem

| # | Item | Origem | Próximo passo |
|---|---|---|---|
| **B01** | **Legenda repetida contra o histórico.** 4 das 161 legendas do lote 04–10/11 são idênticas a posts já publicados. O gerador só evita repetir dentro do lote | C6 | Conferir o lote novo contra `yb_autopost_items.caption` publicados antes de subir; depois decidir se a checagem vira trava no gerador |
| **B12** | **Páginas do PF fora de sincronia com o yesbot.** (09/11) O lote 11–16/11 saiu para 8 páginas: 256, 276 e 280 seguiam `active` no PF, desligadas e suspensas no yesbot. 90 prompts e 87 vídeos do Flow perdidos. Corrigido à mão (ver ESTADO), mas nada impede de acontecer de novo | lote 11/11 | O BulkGenerator avisa (ou recusa) página que o yesbot não publica; ou o yesbot vira a fonte de quais páginas estão ativas |
| **B02** | **Autenticação da API.** `requireAuth` não checa se a conta está ativa nem guarda papel (`api/server.js:167`); qualquer token dispara a revisão global com a conta de serviço (`api/server.js:1332`) | A01, A02, T06 | Correção pontual + teste negativo (conta desativada, não-admin na revisão global) |
| **B03** | **PB do dev local.** Sem configuração, o dev cai no PB de **prod** (`src/lib/pb.js:3`) | A03, T03, TODO-DEPLOY-01 §4 | **Decisão do Alex:** PB local com seed sintético ou PB de prod com bloqueio explícito |
| **B04** | **Status de produção no PB.** Nada vira `posted` desde 01/09; o lote de novembro saiu do export e ficou `generated`, com `copied_for_flow_at` vazio | PB10, T08, T29 | **Decisão do Alex:** o status no PB importa? Se não, tirar a exigência; se sim, o export marca e o yesbot devolve o `posted` |
| **B05** | **Revisor IA e style guide.** O revisor não rodou no lote de novembro (`reviewer_pass=false` nos 161) e não tem teste ponta a ponta. O `competitor-style-guide.json` é de 31/05; o refresh semanal nunca teve efeito na prod | A6, PF8, T21, TODO-DEPLOY-01 §5.4 | **Decisão do Alex:** usar (calibrar e rodar por lote) ou remover |
| **B06** | **Alerta do backup.** O artur-1 puxa e valida todo dia (PASS em 07/11), mas uma falha só aparece no log de lá | D7, T32 | Aviso no Telegram quando o `last-status` não for PASS, reaproveitando o bot do A07 |
| **B07** | **Commit só de docs redeploya a prod** (4 deploys em 16h em 31/10) | ESTADO "Onde estamos" | Watch paths no app do Coolify do Contabo. **Mudança externa: precisa de aprovação do Alex** |
| **B08** | **Dependências e build.** `npm audit` com alertas na raiz e na API; o Docker da API roda `npm install` sem lockfile | A04, T05, T11 | Copiar os dois lockfiles e usar `npm ci`; triar os alertas alcançáveis, um commit por pacote |
| **B09** | **Resquícios da druska.** (07/11) Crontab com 3 linhas comentadas do PF; `~/.pf-pb-superuser-staging` e `~/.secrets/pb-promptfactory-superuser{,.bak_20260823}` ainda lá; `druska` como host seguro em `scripts/pf3_pb.py:37` e `scripts/prova-companion-role.mjs:39`; `deploy/pocketbase/README.md` ainda descreve o bootstrap feito na druska; **57 `pb_daily_*` (264 MB, 30/05 a 28/08)** no volume do PB de prod | TODO-DEPLOY-01 §5.2, §5.5, §5.6 | Limpar o repo e a druska. Apagar os `pb_daily_*` da prod **só com aprovação do Alex** |

## Decisões de produto (sem execução até o Alex escolher)

| # | Item | Origem | O que falta para decidir |
|---|---|---|---|
| **B10** | Medir comentário por post. O log que media parou em 27/10, quando a resposta passou para a automação da Meta | L7, L9, L11, G6b | Achar outra fonte (Graph API por post?) antes de julgar a legenda sem "Comenta" |
| **B11** | Página 280 desligada no yesbot (fazia 206 comentários/post) | L9, G9 | Religar ou não |

## Parqueados (ninguém começa sem o Alex puxar)

| # | Item | Origem | Nota |
|---|---|---|---|
| P1 | Automação da higienização | H3, `docs/plans/PF6-higienizador.*` | Roda à mão na morgana |
| P2 | Imagens no ar | `docs/plans/PF9-image-manifesto.*`, T17, T30 | Manifesto de foto com `type=photo` e horário válido |
| P3 | `videos-*.json` no Drive como "bomba de manifesto" | `docs/plans/PF7-bomba-manifesto.handoff.md` | Risco não reconferido desde 15/08 |
| P4 | API de leitura sem uso: 0 chaves em `api_keys` desde 09/10; o yesbot não puxa legenda por ela | A2, PB9 | Usar ou remover |
| P5 | Defeitos de integridade reproduzidos em 22/10: snapshot e segundo create (T07), status fora da janela carregada (T09), datas e limites dos lotes (T10), base/proxy do dev (T04), schema × migrations (T02) | Plano Veo/Flow, Fases 0–1 | O plano recomendava T01–T11 como primeiro ciclo; T01 é este arquivo |
| P6 | Plano Veo/Flow, Fases 2–5 (T12–T31): contrato do prompt, lotes persistentes, interface, retorno de mídia | [`plans/AUDITORIA-E-PLANO-VEO-FLOW-2026-10-22.md`](plans/AUDITORIA-E-PLANO-VEO-FLOW-2026-10-22.md) | Proposta, 20 a 32 dias. Tarefa entra nos ativos quando for puxada |

## Fora deste repo

- **C3:** `montar_manifesto.py` do yesbot exige a doutrina velha → backlog do yesbot.

## Fechados na consolidação de 07/11

- `docs/plans/001-tag-gating-prod.md` → `archive/`: superado pelo deploy por webhook (22/10).
- `docs/plans/PF5-fe-no-video.*` → `archive/`: escrito para a doutrina de 15/08, que mudou (G6b, fim do ciclo dos colegas em 11/10).
- `docs/plans/PF8-styleguide-reviewer.*` → `archive/`: o que vale dele virou o B05.
- TODO-DEPLOY-01 (`.planning/todos/pending/` → `done/`): §1–§3 feitos em 22/10; o backup off-site roda no artur-1 desde 25/09; o `~/pb-promptfactory/` da druska já foi apagado. O que sobrou virou o B03, o B05, o B06 e o B09.
