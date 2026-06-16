---
phase: quick-260616-fxb
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/lib/promptEngine.js
  - src/pages/BulkGenerator.jsx
  - src/lib/__tests__/promptEngine.falaPool.test.js
autonomous: true
requirements: [QUICK-260616-fxb]
must_haves:
  truths:
    - "Falas específicas (archetype) são preferidas enquanto houver frescas não-deduplicadas"
    - "Quando as específicas esgotam por dedup, as genéricas (~1770) são usadas como top-up em vez de retornar null"
    - "checkPool conta específicas + genéricas (união) como pool elegível"
    - "Cenários e roupas permanecem inalterados (regra archetype-OU-fallback)"
  artifacts:
    - path: "src/lib/promptEngine.js"
      provides: "pickLadder(pool) helper + seleção específica-primeiro/genérica-top-up em generateSlotPrompt"
      contains: "pickLadder"
    - path: "src/pages/BulkGenerator.jsx"
      provides: "checkPool com pool união específica+genérica"
      contains: "matchPool"
    - path: "src/lib/__tests__/promptEngine.falaPool.test.js"
      provides: "teste do novo comportamento específica-primeiro/genérica-top-up"
  key_links:
    - from: "src/lib/promptEngine.js generateSlotPrompt"
      to: "pickLadder(matchSpeeches) então pickLadder(fallbackSpeeches)"
      via: "fallback quando availableSpeeches vazio"
      pattern: "pickLadder\\(fallbackSpeeches\\)"
---

<objective>
Mudar a seleção de FALAS em `generateSlotPrompt` de "específicas OU genéricas" para
"específicas PRIMEIRO, genéricas como TOP-UP". Hoje, no momento em que o archetype da
persona tem QUALQUER fala ativa (~25), todas as ~1770 falas genéricas em espanhol são
descartadas; depois do dedup sobram 5-8 falas frescas do archetype → "Pool de falas
insuficiente", apesar das 1770 genéricas válidas existirem.

Nova regra (SÓ falas — NÃO mexer em cenários nem roupas): preferir falas do archetype;
cair para as genéricas SOMENTE quando o pool específico for esgotado pelo dedup. NÃO é
união/random igual — as 25 específicas precisam ser usadas antes das genéricas, senão se
afogam nas 1770 e nunca são sorteadas.

Purpose: parar de descartar ~1770 falas genéricas e eliminar o falso "Pool insuficiente".
Output: promptEngine.js (refactor pickLadder + fallback de pool), BulkGenerator.jsx
(checkPool união), e um teste cobrindo os dois casos.

Repo-alvo do CÓDIGO: /home/alex/projects/prompt-factory (repo git separado, branch main,
remote origin = alexandrelenin, NUNCA weuker). Deploy é staging-first (push main → druska);
NÃO criar tag de prod.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md

<interfaces>
<!-- Estado ATUAL do código (já em contexto do planner). O executor usa direto, sem explorar. -->

src/lib/promptEngine.js — generateSlotPrompt, trecho relevante (linhas ~444-589):

Cálculo dos pools de falas (linhas ~452-460) — PRESERVAR o cálculo de matchSpeeches/fallbackSpeeches:
```
let matchSpeeches, fallbackSpeeches
if (page) {
  matchSpeeches = speeches.filter(s => s.language === page.language && s.archetype === persona.archetype && s.status === 'active')
  fallbackSpeeches = speeches.filter(s => s.language === page.language && !s.archetype && s.status === 'active')
} else {
  matchSpeeches = speeches.filter(s => s.archetype === persona.archetype && s.status === 'active')
  fallbackSpeeches = speeches.filter(s => !s.archetype && s.status === 'active')
}
const poolSpeeches = matchSpeeches.length > 0 ? matchSpeeches : fallbackSpeeches   // <-- LINHA A TROCAR (~460)
```

Null-check (~471): `if (!poolScenarios.length || !poolSpeeches.length || !poolOutfits.length || !hasActiveTechSpec) return null`

Camada 0 IA (~515-528): consome `poolSpeeches.filter(s => aiSessionSpeechIds.has(s.id) && !usedSpeechIds.has(s.id))`. PRESERVAR — opera sobre o union.

LADDER (~530-563): roda sobre `poolSpeeches`. Dois ramos:
- slotEmotions.length>0: camadas 1 (emoção∩intensidade∩!used), 2 (emoção∩intensidade±1∩!used, com intensitiesExpanded clamp [1,4]), 3 (emoção∩!used), 4 (pool∩!used).
- senão (intensidade pura): camada 1 (intensidade∩!used), camada 2 (pool∩!used).
TODAS as camadas têm `!usedSpeechIds.has(s.id)`.

Camada de repetidas (~567-578): `if (availableSpeeches.length === 0 && allowRepeat)` ordena `poolSpeeches.filter(usedSpeechIds.has).sort(...)`. PRESERVAR — opera sobre o union.

Seleção (~583-585): `repeatLayerActive ? availableSpeeches[0] : availableSpeeches[random]`.
Null return (~589): `if (!speech) return null`.

src/pages/BulkGenerator.jsx — checkPool (~132-160):
```
const allActive = (speechesRaw ?? []).filter(s => s.status === 'active' && s.language === page.language)
const matchPool = allActive.filter(s => s.archetype === persona.archetype)
const pool = matchPool.length > 0 ? matchPool : allActive.filter(s => !s.archetype)   // <-- LINHA A TROCAR (~145)
```
Comentário stale a corrigir: linhas ~138-140 ("if ANY archetype-matching speech exists ... generic speeches are excluded").

Test runner: NÃO há vitest nem script `test` no package.json. Os testes são scripts Node
puros rodados com `node <arquivo>`; replicam a lógica inline (sem import do módulo) e
fazem `process.exit(1)` em falha. Ver src/lib/__tests__/promptEngine.speechLayers.test.js
como padrão (helper local + assert + contador pass/fail + exit).
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: promptEngine.js — pickLadder + específica-primeiro/genérica-top-up</name>
  <files>src/lib/promptEngine.js</files>
  <action>
Em `generateSlotPrompt` (~444-589), aplicar a regra específica-primeiro SÓ para falas:

1. Trocar a linha ~460 `const poolSpeeches = matchSpeeches.length > 0 ? matchSpeeches : fallbackSpeeches`
   por `const poolSpeeches = [...matchSpeeches, ...fallbackSpeeches]` (união; pools disjuntos, concat = união sem dups).
   Comentar em PT que poolSpeeches é a UNIÃO usada só pelo null-check, camada 0 IA e camada de repetidas.

2. O null-check (~471), a camada 0 IA (~515-528) e a camada de repetidas (~567-578) continuam
   usando `poolSpeeches` (a união) — NÃO alterar essas três.

3. Extrair a LADDER (o bloco dentro de `if (!speechLayerResolved) { ... }`, ramos slotEmotions>0 e
   intensidade-pura, ~530-563) para um helper local `pickLadder(pool)` que recebe um array de falas
   e RETORNA o array candidato. PRESERVAR EXATAMENTE a lógica das camadas: emoção∩intensidade,
   emoção∩intensidade±1 (com intensitiesExpanded clamp [1,4]), emoção∩!used, pool∩!used; e o ramo
   sem emoção (intensidade∩!used, depois pool∩!used). Manter `!usedSpeechIds.has(s.id)` em TODAS as
   camadas. O helper recebe `pool` em vez de referenciar `poolSpeeches` diretamente; demais closures
   (slotEmotions, intensities, usedSpeechIds) permanecem capturadas do escopo.

4. Dentro do `if (!speechLayerResolved)`, ANTES da camada de repetidas (~567), fazer:
   `availableSpeeches = pickLadder(matchSpeeches)`
   `if (availableSpeeches.length === 0) availableSpeeches = pickLadder(fallbackSpeeches)`
   Assim: roda a ladder no pool ESPECÍFICO primeiro; se esgotou por dedup, roda a MESMA ladder no
   pool GENÉRICO. Só depois disso entra a camada de repetidas (que usa poolSpeeches=união).

5. Caso matchSpeeches vazio desde o início: pickLadder(matchSpeeches) retorna [] e
   pickLadder(fallbackSpeeches) assume — equivalente ao comportamento antigo.

PRESERVAR intacto: camada 0 IA (D-08/09/10), camada de repetidas (D-06, allowRepeat, least-used-first
determinístico), `repeatLayerActive ? availableSpeeches[0] : random`, `if (!speech) return null` (D-07).
NÃO tocar pools/seleção de cenários nem roupas. Comentários em PT (padrão do arquivo).
  </action>
  <verify>
    <automated>cd /home/alex/projects/prompt-factory && grep -q "\[\.\.\.matchSpeeches, \.\.\.fallbackSpeeches\]" src/lib/promptEngine.js && grep -q "pickLadder(fallbackSpeeches)" src/lib/promptEngine.js && node --check src/lib/promptEngine.js && echo OK</automated>
  </verify>
  <done>poolSpeeches é união; pickLadder existe e é chamado com matchSpeeches e depois fallbackSpeeches; arquivo passa em node --check; cenários e roupas inalterados.</done>
</task>

<task type="auto">
  <name>Task 2: BulkGenerator.jsx checkPool — pool união específica+genérica</name>
  <files>src/pages/BulkGenerator.jsx</files>
  <action>
Em `checkPool` (~132-160), espelhar a nova regra. Trocar a linha ~145
`const pool = matchPool.length > 0 ? matchPool : allActive.filter(s => !s.archetype)`
por `const pool = [...matchPool, ...allActive.filter(s => !s.archetype)]` (união — genéricas
agora fazem top-up, então contam na elegibilidade). Manter o dedup `use_count`/`usedIdsSeed` e a
lógica de `needed`/`gaps` exatamente como está. Atualizar o comentário stale (~138-140) que descreve
o comportamento antigo "generics excluded": reescrever para "específicas + genéricas contam (genéricas
fazem top-up quando as específicas esgotam) — espelha generateSlotPrompt".
  </action>
  <verify>
    <automated>cd /home/alex/projects/prompt-factory && grep -q "\[\.\.\.matchPool, \.\.\.allActive.filter(s => !s.archetype)\]" src/pages/BulkGenerator.jsx && node --check src/pages/BulkGenerator.jsx && echo OK</automated>
  </verify>
  <done>checkPool usa pool união; comentário stale atualizado; arquivo passa em node --check.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: teste do novo comportamento + suite + build</name>
  <files>src/lib/__tests__/promptEngine.falaPool.test.js</files>
  <behavior>
    - (a) Específicas frescas presentes → pickLadder(matchSpeeches) retorna específicas; genéricas NÃO entram (top-up só quando específicas esgotam).
    - (b) Específicas todas em usedSpeechIds (esgotadas por dedup) → pickLadder(matchSpeeches)=[] e pickLadder(fallbackSpeeches) retorna genéricas frescas (em vez de null/vazio).
    - (c) matchSpeeches vazio desde o início → cai direto nas genéricas (paridade com comportamento antigo).
  </behavior>
  <action>
Criar src/lib/__tests__/promptEngine.falaPool.test.js seguindo o padrão de
promptEngine.speechLayers.test.js (script Node puro, lógica replicada inline, helper local,
assert com contador pass/fail, `process.exit(1)` em falha — SEM import do módulo).

Replicar a lógica nova: `pickLadder(pool)` = pool.filter(s => !usedSpeechIds.has(s.id)) (versão
simplificada de intensidade-pura, suficiente p/ o teste); seleção =
`let avail = pickLadder(match); if (avail.length===0) avail = pickLadder(generic)`.

Mock data: 2 falas específicas (archetype='x') e 3 genéricas (archetype undefined), todas active.
Asserts:
- (a) match=[esp1,esp2], generic=[g1,g2,g3], used={} → avail são apenas esp1/esp2 (nenhum id genérico).
- (b) match=[esp1,esp2], generic=[g1,g2,g3], used={esp1,esp2} → avail são genéricas (length>0, só ids g*).
- (c) match=[], generic=[g1,g2,g3], used={} → avail = genéricas (length===3).

Rodar a suite completa (testes são arquivos Node soltos) e o build:
  for f in src/lib/__tests__/*.test.js; do node "$f" || exit 1; done
  npm run build
  </action>
  <verify>
    <automated>cd /home/alex/projects/prompt-factory && for f in src/lib/__tests__/*.test.js; do node "$f" || exit 1; done && npm run build</automated>
  </verify>
  <done>Novo teste cobre (a)/(b)/(c) e passa; suite inteira passa; npm run build conclui sem erro.</done>
</task>

</tasks>

<verification>
- promptEngine.js: poolSpeeches = união; ladder extraída em pickLadder; chamada específica→genérica antes da camada de repetidas; cenários/roupas intactos.
- BulkGenerator.jsx: checkPool conta união; comentário atualizado.
- node --check passa nos dois arquivos; suite Node passa; npm run build conclui.
</verification>

<success_criteria>
- Persona com archetype que tem falas ativas + dedup esgotando as específicas: gera prompts usando
  genéricas como top-up em vez de "Pool de falas insuficiente".
- Específicas continuam preferidas enquanto houver frescas.
- Nenhuma mudança em cenários, roupas ou PromptGenerator.jsx.
- Suite de testes e build verdes.
</success_criteria>

<output>
Create `.planning/quick/260616-fxb-falas-pool-especificas-primeiro-com-gene/260616-fxb-SUMMARY.md` when done.
Code commit + push em /home/alex/projects/prompt-factory (origin alexandrelenin, branch main).
NÃO criar tag de prod — deploy é staging-first (push main → druska).
</output>
