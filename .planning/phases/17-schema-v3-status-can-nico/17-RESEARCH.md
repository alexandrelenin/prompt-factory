/// <reference path="research" />
# Phase 17: Schema v3 + Status Canônico — Research

**Researched:** 2026-06-11
**Domain:** PocketBase JSVM migrations — schema expansion + data backfill
**Confidence:** HIGH

---

## Summary

Phase 17 é de infra pura: adiciona 8 campos novos em 4 collections e consolida o enum de status de `generated_prompts`. Todos os campos novos são opcionais (`required: false`) — prática obrigatória para não quebrar os 780 registros existentes. O banco em produção está num estado mais simples do que os docs legados sugerem: **todos os 780 prompts têm status `generated`**, não existem valores legados `draft`/`approved`/`used`/`rejected` na base de dados. O enum atual declara apenas `[generated, video_ready, posted]`; precisa acrescentar `rejected` e remover a incompatibilidade com o frontend (que ainda usa `draft`/`approved`/`used` como opções de UI).

**Recomendação central:** 3 arquivos de migration sequenciais (schema, status enum, backfill), timestamp `1700000011`/`12`/`13`, seguindo o idioma de idempotência já estabelecido no repositório.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PROD-02 | Campo `copied_for_flow_at` (datetime nullable) em `generated_prompts` | Additive field, safe — DateField with `required: false` |
| PROD-04 | Status canônico em `generated_prompts` — unify enum, migrate legacy values | Prod has 0 legacy values; only need to add `rejected` to enum |
| SPK-01 (campos) | `last_used_at` (datetime nullable) + `use_count` (number) em `speeches` | Additive fields, safe |
| SPK-02 | Backfill `use_count`/`last_used_at` a partir do histórico de `generated_prompts.speech_id` | All 780 prompts have speech_id set; backfill is bounded |
| SPK-05 | Campo `cta_type` (select) em `speeches` | Additive SelectField |
| VAR-01 | Campo `scenario_type` (select) em `scenarios` | Additive SelectField |
| VAR-05 | Campo `camera_type` (select) em `technical_specs` | Additive SelectField |
| VAR-06 (campo) | Campo `caption` em `generated_prompts` | Additive TextField |
</phase_requirements>

---

## Prod State — Verified [VERIFIED: REST API query 2026-06-11]

Esta é a investigação crítica que resolve a contradição aparente entre docs e realidade.

### generated_prompts — estado em produção [VERIFIED]

| Métrica | Valor |
|---------|-------|
| Total de registros | 780 |
| Registros com `status = 'generated'` | **780 (100%)** |
| Registros com `status = 'video_ready'` | 0 |
| Registros com `status = 'posted'` | 0 |
| Registros com `status = 'draft'` | 0 |
| Registros com `status = 'approved'` | 0 |
| Registros com `status = 'used'` | 0 |
| Registros com `status = 'rejected'` | 0 |
| Registros com `speech_id` preenchido | **780 (100%)** |

**Conclusão:** Não há dados legados para migrar. O enum atual é `[generated, video_ready, posted]`. A migration de status precisa apenas **acrescentar `rejected`** — nenhum dado existente precisa ser remapeado.

### Campos em cada collection [VERIFIED]

**generated_prompts — campos atuais:**
`id, page_id, persona_id, scenario_id, speech_id, outfit_id, technical_id, final_prompt, production_date, post_slot, status (select: generated/video_ready/posted), used_at, notes, owner, legacy_id`

**Campos faltantes para Phase 17:** `copied_for_flow_at`, `caption`

**speeches — campos atuais:**
`id, speech_code, speech_text, language, emotion_category, intensity_level, engagement_goal, target_audience, status (text), owner, legacy_id, archetype (select)`

**Campos faltantes para Phase 17:** `last_used_at`, `use_count`, `cta_type`

**scenarios — campos atuais:**
`id, scenario_code, scenario_name, scenario_description, persona_id, environment_type, time_of_day, visual_mood, status (text), legacy_id, archetype (select), categoria_variedade (text)`

**Campos faltantes para Phase 17:** `scenario_type`

**technical_specs — campos atuais:**
`id, name, technical_text, status (text), owner, legacy_id`

**Campos faltantes para Phase 17:** `camera_type`

### Tamanhos de collection para sizing da backfill [VERIFIED]

| Collection | Total de registros |
|------------|-------------------|
| speeches | 2.177 |
| scenarios | 531 |
| technical_specs | 4 |
| generated_prompts | 780 |

---

## Estado Atual do Frontend — Implicações [VERIFIED: código-fonte]

O frontend tem **duas visões divergentes** de status que precisam ser reconciliadas:

**`GeneratedPrompts.jsx`** usa: `draft`, `generated`, `approved`, `used`, `rejected`
**`ProductionQueue.jsx`** usa: `generated`, `video_ready`, `posted`
**`ProductionCalendar.jsx`** usa: `generated`, `video_ready`, `posted`, e `used` (legacy)

O enum canônico conforme DECISIONS.md §7 é: `generated → video_ready → posted + rejected`

A Phase 17 só mexe no schema PB. A atualização do frontend para usar o enum canônico (remover `draft`/`approved`/`used`, adicionar `rejected`, alinhar `GeneratedPrompts.jsx` com `ProductionQueue.jsx`) é responsabilidade da Phase 18 (PROD-04 frontend side). A migration de Phase 17 deve apenas adicionar `rejected` ao enum do PB — sem remover nenhum valor existente enquanto o frontend antigo ainda roda.

**Importante:** remover `draft`, `approved` ou `used` do enum **antes** de a Phase 18 estar em prod quebraria o seletor de `GeneratedPrompts.jsx` para qualquer prompt cujo status fosse desses valores. Como 100% dos prompts são `generated`, a remoção é tecnicamente segura neste momento, mas a ordem de operações mais segura é: Phase 17 **adiciona** `rejected`, Phase 18 **remove** os valores obsoletos do enum e atualiza o frontend. Esta pesquisa recomenda esta abordagem conservadora.

---

## Idioma de Idempotência do Repositório [VERIFIED: código-fonte]

Todos os migrations do repo usam o mesmo padrão:

```javascript
const col = app.findCollectionByNameOrId("nome_da_collection");
if (col.fields.getByName("nome_do_campo")) {
  console.log(`[migration ${MID}] campo já presente — skipping`);
} else {
  col.fields.add(new XField({ name: "nome_do_campo", required: false, /* ... */ }));
  app.save(col);
}
```

Para dados (backfill), o padrão do repositório é skip-if-already-set:

```javascript
const current = rec.get("campo");
if (current) {
  // já preenchido — não sobrescrever
  continue;
}
rec.set("campo", valor);
app.save(rec);
```

**Regra de ouro:** `required: false` em todo campo novo em collection existente — obrigatório para não falhar na validação dos registros existentes que não têm o campo.

---

## Mecânica de Expansão de SelectField em PB v0.38 [VERIFIED: código-fonte + ASSUMED: documentação JSVM]

Para adicionar um valor a um SelectField **existente** em uma collection existente, o padrão correto é:

```javascript
const col = app.findCollectionByNameOrId("generated_prompts");
const statusField = col.fields.getByName("status");
// statusField é um SelectField existente
// Verificar se o valor já está presente (idempotência)
if (!statusField.values.includes("rejected")) {
  statusField.values.push("rejected");
  app.save(col);
}
```

**Pergunta crítica:** expandir o array `values` de um SelectField existente faz o PB rejeitar registros que já têm valores presentes no array novo? **Não** — o PB só valida os registros no momento de escrita/update. Registros existentes com valores `generated`/`video_ready`/`posted` não são re-validados. A expansão é segura.

**Ordem de operações para PROD-04:**
1. Adicionar `rejected` ao `.values` do SelectField existente.
2. Não remover valores antigos nesta fase (deixar para Phase 18 junto com atualização do frontend).

**Remover** um valor de `values` de um SelectField que tem registros com esse valor causaria estado inconsistente: os registros existentes teriam um valor que não está mais no enum. O PB não bloqueia nem migra automaticamente — o registro fica com valor "orphan". Por isso, a remoção dos valores obsoletos (`draft`, `approved`, `used`) fica para a Phase 18 quando o frontend já não os usa.

---

## Especificações de Campo por Requisito [VERIFIED: baseado em padrões do repositório]

### PROD-02: `copied_for_flow_at` em `generated_prompts`

```javascript
collection.fields.add(new DateField({
  name: "copied_for_flow_at",
  required: false,   // CRITICAL: nullable datetime
}));
```

**Por que DateField?** PocketBase v0.38 usa `DateField` para campos datetime. Armazena como `"2026-06-11 10:00:00.000Z"`. O SDK JS retorna string ISO; `null` é representado como string vazia `""`.

### PROD-04: Adicionar `rejected` ao enum de status em `generated_prompts`

```javascript
const col = app.findCollectionByNameOrId("generated_prompts");
const statusField = col.fields.getByName("status");
if (!statusField.values.includes("rejected")) {
  statusField.values.push("rejected");
  app.save(col);
  console.log(`[migration ${MID}] 'rejected' added to status enum`);
} else {
  console.log(`[migration ${MID}] 'rejected' already in enum — skipping`);
}
```

### VAR-06: `caption` em `generated_prompts`

```javascript
collection.fields.add(new TextField({
  name: "caption",
  required: false,
  max: 4000,
}));
```

### SPK-01: `last_used_at` + `use_count` em `speeches`

```javascript
col.fields.add(new DateField({
  name: "last_used_at",
  required: false,
}));

col.fields.add(new NumberField({
  name: "use_count",
  required: false,
  min: 0,
}));
```

**Nota:** `use_count` com `required: false` e sem `default` — o PB armazena como `0` em registros novos (comportamento padrão para NumberField), mas registros existentes ficarão com `0` após a migration. O backfill (SPK-02) vai corrigi-los.

### SPK-05: `cta_type` em `speeches`

Valores conforme DECISIONS.md §3: `pergunta_ab`, `opiniao_direta`, `experiencia`, `desafio`

```javascript
col.fields.add(new SelectField({
  name: "cta_type",
  required: false,
  values: ["pergunta_ab", "opiniao_direta", "experiencia", "desafio"],
  maxSelect: 1,
}));
```

### VAR-01: `scenario_type` em `scenarios`

Valores conforme DECISIONS.md §4: `solo`, `situational_character`, `vehicle`, `movement`

```javascript
col.fields.add(new SelectField({
  name: "scenario_type",
  required: false,
  values: ["solo", "situational_character", "vehicle", "movement"],
  maxSelect: 1,
}));
```

### VAR-05: `camera_type` em `technical_specs`

Valores conforme DECISIONS.md §12: `standard`, `companion_daughter`, `dialogue`, `walk_movement`, `vehicle`

**Nota sobre valores:** os nomes no DECISIONS.md são "companion/daughter", "walk/movement", "vehicle". Barras não são permitidas como valores de select no PB — usar underscores. Valor canônico sugerido: `companion_daughter`, `walk_movement`. O planner pode optar por `companion`, `walk` se preferir mais curto; o importante é consistência com o que Phase 20 vai usar no engine.

```javascript
col.fields.add(new SelectField({
  name: "camera_type",
  required: false,
  values: ["standard", "companion_daughter", "dialogue", "walk_movement", "vehicle"],
  maxSelect: 1,
}));
```

---

## Algoritmo de Backfill SPK-02 [VERIFIED: dados prod + ASSUMED: JSVM API]

**Objetivo:** para cada speech que aparece em `generated_prompts.speech_id`, calcular:
- `use_count` = número de prompts que referenciam esse speech_id
- `last_used_at` = `created` do prompt mais recente que referencia esse speech_id

**Dados do prod:**
- 780 `generated_prompts`, todos com `speech_id` preenchido
- 2.177 `speeches` no total
- Número de speeches distintos referenciados é ≤ 780 (e provavelmente bem menor, dado que alguns speeches podem ter sido reutilizados)

**Algoritmo — funciona dentro do budget do JSVM:**

```javascript
migrate((app) => {
  // 1. Carrega todos os generated_prompts em memória
  //    Para 780 registros isso é totalmente seguro
  const prompts = app.findAllRecords("generated_prompts");

  // 2. Agrupa por speech_id
  const usageMap = {}; // { speechId: { count: N, lastCreated: "ISO string" } }
  for (const p of prompts) {
    const sid = p.get("speech_id");
    if (!sid) continue;
    if (!usageMap[sid]) {
      usageMap[sid] = { count: 0, lastCreated: "" };
    }
    usageMap[sid].count++;
    const created = p.get("created"); // "2026-06-05 10:00:00.000Z"
    if (!usageMap[sid].lastCreated || created > usageMap[sid].lastCreated) {
      usageMap[sid].lastCreated = created;
    }
  }

  // 3. Para cada speech referenciado, atualiza se use_count === 0 (idempotência)
  let updated = 0;
  for (const [speechId, data] of Object.entries(usageMap)) {
    let speech;
    try {
      speech = app.findRecordById("speeches", speechId);
    } catch (e) {
      // Speech pode ter sido deletado — skip silencioso
      continue;
    }
    
    const existingCount = speech.get("use_count") || 0;
    if (existingCount > 0) {
      // Já backfillado — skip (idempotência)
      continue;
    }
    
    speech.set("use_count", data.count);
    speech.set("last_used_at", data.lastCreated);
    app.save(speech);
    updated++;
  }
  
  console.log(`[migration ${MID}] backfill: ${updated} speeches atualizados`);
}, (app) => {
  // down: no-op — lossy (mesmo padrão de _normalize_emotion_category)
  console.log(`[migration ${MID}] down: no-op`);
});
```

**Gotchas:**
- `app.findAllRecords("generated_prompts")` carrega 780 objetos — safe, bem abaixo do limite de memória do JSVM.
- `speech.get("use_count") || 0` garante que `null`/`undefined`/`""` são tratados como `0`.
- `created` é o campo padrão PB (sempre preenchido). Usar `created` em vez de `production_date` porque `production_date` é a data de posting intencional (pode ser futura), enquanto `created` é quando o prompt foi de fato gerado — representa melhor o momento de "uso" da fala.
- A comparação de strings de data ISO funciona por ordenação lexicográfica desde que o formato seja consistente (`"YYYY-MM-DD HH:MM:SS.mmmZ"`).
- Speeches deletados: `app.findRecordById` lança exceção se não encontrar — tratar com `try/catch`.

---

## Arquitetura de Migrations Recomendada [VERIFIED: padrão do repo]

Phase 17 deve usar **3 arquivos de migration**, em ordem:

| Arquivo | Timestamp | Conteúdo |
|---------|-----------|---------|
| `1700000011_schema_v3_additive_fields.js` | 1700000011 | Todos os campos aditivos novos (7 campos em 4 collections) |
| `1700000012_status_canonical_enum.js` | 1700000012 | Adicionar `rejected` ao enum de `generated_prompts.status` |
| `1700000013_backfill_speech_usage.js` | 1700000013 | Backfill `use_count`/`last_used_at` em `speeches` |

**Por que separar em 3?** O padrão do repositório é separar schema de dados. Agregar campos + enum numa única migration pode mascarar qual parte falhou se houver erro. A backfill especialmente deve ser isolada: é o único migration com lógica iterativa sobre dados, o mais provável de falhar por edge case.

**Alternativa aceitável:** unir o arquivo 11 (campos) + 12 (enum) num único `1700000011_schema_v3_fields_and_status.js` se o planner preferir menos arquivos. O enum também é schema, não dados.

---

## Segurança de Deploy [VERIFIED: mecanismo PB + análise]

### Como migrations rodam no container coollabsio

O PocketBase aplica migrations automaticamente no boot: lê todos os arquivos em `/app/pb_migrations/` cujo timestamp ainda não está registrado na tabela `_migrations` do SQLite, executa em ordem crescente de timestamp. [VERIFIED: README.md do repositório]

**O que isso significa para o deploy:**
1. Push do commit com os 3 novos arquivos de migration.
2. Coolify detecta o commit, dispara rebuild/redeploy.
3. O container novo inicia, PB executa as 3 migrations na ordem.
4. O app frontend (em outro container) continua rodando com os dados existentes.

### Segurança de cada migration

| Migration | Tipo | Risco | Por que seguro |
|-----------|------|-------|----------------|
| 11 (campos aditivos) | Schema, additive only | Muito baixo | Novos campos com `required: false`; registros existentes ficam com `null`/`""` nos campos novos — o app frontend ignora campos que não conhece |
| 12 (enum expansion) | Schema, additive only | Muito baixo | Adicionar um valor ao array `values` de um SelectField não re-valida registros existentes |
| 13 (backfill) | Dados, idempotente | Baixo | Só escreve registros com `use_count === 0`; falha parcial pode ser re-rodada |

**O app frontend não quebra** porque:
- Campos novos são ignorados pelo app atual (ele não os lê).
- O enum expandido com `rejected` é compatível com o frontend atual (que já tem `rejected` como opção na UI de `GeneratedPrompts.jsx` — apenas o PB não aceitava esse valor antes).

### Rollback

Se uma migration falhar mid-way:
- O PB não faz rollback automático das operações SQLite anteriores dentro do mesmo arquivo.
- A estratégia de rollback é: corrigir o bug no arquivo de migration, fazer commit, e o PB vai re-tentar apenas o arquivo que falhou (o `_migrations` table registra apenas migrations concluídas com sucesso).
- Para a migration de backfill especificamente: como é idempotente (skip-if-set), pode ser re-rodada sem efeitos colaterais.

**Sem down-path para backfill:** assim como `1700000008_normalize_emotion_category.js`, a migration de backfill é lossy (sobrescreve dados calculados) — o down-path deve ser `no-op` com comentário explicativo.

---

## Padrão de Down-Path por Tipo [VERIFIED: código-fonte]

| Tipo de migration | Down-path recomendado |
|------------------|-----------------------|
| Campo aditivo (add field) | `col.fields.removeByName("campo"); app.save(col)` em try/catch |
| Enum expansion (add value) | Remover o valor do array `statusField.values` e salvar |
| Backfill de dados | `no-op` (lossy) — comentar que é reversão via backup |

---

## Pitfalls Relevantes [VERIFIED: código-fonte + memória do projeto]

### Pitfall 1: `required: true` em campo novo
**Problema:** todos os 2.177 speeches, 531 scenarios, 780 prompts existentes vão falhar validação.
**Prevenção:** todos os campos novos com `required: false`. Sem exceção.

### Pitfall 2: Usar `new XField()` no array `fields:[]` de uma Collection nova
**Não se aplica aqui** — todas as collections já existem. Usar `.fields.add(new XField(...))`.

### Pitfall 3: Barra no valor de SelectField
**Problema:** `"companion/daughter"` e `"walk/movement"` como valores de select (do DECISIONS.md) contêm `/` — isso não quebra o PB, mas pode causar problemas em filtros de URL e comparações de string no frontend.
**Prevenção:** usar `companion_daughter` e `walk_movement` como valores canônicos.

### Pitfall 4: `app.findAllRecords` vs loop com `findRecordsByFilter`
**Para 780 registros:** `findAllRecords("generated_prompts")` é a abordagem correta e segura. Não usar loop paginado.
**Para 2.177 speeches individualmente:** não usar `findAllRecords("speeches")` no backfill — o loop sobre o `usageMap` (≤ 780 entradas) é muito mais eficiente. Buscar cada speech por ID individualmente com `findRecordById`.

### Pitfall 5: Comparação lexicográfica de datas PB
**Problema:** datas PB são armazenadas como `"2026-06-05 10:00:00.000Z"` (com espaço, não `T`). Comparação `>` como string funciona lexicograficamente desde que o formato seja consistente — e é, pois o PB sempre usa o mesmo formato.

### Pitfall 6: Enum expansion não valida registros existentes
**Isso é feature, não bug:** ao adicionar `rejected` ao array `values`, os registros com `generated`/`video_ready`/`posted` continuam válidos sem precisar de migração de dados.

### Pitfall 7: speech_id é relation field (ID string), não o texto da fala
**Em `generated_prompts`:** `speech_id` contém o ID PocketBase da speech (ex: `"ocfna6kzcvrtu8a"`), não o texto. `app.findRecordById("speeches", speechId)` é a forma correta de resolver.

---

## Ordem de Dependências Entre as Migrations

```
1700000011_schema_v3_additive_fields
  └── cria os campos last_used_at, use_count na collection speeches
        └── 1700000013_backfill_speech_usage (depende dos campos existirem)

1700000012_status_canonical_enum
  └── independente dos outros dois (pode rodar em qualquer ordem)
```

A separação de timestamps garante a ordem: 11 → 12 → 13.

---

## Verificação Pós-Deploy

Para confirmar que as migrations foram aplicadas:

```bash
# Via PB admin API (superuser)
curl -s -A "Mozilla/5.0" \
  -H "Authorization: Bearer $SU_TOKEN" \
  "https://pb.institutosintonia.com.br/api/collections/generated_prompts" \
  | python3 -c "import sys,json; [print(f['name'], f.get('values','')) for f in json.load(sys.stdin)['fields'] if f['name'] in ('status','caption','copied_for_flow_at')]"

curl -s -A "Mozilla/5.0" \
  -H "Authorization: Bearer $SU_TOKEN" \
  "https://pb.institutosintonia.com.br/api/collections/speeches" \
  | python3 -c "import sys,json; [print(f['name']) for f in json.load(sys.stdin)['fields'] if f['name'] in ('last_used_at','use_count','cta_type')]"
```

Para confirmar backfill:

```bash
# Conta speeches com use_count > 0
curl -s -A "Mozilla/5.0" \
  -H "Authorization: Bearer $USER_TOKEN" \
  "https://pb.institutosintonia.com.br/api/collections/speeches/records?perPage=1&filter=use_count%3E0" \
  | python3 -c "import sys,json; print('Speeches com use_count>0:', json.load(sys.stdin)['totalItems'])"
```

Valor esperado após backfill: número > 0 e ≤ 780 (número de speech_ids distintos nos prompts).

---

## Checklist de Campos para o Planner

| Req | Collection | Campo | Tipo PB | required | values |
|-----|-----------|-------|---------|----------|--------|
| PROD-02 | generated_prompts | copied_for_flow_at | DateField | false | — |
| PROD-04 | generated_prompts | status (existente) | SelectField expansion | — | adicionar "rejected" |
| VAR-06 | generated_prompts | caption | TextField | false | max: 4000 |
| SPK-01 | speeches | last_used_at | DateField | false | — |
| SPK-01 | speeches | use_count | NumberField | false | min: 0 |
| SPK-05 | speeches | cta_type | SelectField | false | pergunta_ab, opiniao_direta, experiencia, desafio |
| VAR-01 | scenarios | scenario_type | SelectField | false | solo, situational_character, vehicle, movement |
| VAR-05 | technical_specs | camera_type | SelectField | false | standard, companion_daughter, dialogue, walk_movement, vehicle |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Adicionar valor ao `values` array de SelectField não re-valida registros existentes | Mecânica de SelectField | Se errado, 780 prompts falhariam validação; improvável dado comportamento SQLite-level |
| A2 | Comparação de strings ISO (`"YYYY-MM-DD HH:MM:SS.mmmZ"` com espaço) funciona lexicograficamente para `>` | Backfill algorithm | Se PB usar formato inconsistente, `last_used_at` pode ser incorreto; verificável ao checar um registro |
| A3 | `app.findRecordById` lança exceção (não retorna null) quando o registro não existe | Backfill error handling | Se retornar null, `speech.get(...)` causaria NPE sem o try/catch |
| A4 | `NumberField` com `required: false` armazena `0` por default em registros novos (sem backfill) | Spec do campo use_count | Se armazenar `null`, a expressão `speech.get("use_count") || 0` ainda funciona corretamente |
| A5 | Valores de SelectField não podem conter `/` sem problemas | Pitfall 3 — valores de camera_type | Se `/` for aceito pelo PB, não há problema técnico; a recomendação de usar `_` é conservadora |

**Se A3 for errado:** o try/catch no backfill captura a exceção — o algoritmo continua corretamente.

---

## Open Questions

1. **Valores de `camera_type`:** o DECISIONS.md lista "companion/daughter", "walk/movement", "vehicle". O planner precisa confirmar os slugs finais. Recomendação: `companion_daughter`, `walk_movement`. Alternativas: `companion`, `walk` (mais curtos). A Phase 20 precisa usar os mesmos valores ao implementar a lógica do engine.

2. **Remover valores obsoletos do enum no Phase 17 ou 18?** Esta pesquisa recomenda deixar para Phase 18 (junto com atualização do frontend). Se o Alex quiser limpar em Phase 17, é tecnicamente seguro agora (100% dos prompts são `generated`), mas a ordem de fases dita que o frontend deve ser atualizado antes de o PB rejeitar os valores antigos.

3. **`video_ready` continua no enum?** Sim, `video_ready` e `posted` permanecem — são usados pelo `ProductionQueue.jsx`. Apenas `draft`, `approved`, `used` são os candidatos a remoção futura.

---

## Ambiente de Deploy

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PocketBase prod (druska) | Todas as migrations | ✓ | 0.38.2 | — |
| Git push → Coolify auto-deploy | Deploy das migrations | ✓ | Coolify v4 | docker cp manual |
| Superuser credentials | Verificação pós-deploy | ✓ | Em memória | Admin UI manual |

---

## Sources

### Primary (HIGH confidence)
- Prod REST API query `2026-06-11` — status distribution (780 `generated`, 0 outros), fields nos records, total counts por collection [VERIFIED]
- Prod superuser API `2026-06-11` — schema completo das 4 collections (campos e values) [VERIFIED]
- `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` — idioma de idempotência (.fields.getByName check) [VERIFIED]
- `deploy/pocketbase/pb_migrations/1700000009_catalog_expansion_fields.js` — analog exato para campos aditivos [VERIFIED]
- `deploy/pocketbase/pb_migrations/1700000010_backfill_slot_formality.js` — analog exato para backfill idempotente [VERIFIED]
- `deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js` — analog para data migration + down no-op [VERIFIED]
- `deploy/pocketbase/README.md` — workflow de deploy e apply de migrations [VERIFIED]
- `src/pages/GeneratedPrompts.jsx`, `ProductionQueue.jsx`, `ProductionCalendar.jsx` — estado atual do frontend e divergência de enum [VERIFIED]

### Tertiary (LOW confidence)
- Comportamento de re-validação ao expandir `values` de SelectField: não encontrado em documentação oficial — inferido do comportamento SQLite-level e do padrão PB [A1 — ASSUMED]

---

## RESEARCH COMPLETE

**Phase:** 17 - Schema v3 + Status Canônico
**Confidence:** HIGH

### Key Findings

- **Zero dados legados para migrar:** todos os 780 `generated_prompts` têm status `generated`. A migration de status só precisa **adicionar** `rejected` ao enum — nenhum remapeamento de dados.
- **8 campos novos em 4 collections** — todos `required: false`, todos aditivos, zero risco de quebra do app em prod.
- **Backfill de speech usage é bounded:** 780 prompts, todos com `speech_id` preenchido. Cabe em memória no JSVM sem loop paginado.
- **Padrão de idempotência está 100% estabelecido no repo:** `.fields.getByName("campo")` check antes de `.fields.add()`.
- **Frontend já tem `rejected` na UI** (`GeneratedPrompts.jsx`) mas o PB não aceitava esse valor antes. A migration fecha esse gap.
- **Valores de SelectField com `/` devem usar `_`** para `camera_type` e qualquer outro campo com valores compostos.

### Arquivos a Criar

- `.../pb_migrations/1700000011_schema_v3_additive_fields.js`
- `.../pb_migrations/1700000012_status_canonical_enum.js`
- `.../pb_migrations/1700000013_backfill_speech_usage.js`

### Confidence Assessment

| Area | Level | Reason |
|------|-------|--------|
| Prod state (status values, fields) | HIGH | Verificado via API REST em prod 2026-06-11 |
| Migration pattern / idempotency | HIGH | Código existente no repo — 4 exemplos análogos |
| SelectField expansion mechanics | MEDIUM | Inferido, não documentado explicitamente; nenhum dado existente em risco |
| Backfill algorithm | HIGH | Algoritmo simples sobre dados verificados; edge cases documentados |

### Ready for Planning

Research completo. O planner pode criar o PLAN.md com as especificações acima. Foco de atenção: confirmar os slugs finais de `camera_type` e a decisão sobre remoção dos valores obsoletos do enum (Phase 17 vs Phase 18).
