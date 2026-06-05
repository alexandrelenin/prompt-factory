# Phase 15: Catalog Expansion - Research

**Pesquisado:** 2026-06-04
**Domínio:** Geração de dados via IA (gpt-4o-mini) + schema PocketBase + curadoria de catálogo
**Confiança:** HIGH — dados ao vivo medidos diretamente no PB de prod; código lido do repo irmão

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-15-01:** Variedade global + núcleo universal por archetype. Coerência acima de variedade — não forçar cenas incoerentes.
- **D-15-02:** Nenhum bucket em 0 para nenhum archetype. Prioridade: eliminar os 0-manhã de magnata, musico, vinhateiro.
- **D-15-03:** Cenas e roupas vinculadas ao `archetype`, não à persona/página. Não setar `persona_id` no conteúdo novo.
- **D-15-04:** Tag `categoria de variedade` nas cenas (text vs select fica a critério do planner — ver Discretion).
- **D-15-05:** `dress_code` = escala 4 níveis: `casual` < `smart-casual` < `formal` < `black-tie`. MESMOS valores que `posting_slots.formality` vai usar na Phase 16.
- **D-15-06:** Roupas existentes classificadas por IA + revisão humana. Não é backfill cego.
- **D-15-07:** Alvo ~30 conta só cenas `status=active`. Triar as 160 inativas antes/junto de gerar novas.
- **D-15-08:** Gate obrigatório — lista de temas Weuker → Alex aprova → geração. Zero dado copiado.
- **D-15-09:** Híbrido: Claude gera via endpoints existentes `/api/generate-scenarios` e `/api/generate-outfits` (gpt-4o-mini). Detalhes de pipeline ficam pro planner.

### Claude's Discretion

- Schema `categoria de variedade`: text flexível vs select — Phase 13 usou text flexível para campos "forward-looking"; select para conjunto fechado estável. `dress_code` é candidato natural a select (4 valores fechados). `categoria de variedade` é text (lista de valores cresce conforme catálogo expande).
- Pipeline de geração: script Node vs UI archetype-por-archetype, tamanho das bateladas, apresentação dos dúbios de `dress_code` para revisão.
- Como steerar o prompt de `generate-scenarios` para cobrir lista de variedade + equilibrar buckets.
- Estratégia de triagem das 160 inativas.

### Deferred Ideas (OUT OF SCOPE)

- Filtro de roupa por formalidade no motor — Phase 16 (COH-04).
- Anti-repetição cena+roupa — Phase 16 (COH-05).
- Normalizar vocabulário `time_of_day`/`emotion_category` no banco — Phase 16.
- Tag "escopo universal vs profissão-específica" nas cenas — não adotada.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Descrição | Suporte de Pesquisa |
|----|-----------|---------------------|
| CAT-01 | Cada archetype com ~30 cenas cobrindo a lista de variedade | Déficit medido (20 por archetype). Steer do SCENARIO_SYSTEM_PROMPT documentado na seção AI Pipeline. |
| CAT-02 | Distribuição equilibrada pelos buckets — todo archetype com cena de manhã, tarde e noite | Gaps medidos: 3 archetypes sem manhã. Novo conteúdo guiado pelos valores D-14-01. |
| CAT-03 | Cada archetype com ~15 roupas | Déficit medido: 10 por archetype (todos em 5 ativas hoje). |
| CAT-04 | Campo `dress_code` adicionado + roupas existentes classificadas | Migration shape especificada. Fluxo de classificação IA + revisão humana documentado. |
| CAT-05 | Catálogo Weuker consultado só como inspiração + gate de aprovação | Checkpoint autônomo: false especificado. Zero dado copiado. |
</phase_requirements>

---

## Sumário

Esta é uma fase de **investimento em dados**, não de desenvolvimento de funcionalidades. O trabalho se divide em quatro trilhas: (1) schema — adicionar dois campos novos via pb_migrations-as-code; (2) triagem — avaliar 160 cenas inativas sem archetype para reativação + atribuição de archetype; (3) geração IA — produzir o volume restante até os pisos usando os endpoints existentes com prompts aprimorados; (4) classificação — atribuir `dress_code` às 55 roupas ativas existentes via IA + revisão humana.

**Estado atual medido em prod (2026-06-04):** 115 cenas ativas / 160 inativas / 275 total; 55 roupas ativas / 45 inativas / 100 total. Cada archetype tem exatamente 10 cenas ativas e 5 roupas ativas — distribuição uniforme, mas abaixo dos pisos (~30 e ~15). As 160 cenas inativas e 45 roupas inativas **não têm archetype** (campo vazio) — são o legado pré-Phase-10.

**Recomendação primária:** Sequenciar em 4 ondas: Wave 0 = migration + UI; Wave 1 = triagem das inativas (reativar as boas com archetype correto, atingindo ~15–20 ativas por archetype antes de gerar); Wave 2 = geração IA para fechar o gap até ~30 cenas / ~15 roupas; Wave 3 = classificação `dress_code` + revisão Alex.

---

## Mapa de Responsabilidade Arquitetural

| Capacidade | Tier Primário | Tier Secundário | Racional |
|------------|--------------|-----------------|----------|
| Schema `dress_code` + `categoria_variedade` | PocketBase (migration) | — | Campos são definidos no banco via pb_migrations-as-code |
| Geração IA de cenas/roupas | Express backend (server.js endpoints) | gpt-4o-mini (OpenAI) | Endpoints já existem; IA roda no server, não no cliente |
| Triagem das 160 inativas | PocketBase (PATCH via script) | UI Scenarios (revisão) | Atribuição em lote via script + validação humana na UI |
| Classificação `dress_code` das existentes | Script Node (gpt-4o-mini) | UI Outfits (revisão humana) | IA faz sugestão; Alex revisa dúbios na UI |
| Gate Weuker | Tarefa manual (checkpoint) | — | Aprovação humana obrigatória antes de qualquer geração baseada em inspiração externa |
| Campos novos nos forms (UI) | Frontend React (Scenarios.jsx, Outfits.jsx) | — | Campos `dress_code` select + `categoria_variedade` text entram nos formulários |

---

## Catálogo Atual — Medição ao Vivo (VERIFIED: prod pb.institutosintonia.com.br, 2026-06-04)

### Cenas ativas por archetype × bucket

> Fonte: query REST `filter=status='active'`, 115 registros, mapa D-14-01 aplicado.

```
archetype       manhã   tarde   fim-tarde  noite   TOTAL   DÉFICIT até ~30
─────────────────────────────────────────────────────────────────────────
rancheiro         3       2        3         2      10      ~20
magnata           0       3        4         3      10      ~20  ← sem manhã
capitao           3       1        5         1      10      ~20
medico            4       2        3         1      10      ~20
vinhateiro        0       4        2         4      10      ~20  ← sem manhã
escritor          2       3        2         3      10      ~20
bombeiro          1       2        4         3      10      ~20
chef              3       1        3         3      10      ~20
musico            0       2        3         5      10      ~20  ← sem manhã
carpinteiro       2       3        3         2      10      ~20
arquiteto         2       4        3         1      10      ~20
─────────────────────────────────────────────────────────────────────────
TOTAL           20      27       35        28     115
```

**Gap total de cenas:** ~110 novas cenas para atingir ~30 por archetype (antes da triagem das inativas, que pode reduzir esse número).

### Roupas ativas por archetype

> Fonte: query REST `filter=status='active'`, 55 registros.

```
archetype       ativas   déficit até ~15
─────────────────────────────────────────
rancheiro          5         10
magnata            5         10
capitao            5         10
medico             5         10
vinhateiro         5         10
escritor           5         10
bombeiro           5         10
chef               5         10
musico             5         10
carpinteiro        5         10
arquiteto          5         10
─────────────────────────────────────────
TOTAL             55        110
```

**Gap total de roupas:** 110 novas roupas para atingir ~15 por archetype (antes da triagem das 45 inativas).

### Conteúdo inativo — achado crítico

**Todas as 160 cenas inativas e 45 roupas inativas têm `archetype = ""` (campo vazio).** São o legado pré-Phase-10 (before a campanha de des-Weukerização). Os nomes/descrições são de qualidade cinematográfica adequada — Horse Stable, Ranch Bonfire Night, Penthouse Morning, Yacht Interior Cabin, etc. — mas precisam de atribuição de archetype manual/assistida por IA.

Distribuição `time_of_day` das 160 inativas: afternoon 47 / night 41 / morning 34 / sunset 30 / sunrise 8. A maioria é mapeável pelo D-14-01. Reativar + atribuir archetype pode eliminar grande parte do déficit sem geração IA adicional.

**Estratégia de triagem recomendada (D-15-07):** script que pede ao gpt-4o-mini para atribuir os 1–3 archetypes mais compatíveis com cada cena inativa, baseado no nome + descrição. Alex revisa via UI Scenarios antes de ativar. As "ruins" (incoerentes, muito genéricas, sem qualidade) ficam inativas.

---

## Schema Migration

### Campos novos

**`dress_code` em `outfits`** — conjunto fechado, 4 valores fixos, correspondência direta com `posting_slots.formality` (Phase 16). Usar `SelectField` [VERIFIED: migration `1700000002_add_archetype.js` mostra o padrão `fields.add(new SelectField(...))`].

```js
// Em coleção EXISTENTE — usar .fields.add(new SelectField(...))
// NÃO usar objetos planos em fields: [] (funciona só em Collection nova)
col.fields.add(new SelectField({
  name: "dress_code",
  required: false,  // CRÍTICO: registros existentes não têm valor
  values: ["casual", "smart-casual", "formal", "black-tie"],
  maxSelect: 1,
}))
```

**`categoria_variedade` em `scenarios`** — conjunto aberto e evolutivo (novos temas podem emergir). Usar `TextField` simples [ASSUMED: padrão de campos "forward-looking" text flexível — Phase 13 usou text para `time_bucket`/`formality`].

```js
col.fields.add(new TextField({
  name: "categoria_variedade",
  required: false,
  max: 128,
}))
```

### Próximo arquivo de migration

**Nome:** `1700000008_catalog_expansion_fields.js`
(O último migration existente é `1700000007_seed_posting_slots.js` — próximo timestamp lógico é `1700000008`.)

### Padrão canônico para coleções existentes [VERIFIED: `1700000002_add_archetype.js`]

```js
migrate((app) => {
  // Para CADA coleção alvo:
  const col = app.findCollectionByNameOrId("outfits")
  if (col.fields.getByName("dress_code")) return  // idempotente
  col.fields.add(new SelectField({
    name: "dress_code",
    required: false,
    values: ["casual", "smart-casual", "formal", "black-tie"],
    maxSelect: 1,
  }))
  app.save(col)
}, (app) => {
  // Down:
  const col = app.findCollectionByNameOrId("outfits")
  col.fields.removeByName("dress_code")
  app.save(col)
})
```

**Gotcha de JSVM [VERIFIED: memória pocketbase_jsvm_field_objects + `1700000000_initial_schema.js` comentário L36-41]:**
- Coleções **novas**: usar objetos planos `{ name, type, ... }` em `fields: []`.
- Coleções **existentes**: usar `col.fields.add(new SelectField(...))` — o padrão `.fields.add()` sobrevive ao Goja→Go round-trip.
- **Nunca** aninhar `new TextField()` dentro de `fields: []` de uma `new Collection()` — são silenciosamente descartados.

### Alinhamento Phase 16 (D-15-05)

`posting_slots.formality` foi criado como `type: "text", max: 64` em `1700000006_posting_slots.js` linha 53, com comentário "forward Phase 16". A Phase 16 vai converter esse campo para select com os mesmos 4 valores. `dress_code` em `outfits` já entra como select com os 4 valores canônicos — os valores casam exatamente.

---

## Pipeline de Geração IA

### Estado atual dos endpoints [VERIFIED: `/home/alex/projects/prompt-factory/api/server.js`]

| Endpoint | Modelo | Temp | Output | O que falta |
|----------|--------|------|--------|-------------|
| `POST /api/generate-scenarios` | gpt-4o-mini | 0.9 | `[{scenario_name, scenario_description, environment_type, time_of_day, visual_mood}]` | Não força lista de variedade (D-15-01); não força balanço de bucket (D-15-02); não emite `categoria_variedade` |
| `POST /api/generate-outfits` | gpt-4o-mini | 0.9 | `[{outfit_code, outfit_description, color_palette, style}]` | Não emite `dress_code` |

**Precificação gpt-4o-mini [VERIFIED: server.js linha 246]:** $0.15/M tokens input, $0.60/M tokens output.

### Modificações necessárias no SCENARIO_SYSTEM_PROMPT

Adicionar ao system prompt:

1. **Lista de variedade obrigatória** (D-15-01): incluir os temas alvo da lista CAT-01 no system prompt, com a instrução "cobrir estes temas ao longo das gerações, priorizando coerência com o arquétipo".
2. **Balanço de bucket** (D-15-02): o user prompt deve especificar quantas cenas de cada `time_of_day` gerar naquela batelada — ex.: `{"sunrise": 2, "morning": 2, "afternoon": 2, "sunset": 2}` — para garantir cobertura de manhã nos archetypes deficitários.
3. **Campo `categoria_variedade`** (D-15-04): adicionar ao schema de saída JSON: `"categoria_variedade": "tema da lista (ex: carro, hotel, lago)"`.
4. **Vocabulário de `time_of_day`** (D-14-01): fixar os valores válidos no prompt — `sunrise`, `morning`, `midday`, `afternoon`, `sunset`, `dusk`, `golden hour`, `twilight`, `early evening`, `evening`, `night` — para que o motor da Phase 14 os mapeie corretamente.

### Modificações necessárias no OUTFIT_SYSTEM_PROMPT

Adicionar ao output JSON: `"dress_code": "casual|smart-casual|formal|black-tie"` com instrução de classificar conforme o estilo descrito.

### Script de geração batch vs UI "Gerar com IA"

**Recomendação: script Node autônomo para a geração em massa (D-15-09).**

Razões:
- 11 archetypes × múltiplas bateladas = ~33+ chamadas de cenários + ~20 de roupas. Fazer pela UI manualmente = ~50+ cliques com espaço para erro.
- O script pode emitir `categoria_variedade` e `dress_code` diretamente sem depender de campos novos na UI estar disponíveis primeiro.
- O script pode aplicar o steer de bucket por batelada de forma precisa.
- Uso do endpoint existente (não duplica a lógica de geração): `fetch('http://localhost:3050/api/generate-scenarios', ...)` — ou contra o host de prod diretamente.

**O script deve:**
1. Ler o catálogo atual do PB para calcular déficits e construir a lista de `existingScenarios`.
2. Fazer chamadas por archetype com bucket target especificado.
3. Salvar diretamente no PB via SDK (não via `storage.js` do frontend — script Node usa `PocketBase` SDK diretamente).
4. Logar custo estimado por archetype.

### Estimativa de custo

```
Cenários (script):  ~33 chamadas × {~600 in / ~1200 out tokens} ≈ $0.027
Roupas (script):    ~20 chamadas × {~400 in / ~900 out tokens}  ≈ $0.009
Classificação dress_code: ~12 chamadas batch-5 × {~250 in / ~50 out} ≈ $0.001
Triagem inativas:   ~40 chamadas batch-4 × {~400 in / ~150 out}     ≈ $0.004
─────────────────────────────────────────────────────────────────────────────
Total estimado: ~$0.04   |   Upper bound (2×): ~$0.08
```

Custo negligível — o gargalo é tempo de curadoria humana, não custo de API.

---

## Triagem das Inativas (D-15-07)

### Achado crítico

**160 cenas inativas, 45 roupas inativas — todas com `archetype = ""`.** São o legado pré-Phase-10 criado antes do modelo de pool por archetype existir. Qualidade das descrições é adequada (verificado por amostragem). Os nomes incluem: Horse Stable, Ranch Bonfire Night, Penthouse Morning, Yacht Interior Cabin, Jet Boarding Stairs, Mansion Pool, Golf Cart Path, Boxing Ring Gym — conteúdo reutilizável nos archetypes corretos.

### Estratégia recomendada: script de atribuição assistida por IA

1. Script lê todas as inativas (nome + descrição + `time_of_day`).
2. Para cada cena, pede ao gpt-4o-mini: "dado este cenário, quais 1–3 archetypes dos 11 (rancheiro, magnata, capitao, medico, vinhateiro, escritor, bombeiro, chef, musico, carpinteiro, arquiteto) são compatíveis? Responda JSON: `{archetype: string|null, score: 'high'|'medium'|'low', reason: string}`".
3. Script gera um CSV/JSON de sugestões com score.
4. **Gate humano:** Alex revisa os `score: 'low'` (deixar inativo) e confirma os `score: 'high'` (pode aceitar em batch). `score: 'medium'` Alex revisa caso a caso.
5. Script aplica `PATCH status=active + archetype=<confirmado>` para os aprovados.

**Impacto potencial:** se ~50% das 160 inativas forem reativadas com archetype, cada archetype ganha ~7 cenas adicionais — reduzindo o déficit de ~20 para ~13 (a ser completado por geração IA).

### Triage de roupas inativas

45 roupas sem archetype. Amostragem mostra qualidade OK (O01..O05 são looks genéricos masculinos adequados para vários archetypes). Mesma estratégia de atribuição IA + gate humano.

---

## Classificação `dress_code` das Existentes (D-15-06)

### Fluxo recomendado

55 roupas ativas, todas sem `dress_code` (campo não existe ainda — criado pela migration desta fase).

**Script de classificação:**
1. Lê todas as roupas ativas do PB (`outfit_description` + `style`).
2. Chama gpt-4o-mini em batch (5 por chamada): "classifique cada look em casual / smart-casual / formal / black-tie. Responda JSON: `[{id, dress_code, confidence: 'high'|'medium'|'low', reason}]`".
3. Salva os `confidence: 'high'` diretamente no PB.
4. Marca os `confidence: 'medium'|'low'` com um flag temporário `needs_review=true` (ou um comentário num CSV) para revisão na UI.

**UI Outfits.jsx** precisará do campo `dress_code` no form (select: casual / smart-casual / formal / black-tie). O planner deve incluir esse campo no form para que Alex possa revisar e corrigir as sugestões dúbias.

**Referência de valores:**
- `casual` — camiseta, camisa aberta, look de fazenda, surf, diário
- `smart-casual` — camisa social casual, blazer sem gravata, look de jantar informal
- `formal` — terno completo, smoking, camisa+gravata
- `black-tie` — traje de gala, smoking preto, suit escuro com laço

---

## Gate Weuker (CAT-05, D-15-08)

### Fluxo obrigatório

O CONTEXT.md é categórico: zero dado copiado ou misturado. O gate deve ser uma tarefa com `autonomous: false` no plano.

**Estrutura da tarefa gate:**

```
Tarefa: "Extrair lista de temas do catálogo Weuker para aprovação"
autonomous: false (checkpoint:human-approve)
Ação: Claude lê catálogo Weuker e extrai APENAS categorias/temas
      (ex.: "usa cenas de iate", "tem cenários de polo", "usa muita fazenda")
      — NUNCA names, descriptions, or data
Output: lista de temas em Markdown para aprovação do Alex
Gate: Alex revisa e aprova/rejeita cada tema
Pós-aprovação: IA gera conteúdo ORIGINAL baseado nos temas aprovados
```

**Só depois da aprovação explícita do Alex** o script de geração pode incluir os temas aprovados no steer do SCENARIO_SYSTEM_PROMPT.

---

## Campos Novos nas UIs

### Scenarios.jsx

Adicionar ao modal de edição:
- Campo `categoria_variedade`: `<input type="text" placeholder="ex: carro, lago, fazenda">` — texto livre (select não — conjunto aberto).
- O `emptyForm` precisa incluir `categoria_variedade: ''`.
- O card de exibição pode mostrar a tag se preenchida.

Nota: o modal de "Gerar com IA" da UI pode ser expandido para selecionar `time_of_day` alvo por batelada (steer de bucket) — mas o script externo é mais confiável para a geração em massa.

### Outfits.jsx

Adicionar ao form:
- Campo `dress_code`: `<select>` com opções `casual / smart-casual / formal / black-tie` + opção em branco.
- O `emptyForm` precisa incluir `dress_code: ''`.

---

## Sequenciamento de Ondas

O planner deve sequenciar assim (recomendação, não decisão travada):

```
Wave 0 — Schema + UI (desbloqueante)
  ├── 1700000008_catalog_expansion_fields.js → aplica em prod
  ├── Outfits.jsx: campo dress_code no form
  └── Scenarios.jsx: campo categoria_variedade no form

Wave 1 — Triagem das inativas (reduz o déficit sem gerar)
  ├── Script: classify-inactive-scenarios.js (IA sugere archetype)
  ├── Gate: Alex revisa sugestões (checkpoint:human-approve)
  └── Script: apply-triage.js (PATCH status=active + archetype nos aprovados)

Wave 2 — Gate Weuker (CAT-05)
  └── Tarefa manual: Alex inspeciona catálogo Weuker → lista de temas
      checkpoint:human-approve → lista aprovada

Wave 3 — Geração IA de cenas + roupas (fecha déficit pós-triagem)
  ├── Script: generate-scenarios-batch.js (usa /api/generate-scenarios com steer)
  └── Script: generate-outfits-batch.js (usa /api/generate-outfits com dress_code)

Wave 4 — Classificação dress_code das existentes
  ├── Script: classify-dress-code.js (gpt-4o-mini, 5 por batelada)
  └── Gate: Alex revisa os confidence: medium/low na UI Outfits
```

**Dependência crítica:** Wave 0 (migration `dress_code`) deve estar em prod antes de Wave 3 gerar roupas com `dress_code` e Wave 4 classificar as existentes.

---

## Padrões Estabelecidos

### Padrão de migration de campo em coleção existente [VERIFIED]

```js
// Fonte: 1700000002_add_archetype.js (Phase 10)
migrate((app) => {
  const col = app.findCollectionByNameOrId("outfits")
  if (col.fields.getByName("dress_code")) return  // idempotente
  col.fields.add(new SelectField({
    name: "dress_code",
    required: false,  // CRÍTICO para registros existentes
    values: ["casual", "smart-casual", "formal", "black-tie"],
    maxSelect: 1,
  }))
  app.save(col)
}, (app) => {
  const col = app.findCollectionByNameOrId("outfits")
  col.fields.removeByName("dress_code")
  app.save(col)
})
```

### Padrão de deploy de migration [VERIFIED: fases anteriores]

```bash
# docker cp + restart no container prod
docker cp 1700000008_catalog_expansion_fields.js <container>:/app/pb_data/migrations/
docker restart <container>
# PB aplica automaticamente ao reiniciar
```

### Padrão de script Node com PB SDK [VERIFIED: scripts anteriores do projeto]

```js
import PocketBase from 'pocketbase'
const pb = new PocketBase('https://pb.institutosintonia.com.br')
await pb.collection('_superusers').authWithPassword(email, pass)
// ou: await pb.collection('users').authWithPassword(email, pass)
const records = await pb.collection('scenarios').getFullList({ filter: "status='inactive'" })
```

### UI "Gerar com IA" atual [VERIFIED: Scenarios.jsx linha 102-146]

O modal atual envia para `/api/generate-scenarios` com `{ quantity, archetype, existingScenarios }`. O retorno é `{ scenarios: [...], usage: {...} }`. Os campos mapeados para o PB são: `scenario_code`, `scenario_name`, `scenario_description`, `environment_type`, `time_of_day`, `visual_mood`, `archetype`, `status`. Para incluir `categoria_variedade`, basta adicionar ao mapeamento em linha 121-131.

---

## Armadilhas Comuns

### Armadilha 1: Gerar `time_of_day` fora do vocabulário D-14-01

**O que dá errado:** gpt-4o-mini inventa valores como `late afternoon`, `dawn`, `dusk and evening` — que não existem no mapa `TIME_OF_DAY_TO_BUCKET` do promptEngine.js. Cenas com `time_of_day` não mapeado são tratadas como "sem bucket" (D-14-04) e caem no fallback — não preenchem os gaps de manhã.

**Como evitar:** incluir no SCENARIO_SYSTEM_PROMPT a lista explícita dos 11 valores válidos: `sunrise`, `morning`, `midday`, `afternoon`, `sunset`, `dusk`, `golden hour`, `twilight`, `early evening`, `evening`, `night`. Validar no script de geração e rejeitar/corrigir qualquer valor fora da lista.

### Armadilha 2: Escalar `new SelectField()` dentro de `fields:[]` em `new Collection()`

**O que dá errado:** silenciosamente descartado pelo Goja→Go round-trip. O campo não aparece na coleção criada.

**Como evitar:** para coleções existentes, sempre usar `.fields.add(new SelectField(...))`. Para coleções novas, usar objetos planos `{ name: "...", type: "select", ... }`. [VERIFIED: `1700000000_initial_schema.js` comentário + memória `pocketbase_jsvm_field_objects`]

### Armadilha 3: Reativar cenas inativas sem atribuir `archetype`

**O que dá errado:** a cena fica ativa mas com `archetype = ""`. O motor filtra por `s.archetype === persona.archetype` — a cena nunca é selecionada. O pool ativo cresce no banco mas não na geração.

**Como evitar:** o script de triagem deve atribuir `archetype` ao mesmo tempo que seta `status=active`. Validar antes da ativação com `if (!archetype) throw`.

### Armadilha 4: Classificar `dress_code` antes da migration estar em prod

**O que dá errado:** o PATCH de `dress_code` no PB retorna 400 ("unknown field") ou é silenciosamente ignorado.

**Como evitar:** Wave 0 (migration) deve ser verificada com `curl .../api/collections/outfits` confirmando o campo antes de qualquer script de classificação rodar.

### Armadilha 5: Misturar dados do Weuker

**O que dá errado:** cenas/roupas com conteúdo copiado ou adaptado do catálogo do Weuker violam a regra de operações isoladas (CLAUDE.md + CAT-05) e comprometem a originalidade.

**Como evitar:** gate obrigatório (D-15-08) + tarefa `autonomous: false`. O script de geração não deve ter acesso ao conteúdo textual do Weuker — só à lista de temas aprovados pelo Alex.

---

## Não Reinventar

| Problema | Não Construir | Usar | Por Quê |
|----------|--------------|------|---------|
| Geração de cenários | Novo endpoint/modelo | `/api/generate-scenarios` + gpt-4o-mini existente | Já testado em prod, inclui `guideSection` do competitor-style-guide |
| Geração de roupas | Novo endpoint | `/api/generate-outfits` + gpt-4o-mini existente | Idem — system prompt em inglês já correto |
| Classificação dress_code | Heurística de regex/palavras-chave | gpt-4o-mini com os 4 rótulos | Classificação semântica (formalidade) não é determinística por regex |
| Deploy de migration | Push manual de SQL | `docker cp + restart` padrão do projeto | Padrão estabelecido e validado em Phases 10, 13, 14 |
| Atribuição de archetype para inativas | Manual (160 registros) | Script IA + gate humano | Volume torna triagem 100% manual inviável |

---

## Inventário de Estado em Runtime

> Fase de adição de campos + geração de dados — não é rename/refactor. A única mudança de estado relevante é o schema.

| Categoria | Itens Encontrados | Ação Necessária |
|-----------|------------------|-----------------|
| Schema PocketBase | `outfits` sem `dress_code`; `scenarios` sem `categoria_variedade` | Migration `1700000008` em prod |
| Dados armazenados | 160 cenas inativas + 45 roupas inativas sem archetype | Script de triagem + gate humano |
| Dados armazenados | 55 roupas ativas sem `dress_code` | Script de classificação + revisão Alex |
| Live service config | Endpoints `/api/generate-scenarios` e `/api/generate-outfits` no Express em prod | Modificar system prompts (code edit no repo `prompt-factory`) |
| OS / registered state | Nenhum — sem pm2/scheduler novo | Nenhum |
| Secrets/env vars | `OPENAI_API_KEY` já configurado no container Express | Nenhum |
| Build artifacts | Nenhum relevante | Nenhum |

---

## Disponibilidade de Ambiente

| Dependência | Requerida por | Disponível | Versão | Fallback |
|-------------|--------------|------------|--------|----------|
| PocketBase prod (`pb.institutosintonia.com.br`) | Migration, dados, scripts | ✓ | 0.38.x | — |
| Express prod (`prompt-factory.institutosintonia.com.br`) | Endpoints de geração | ✓ | em prod | Script local na porta 3050 |
| OpenAI gpt-4o-mini | Geração + classificação | ✓ (OPENAI_API_KEY no container) | gpt-4o-mini | — |
| SSH druska | Deploy da migration | ✓ (passwordless) | — | Coolify restart via API |
| PocketBase SDK (npm) | Scripts Node | ✓ | ^0.27.0 | — |

---

## Perguntas em Aberto (RESOLVED)

1. **Quantas das 160 inativas o Alex quer reativar?**
   - O que sabemos: todas são legado sem archetype; qualidade OK por amostragem; volume grande (~160).
   - Gap: não sabemos qual % Alex considera "boa o suficiente" para reativar.
   - Recomendação: script de triagem IA gera score + lista; Alex decide o threshold na revisão.
   - **RESOLVED:** Alex decide o threshold no gate humano de triagem (15-02); o script gera score + lista, Alex aprova.

2. **Deve haver um `categoria_variedade` fixo (select) ou livre (text)?**
   - O que sabemos: D-15-04 diz "text vs select fica a critério do planner". Phase 13 usou text para campos "forward-looking".
   - Gap: se a Phase 16 precisar filtrar por `categoria_variedade`, select seria melhor.
   - Recomendação: text flexível agora — consistente com o padrão da Phase 13; pode ser migrado para select quando o vocabulário estabilizar.
   - **RESOLVED:** text flexível (consistente com o padrão Phase 13 para campos forward-looking); implementado como TextField em 15-01.

3. **O script de geração batch deve rodar localmente ou contra prod diretamente?**
   - O que sabemos: o endpoint `/api/generate-scenarios` existe em prod; o script pode chamar diretamente via HTTPS.
   - Recomendação: chamar prod diretamente e salvar no PB prod. Evita setup de ambiente local que pode divergir.
   - **RESOLVED:** chama os endpoints de prod diretamente via HTTPS e grava no PB prod (15-04); evita divergência de ambiente local.

---

## Segurança

> `security_enforcement` não está explicitamente `false` no config.json — incluído.

| Categoria ASVS | Aplica | Controle |
|----------------|--------|---------|
| V5 Input Validation | Sim | Scripts validam `time_of_day` contra lista D-14-01; `dress_code` contra os 4 valores antes de PATCH |
| V4 Access Control | Sim | Scripts autenticam como superuser/admin; API rules do PB (admin-only para write em `scenarios`/`outfits`) já configuradas na Phase 5 |
| V2 Authentication | Não (scripts internos, não novo fluxo de auth) | — |
| V6 Cryptography | Não (sem novos dados sensíveis) | — |

| Padrão de Ameaça | STRIDE | Mitigação |
|-----------------|--------|-----------|
| Script de geração vaza dados do Weuker | Information Disclosure | Gate `autonomous: false` antes de qualquer geração inspirada em Weuker; scripts não leem catálogo do Weuker diretamente |
| Credenciais PB hardcoded em scripts | Disclosure | Usar `.env` + gitignore (padrão estabelecido nos scripts existentes do projeto) |
| Ativação em lote de inativas sem revisão | Tampering | Gate humano obrigatório no fluxo de triagem antes de qualquer PATCH em massa |

---

## Fontes

### Primárias (HIGH)

- `pb.institutosintonia.com.br` REST API — medição ao vivo (2026-06-04): 115 cenas ativas, 55 roupas ativas, distribuição por archetype×bucket
- `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` — padrão canônico de migration de campo em coleção existente
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — gotcha JSVM field objects documentado no cabeçalho
- `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` — campo `formality` (text, L53) que `dress_code` deve casar
- `/home/alex/projects/prompt-factory/api/server.js` — endpoints `/api/generate-scenarios` (L217), `/api/generate-outfits` (L257), system prompts, modelo gpt-4o-mini, pricing (L246)
- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — ARCHETYPES (L11), emptyForm (L16), modal de edição (L255+), flow de geração IA (L102-146)
- `/home/alex/projects/prompt-factory/src/pages/Outfits.jsx` — emptyForm (L15), fluxo de geração de roupas
- `.planning/phases/14-time-of-day-coherence-scene-slot/14-CONTEXT.md` §Research Findings — tabela archetype×bucket, mapa D-14-01

### Secundárias (MEDIUM)

- Memória `pocketbase_jsvm_field_objects` — confirmação do gotcha `new SelectField()` em `fields:[]`
- Memória `coollabsio_pocketbase_data_dir` — confirma path `/app/pb_data/migrations/` para docker cp

---

## Metadados

**Breakdown de confiança:**
- Catálogo atual (contagens): HIGH — medido diretamente via API em prod
- Schema migration: HIGH — lido dos arquivos existentes no repo
- Pipeline IA (endpoints): HIGH — lido do server.js
- Estimativa de custo: MEDIUM — calculado com tokens estimados; real pode variar ±50%
- Estratégia de triagem das inativas: MEDIUM — baseado em amostragem de 10 registros; qualidade do conjunto completo é [ASSUMED]

**Pesquisa feita em:** 2026-06-04
**Válida até:** 60 dias (dados ao vivo; schema estável; endpoints não mudam entre fases)

---

## Log de Premissas

| # | Premissa | Seção | Risco se Errada |
|---|----------|-------|-----------------|
| A1 | A qualidade geral das 160 cenas inativas é adequada para reuso (inferido de amostra de 10) | Triagem das Inativas | Se a maioria for de baixa qualidade, a triagem gera pouco valor e mais geração IA é necessária |
| A2 | `campo categoria_variedade` como text flexível é o padrão correto (Phase 13 usou text para campos "forward-looking") | Schema Migration | Se Phase 16 precisar filtrar por esse campo, um select teria sido melhor |
| A3 | O endpoint `/api/generate-scenarios` em prod aceita steer de bucket via user prompt sem modificação no backend | Pipeline IA | Se o sistema prompt resistir ao steer, pode precisar de ajuste no backend do Express |
