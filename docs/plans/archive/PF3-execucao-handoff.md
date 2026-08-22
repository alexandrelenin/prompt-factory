# PF-3 — Daughter Selfie: handoff de execução

**Plano executado:** `docs/plans/PF3-daughter-selfie.plan.md` (aprovado) · **Data:** 2026-08-16
**Branch:** `pf-3-daughter` (a partir de `main` @ `9163b73`) · **NÃO mergeada, NÃO pushada**
**Estado:** código, testes, migration e scripts de dados **prontos e commitados**.
**Nada foi executado contra staging ou produção.**

| Commit | O quê |
|---|---|
| `3755967` | `feat(pf-3)` — motor: `resolveSpeaker`, reordenação cenário→spec→fala, `daughterPool`, guard fail-closed + teste novo |
| `0338cfa` | `feat(pf-3)` — migration aditiva `speeches.speech_role` |
| `7a866f2` | `feat(pf-3)` — scripts de dados (import das 20 falas, PATCH dos cenários) com gate de produção |
| `ded82a0` | `fix(pf-3)` — Codex R1: gate RFC1918; fala da filha no path manual; `isCompanionSpec` único |
| *(vários)* | `fix(pf-3)` — Codex R2–R6, ver §6 |

---

## 0. Revisão do Codex — 7 rodadas até limpo

O `codex review --base main` rodou **7 vezes**; as 6 primeiras acharam defeito e a 7ª
devolveu *"No actionable correctness issues were identified"*. Todos os achados foram
**corrigidos** (nenhum ficou em aberto, nenhum foi contestado — todos procediam).

Um padrão vale mais que a lista: **cinco dos achados eram a mesma causa raiz**. As 20
falas da filha são um tipo NOVO de registro em `speeches`, e todo pool que lia essa
coleção filtrando só por `language/status/archetype` passou a oferecê-las para o
contexto errado. O plano tratou a porta de entrada (o motor); o import abre a porta de
saída em todo lugar que consome falas. Por isso a regra virou **predicado exportado**
(`isDaughterSpeech`, `isCompanionSpec`, `classifyScenarioPool`) em vez de filtro copiado:
com cinco cópias, a divergência entre elas é que virava o defeito.

| # | Achado | Onde | Correção |
|---|---|---|---|
| R1 | Gate de prod liberava IP público `172.x` (privado é só `172.16/12`) | `scripts/pf3_pb.py` | `ipaddress.is_private`; hostname não-IP segue no gate |
| R1 | Gerador MANUAL casava fala da filha com spec não-companion → saía como fala do pai | `validatePromptSelection` | recusa a combinação |
| R2 | Fila de IMAGEM idem: "Mi papá…" como overlay na foto do próprio pai | `imageEngine`, `ImageStudio` | filtro + teste contra o módulo real |
| R3 | `checkPool` do Bulk contava as falas da filha como capacidade geral | `BulkGenerator` | conta por pool |
| R3 | …e a correção acima passou a SUBcontar (página companion virava "0 de N") | `BulkGenerator` | modela os dois pools pelos cenários viáveis |
| R4 | Cenário em conflito gastava o sorteio e inflava o preflight | motor + Bulk | `classifyScenarioPool`, usado pelos dois |
| R5 | Bucket de horário inviável prendia a seleção e devolvia `null` | motor (etapa 3b) | viabilidade DENTRO de cada camada do ladder |
| R6 | Repetidas da filha ignoravam o archetype da persona | motor | repete sobre match ∪ fallback |

**Onde discordei do Codex (uma vez):** na R5 ele pediu para cair no **pool completo** quando
os candidatos do bucket acabassem. Isso quebraria a coerência de horário (TIME-01/02), que é
regra de produto — um slot da manhã receberia cena de noite. O caso real pedia outra coisa:
aplicar a viabilidade **dentro de cada camada** do ladder que já existe. A ordem ficou
`exato-viável → adjacente-viável → qualquer-viável → exato → adjacente → pool completo`, com as
três últimas sendo o comportamento anterior como piso. Só se abre mão do horário quando a
alternativa é não gerar nada. O Codex aceitou nas rodadas seguintes.

**Uma armadilha de teste que quase passou:** o teste da R6 passou **verde sem o fix** na
primeira tentativa — as duas falas empatavam no `use_count`, e o empate mantinha a ordem do
array, escondendo o bug. Só apareceu porque rodei a prova vermelho→verde (reverter o fix e
exigir que o teste falhe). Corrigida a fixture, o teste falha sem o fix. **Todo teste novo
desta execução passou por essa prova** — teste que não fica vermelho não prova nada.

---

## 1. Arquivos e linhas que mudaram

### `src/lib/promptEngine.js` (+177 / −42)

| Linhas (arquivo final) | Mudança | Plano |
|---|---|---|
| 174-192 | **`resolveSpeaker(scenario)`** exportado. Valor explícito vence; vazio → `companion` se `scenario_type='situational_character'`, senão `main`. Puro e null-safe. | §2.1 |
| 259 | `buildPrompt`: `speakerIsCompanion = isCompanion && resolveSpeaker(scenario) === 'companion'` (era `scenario?.speaker === 'companion'`). | §2.1 |
| 583-607 | `isDaughter()` + **exclusão das falas da filha do pool geral** (`matchSpeeches`/`fallbackSpeeches`) + **`daughterPool`** (mesma regra de `language`/`status` do pool normal). | §2.3 (+ desvio D1) |
| 617-620 | Null-check da etapa 2 passa a aceitar que só um dos pools de fala tenha conteúdo. | desvio D2 |
| 646-674 | **Etapa 3c (nova):** sorteio do cenário + escolha da spec **antes** da fala; `specIsCompanion`; **guard fail-closed** (`console.warn` + `return null`) quando a spec é companion e o falante não é o acompanhante; `needsDaughterPool`. | §2.2, §2.4 |
| 697-755 | `pickLadder` **içada** para o escopo da função (a mesma ladder roda nos dois pools) e camada de repetidas extraída em **`repeatOrder(pool)`** — parametrizada pelo pool, para que o caminho companion repita falas **da filha**. | §2.2, §2.3 |
| 757-806 | Bifurcação: `needsDaughterPool` → ladder no `daughterPool` (específica-primeiro por archetype → genérica → repetidas com `allowRepeat`) e **`return null`** se vazio; senão o caminho antigo **inalterado** (camada 0 IA → match → fallback → repetidas). | §2.2, §2.3, §2.4 |
| 807-813 | Etapa 5 só sorteia a fala — cenário e `techSpec` já vieram da 3c (o sorteio antigo foi **removido**, não duplicado). | §2.2 |

O contrato de retorno não mudou: `{ speech, scenario, outfit, techSpec, prompt, caption }`.

> ⚠️ **As linhas da tabela acima são do estado ANTES da revisão do Codex.** As 6 rodadas de
> correção reestruturaram partes de `generateSlotPrompt` (a viabilidade migrou para a etapa
> **3b**, junto do ladder de bucket, e toda a seleção de fala virou `selecionarFalas()`).
> Para linha exata use `git show` do commit correspondente; a tabela vale como mapa do que
> mudou e por quê, não como referência de linha.

### Helpers exportados de `promptEngine.js` (a espinha das correções do Codex)

Três predicados/classificadores existem para que motor, telas e preflight **concordem**.
Não são conveniência: cinco cópias divergentes da mesma regra foram, literalmente, cinco
achados do Codex.

| Helper | Responde | Consumido por |
|---|---|---|
| `isDaughterSpeech(speech)` | a fala é da filha? | `promptEngine`, `imageEngine`, `ImageStudio`, `BulkGenerator` |
| `isCompanionSpec(spec)` | a spec põe acompanhante em quadro? | `buildPrompt`, `generateSlotPrompt`, `validatePromptSelection` |
| `classifyScenarioPool(cenário, specs)` | `general` \| `daughter` \| `conflict` \| `none` | `generateSlotPrompt` (candidatos), `BulkGenerator` (capacidade) |

### Arquivos alterados fora do motor (todos vindos da revisão do Codex)

| Arquivo | O quê |
|---|---|
| `src/lib/imageEngine.js` | fila de citação exclui fala da filha (a imagem de quote é do protagonista sozinho) |
| `src/pages/ImageStudio.jsx` | mesma exclusão na lista manual de citação |
| `src/pages/BulkGenerator.jsx` | `checkPool` conta os dois pools pelos cenários viáveis; quebra da capacidade por pool no modal; **declaração da limitação da camada 0 IA** (§2.2 do plano) |

### Arquivos novos

| Arquivo | Linhas | O quê |
|---|---|---|
| `src/lib/__tests__/promptEngine.daughterPool.test.js` | 330 | Testes contra o **módulo REAL** via bundle esbuild (padrão de `generateCaption.test.js`). 67 asserções — casos (a)–(i) do plano §4 mais (j)–(s) vindos dos desvios e da revisão. Também bundla o `imageEngine` real, porque o `imageEngine.test.js` exercita um **espelho** da lógica e não provaria o filtro. |
| `deploy/pocketbase/pb_migrations/1700000017_add_speech_role.js` | 71 | Migration aditiva versionada (up idempotente / down `removeByName`). |
| `scripts/pf3_pb.py` | 157 | Alvo (`PB_URL`, sem default) + **gate de produção** + `auth/req/get_all/require_field`. |
| `scripts/import-daughter-speeches.py` | 168 | Import das 20 falas do Anexo A. Dry-run padrão. |
| `scripts/patch-daughter-speaker.py` | 141 | Query §3.1 + PATCH `speaker='companion'` (caso A) + log de rollback. Dry-run padrão. |

---

## 2. Testes rodados (saída)

**Não existe `npm run test`.** Cada arquivo roda com `node`:

```
$ for f in src/lib/__tests__/*.test.js; do node "$f"; done
exportUtils.test.js:                 exit=0   16 passed, 0 failed
exportVideos.test.js:                exit=0   20 passed, 0 failed
formality.test.js:                   exit=0   18 passed, 0 failed
generateCaption.test.js:             exit=0  413 passed, 0 failed
imageEngine.test.js:                 exit=0  246 passed, 0 failed
pbFieldErrors.test.js:               exit=0   12 passed, 0 failed
promptEngine.daughterPool.test.js:   exit=0   67 passed, 0 failed   ← novo
promptEngine.environmentGuard.test.js: exit=0 45 passed, 0 failed
promptEngine.falaPool.test.js:       exit=0    3 passed, 0 failed
promptEngine.speechLayers.test.js:   exit=0    5 passed, 0 failed
userGuards.test.js:                  exit=0   17 passed, 0 failed
vehicleSpecGuard.test.js:            exit=0   27 passed, 0 failed
```

**12/12 arquivos verdes, 889 asserções, 0 falhas** (medido após a última rodada do Codex;
o arquivo novo saiu de 40 para 67 asserções ao longo das 6 rodadas de correção).

```
$ npm run build
✓ 1633 modules transformed.
dist/assets/index-Dz6QSGtB.js   497.42 kB │ gzip: 133.51 kB
✓ built in 1.86s
```

### Cobertura do §4 no teste novo

Todos os casos exigidos, mais três blocos extras. Cada um roda **60 sorteios** (o motor usa
`Math.random`) — as invariantes são provadas por repetição, não por sorte.

| Caso | Asserção |
|---|---|
| (a) | companion com pool masculino cheio → spec `Daughter Selfie`, fala do `daughterPool`, `**fala (companion):**`, nenhuma fala masculina no texto |
| (b) | companion **sem** `daughterPool` → `null` (as falas do pai não entram) |
| (c) | `speaker` vazio em `situational_character` → `daughterPool` |
| (d) | `speaker` vazio em `solo`/`vehicle`/`movement` → pool normal, `**fala:**` sem dono companion (sem regressão) |
| (e) | `speaker='main'` + spec companion → `null` + `console.warn` com o id do cenário |
| (f) | `daughterPool` esgotado + `allowRepeat=false` → `null` |
| (g) | esgotado + `allowRepeat=true` → repetidas **da filha**, menos usada primeiro (`use_count`) |
| (h) | dedup: fala da filha já usada não volta |
| (i) | daughter com archetype esgotado → daughter genérica (top-up) |
| extra | `resolveSpeaker` unitário (8 asserções, inclui null-safety) |
| extra | `buildPrompt` direto: `speaker` vazio + spec companion → `**fala (companion):**` + bloco `**companion:**` |
| (j) extra | fala da filha **nunca** sai numa cena solo — nem na ladder normal, nem na camada de repetidas (ver desvio D1) |

### Verificações fora da suíte (feitas nesta execução)

1. **Migration em PocketBase real.** Container `coollabsio/pocketbase:0.38.2` (a mesma imagem da
   prod) com `pb_data` vazio e `pb_migrations` montado: a cadeia `1700000000` → `1700000017`
   aplicou sem erro —
   `[migration 1700000017_add_speech_role] speech_role added to speeches`. O schema depois:
   `('speech_role', ['daughter'])`, opcional.
2. **Scripts de dados contra esse PocketBase local** (localhost, nunca staging/prod):
   - import dry-run → 20 a inserir; `--commit` → 20 inseridas; re-run → `SKIP … já existe` nas 20
     (idempotente);
   - patch dry-run → lista com `speaker` atual e a descrição de cada cena + log de rollback;
     `--commit --exclude SC-B` → 1 patchado, 1 pulado, conferência §7 batendo;
   - a cena `inactive` e a `solo` **não** entram no filtro §3.1.
3. **Gate de produção** (sem credenciais no ambiente, para garantir que nada sairia mesmo se
   tentasse): `PB_URL` de prod + `--commit` → `BLOQUEADO`, `exit=1`, **antes de qualquer chamada de
   rede**; host desconhecido → também bloqueado (fail-closed); staging → passa o gate; sem `PB_URL`
   → recusa (não há default).

O container e o `pb_data` de teste foram removidos/deixados no scratchpad; nada ficou rodando.

---

## 3. O que ficou pendente (gates de staging/prod — não são desta execução)

Nada disto foi feito, por regra explícita do despacho:

1. **Deploy do PocketBase de staging** para o boot aplicar `1700000017_add_speech_role.js`.
   Conferir o campo: `GET /api/collections/speeches` → `speech_role` presente.
   *(Os scripts abortam sozinhos se a migration não tiver rodado no ambiente — `require_field`.)*
2. **Import das 20 falas em staging:** `--dry-run` → revisar → `--commit`.
3. **Query §3.1 em staging + revisão descrição-a-descrição com o Alex** (caso B = `--exclude`) →
   `patch-daughter-speaker.py --dry-run` → revisar o diff → `--commit`.
4. **Validação funcional em staging (§7):** ~10 prompts `situational_character` — bloco
   `**fala (companion):**`, texto em 3ª pessoa sobre o pai, spec `Daughter Selfie`, pai mudo,
   nenhum `**fala:**` sem dono sob a spec daughter.
5. **Aprovação do Alex** (gate explícito) e só então **produção**: mesmo commit/deploy → mesma
   migration no boot → mesmo import → mesmo PATCH → verificação controlada.
6. **Janela de observação de 2-3 dias** em `generated_prompts`: rotação das 20 falas e ausência de
   fala masculina em cena companion.

Comandos (staging):

```bash
set -a; . ~/.secrets/pb-superuser-staging.env; set +a
export PB_URL=https://staging-prompt-factory-pb.readclarito.com
python3 scripts/import-daughter-speeches.py              # dry-run
python3 scripts/import-daughter-speeches.py --commit
python3 scripts/patch-daughter-speaker.py                # dry-run + log de rollback
python3 scripts/patch-daughter-speaker.py --commit
```

Em produção, os mesmos comandos exigem **`PF3_PROD_OK=sim`** (o script também aceita
`PF1_PROD_OK=sim`) no ambiente, além do `--commit`.

### Item a DECLARAR na UI/operação e MEDIR em staging (§2.2, decisão v1)

**A camada 0 (falas geradas por IA na sessão) é ignorada no caminho daughter.** As falas de IA da
sessão pertencem ao pool geral (voz do pai) e não carregam `speech_role='daughter'`; sob spec
companion o motor usa só o `daughterPool`. Consequência prática: **gerar falas por IA na sessão não
muda nada nos prompts companion** — eles continuam sorteando as 20 falas da filha.

✅ **A parte "declarar na UI" foi FEITA** (o Codex chegou nela pelo outro lado, R6: uma run
companion gastando IA à toa). Duas declarações no `BulkGenerator`: um aviso dentro do bloco
*"IA ativa"* dizendo que a IA não abastece slots companion, e a quebra da capacidade por pool
(protagonista × filha) no modal de pool insuficiente, quando a página tem cenário companion.

⬜ **A parte "medir em staging" continua pendente** — é gate de staging, item 4 da lista acima.
Evolução futura possível: filtrar o `aiPool` por `speech_role='daughter'`.

### Riscos que seguem de pé

- **Pool de 20 falas** → repetição alta nos companion. Mitigado por dedup + repetidas ordenadas por
  `use_count`; o pool é extensível (basta marcar mais falas com `speech_role='daughter'`).
- **Rollback dos dados:** falas → PATCH `status='inactive'` em lote (**nunca** DELETE); cenários →
  PATCH de volta ao `speaker_antes` gravado em
  `docs/plans/pf3-rollback/scenarios-speaker-before-<timestamp>.json` (o log é gravado inclusive no
  dry-run). Schema → `down` da própria migration.
- **`--force` não reprocessa `processados/`** (correção 4 do parecer): não há `--force` nestes
  scripts; a reimportação é controlada por dedup de `speech_text`/`speech_code`.

---

## 4. Desvios do plano (com justificativa)

### D1 — As falas da filha também saem do pool GERAL *(adição, não estava no plano)*

**Plano (§2.2):** "senão → ladder atual intacta […], zero mudança".
**Feito:** `matchSpeeches`/`fallbackSpeeches` passam a excluir `speech_role='daughter'`.

**Por quê:** as 20 falas entram na mesma coleção `speeches`, com `language='Spanish'`,
`status='active'`, `intensity_level=2` e `emotion_category='conexão emocional'` — ou seja, elegíveis
nos slots 08:00 e 14:00 do pool geral. Sem a exclusão, uma cena **solo** podia sortear
"*Mi papá es mi ejemplo*" e emiti-la como fala do protagonista: o defeito da PF-3 espelhado, criado
pelo próprio import. O plano fecha a porta de entrada (spec companion só usa fala da filha) mas
deixa a de saída aberta.

**Risco de fazer:** nulo hoje — nenhum registro tem `speech_role` preenchido, então os pools são
byte a byte os de antes até o import rodar. **Risco de não fazer:** ~0,7% dos prompts solo com fala
errada, permanentemente.
**Reversível em 1 linha:** tirar `&& !isDaughter(s)` dos quatro filtros. Coberto pelo caso (j).

### D2 — Null-check da etapa 2 aceita "só um dos pools cheio"

Consequência direta de D1: com `poolSpeeches` vazio e `daughterPool` cheio, o antigo
`if (!poolSpeeches.length) return null` mataria a geração antes mesmo de saber qual pool se aplica.
Passou a ser `(!poolSpeeches.length && !daughterPool.length)`. Nenhum caminho novo é aberto — quem
não achar fala no seu pool ainda cai no `return null` mais adiante.

### D3 — Guard fail-closed cobre *qualquer* falante ≠ companion, não só `main` explícito

**Plano (§2.4):** "`speaker='main'` explícito + spec companion → fail-closed".
**Feito:** `if (specIsCompanion && speakerOfScene !== 'companion') return null`.

É a leitura literal da **invariante** do próprio §2.4 ("sob spec companion, toda fala emitida
pertence ao daughterPool"). Cobre também o caso degenerado de uma cena `solo` receber a spec
companion (acontece se a spec `standard` for desativada e a companion virar `active[0]`): em vez de
emitir fala masculina sob a spec da filha, não gera e avisa no `console.warn` com o id do cenário.
`main` explícito continua sendo o caso principal e está no teste (e).

### D4 — `speech_role` como `values: ["daughter"]`, e não `["", "daughter"]`

**Plano (§3.4):** `values: ["", "daughter"]`, default `''`.
**Feito:** `required: false` + `values: ["daughter"]`.

Em PocketBase o "vazio" de um select **opcional** é a ausência de valor, não uma opção da lista — é
exatamente como `scenarios.speaker` foi criado em `1700000014_speaker_field.js` (`values:
["main","companion"]`, sem `""`, e os 456 registros sem valor seguem válidos). O domínio efetivo
é o mesmo `'' | 'daughter'` que o plano descreve; listar `""` como opção só poluiria o admin.
Verificado no boot real: campo criado, opcional, `values: ['daughter']`.

### D5 — `cta_type` fica VAZIO nas 20 falas (o plano apontava para o padrão do `import-faith`)

O padrão do `import-faith-speeches.py` é `'opiniao_direta'` quando o texto embute CTA de
palavra-chave e **`'experiencia'`** caso contrário. As 20 falas não embutem CTA → todas cairiam em
`'experiencia'` — valor que a **PF-1 removeu** da lista válida (`api/server.js:178`,
`VALID_CTA_TYPES = ['pergunta_ab','opiniao_direta','desafio']`; ele só sobrevive nos 279 registros
legados). Criar registro novo com ele contrariaria a doutrina de CTA, que está **fora do escopo da
PF-3**. Como `cta_type` é opcional no schema, o campo é **omitido** — o que também é a descrição
honesta destas falas (elas não carregam CTA; o CTA vem do template da legenda). Há
`--cta-type {pergunta_ab,opiniao_direta,desafio}` para o Alex decidir outra coisa sem editar código.

### D6 — Um módulo compartilhado `scripts/pf3_pb.py` em vez de importar `fix_colleague_prompts`

O plano manda modelar em `fix_colleague_prompts` (`auth`/`req`/`get_all`). Esse módulo tem a **URL
de produção hardcoded no topo** (`PB = 'https://prompt-factory-pb.readclarito.com'`), ou seja,
importar dele faz o script apontar para a prod por omissão — o oposto do que a revisão de código de
15/08 exigiu. O `pf3_pb.py` mantém a mesma forma (urllib, retry, UA de curl, `auth/req/get_all`),
mas: `PB_URL` obrigatório sem default, gate de produção fail-closed num lugar só, e
`require_field()` para abortar quando a migration não rodou no ambiente.

### D7 — Casos B e C do §3.2 não implementados no script

Caso B (`status='inactive'`) e C (não mexer) dependem da revisão descrição-a-descrição com o Alex,
que ainda não aconteceu. O script imprime a `scenario_description` de cada registro exatamente para
essa revisão e oferece `--exclude <id|code>,…` para segurar um registro. Nenhuma inativação
acontece por acidente; se depois da revisão houver casos B, eles se resolvem com um PATCH explícito.

### D8 — Nome do gate: `PF3_PROD_OK`, aceitando `PF1_PROD_OK`

O despacho diz "padrão `PF1_PROD_OK=sim`". A PF-2 leu isso como "o padrão do PF1", criando
`PF2_PROD_OK`. Para não depender da interpretação, o gate aceita **`PF3_PROD_OK=sim` ou
`PF1_PROD_OK=sim`** — ambos exigem ação humana explícita no ambiente.

### Nota — dry-run contra produção é permitido pelo script

O gate bloqueia **escrita**; a leitura (`--dry-run`, que é o padrão) roda em qualquer alvo, porque o
§3.1 pede justamente rodar a query em prod para revisão. Nesta execução **nenhum comando, nem
dry-run, foi apontado para staging ou produção**.

---

## 5. Fora de escopo (confirmado, nada tocado)

PF-1 (doutrina de CTA — só **lida**, para justificar o D5), PF-2 (guarda spec×cenário), PF-5, PF-6,
PF-8, PF-9, higienização. Nenhum `DELETE`, nenhum wipe, nenhum id `c_<id>` alterado.
**Nada foi pushado** — o `origin` segue sem estes commits.

---

## 6. Commits da branch, em ordem

| Commit | O quê |
|---|---|
| `3755967` | motor: `resolveSpeaker`, reordenação cenário→spec→fala, `daughterPool`, guard fail-closed + teste |
| `0338cfa` | migration aditiva `speeches.speech_role` |
| `7a866f2` | scripts de dados com gate de produção |
| `372439d` | este handoff (versão inicial) |
| `ded82a0` | **Codex R1** — gate RFC1918 · fala da filha no path manual · `isCompanionSpec` único |
| `6a328e0` | **Codex R2** — falas da filha fora da fila de imagem |
| `2283293` | **Codex R2** — guard manual exige cenário companion; sorteio não gasta cenário sem pool |
| `913e5aa` | **Codex R3** — `checkPool` não conta fala da filha como capacidade geral |
| `2a02954` | **Codex R3** — viabilidade exata (dedup, não `length`); `selecionarFalas()` extraída |
| `2dc78a3` | **Codex R3** — `checkPool` modela os dois pools pelos cenários viáveis |
| `542ca9e` | **Codex R6** — declara na UI a limitação da camada 0 IA (fecha item do plano §2.2) |
| `240c91b` | **Codex R4** — cenário em conflito sai do sorteio e do preflight; `classifyScenarioPool` |
| `a5f1e35` | **Codex R5** — viabilidade dentro do ladder de bucket de horário |
| `bb4fadb` | **Codex R6** — repetidas da filha respeitam o archetype |

7ª rodada do `codex review --base main`: **limpa**.

---

## 6.5 🚨 ACHADO 17/08 — o "caso A" do §3.2 NÃO se aplica a 28 dos 30 cenários

Staging foi até o fim (migration aplicada, 20 falas importadas). **O PATCH dos cenários foi
interrompido** — a revisão descrição-a-descrição que o §3.2 exige mostrou que a premissa do
plano não bate com o dado de produção.

### O que foi medido (prod, leitura pura, 17/08)

| | |
|---|---|
| `situational_character` ativos | **35** — 5 `companion`, **28 `main` explícito**, 2 vazio |
| Specs companion ativas | **só a `Daughter Selfie`** (as outras: standard, dialogue, walk) |
| No filtro §3.1 (os "30") | **28 são `FAM-*`** + `BOM-S6` + `WKS035` |

### Por que o PATCH está errado para os 28

Os `FAM-*` têm `speaker='main'` **explícito** e a descrição diz, em todos, que **o pai fala**:

> *"He turns to the camera with a confident, warm smile and **speaks** about…"* (FAM-MAG-01)
> *"He kneels to fix her collar, smiles at the phone, and **shares**…"* (FAM-MED-01)

Patchear para `speaker='companion'` **cala o pai** em 28 cenas cujo texto diz que ele fala. Pior:
**as cenas não são todas de filha.** Tem `his young son` (FAM-ESC-02, MUS-01, MED-02, RAN-01,
CAR-01, CAP-02), `his elderly mother` (ESC-03, MUS-03, MED-03) e `his small grandchild` (RAN-03).
As 20 falas do Anexo A são todas em voz de **filha** — *"Dicen que el primer amor de una hija es
su papá"* na boca de um **filho de 8 anos** ou da **mãe idosa** do protagonista.

Os 2 restantes (`BOM-S6` Community BBQ, `WKS035` Sushi Bar Counter) também não são cena
pai+filha: são o protagonista sozinho falando à câmera. Pelo §3.2, são **caso B**, não A.

### O defeito real, redescrito

Não é "falta marcar quem fala". É que **`situational_character` casa com a única spec companion
ativa (`Daughter Selfie`), cuja spec diz "a filha é a ÚNICA voz; o pai NÃO fala"** — enquanto 28
cenários descrevem exatamente o contrário. O conflito é **spec × cenário**, não o campo `speaker`.

### Efeito do código já mergeado (importante, mas NÃO é perda de slot)

`speaker='main'` + spec companion é classificado como **`conflict`**: esses 28 cenários **deixam de
gerar**. Como a etapa 3b já exclui inviáveis antes do sorteio, **nenhum slot é perdido** — o motor
usa os outros cenários. O efeito é **perda de variedade**: 28 dos 35 `situational_character`
ficam fora até a questão ser decidida. Antes da PF-3 eles geravam com o pai falando (e com o
prompt contradizendo a própria spec — que é o defeito original).

### Decisão do Alex, pendente

- **(A)** Caso A do plano — PATCH nos 30 → filha fala, pai mudo. *Contradiz 28 descrições e põe
  fala de filha na boca de filho/mãe/neto.*
- **(B)** Manter `speaker='main'` e **criar uma spec companion em que o protagonista fala**
  (acompanhante em quadro, mudo), fazendo `situational_character` casar com ela. Os 5 cenários
  `companion` de verdade continuam na `Daughter Selfie`. *É o que o dado sugere.*
- **(C)** Inativar os 28. *Perde 80% do tipo.*

Nada disto muda o código já mergeado — ele fail-close em qualquer cenário — mas **(B) exige uma
spec nova**, que é trabalho de dado + possivelmente de mapeamento `scenario_type → camera_type`.

---

## 6.6 Simulação contra dados REAIS de prod + recomendação (17/08)

### Medição: o motor real rodado 3.000× sobre um snapshot de produção

Motor de verdade (bundle esbuild do commit indicado) × snapshot read-only da prod
(489 cenários ativos, 2.969 falas, 4 specs, 11 personas). Uma página em espanhol.

| Mundo | nulls | `situational_character` usados | mix do tipo |
|---|---|---|---|
| **1.** prod HOJE (`62ea854`, pré-PF-3) | **0**/3000 | 3 de 35 | 124/3000 = **4,1%** |
| **2.** PF-3 deployada **sem** migration no PB | **0**/3000 | **0** de 35 | **0%** |
| **3.** PF-3 + migration + 20 falas | **0**/3000 | 1 de 35 | 67/3000 = **2,2%** |

**A conclusão que muda a urgência: ZERO slots perdidos nos três mundos.** O fail-closed não
derruba a produção — o motor simplesmente sorteia outro cenário. O custo é **variedade**, não
volume. Nenhuma fila quebra, nenhum vídeo deixa de ser pedido.

### Estado de deploy (medido no Coolify)

- **Prod roda `62ea854`** — anterior ao merge da PF-3. **Nada quebrado em produção hoje.**
- Prod tem `git_commit_sha=HEAD`: **o próximo deploy manual sobe a PF-3**, seja qual for o motivo.
- **Staging já roda a PF-3** (`b85f70f`) — chegou lá sozinho: os pushes dispararam webhook.
- PB de prod **não** tem `speech_role`; PB de staging tem, com as 20 falas.

⚠️ **Armadilha:** deployar a prod por qualquer outro motivo (PF-8, etc.) sobe a PF-3 **sem** a
migration → cai no Mundo 2 e o tipo `situational_character` some **em silêncio**.

### Recomendação (após conselho de um agente Opus, verificado no código)

**Fazer a opção (C) antes de deployar a prod** — criar o formato que os 33 cenários realmente
descrevem, em vez de encaixá-los à força na Daughter Selfie.

O delta real entre (B) e (C) não é o acompanhante — a descrição do cenário já o coloca em cena.
É a **mão livre**: a Standard Selfie manda `NEVER gesticulating, NEVER waving, NEVER pointing,
NEVER raised`, e metade dos FAM-* exige as duas mãos ("guia os dedos do filho no violão", "ergue
o neto no pônei"). (B) põe essa contradição dentro do prompt.

**Achado do conselho que eu não tinha visto:** hoje a Daughter Selfie tem **ZERO cenários que a
descrevem**. Os 5 `speaker='companion'` são neto, adolescente e três mães idosas — nenhum é
"filha adulta 25-32 apresentando o pai". Então **os 5 também vão para o formato novo (33 no
total)**, e a Daughter Selfie precisa de **cenários próprios escritos para ela** (~8-12). O erro
de raiz do FAM foi escrever cenários primeiro e tentar encaixá-los numa spec de outro formato.

**Descartadas:** (A) é a pior — contradiz a descrição *e* põe fala de filha na boca de menino,
neto e mãe idosa; o guard da PF-3 é o sensor que impediu isso, não um obstáculo. (E) dilui a
Daughter Selfie, cuja força é justamente a especificidade (prova social triangulada: ele não se
vende sozinho, o que mata a leitura de "velho dando em cima").

**Fallback natural:** se a spec nova não existir/ativar, `pickCompatibleTechSpec` cai em
`standard` — ou seja, **o modo de falha de (C) é virar (B)**. Degrada, não quebra.

### Valores exatos para (C) (conferidos no código)

| Onde | Mudança |
|---|---|
| `scenarios.scenario_type` | novo valor `family_moment` (migration aditiva no SelectField) |
| `technical_specs.camera_type` | novo valor `family` |
| `vehicleSpecGuard.js` → `SCENARIO_TYPE_TO_CAMERA_TYPE` | `'family_moment': 'family'` |
| `vehicleSpecGuard.js` → `SELFIE_CAMERA_TYPES` | **adicionar `'family'`** — hoje é `['standard','companion']`; sem isso a guarda acusa os 33 de uma vez |
| `buildPrompt` | ramo `family` → acompanhante em quadro, mudo; protagonista fala |
| `resolveSpeaker` | **não muda** — só `situational_character` devolve `companion`; `family_moment` já cai em `main` |
| spec nova | "Family Moment Selfie" — texto no relatório do conselho (exceção limitada da mão livre + acompanhante mudo e sem endereçar a câmera) |

**Risco principal a testar antes de liberar:** a exceção da mão livre enfraquece a regra
anti-gesticulação, que existe porque mão é o calcanhar do Veo. Renderizar **8-10 amostras** (com
os casos de duas mãos) antes de soltar os 33. Se sair artefato, os de duas mãos voltam a inativos.

**Condição de valor:** os FAM-* são ~1,3% do volume histórico (32 de 3.640 prompts). Sem uma
**cota de slots** (sugestão: 8-12% por ciclo), eles continuarão em ~1% e não haverá dado novo
para julgar o formato. Sem a cota, o conselho é fazer (B) e parar.

---

## 7. Para quem pegar isto na próxima sessão

O código está **fechado e revisado**; o que falta é **dado e ambiente**, e todo o resto é gate
humano. A ordem é a do plano §5, e ela não pode ser encurtada:

**staging (migration → import → PATCH → validar §7) → OK do Alex → prod (mesma sequência).**

Dois avisos que custam caro se ignorados:

1. **Entre o deploy e o import existe uma janela** em que o `daughterPool` está vazio. O motor
   agora atravessa essa janela sem perder slot (ele deixa de sortear o cenário companion e usa
   os demais), mas **nenhum prompt companion sai** até as 20 falas entrarem. Isso é esperado —
   não é bug, é o fail-closed. Não "conserte" ligando fala do pai em cena companion.
2. **O PATCH dos 30 cenários é o passo que exige revisão descrição-a-descrição** com o Alex
   (caso B do §3.2 = `--exclude`). O dry-run já grava o log de rollback com o `speaker` original
   de cada id — é ele que permite desfazer.
