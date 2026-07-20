# 002 — Cenários de família ("+pessoas")

_Criado: 2026-07-17. Handoff auto-contido — dá pra limpar o contexto e retomar só com este arquivo + a memória `prompt-catalog-variety-gaps`._

> ✅ **IMPORTADO EM PROD 2026-07-18.** Os 33 cenários estão no PB de prod (`situational_character` foi de **2 → 35**, todos `active`). Importados via `scripts/import-scenarios.py` rodando no contabo, batendo direto no container PB (`http://10.0.1.8:8080`, sem Cloudflare) com auth do usuário reviewer. Render "+pessoas" **verificado** (buildPrompt + spec companion → dispara `fala (companion)` + bloco `companion`; spec solo não dispara). Falta só: **4)** Alex gerar um lote de teste no app e **5)** re-medir a variedade.

## Por que isso existe

A revisão dos 1.756 prompts em prod (17/07) achou que **cenas com +pessoas (mãe/filha/filho) são ~1% do output** — só 2 prompts são `scenario_type=situational_character`, e `speaker=companion` nunca foi usado. **A causa é o catálogo, não o código:** só **2 de 531 cenários** são situational (e nem são de família). O motor já suporta companion; nunca foi alimentado. Detalhes na memória `prompt-catalog-variety-gaps`.

Este lote semeia **33 cenários de família** (`situational_character`) para destravar isso.

## O rascunho

- **Arquivo de dados (fonte da verdade, import-ready):** `docs/plans/002-family-scenarios.draft.json` — array de 33 objetos no schema de `scenarios`.
- **33 cenários = 11 arquétipos × 3.** Distribuição: filha 11 · filho 11 · mãe 7 · neto 4. `speaker`: 28 `main`, 5 `companion`. 10 dos 11 `time_of_day` cobertos; indoor 15 / outdoor 18. Todos `scenario_type=situational_character`, `status=active`, `persona_id=""` (compartilhado por arquétipo).
- **Campo `_relation`** em cada objeto é **metadado de revisão** (filha/filho/mãe/neto). **O importador deve descartar chaves que começam com `_`** — não é campo do schema.

### Índice (código · relação · speaker · cena)

| Arquétipo | Cenários |
|---|---|
| escritor | ESC-01 filha · biblioteca/manhã · ESC-02 filho · café/tarde · ESC-03 mãe · leitura/golden hour |
| magnata | MAG-01 filha · jet/midday · MAG-02 filho · penthouse/dusk · **MAG-03 neto (companion)** · suíte/evening |
| musico | MUS-01 filho · violão/manhã · **MUS-02 filha (companion)** · dueto/sunset · MUS-03 mãe · canção/night |
| medico | MED-01 filha · parque/sunrise · MED-02 filho · jardim/afternoon · MED-03 mãe · casa/manhã |
| vinhateiro | VIN-01 filho · viñedo/golden hour · VIN-02 filha · colheita/midday · **VIN-03 mãe (companion)** · mesa/early evening |
| rancheiro | RAN-01 filho · cavalgada/sunrise · RAN-02 filha · sela/manhã · RAN-03 neto · pônei/afternoon |
| carpinteiro | CAR-01 filho · oficina/manhã · CAR-02 filha · lixa/afternoon · **CAR-03 mãe (companion)** · cadeira/evening |
| capitao | CAP-01 filha · leme/golden hour · CAP-02 filho · nó/midday · CAP-03 neto · golfinhos/manhã |
| chef | CHE-01 filha · cozinha/afternoon · CHE-02 filho · empratamento/evening · **CHE-03 mãe (companion)** · receita/sunset |
| arquiteto | ARQ-01 filho · maquete/manhã · ARQ-02 filha · obra/midday · ARQ-03 mãe · casa/golden hour |
| bombeiro | BOM-01 filho · caminhão/afternoon · BOM-02 filha · capacete/evening · BOM-03 neto · churrasco/dusk |

Códigos completos são `FAM-<ARQ>-NN` (ex.: `FAM-ESC-01`).

## Decisões tomadas (ajuste à vontade)

1. **Sem parceira romântica.** Só família de origem/descendentes (mãe, filha, filho, neto). Motivo: o público é mulheres 40+ e o apelo é "silver-fox solteiro/disponível" — esposa/namorada mataria a fantasia. Alinha com o que o Alex pediu ("mãe, filha, filho"). Um homem-família devoto **reforça** o apelo sem quebrar o "solteiro".
2. **`scenario_description` em inglês, cinematográfico, ~2 frases** — casando o estilo da casa (Veo3), com o protagonista sempre como o homem quente/atraente + o familiar em cena + batida emocional + enquadramento de selfie/telefone.
3. **`speaker=companion` só em 5** (MAG-03, MUS-02, VIN-03, CAR-03, CHE-03) — onde o familiar entrega a fala. Ver dependência abaixo: só rende de fato pareado com spec companion.
4. **3 por arquétipo** para cobrir mãe/filha/filho em cada. É rascunho — pode podar/expandir.

## Dependência do render "+pessoas" (RESOLVIDA — o pareamento é automático)

> **Correção 2026-07-18:** a versão antiga desta seção dizia que a geração precisava **manualmente** parear com a spec "Daughter Selfie". **Isso está errado desde a Phase 20 (VAR-05).** A geração em lote já pareia sozinha.

O render "**ambos no frame**" é gateado pela technical spec: em `src/lib/promptEngine.js`, `buildPrompt` só emite o bloco companion quando `technicalSpec.camera_type === 'companion'` **e** `scenario.speaker === 'companion'` (linhas ~112-152). MAS a seleção da spec **não é manual na geração em lote**:

- `SCENARIO_TYPE_TO_CAMERA_TYPE` mapeia `situational_character → companion` (promptEngine.js:307-312).
- `generateSlotPrompt` (o caminho do BulkGenerator) escolhe a spec via `pickCompatibleTechSpec(scenario.scenario_type, specs)` (promptEngine.js:604) — ou seja, ao sortear um destes cenários, ele **auto-seleciona** a spec companion.
- Em prod, a spec **"Daughter Selfie"** (`camera_type=companion`, `status=active`, id `050vwvicmh70doi`) existe e é a única companion → é a que o auto-pick pega. **Verificado 2026-07-18.**
- **Exceção:** a página single-shot `PromptGenerator.jsx` usa spec escolhida à mão pelo usuário — lá sim é manual. O volume operacional é o BulkGenerator, que é automático.
- O bloco companion é **propositalmente genérico** ("personagem secundário sem identidade/rosto") — a identidade do familiar vem do `scenario_description`.

Prova de render (harness local, 2026-07-18): com spec companion → dispara `**fala (companion):**` + `**companion:**` e o familiar aparece no `cenario:`; com spec solo → nenhum dos dois dispara (gate correto).

## Próximos passos

1. ✅ **Revisar/editar** `002-family-scenarios.draft.json` — importado como estava (distribuição validada: filha 11 · filho 11 · mãe 7 · neto 4; 28 main / 5 companion; 3 por arquétipo).
2. ✅ **Importado para o PB de prod** (2026-07-18, aprovado pelo Alex). Script: `scripts/import-scenarios.py --commit` rodando **no contabo**, batendo direto no container PB (`http://10.0.1.8:8080`) — evita o Cloudflare 1010 e mantém as creds no servidor. Auth como usuário reviewer (role=admin) via coleção `users`; creds lidas do env do container Express in-process (`--creds-from-container`). Idempotente (pula `scenario_code` já existente); descarta chaves `_*`.
3. ✅ **Spec companion na geração** — já é automático (ver seção acima). "Daughter Selfie" ativa em prod; nenhuma spec nova precisou ser criada.
4. ✅ **Lote de teste gerado + verificado (2026-07-20).** Lote dia 30 (40 prompts): **situational 4/40 = 10%** (de 0,1%), 2 com bloco companion (fala do familiar). Famílias aparecendo em vários slots; 2 até em black-tie. Pareamento companion automático confirmado no fluxo real.
5. ✅ **Re-medido.** situational na saída: ~0,1% → **10%** no lote novo. (Medição via query dia-a-dia em prod; `scripts/measure-variety.py` mede o agregado.)

### Notas de import que valem pra próxima vez (reutilizáveis)

- **Cloudflare 1010:** o PB de prod é Cloudflare-proxied (`readclarito.com`) e bloqueia cliente não-browser (erro 1010). Ou bate no container direto (`http://10.0.1.8:8080` a partir do contabo) **ou** manda `User-Agent` de browser. O `scripts/import-scenarios.py` faz o shim de UA sozinho quando a URL é `readclarito.com`.
- **Sem node no contabo** (só python3); creds de prod só existem lá (no env do container Express). Por isso o importador é python, não `.mjs` como os one-shots antigos.
- **O reviewer (role=admin) PODE criar `scenarios`** — a regra de create da coleção aceita usuário autenticado admin (não precisou de superuser). Confirmado no import real.

## Como consultar a prod (read-only)

`ssh contabo` → `python3` lê o env do container Express (`docker ps | grep marv90lu59ix8894wbjzqaqe`) para `PB_URL` (=`prompt-factory-pb.readclarito.com`), `PB_REVIEWER_EMAIL`, `PB_REVIEWER_PASSWORD` → `auth-with-password` na coleção `users` → GET/POST nas coleções. O container PB (`liz97…`) é alpine, **sem sqlite3**. `generated_prompts` **não tem** `created`/`updated` (usar `production_date`). Passo a passo na memória `prompt-catalog-variety-gaps`.
