---
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
reviewed: 2026-06-12T00:00:00Z
depth: standard
files_reviewed: 7
files_reviewed_list:
  - deploy/pocketbase/pb_migrations/1700000014_speaker_field.js
  - api/server.js
  - src/lib/promptEngine.js
  - src/pages/Scenarios.jsx
  - src/pages/TechnicalSpecs.jsx
  - src/pages/BulkGenerator.jsx
  - scripts/retag-scenarios.mjs
findings:
  critical: 4
  warning: 5
  info: 6
  total: 15
status: issues_found
---

# Phase 20: Code Review Report

**Reviewed:** 2026-06-12
**Depth:** standard
**Files Reviewed:** 7
**Status:** issues_found

## Summary

Revisão da Phase 20 (Variação de Geração). A infraestrutura nova (migration `speaker`, enum `camera_type`, exports do promptEngine, quota non-solo, script de retag) está bem construída em isolamento, mas a **fiação ponta-a-ponta da feature está incompleta em dois pontos críticos**: (1) `pickCompatibleTechSpec` nunca é chamado — cenários non-solo continuam recebendo a spec selfie standard, então os blocos companion/vehicle/walk do `buildPrompt` nunca disparam no Bulk; (2) o save dos cenários gerados por IA descarta o `scenario_type` que o SYSTEM_PROMPT foi estendido para emitir. Além disso, a migration canoniza o schema de `camera_type` sem migrar os dados dos records, e há um bug de integridade (pré-existente da Phase 19, mas central nos paths desta fase) onde falas IA recém-salvas entram no pool sem `id`.

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: `pickCompatibleTechSpec` nunca é usado — cenários non-solo geram prompts com spec selfie standard

**File:** `src/lib/promptEngine.js:336-363` + `src/lib/promptEngine.js:465` + `src/pages/BulkGenerator.jsx:9`
**Issue:** `pickCompatibleTechSpec` e `SCENARIO_TYPE_TO_CAMERA_TYPE` são exportados mas **nenhum arquivo do projeto os importa** (verificado via grep em `src/` e `scripts/` — únicas ocorrências são as definições no próprio promptEngine.js). `generateSlotPrompt` continua chamando `pickDefaultTechSpec(technicalSpecs)` (linha 465), que escolhe a spec `standard` de forma determinística — e o faz **antes** do sorteio do cenário (linha 583), então nem teria como casar spec com `scenario_type`. Consequência: quando a quota do BulkGenerator força um cenário `situational_character`/`vehicle`/`movement`, o prompt sai com `technicalSpec.camera_type === 'standard'` → `buildPrompt` deriva `tipo='solo'`, `cameraStyle='selfie'`, `isCompanion=false`. Os branches companion/dialogue/walk/vehicle do `buildPrompt` (linhas 119-146) são código morto no path bulk. A feature VAR-05 (mapeamento scenario_type→camera_type) não tem efeito nenhum em produção.
**Fix:** Em `generateSlotPrompt`, mover a seleção de spec para depois do sorteio do cenário e usar o mapeamento:
```js
// depois de: const scenario = availableScenarios[...]
const techSpec = pickCompatibleTechSpec(scenario?.scenario_type, technicalSpecs)
if (!techSpec) return null
```
(e remover o `pickDefaultTechSpec` da etapa 1/2, ajustando o null-check inicial para validar que existe ao menos uma spec ativa).

### CR-02: Falas IA recém-salvas entram no pool sem `id` — `speech_id` undefined no save, dedup quebrado, camada 0 (D-08) inerte

**File:** `src/pages/BulkGenerator.jsx:232-259` (origem), efeitos em `:267`, `:328/:436`, `:360/:468`, `:552`, `:944`
**Issue:** `aiSpeeches` são os payloads locais **antes** do save — não recebem o `id` retornado pelo PB. Os ids reais são capturados em `newAiIds` (`r.value.id`), mas `currentSpeeches = [...speeches, ...aiSpeeches]` mistura no pool objetos com `id === undefined`. Cadeia de defeitos:
1. Camada 0 do engine (`aiSessionSpeechIds.has(s.id)`) nunca casa com as falas geradas **nesta** execução — a prioridade D-08, motivo de existir da camada, só funciona em runs subsequentes (após refetch).
2. A primeira fala sem id sorteada faz `usedSpeechIds.add(undefined)`; a partir daí **todas** as demais falas sem id são tratadas como "já usadas" (`has(undefined) === true`) — no máximo 1 fala IA nova é usada por run inteiro.
3. Essa fala gera `promptData.speech_id: undefined` → o record em `generated_prompts` é criado sem relação de speech (JSON.stringify omite undefined), corrompendo histórico/queue.
4. Em `saveAll`, `if (g.promptData.speech_id)` é falso → `use_count`/`last_used_at` nunca são incrementados para essa fala → ela permanece "nunca usada" para o dedup global D-04.
5. O badge "IA" (linha 944) nunca aparece para falas da run atual.
Origem na Phase 19, mas é defeito de integridade de dados ativo nos dois paths de geração desta fase.
**Fix:** Reatribuir os ids após o save (ordem de `Promise.allSettled` preserva a do array de entrada):
```js
const savedAiResults = await Promise.allSettled(aiSpeeches.map(s => addItem('speeches', s)))
savedAiResults.forEach((r, i) => { if (r.status === 'fulfilled') aiSpeeches[i].id = r.value.id })
// e filtrar do merge as que falharam:
const savedAiSpeeches = aiSpeeches.filter(s => s.id)
```

### CR-03: Save de cenários IA descarta `scenario_type` (e `categoria_variedade`) retornados pela API

**File:** `src/pages/Scenarios.jsx:104-114`
**Issue:** O SYSTEM_PROMPT de `/api/generate-scenarios` foi estendido nesta fase para emitir `scenario_type` (server.js:313, formato no userPrompt linha 323), mas o mapeamento `newScenarios` em Scenarios.jsx só persiste `scenario_code/name/description/environment_type/time_of_day/visual_mood/archetype/status`. `s.scenario_type` e `s.categoria_variedade` são silenciosamente descartados. Resultado: todo cenário gerado por IA daqui em diante entra no catálogo **sem classificação**, é tratado como solo pelo `isNonSolo()` da quota, e exigirá novo retag manual — exatamente o débito que esta fase veio quitar.
**Fix:**
```js
const VALID_SCENARIO_TYPES = ['solo', 'movement', 'vehicle', 'situational_character']
// dentro do map:
scenario_type: VALID_SCENARIO_TYPES.includes(s.scenario_type) ? s.scenario_type : '',
categoria_variedade: s.categoria_variedade || '',
```

### CR-04: Migration canoniza opções do enum `camera_type` sem migrar os dados dos records

**File:** `deploy/pocketbase/pb_migrations/1700000014_speaker_field.js:56-61`
**Issue:** O Bloco 2 substitui as opções do SelectField (`companion_daughter`/`walk_movement` → `companion`/`walk`) mas **não atualiza os records de `technical_specs` que já têm os valores antigos armazenados** (a migration 1700000011 criou o campo com esses valores, então records podem tê-los). PocketBase não migra dados automaticamente quando opções de select mudam. Records órfãos com valor antigo: (a) falham validação em qualquer update futuro do record ("invalid value"); (b) em `buildPrompt`, `cameraType='companion_daughter'` não casa com nenhum branch **e não é vazio**, então o fallback substring (que só roda com `cameraType === ''`) também não dispara → spec de acompanhante degrada silenciosamente para `tipo='solo'`; (c) em `pickCompatibleTechSpec`, `t.camera_type === 'companion'` não casa, caindo para fallbacks.
**Fix:** Canonizar os dados no mesmo bloco da migration, antes de salvar o schema:
```js
const RENAME = { companion_daughter: "companion", walk_movement: "walk" };
const recs = app.findRecordsByFilter("technical_specs", "camera_type != ''", "", 0, 0);
for (const r of recs) {
  const v = r.getString("camera_type");
  if (RENAME[v]) { r.set("camera_type", RENAME[v]); app.save(r); }
}
```
Se foi verificado em prod que nenhum record tem valor antigo, registrar essa verificação no comentário da migration — hoje a suposição é implícita.

## Warnings

### WR-01: `buildPrompt` emite bloco companion baseado só em `scenario.speaker`, sem gate pelo camera_type

**File:** `src/lib/promptEngine.js:151-157`
**Issue:** `speakerIsCompanion` depende exclusivamente de `scenario?.speaker === 'companion'`. Combinado com CR-01 (spec sempre standard), um cenário com `speaker='companion'` produz prompt com `tipo='solo'` + `cameraStyle='selfie'` + fala atribuída a um acompanhante **que não existe na cena** — e em conflito direto com as `negative_rules` da persona (tipicamente "no other people visible"). Prompt incoerente enviado ao Veo3.
**Fix:** Gatear o bloco companion: `const speakerIsCompanion = isCompanion && scenario?.speaker === 'companion'` — ou, no mínimo, quando `speaker==='companion'` mas a spec não é companion, degradar para o speechBlock normal e logar a inconsistência.

### WR-02: Quota non-solo pode dropar slots silenciosamente (menos prompts que o pedido, sem feedback)

**File:** `src/pages/BulkGenerator.jsx:301-331` e `:409-439`
**Issue:** Dois caminhos de perda silenciosa: (1) `mustForceSolo` com `soloPool` vazio passa `scenarios.filter(() => false)` (= `[]`) ao engine → `poolScenarios` vazio → `generateSlotPrompt` retorna null → `continue`. Num catálogo só de non-solo, cada página gera no máximo 2 prompts/dia sem nenhum aviso. (2) `mustForceNonSolo` força `nonSoloPool` global, mas o engine reaplica o filtro de archetype (linha 445-447 do promptEngine): se nenhum cenário non-solo casa com o archetype da persona **e** nenhum é genérico (sem archetype), o pool resolve vazio → slot dropado, e a garantia mínima de 1 non-solo falha silenciosamente. O usuário pediu N prompts e recebe menos, sem mensagem.
**Fix:** Quando `generateSlotPrompt` retorna null num slot forçado, refazer a chamada com `scenariosForSlot = scenarios` (degradação graciosa) e/ou acumular um contador de slots dropados exibido no `aiStatus`/summary ("X prompts não gerados — pool de cenários insuficiente").

### WR-03: `/api/generate-scenarios` sem validação de `quantity` nem do enum `scenario_type` retornado pelo modelo

**File:** `api/server.js:315-345`
**Issue:** Diferente de `/api/generate-speeches` (valida `quantity` 1-100, server.js:206) e da rede de segurança `normalizeEmotion`, o endpoint de cenários: (a) aceita `quantity` arbitrário do body — não-numérico produz `max_tokens = NaN` → erro 500 opaco da OpenAI; (b) não valida que `scenario_type` retornado pertence ao enum `solo|movement|vehicle|situational_character` (o formato é só instrução de prompt, sem `json_schema` strict como no endpoint de speeches). Quando CR-03 for corrigido, um valor inventado pelo modelo vira 400 silencioso por record no PB.
**Fix:** Espelhar o padrão do endpoint de speeches: validar `Number.isInteger(quantity) && quantity >= 1 && quantity <= 20` com 400, e sanitizar cada item: `if (!['solo','movement','vehicle','situational_character'].includes(s.scenario_type)) s.scenario_type = ''` antes de responder.

### WR-04: Lost update em `use_count` quando a mesma fala repete no run (allowRepeat) — leitura de cache stale

**File:** `src/pages/BulkGenerator.jsx:552-555`
**Issue:** Cada prompt salvo dispara `updateItem('speeches', id, { use_count: (speechesRaw.find(...)?.use_count ?? 0) + 1 })`. Com `allowRepeat=true`, a mesma fala pode aparecer em N prompts do mesmo run; todos os N updates leem o mesmo `use_count` stale do `speechesRaw` (cache do useCollection, não refetchado durante o save) e escrevem o mesmo valor `count+1` — incrementos colapsam em +1. O dedup global D-04 (`use_count > 0`) ainda funciona, mas a ordenação "menos usada primeiro" da camada de repetidas (D-06) fica progressivamente errada.
**Fix:** Agregar antes de gravar: contar ocorrências por `speech_id` no batch salvo e fazer um único update por fala com `use_count: base + occurrences`. (PB não tem increment atômico via REST; agregação no cliente resolve o caso single-user.)

### WR-05: `retag-scenarios.mjs --map` sem valor crasha com TypeError não tratado

**File:** `scripts/retag-scenarios.mjs:44-47`
**Issue:** `node scripts/retag-scenarios.mjs --map` (flag presente, valor ausente) faz `process.argv[mapFlagIdx + 1]` ser `undefined` → `resolve(undefined)` lança `TypeError: The "paths[0]" argument must be of type string` — stack trace cru em vez da mensagem de uso. Se a flag seguinte for outra (ex.: `--map --dry-run`), `resolve('--dry-run')` vira um path inválido e o erro vira "Failed to load classification map" enganoso, com `--dry-run` silenciosamente consumido.
**Fix:**
```js
const mapArg = mapFlagIdx !== -1 ? process.argv[mapFlagIdx + 1] : null
if (mapFlagIdx !== -1 && (!mapArg || mapArg.startsWith('--'))) {
  console.error('--map requires a path argument'); process.exit(1)
}
```

## Info

### IN-01: Código morto no promptEngine — branch `dialogue` inalcançável e `isSelfie` sem uso

**File:** `src/lib/promptEngine.js:148` e `:353-356`
**Issue:** (a) Em `pickCompatibleTechSpec`, `targetCamera` nunca pode ser `'dialogue'` — nenhuma chave de `SCENARIO_TYPE_TO_CAMERA_TYPE` mapeia para dialogue e o fallback é `'standard'`; o branch das linhas 353-356 é inalcançável. (b) `const isSelfie = tipo === 'solo'` (linha 148) não é usado em lugar nenhum de `buildPrompt`.
**Fix:** Remover ambos, ou adicionar um scenario_type que mapeie para dialogue se essa era a intenção.

### IN-02: Bloco da quota non-solo duplicado verbatim nos dois paths + `scenarios.filter(() => false)`

**File:** `src/pages/BulkGenerator.jsx:296-310` vs `:404-418`
**Issue:** As ~15 linhas de quota (constantes, pools, mustForce*) estão copiadas identicamente nos paths persona-only e por-página — qualquer ajuste futuro exige edição dupla. `nonSoloPool`/`soloPool` são recalculados a cada iteração do loop de slots embora `scenarios` não mude. E `scenarios.filter(() => false)` é uma forma obscura de escrever `[]`.
**Fix:** Extrair helper `pickScenarioPoolForSlot({ scenarios, nonSoloCount, slotsRemaining })` usado pelos dois paths; usar literal `[]`.

### IN-03: Filtro de scenario_type sem estado vazio e sem opção "não classificado"

**File:** `src/pages/Scenarios.jsx:45, 158-167, 169`
**Issue:** (a) Quando o filtro reduz a lista a zero mas `scenarios.length > 0`, o grid renderiza vazio sem mensagem (o EmptyState só cobre catálogo totalmente vazio). (b) O select não tem opção para filtrar cenários **sem** scenario_type — justamente o conjunto que o operador precisa encontrar para classificar manualmente.
**Fix:** Adicionar `<option value="__none">Não classificado</option>` com `filtered = scenarios.filter(s => !s.scenario_type)` e uma linha "Nenhum cenário com este tipo" quando `filtered.length === 0`.

### IN-04: Colisão potencial de `scenario_code` na geração IA (pré-existente)

**File:** `src/pages/Scenarios.jsx:105`
**Issue:** `${arch}-S${sameArch.length + i + 1}` deriva o código da contagem local — duas gerações na mesma sessão (ou registros deletados no meio da sequência) produzem códigos duplicados. Speeches já migraram para código baseado em timestamp (BulkGenerator WR-03 da fase anterior); cenários não.
**Fix:** Mesmo padrão: `scenario_code: \`${arch.toUpperCase().slice(0,3)}-S${Date.now()}-${i}\``.

### IN-05: Resumo do dry-run rotula previews como "Saved"

**File:** `scripts/retag-scenarios.mjs:133-134, 152`
**Issue:** No modo `--dry-run`, `saved++` conta patches que não foram aplicados e o summary imprime `Saved: N` — contraditório com a própria mensagem final "[DRY-RUN] No PATCHes applied".
**Fix:** Usar contador separado (`wouldPatch`) ou rotular o summary condicionalmente (`DRY ? 'Would patch' : 'Saved'`).

### IN-06: Comentário com referência de linha stale no checkPool

**File:** `src/pages/BulkGenerator.jsx:132`
**Issue:** "Mirror engine archetype-priority pool (promptEngine.js lines ~361-369)" — as linhas reais hoje são ~451-459; referências numéricas de linha em comentários apodrecem a cada edição do engine.
**Fix:** Referenciar por nome (`generateSlotPrompt` matchSpeeches/fallbackSpeeches) em vez de número de linha.

---

_Reviewed: 2026-06-12_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
