# PF-3B — Formato "Family Moment": separar o momento de família da Daughter Selfie

**Data:** 2026-08-17 · **Origem:** achado da E1 (ver `PF3-execucao-handoff.md` §6.5 e §6.6)
**Decisão do Alex:** implementar a opção (C) do handoff.
**Branch:** `pf-3b-family-moment` (a partir de `main`).

---

## 1. O problema (medido, não suposto)

O mapa fixo `scenario_type → camera_type` manda **todos** os 35 `situational_character` para a
**única** spec companion ativa, a `Daughter Selfie`, cujo texto é muito específico:

> *"Couple selfie filmed by the DAUGHTER — a beautiful young woman (25-32 years old…) holds the
> phone… showing BOTH herself and her FATHER… **The father does NOT speak**… The daughter's voice
> is the **ONLY** voice"*

Mas os 35 cenários são um conjunto `FAM-*` de **momentos de família**, e medido em prod:

- **28 têm `speaker='main'`** e a descrição diz que **o pai fala à câmera**
  (*"He turns to the camera… and speaks about…"*).
- **5 têm `speaker='companion'`** — e são **neto pequeno** (FAM-MAG-03), **filha adolescente**
  (FAM-MUS-02) e **mãe idosa ×3** (FAM-VIN-03, FAM-CAR-03, FAM-CHE-03).
- **2 estão mal-tipados**: `BOM-S6` (Community BBQ) e `WKS035` (Sushi Bar Counter) são o
  protagonista **sozinho** falando à câmera, sem acompanhante nenhum.

**Consequência:** hoje a `Daughter Selfie` **não tem NENHUM cenário que a descreva**. O erro de
raiz foi escrever 35 cenários e tentar encaixá-los numa spec de outro formato.

### Por que não basta mandá-los para a spec padrão

A `Standard Veo3 Selfie` **não** proíbe outra pessoa em quadro (e as `negative_rules` das personas
também não — elas falam de rosto/idade/joias/CGI). O que ela proíbe é a **mão livre**:

> *"The other hand rests naturally at the side, on a surface, in a pocket, on a fence, saddle or
> truck — **NEVER gesticulating, NEVER waving, NEVER pointing, NEVER raised**."*

E metade dos `FAM-*` exige as **duas mãos**: *"guides his young son's fingers onto the frets"*,
*"lifts his small grandchild onto a gentle pony"*, *"kneels to fix her collar"*. Mandá-los para a
`standard` põe a contradição **dentro** do prompt.

---

## 2. Decisão

Criar um **terceiro formato de selfie**, `family`, que é o que esses cenários descrevem:
**protagonista fala em selfie, com UM familiar em quadro, mudo e sem endereçar a câmera**, e com
uma **exceção limitada e explícita** para a mão livre (ela age dentro do gesto que a cena descreve).

- Os **33** `FAM-*` (28 `main` + 5 `companion`) migram para o formato novo.
- Os **2 mal-tipados** viram `solo`.
- A `Daughter Selfie` **não é tocada** — e ganha **cenários próprios** escritos para ela (§6).

**Fallback natural (rede de segurança):** se a spec `family` não existir ou estiver inativa,
`pickCompatibleTechSpec` cai em `standard`. O modo de falha desta mudança é degradar, não quebrar.

---

## 3. Mudanças de código

### 3.1 `src/lib/vehicleSpecGuard.js` — mapa e lista de selfie

```js
export const SCENARIO_TYPE_TO_CAMERA_TYPE = {
  'solo': 'standard',
  'situational_character': 'companion',
  'family_moment': 'family',        // NOVO
  'vehicle': 'vehicle',
  'movement': 'walk',
}

// 'family' É um selfie (o protagonista segura o telefone) — sem isto a guarda de
// coerência acusa os 33 cenários de uma vez, porque as descrições dizem
// "looks to the phone" / "laughs toward the phone".
export const SELFIE_CAMERA_TYPES = ['standard', 'companion', 'family']   // + 'family'
```

⚠️ **Esquecer o `SELFIE_CAMERA_TYPES` é o erro mais provável desta tarefa.**

### 3.2 `src/lib/promptEngine.js` — `NON_SOLO_SCENARIO_TYPES`

```js
export const NON_SOLO_SCENARIO_TYPES = ['situational_character', 'family_moment', 'vehicle', 'movement']
```

Isto **não é cosmético**: `BulkGenerator` usa `isNonSolo` para forçar entre
`TARGET_NON_SOLO_MIN=1` e `TARGET_NON_SOLO_MAX=2` cenários não-solo por run. Incluir
`family_moment` aí é o que dá **cota** ao formato — sem isso ele fica no ~1% histórico e não
haverá dado para julgá-lo. **É a condição de valor da entrega.**

### 3.3 `src/lib/promptEngine.js` — `buildPrompt`, ramo `family`

No bloco que deriva `tipo`/`cameraStyle`/`isCompanion` (hoje começa em `if (isCompanionSpec(...))`),
adicionar um ramo para `cameraType === 'family'`, **antes** dos ramos `dialogue`/`walk`/`vehicle`:

```js
tipo = 'cena de família (um familiar em quadro, mudo; o protagonista fala em selfie)'
cameraStyle = 'family selfie — protagonist and one family member in frame'
```

`isCompanion` **permanece `false`** neste ramo — é o protagonista quem fala, então o bloco
`**fala:**` sai sem marcação de acompanhante, que é o correto.

### 3.4 O que NÃO muda (confira, não altere)

- `resolveSpeaker`: só `situational_character` devolve `'companion'`. `family_moment` cai em
  `'main'` por default — **exatamente o desejado**. Não mexer.
- `classifyScenarioPool`: spec `family` não é companion → devolve `'general'` → usa o pool normal
  de falas (voz do protagonista). Correto. Não mexer.
- `isDaughterSpeech`, `isCompanionSpec`, `daughterPool`, guard fail-closed: **nada muda**.

### 3.5 UI e API — os enums repetidos

`scenario_type` está enumerado à mão em quatro lugares. Todos precisam de `family_moment`:

| Arquivo | Linha aprox. | O quê |
|---|---|---|
| `src/pages/Scenarios.jsx` | 106 | `VALID_SCENARIO_TYPES` |
| `src/pages/Scenarios.jsx` | 169 e 297 | dois `<option>` — rótulo: **"Momento de família"** |
| `api/server.js` | 643 | `VALID_SCENARIO_TYPES` |
| `src/pages/TechnicalSpecs.jsx` | 128 | `<select>` de `camera_type` → adicionar `family` |

E o **prompt do gerador de cenários por IA** em `api/server.js` (~linhas 624-641) descreve os
tipos para o modelo. Hoje ele diz, para `situational_character`, *"NUNCA menciones selfie,
teléfono, cámara en mano"* — o oposto do que `family_moment` precisa. Adicionar `family_moment`
à descrição do `CAMPO scenario_type` (~639) e à regra de encuadre (~624), deixando claro que
**`family_moment` É selfie** (protagonista com o telefone) com **um familiar em quadro**, e que o
`speaker` continua `main`.

---

## 4. Migration — `deploy/pocketbase/pb_migrations/1700000018_family_moment.js`

Padrão real do repositório (`migrate((app)=>{…},(app)=>{…})`, up idempotente, down inverso).
Três blocos:

1. **`scenarios.scenario_type`** — append de `"family_moment"` aos `values` do SelectField.
2. **`technical_specs.camera_type`** — append de `"family"` aos `values`.
3. **Seed da spec** `"Family Moment Selfie"** (`camera_type='family'`, `status='active'`), criada
   só se não existir (busca por `name`), no padrão de `1700000016_reviewer_seed.js`.

🚨 **Armadilha do SelectField (a mesma que as migrations 11 e 14 já registram):** editar um
SelectField **reescreve** o array `values`. **Ler os valores atuais, dar append, salvar** — nunca
substituir por uma lista literal, ou os valores existentes somem e todos os registros ficam
inválidos. `required: false` sempre.

**Down:** remover `"family_moment"`/`"family"` dos values e **inativar** (não apagar) a spec
seeded — apagar quebraria `generated_prompts` que a referenciem.

**Ordem de rollout (importante):** a spec tem que existir e estar **ativa** ANTES do PATCH dos
cenários. Invertido, os 33 caem no fallback `standard` — degrada, não quebra, mas é o
comportamento que estamos justamente evitando.

---

## 5. Script de dados — `scripts/patch-family-moment.py`

Modelo: `scripts/patch-daughter-speaker.py` (que já está no repo e passou pelo Codex).
**Reusar `scripts/pf3_pb.py`** (alvo sem default + gate de produção + `require_field`).

- **Dry-run é o PADRÃO**; escrever exige `--commit`; produção exige `PF3_PROD_OK=sim`.
- **Grupo 1 — os 33:** `scenario_code` começando com `FAM-` e `scenario_type='situational_character'`
  e `status='active'` → PATCH `scenario_type='family_moment'`.
  **Também zerar `speaker`** nos 5 que têm `speaker='companion'` (o familiar não fala mais) —
  deixar `speaker=''` faz `resolveSpeaker` devolver `'main'`, que é o certo para o formato novo.
- **Grupo 2 — os 2 mal-tipados:** `BOM-S6` e `WKS035` → `scenario_type='solo'` e `speaker=''`.
- **Log de rollback SEMPRE** (inclusive em dry-run), com `scenario_type` e `speaker` originais de
  cada id, em `docs/plans/pf3b-rollback/`.
- Abortar se o primeiro PATCH for rejeitado. Nenhum DELETE, nenhum wipe.
- Conferência ao final: quantos ficaram em cada `scenario_type`.

---

## 6. Cenários próprios para a Daughter Selfie — `scripts/import-daughter-scenarios.py`

Sem isto, a spec `Daughter Selfie` e as 20 falas da filha continuam sem cenário que as descreva.
Modelo: `scripts/import-scenarios.py` / `import-daughter-speeches.py`. Dry-run padrão, dedup por
`scenario_code`, gate de prod.

Campos por registro: `scenario_code`, `scenario_name`, `scenario_description`,
`scenario_type='situational_character'`, `speaker='companion'`, `status='active'`,
`archetype=''` (genérico — serve a todas as personas), `time_of_day`, `environment_type`.

**Regra de escrita (o que faltou nos FAM-*):** a descrição tem que casar com a spec — **filha
ADULTA (25-32)**, ela **segura o telefone**, ela **fala**, o pai **não fala**. Nada de criança,
adolescente, neto ou mãe idosa. Nada de gesto que exija as duas mãos do pai.

```
DS-01  Airport Arrival     | sunset | outdoor
  At the airport arrivals hall at sunset, an elegant young woman in her late twenties holds the
  phone at arm's length, filming herself beside her father who has just landed, his suitcase
  still in hand. She beams at the camera while he smiles quietly next to her, one arm around her
  shoulder.

DS-02  Birthday Toast      | night | indoor
  In a warm candlelit dining room at night, a radiant young woman holds the phone in a selfie
  angle with her silver-haired father beside her, a small birthday cake glowing in front of them.
  She speaks to the camera with pride while he simply smiles, hand resting on the table.

DS-03  Sunday Market       | morning | outdoor
  At a lively open-air market in the morning light, a young woman with long dark hair films a
  selfie with her father as they walk between the stalls, a paper bag of fruit in his hand. She
  presents him to the camera, laughing, while he grins beside her.

DS-04  Coffee After Work   | afternoon | indoor
  At a sunlit café table in the afternoon, an elegant young woman angles the phone to fit herself
  and her father in frame, two cups between them. She talks to the camera with affection while he
  leans back comfortably, silent and warm.

DS-05  Beach Walk          | golden hour | outdoor
  On a quiet beach at golden hour, a young woman holds the phone up to capture herself with her
  father, both barefoot at the waterline, the sea breeze in her hair. She speaks to the camera
  while he looks out at the water and then smiles at her.

DS-06  Garden Bench        | afternoon | outdoor
  On a shaded garden bench in the afternoon, a young woman in her twenties films a close selfie
  with her father seated beside her, a book closed on his knee. She addresses the camera warmly
  while he listens, one hand resting on the armrest.

DS-07  Kitchen Sunday      | midday | indoor
  In a bright home kitchen at midday, a young woman holds the phone in a selfie angle showing her
  father behind her at the counter, a wooden spoon set aside. She talks to the camera with an
  excited tone while he smiles over her shoulder.

DS-08  Car Ride Home       | dusk | indoor
  Inside a parked car at dusk, a young woman turns the phone toward herself and her father in the
  driver's seat, city lights blurred behind the windshield. She speaks to the camera, proud and
  animated, while he simply smiles beside her.

DS-09  Bookstore Aisle     | afternoon | indoor
  In the warm wooden aisle of an old bookstore in the afternoon, an elegant young woman films a
  selfie with her father, a book held loosely at his side. She presents him to the camera with a
  bright smile while he stands close, quiet and content.

DS-10  Terrace Evening     | early evening | outdoor
  On a rooftop terrace in the early evening, a young woman holds the phone at a slightly elevated
  angle capturing herself and her father against the city skyline. She speaks to the camera with
  affection while he stands beside her, hands at his sides, smiling.
```

---

## 7. Testes (obrigatórios, contra o módulo REAL via bundle esbuild)

Não existe `npm run test`: `node src/lib/__tests__/<arquivo>.test.js`.

**Em `vehicleSpecGuard.test.js`** (node puro, já existe):
- `family_moment` mapeia para `family`.
- `'family'` está em `SELFIE_CAMERA_TYPES` → cenário `family_moment` com linguagem de selfie
  (`"looks to the phone"`) **não** é acusado de conflito. *Este teste é o que protege os 33.*

**Em `promptEngine.daughterPool.test.js`** (ou arquivo novo `promptEngine.familyMoment.test.js`):
- cenário `family_moment` + spec `family` ativa → **gera**, com a fala vindo do **pool geral**
  (nunca do `daughterPool`), e o prompt **sem** `**fala (companion):**`.
- `resolveSpeaker({scenario_type:'family_moment'})` === `'main'`.
- `classifyScenarioPool(family_moment, specs)` === `'general'`.
- prompt contém o bloco de família e **não** contém o bloco `**companion:**`.
- **fallback:** sem a spec `family` ativa, o cenário cai em `standard` e **ainda gera**
  (prova que o modo de falha degrada).
- `isNonSolo({scenario_type:'family_moment'})` === `true` (cota).
- **Sem regressão:** `situational_character` + `speaker='companion'` continua exigindo o
  `daughterPool` e continua fail-closed.

**Prova vermelho→verde:** todo teste novo precisa falhar sem a mudança correspondente. Reverta a
mudança, veja o teste falhar, restaure. Um teste que passa dos dois lados não prova nada — isso
aconteceu de verdade na E1.

**Suíte inteira verde** antes de terminar, mais `npm run build`.

---

## 8. Regras duras

- Só a branch `pf-3b-family-moment`. **NÃO mergeie, NÃO pushe, NÃO deploye.**
- **NÃO rode nada contra produção** — nem dry-run. Staging só se explicitamente autorizado.
- PocketBase: só PATCH/INSERT in place. **NUNCA wipe, NUNCA DELETE** — os ids `c_<id>` são
  compartilhados com o autopost do yesbot.
- **Não toque na `Daughter Selfie`** (a spec) nem na doutrina de CTA (PF-1) nem em outras PF.
- Todo script que escreve no PB: **dry-run default** + gate `PF3_PROD_OK=sim` para produção.

---

## 9. Riscos

| Risco | Mitigação |
|---|---|
| **Esquecer `SELFIE_CAMERA_TYPES`** → guarda acusa 33 cenários de uma vez | teste dedicado em `vehicleSpecGuard.test.js` (§7) |
| Editar SelectField **substituindo** os values em vez de dar append | ler → append → salvar; teste de idempotência da migration |
| Exceção da mão livre enfraquece a regra anti-gesticulação (mão é o calcanhar do Veo) | **renderizar 8-10 amostras** com os casos de duas mãos antes de liberar os 33; se sair artefato, os de duas mãos voltam a `status='inactive'` |
| Veo fazer o familiar falar/lip-sync mesmo assim | a spec diz `does NOT speak / does NOT address the camera`; conferir nas amostras — em especial FAM-MUS-02, cuja descrição diz que a adolescente **canta** |
| PATCH errado nos 33 | dry-run + diff por registro + log de rollback com os valores originais |
| Formato continuar invisível (~1% do volume) | `NON_SOLO_SCENARIO_TYPES` (§3.2) — é o que dá cota |

---

## 10. Fora de escopo

Deploy (staging ou prod), import das 20 falas em prod, decisão do metadado de câmera da PF-6,
qualquer outra PF. A geração das amostras de vídeo é **gate do Alex**, não desta tarefa.
