# PF-3B — Family Moment: handoff de execução

**Plano executado:** `docs/plans/PF3B-family-moment.plan.md` · **Data:** 2026-08-17
**Branch:** `pf-3b-family-moment` · **NÃO mergeada, NÃO pushada, NÃO deployada**
**Estado:** código, testes, migration e os dois scripts de dados **prontos e commitados**.
**Nada foi executado contra staging ou produção — nem dry-run.** Toda validação de banco foi
feita num PocketBase local descartável (`coollabsio/pocketbase:0.38.2`, container `pf3b-pb`).

| Commit | O quê |
|---|---|
| `ede9247` | `feat(pf-3b)` — mapa cenário→câmera + `SELFIE_CAMERA_TYPES` (§3.1) |
| `5cfe0e8` | `feat(pf-3b)` — `NON_SOLO_SCENARIO_TYPES` + ramo `family` em `buildPrompt` (§3.2, §3.3) |
| `a0a3afa` | `feat(pf-3b)` — enums repetidos da UI/API + prompt do gerador de cenários (§3.5) |
| `eda746f` | `feat(pf-3b)` — migration `1700000018_family_moment.js` (§4) |
| `4f7518f` | `feat(pf-3b)` — `scripts/patch-family-moment.py` (§5) |
| `e7a2828` | `feat(pf-3b)` — `scripts/import-daughter-scenarios.py` (§6) |
| `6cc19dd` | `fix(pf-3b)` — **P1-a do Codex**: DS-* por arquétipo (33 registros) |
| `fe7d0fc` | `fix(pf-3b)` — **P1-b do Codex**: `scripts/patch-ai-prompt-scenarios.py` |

---

## 0. Revisão do Codex — 2 achados P1, ambos procedentes, ambos corrigidos

O `codex review --base main` achou **dois P1**. O orquestrador conferiu os dois contra dados reais
de produção e **ambos procediam**. Nenhum foi contestado; os dois estão corrigidos.

O padrão que une os dois vale mais que a lista: **em ambos, o código estava certo e invisível.**
Nem o teste nem o build pegariam — o primeiro porque o defeito só aparece com o *dado* da prod
(todo cenário tem `archetype`), o segundo porque o defeito está em qual das duas fontes o runtime
escolhe. Foi preciso medir a prod para vê-los.

### P1-a — os cenários DS-* nunca seriam sorteados

`generateSlotPrompt` monta o pool como
`poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios` — match **OU**
fallback, não a união. Medido na prod: dos **489 cenários ativos, ZERO têm `archetype` vazio**,
logo `matchScenarios` nunca é vazio e o ramo de fallback **nunca é alcançado**. Com `archetype=''`
os DS-* teriam sido importados, ficado `active` e **jamais sorteados** — invisíveis para todas as
personas, sem erro nenhum em lugar nenhum.

A origem é o **§6 do plano**, que mandava `archetype=''` ("genérico — serve a todas as personas").
O autor do plano assumiu o erro; a linha foi desconsiderada.

**Correção (commit `6cc19dd`):** os DS-* passam a ser **3 por arquétipo × 11 = 33 registros**, no
padrão dos `FAM-*`, com códigos `DS-RAN-01..03`, `DS-MAG-01..03` … `DS-ARQ-01..03`. Os 10 textos
do plano são rotacionados por um **contador global** (não reiniciado a cada arquétipo — senão só os
3 primeiros textos seriam usados e 7 morreriam sem virar cenário): distribuição 4/4/4/3×7, todos
os 10 em uso. São 3 e não 10 por arquétipo para manter o pool não-solo equilibrado
(33 DS + 33 FAM + 29 vehicle + 25 movement). **Nenhum texto de descrição foi alterado.**

O validador offline passa a **recusar** `archetype` fora dos 11, com a explicação do porquê no
próprio erro, para que ninguém "simplifique" de volta para vazio. A conferência final conta
`situational_character` ativos sem `archetype` (alvo: 0).

**Prova, motor REAL sobre snapshot de PocketBase local** (3.000 sorteios, persona de arquétipo
`musico`, base com cenários de fundo **todos** com `archetype`, como a prod):

```
COM archetype (a correção)         DS sorteados:  485 | nulls: 0
COM archetype="" (o defeito P1-a)  DS sorteados:    0 | nulls: 0
```

### P1-b — o prompt do gerador que a PF-3B editou não é o que roda em produção

```
api/server.js:710   getSystemPrompt('scenarios', SCENARIOS_FACTORY) + guideSection
api/server.js:908   return promptCacheData?.get(key) ?? factory
```

**O banco vence a constante.** Existe registro `ai_prompts` com `key='scenarios'` e é ele que vai
para o modelo. A edição de `SCENARIOS_FACTORY` (commit `a0a3afa`) é correta e fica, mas **sozinha
não muda nada em produção** — a mesma armadilha que já mordeu a PF-1.

**Correção (commit `fe7d0fc`):** `scripts/patch-ai-prompt-scenarios.py`. Ele **extrai** o texto de
`api/server.js` em tempo de execução em vez de duplicá-lo — com duas cópias, a próxima edição da
constante deixaria o script desatualizado em silêncio, que é a mesma classe de bug. Aborta se a
constante ganhar interpolação `${…}` ou crase (casos em que a extração literal deixaria de ser
fiel). Dry-run padrão com **diff unificado**, PATCH em `content` **e** `default_content`, gate
`PF3_PROD_OK`, aborta se o registro não existir (quem semeia é a migration `1700000015`), log de
rollback sempre.

> 🚨 **Achado que muda o tamanho da decisão — leia antes de rodar com `--commit`.**
> O `content` da prod (**2.616 chars**) é, palavra por palavra, o **SEED original** da migration
> `1700000015` — nunca foi atualizado. A constante evoluiu desde então (a regra de
> *COHERENCIA DE ENCUADRE* da PF-2, entre outras) e hoje tem **4.346 chars**. **Sincronizar traz
> TODAS essas mudanças de uma vez, não só o `family_moment`** (diff atual: +8/−5 linhas).
> Provavelmente é o desejado — a constante é a fonte mantida e o registro é que está velho — mas é
> **decisão humana**. O script imprime o diff inteiro e avisa alto quando ele é maior que a adição
> do `family_moment`. Querendo só o `family_moment`, edite o registro pela UI.

Validado num PocketBase local cujo seed reproduz a prod byte a byte (2.616 chars): dry-run mostra
diff e aviso; `--commit` deixa os dois campos em 4.346 e confere; 2ª rodada diz "nada a fazer";
chave inexistente aborta sem escrever.

---

## 1. Arquivos e linhas que mudaram

### Código do motor

| Arquivo | Linhas | O quê |
|---|---|---|
| `src/lib/vehicleSpecGuard.js` | 30-40 | `SCENARIO_TYPE_TO_CAMERA_TYPE` += `'family_moment': 'family'` |
| `src/lib/vehicleSpecGuard.js` | 42-55 | `SELFIE_CAMERA_TYPES` = `['standard','companion','family']` |
| `src/lib/promptEngine.js` | 276-282 | ramo `cameraType === 'family'` em `buildPrompt`, antes de `dialogue`/`walk`/`vehicle` |
| `src/lib/promptEngine.js` | 544-548 | `NON_SOLO_SCENARIO_TYPES` += `'family_moment'` |

`resolveSpeaker`, `classifyScenarioPool`, `isCompanionSpec`, `isDaughterSpeech`, `daughterPool` e
o guard fail-closed **não foram tocados** (§3.4). `family_moment` já cai em `speaker='main'` e em
pool `'general'` por default — que é exatamente o desejado. O teste novo **trava** esses dois
defaults, para que ninguém os "conserte" depois.

### UI e API (os enums repetidos, §3.5)

| Arquivo | Linha | O quê |
|---|---|---|
| `src/pages/Scenarios.jsx` | 106 | `VALID_SCENARIO_TYPES` += `'family_moment'` |
| `src/pages/Scenarios.jsx` | 170 | `<option>` do filtro — "Momento de família" |
| `src/pages/Scenarios.jsx` | 299 | `<option>` do formulário — "Momento de família" |
| `src/pages/TechnicalSpecs.jsx` | 132 | `<option value="family">` no select de `camera_type` |
| `api/server.js` | 643 | `VALID_SCENARIO_TYPES` += `'family_moment'` |
| `api/server.js` | 624, 625, 639, 641 | prompt `SCENARIOS_FACTORY` (regra de encuadre, personas visibles, CAMPO scenario_type, CAMPO speaker) |

A mudança no prompt do gerador é a que menos aparece e mais importa: ele dizia, para **todo** tipo
não-solo, *"NUNCA menciones selfie, teléfono, cámara en mano"* — o oposto do que `family_moment`
precisa. Agora declara que `family_moment` **É selfie** (o protagonista segura o telefone), com UM
familiar em quadro, mudo, vínculo **generacional** e nunca de casal, e que o `speaker` segue `main`.

### Arquivos novos

| Arquivo | Linhas | O quê |
|---|---|---|
| `deploy/pocketbase/pb_migrations/1700000018_family_moment.js` | 185 | enum `family_moment` + enum `family` + seed da spec |
| `scripts/patch-family-moment.py` | 264 | re-tipa os 33 `FAM-*`, corrige os 2 mal-tipados |
| `scripts/import-daughter-scenarios.py` | 268 | importa os 33 DS-* (3 por arquétipo) |
| `scripts/patch-ai-prompt-scenarios.py` | 186 | sincroniza `ai_prompts[scenarios]` com a constante (P1-b) |
| `src/lib/__tests__/promptEngine.familyMoment.test.js` | 203 | teste novo do formato |

`src/lib/__tests__/vehicleSpecGuard.test.js`: +37/−2 (fixture `SPEC_FAMILY`, bloco (10), e a
asserção (3) atualizada de `['companion','standard']` para `['companion','family','standard']`).

---

## 2. Testes — saída

Suíte inteira, `node src/lib/__tests__/<arquivo>.test.js` (não existe `npm run test`):

```
exportUtils.test.js                            OK  Result: 16 passed, 0 failed
exportVideos.test.js                           OK  Result: 20 passed, 0 failed
formality.test.js                              OK  formality.test.js: 18 passed, 0 failed
generateCaption.test.js                        OK  Result: 413 passed, 0 failed
imageEngine.test.js                            OK  Result: 246 passed, 0 failed
pbFieldErrors.test.js                          OK  pbFieldErrors.test.js: 12 passed, 0 failed
promptEngine.daughterPool.test.js              OK  Result: 67 passed, 0 failed
promptEngine.environmentGuard.test.js          OK  Result: 45 passed, 0 failed
promptEngine.falaPool.test.js                  OK  Result: 3 passed, 0 failed
promptEngine.familyMoment.test.js              OK  promptEngine.familyMoment.test.js: 30 passed, 0 failed
promptEngine.speechLayers.test.js              OK  Result: 5 passed, 0 failed
userGuards.test.js                             OK  userGuards.test.js: 17 passed, 0 failed
vehicleSpecGuard.test.js                       OK  vehicleSpecGuard.test.js: 33 passed, 0 failed
```

**13/13 arquivos verdes, 925 asserções, 0 falhas.** Os dois arquivos de teste do formato batem no
módulo **REAL** via bundle esbuild — nada de réplica inline da lógica.

`npm run build`: `✓ 1633 modules transformed. ✓ built in 1.88s` (sem erro, sem warning novo).

### Cobertura do §7

| Exigência do plano | Onde | Estado |
|---|---|---|
| `family_moment` mapeia para `family` | `vehicleSpecGuard.test.js` (10) | ✅ |
| `'family'` em `SELFIE_CAMERA_TYPES` → cenário com "looks to the phone" não é conflito | `vehicleSpecGuard.test.js` (10) | ✅ |
| gera com fala do pool geral, nunca do `daughterPool` | `familyMoment.test.js` (a) | ✅ |
| `resolveSpeaker(family_moment) === 'main'` | `familyMoment.test.js` (b) | ✅ |
| `classifyScenarioPool(family_moment) === 'general'` | `familyMoment.test.js` (c) | ✅ |
| prompt tem o bloco de família e **não** tem `**companion:**` | `familyMoment.test.js` (d) | ✅ |
| fallback sem a spec `family` → `standard` e **ainda gera** | `familyMoment.test.js` (e) | ✅ |
| `isNonSolo(family_moment) === true` (a cota) | `familyMoment.test.js` (f) | ✅ |
| sem regressão: `situational_character` + `companion` segue exigindo `daughterPool`, fail-closed | `familyMoment.test.js` (g) | ✅ |

Adições minhas ao §7 (não pedidas, mas baratas e no espírito do plano): spec `family` **inativa**
não pode ser escolhida; e um caso de convivência com os dois formatos no mesmo sorteio, provando
que cena de família nunca recebe voz de filha e vice-versa.

---

## 3. Prova vermelho→verde de cada teste novo

Cada mudança foi revertida **isoladamente** (as outras mantidas) e o teste correspondente
observado falhando. Um teste que passa dos dois lados não prova nada — foi o que aconteceu na E1.

### 3.1 `SELFIE_CAMERA_TYPES` (a armadilha nº 1 do plano)

Revertido **só** `SELFIE_CAMERA_TYPES` para `['standard','companion']`, **mantendo** o mapa com
`'family_moment': 'family'` — que é exatamente o estado em que o defeito apareceria:

```
FAIL: (3) SELFIE_CAMERA_TYPES é standard + companion + family
FAIL: (10) "family" está em SELFIE_CAMERA_TYPES
FAIL: (10) spec family ativa + cenário family_moment com linguagem de selfie → NÃO é conflito
FAIL: (10) family não entra em activeNonSelfieCameras
vehicleSpecGuard.test.js: 29 passed, 4 failed
```

Restaurado → `33 passed, 0 failed`. **A asserção que importa é a terceira**: com o mapa presente e
a lista de selfie sem `family`, a guarda acusa o cenário de família como conflito — os 33 `FAM-*`
de uma vez, na prod. É o cenário que o plano previu, e o teste o pega.

### 3.2 Mapa `SCENARIO_TYPE_TO_CAMERA_TYPE`

Estado inicial (antes de qualquer implementação), com o teste novo já escrito:

```
FAIL: (3) SELFIE_CAMERA_TYPES é standard + companion + family
FAIL: (10) family_moment mapeia para camera_type=family
FAIL: (10) "family" está em SELFIE_CAMERA_TYPES
FAIL: (10) family não entra em activeNonSelfieCameras
FAIL: (10) com spec family ativa → pickCompatibleTechSpec("family_moment") devolve a family
vehicleSpecGuard.test.js: 28 passed, 5 failed
```

### 3.3 `NON_SOLO_SCENARIO_TYPES` (a cota)

Revertido **só** a lista, mantendo o ramo `family` de `buildPrompt`:

```
FAIL: (f) isNonSolo(family_moment) === true
FAIL: (f) NON_SOLO_SCENARIO_TYPES inclui family_moment
promptEngine.familyMoment.test.js: 28 passed, 2 failed
```

### 3.4 Ramo `family` de `buildPrompt`

Revertido **só** o ramo, mantendo `NON_SOLO_SCENARIO_TYPES`:

```
FAIL: (d) tipo declara cena de família com o familiar mudo
FAIL: (d) camera_style é o selfie de família
promptEngine.familyMoment.test.js: 28 passed, 2 failed
```

Restaurado → `30 passed, 0 failed`.

### 3.5 Migration e scripts — prova por execução

Não há harness de teste para migration JSVM nem para os scripts Python; a prova foi **executar**
tudo contra um PocketBase local descartável, e observar os estados intermediários.

**Migration `1700000018`** (up numa base zerada → down → up com owner disponível → up de novo):

```
scenarios.scenario_type += "family_moment" (agora: solo, situational_character, vehicle, movement, family_moment)
technical_specs.camera_type += "family" (agora: standard, companion, dialogue, walk, vehicle, family)
spec "Family Moment Selfie" criada (rx1ok3swqh87m8d, owner=zegxyeb083okam9)
[2ª up] spec "Family Moment Selfie" já existe (rx1ok3swqh87m8d) — não sobrescreve
[down]  spec "Family Moment Selfie" inativada — NÃO apagada
[down]  technical_specs.camera_type -= "family"
[down]  scenarios.scenario_type -= "family_moment"
```

O append **preserva** os valores antigos nos dois SelectFields (é o que as linhas acima provam — a
armadilha do §4 seria vê-los sumir). Texto da spec no PB conferido **byte a byte** contra o texto
do despacho: idêntico, 1564 chars.

**`patch-family-moment.py`** contra fixtures que reproduzem a prod (28 `FAM-*` `speaker=main`,
5 `FAM-*` `speaker=companion`, `BOM-S6`, `WKS035`, um `situational_character` legítimo, a
armadilha `XFAM-01` e um `FAM-*` inativo):

```
[dry-run] Grupo 1 (FAM-* → family_moment): 33 (esperado ~33)
          Grupo 2 (BOM-S6/WKS035 → solo): 2 (esperado 2)
          Fora dos dois grupos (NÃO serão tocados): 2
[commit]  Patchados: 35
          family_moment 33 | solo 2 | situational_character 2
          FAM-* ainda em situational_character: 0 (alvo: 0)
          family_moment ainda com speaker=companion: 0 (alvo: 0)
[2ª run]  A patchear: 0   ← idempotente
```

**`import-daughter-scenarios.py`**: dry-run 10 válidos → commit 10 inseridos → 2ª rodada 10 SKIP.
O validador offline recusa cena que na verdade é `family_moment` (`"grandchild"`, `"child"`) e cena
sem o pai.

**Fim-a-fim, motor REAL sobre o snapshot patchado** (3.000 sorteios, os dois formatos no mesmo pool):

```
nulls: 0 | mix: {"family_moment":2739,"solo":169,"situational_character":92}
violações de invariante: 0 (nenhuma)
```

Invariantes checadas a cada sorteio: `family_moment` nunca recebe fala com `speech_role=daughter`
nem emite bloco companion; `situational_character` (os DS-*) **sempre** recebe fala de filha; `solo`
nunca recebe fala de filha.

---

## 4. O que ficou pendente

Nada disto é desta execução — é gate humano, deploy ou ambiente.

| # | Pendência | Por quê / condição |
|---|---|---|
| 1 | **Deploy** (staging e prod) | a branch não foi mergeada nem pushada. Regra dura do §8 |
| 2 | **Migration aplicada em staging** | roda no boot do container do PocketBase — precisa do deploy |
| 3 | **Ativar a spec `Family Moment Selfie`** e conferir | ela nasce `active` no seed, mas **confirme** antes do PATCH |
| 4 | **`patch-family-moment.py --commit` em staging** | depois do item 3. Ordem invertida = os 33 caem no fallback `standard` |
| 5 | **`import-daughter-scenarios.py --commit` em staging** | independente do 4; precisa da spec companion ativa para gerar. São **33** registros (3 por arquétipo), não 10 |
| 5b | **`patch-ai-prompt-scenarios.py` em staging** | **P1-b.** Sem ele o gerador de cenários por IA continua com o prompt velho do banco. **Leia o diff**: ele é maior que o `family_moment` (o registro está defasado desde o seed de 2026) |
| 6 | **`import-daughter-speeches.py` (PF-3) em prod** | pendência herdada: prod ainda não tem `speech_role` nem as 20 falas |
| 7 | **Mesma sequência em prod**, com `PF3_PROD_OK=sim` | só após OK do Alex sobre o staging |
| 8 | **Amostras de vídeo — 8 a 10, com os casos de DUAS mãos** | **gate do Alex** (§9/§10). É o risco nº 1 do formato: a exceção da mão livre enfraquece a regra anti-gesticulação, e mão é o calcanhar do Veo. Se sair artefato, os cenários de duas mãos voltam a `status='inactive'` |
| 9 | **Conferir se o Veo faz o familiar falar/cantar** | em especial `FAM-MUS-02`, cuja descrição diz que a adolescente **canta**. A spec proíbe (`does NOT sing`), mas só a amostra prova |
| 10 | **Medir a cota depois de alguns ciclos** | `isNonSolo` dá o slot; se o formato continuar em ~1% do volume, a condição de valor do §9 não foi atingida |

**Ordem de rollout — não encurte:** migration/spec ATIVA → PATCH dos 33 → import dos DS-* →
amostras → OK do Alex → prod.

---

## 5. Desvios do plano (com justificativa)

### D1 — Unidade 3 (enums da UI/API) sem teste automatizado

O plano exige TDD, mas não há harness para JSX nem para as strings de prompt do Express (os testes
do repo são node puro sobre `src/lib/`). Verificado por `grep` dos cinco pontos, `node --check
api/server.js` e `npm run build`. **Consequência:** essas quatro cópias do enum continuam podendo
divergir em silêncio. Se isso incomodar, o conserto certo não é um teste de regex — é ler o enum
de `vehicleSpecGuard.js` nos três lugares, o que é refactor e está fora do escopo desta entrega.

### D2 — A migration não deriva o texto da spec de um arquivo

`SPEC_TEXT` está inline na migration, como constante. É o padrão do repositório
(`1700000016_reviewer_seed.js` faz igual) e evita dependência de arquivo em tempo de boot do PB.

### D3 — Seed pula (com aviso) quando não há owner, em vez de falhar

`technical_specs.owner` é `required: true` (a migration `1700000003` relaxou só `outfits` e
`speeches`). O seed herda o owner de uma spec existente, ou do primeiro usuário. **Sem nenhum dos
dois, ele PULA com aviso em vez de derrubar a migration** — porque derrubar a migration derruba o
boot do PocketBase inteiro, enquanto a spec ausente só faz `pickCompatibleTechSpec` cair em
`standard`: degrada, não quebra (a rede de segurança do §2). Só acontece em base zerada.

### D4 — WARN novo quando a up encontra a spec inativa *(achado da validação)*

Não estava no plano. O ciclo **down→up deixa a spec `inactive` em silêncio**: a down inativa, a up
encontra e — corretamente, conforme o §4 — não sobrescreve. Resultado: os cenários `family_moment`
cairiam no fallback `standard` sem ninguém notar. A up **continua não reativando** (inativar pode
ser decisão deliberada do operador, §9), mas agora emite WARN alto apontando o que fazer. Descoberto
executando o ciclo no container local, não por leitura.

### D5 — Partição `FAM-*` feita em Python, não no filtro do PocketBase

O operador `~` do PocketBase é *contém*, não *começa com*: `scenario_code ~ "FAM-"` pegaria um
código tipo `XFAM-01`. O script busca por `scenario_type`+`status` e parte em Python com
`startswith`. Há fixture dedicada (`XFAM-01`) provando que ela fica de fora.

### D6 — `require_enum_value` e `checa_spec_family` locais ao script

O `pf3_pb.py` tem `require_field` (campo existe), mas aqui o necessário é *o valor do enum existe* —
sem isso os 35 PATCHes falhariam um a um contra um PB sem a migration. Ficou local ao script em vez
de entrar no módulo compartilhado, para não mexer em código que já passou pela revisão do Codex.

### D7 — Validador de escrita no `import-daughter-scenarios.py`

Adição minha: o validador offline recusa descrição com `grandchild`/`son`/`teenage`/
`elderly mother`/`child`, ou sem `father`. O §6 descreve essa regra em prosa; codificá-la é o que
impede o erro de raiz do lote FAM (escrever a cena primeiro, encaixar na spec depois) de se repetir
neste lote. Os 10 cenários do plano passam sem alteração de texto.

### D9 — `archetype` dos DS-* contraria o §6 do plano *(P1-a do Codex)*

O plano mandava `archetype=''`; a implementação usa os 11 arquétipos, 3 cada. Justificativa
completa no §0 acima — com `archetype=''` os cenários seriam invisíveis para o motor. O autor do
plano assumiu o erro. É o único ponto em que esta execução **contraria** o plano em vez de segui-lo.

### D10 — Um script a mais do que o plano previa *(P1-b do Codex)*

`scripts/patch-ai-prompt-scenarios.py` não está no plano. Sem ele, a edição do §3.5 no prompt do
gerador de cenários não tem efeito nenhum em produção — o banco vence a constante.

### D8 — Testes extras além do §7

Spec `family` **inativa** não pode ser escolhida; convivência dos dois formatos no mesmo sorteio.
Ambos baratos e no espírito do §7. Nenhum teste do §7 foi omitido.

**Nada foi omitido do plano.** Os 10 cenários DS-01..DS-10 estão com o texto do §6, palavra por
palavra (só normalizado o espaçamento das quebras de linha). O texto da spec "Family Moment Selfie"
está idêntico ao do despacho, conferido byte a byte contra o PB.

---

## 6. Fora de escopo (confirmado, nada tocado)

- A spec **`Daughter Selfie`** — não foi editada. Ela **ganha** cenários (os 33 DS-*, dos 10
  textos do §6 do plano); o texto dela segue intacto.
- **Doutrina de CTA (PF-1)**, PF-2, PF-5..PF-9 — nenhum arquivo tocado.
- **`resolveSpeaker`, `classifyScenarioPool`, `isCompanionSpec`, `isDaughterSpeech`, `daughterPool`,
  guard fail-closed** — inalterados (§3.4), e agora cobertos por asserções que travam o
  comportamento atual.
- **Produção e staging** — nenhuma conexão, nem leitura, nem dry-run.

---

## 7. Para quem pegar isto na próxima sessão

O código está fechado e a suíte verde; o que falta é **deploy, dado e o gate de amostras do Alex**,
na ordem do §4 acima. Dois avisos que custam caro:

1. **A ordem de rollout não é decorativa.** A spec `Family Moment Selfie` tem que existir e estar
   **ativa** antes do `patch-family-moment.py`. Invertido, os 33 cenários caem no fallback
   `standard` — que é exatamente a contradição (mão livre proibida × cena que exige as duas mãos)
   que esta entrega existe para eliminar. O script avisa, mas não bloqueia.
2. **O risco real do formato não é código, é vídeo.** A exceção da mão livre é uma concessão numa
   regra que existe porque mão é o calcanhar do Veo. Renderize as 8-10 amostras **com os casos de
   duas mãos** antes de soltar os 33. O teste automatizado prova que o prompt sai certo; ele não
   prova que o Veo obedece.
