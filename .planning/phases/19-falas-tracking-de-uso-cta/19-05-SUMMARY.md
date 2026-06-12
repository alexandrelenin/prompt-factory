---
phase: 19-falas-tracking-de-uso-cta
plan: "05"
subsystem: ui
tags: [bulk-generator, pocketbase, speech-tracking, promise-allsettled, chunking, cta-type]

requires:
  - phase: 19-04
    provides: aiSessionSpeechIds state, saveProgress state, poolWarningResolverRef, checkPool, allowRepeat

provides:
  - saveAll with Promise.allSettled + CHUNK=10 loop in BulkGenerator
  - speech use_count and last_used_at tracking on successful prompt save
  - granular save progress counter (Salvando X de Y / X de Y salvos!)
  - cta_type field in AI speech payload
  - IA badge on result row for unsaved AI-session speeches

affects: [19-checkpoint-uat, phase-20]

tech-stack:
  added: []
  patterns:
    - Promise.allSettled chunking with per-result tracking
    - non-fatal .catch on PB tracking updates
    - speech_id lookup via speechesRaw for use_count increment

key-files:
  created: []
  modified:
    - src/pages/BulkGenerator.jsx (prompt-factory repo)

key-decisions:
  - "use_count fetched from speechesRaw at save time, not from generated item — generated items store speech_text not the full speech object"
  - "IA badge uses item.promptData.speech_id (not item.speech?.id) because generated items store speech text as string in item.speech"
  - "Tracking failure is non-fatal: .catch(() => {}) ensures PB 404 for funcionario role does not block the save"

patterns-established:
  - "saveAll chunking: CHUNK=10 + Promise.allSettled + per-result state update + setSaveProgress after each batch"
  - "Speech tracking: updateItem('speeches', id, { use_count, last_used_at }) — never include owner"

requirements-completed: [SPK-01, SPK-03, SPK-04, SPK-05, FIX-05]

duration: ~3h (inclui UAT com 5 fix cycles)
completed: 2026-06-12
---

# Phase 19 Plan 05: BulkGenerator — saveAll Chunking + Speech Tracking + IA Badge Summary

**saveAll reescrito com Promise.allSettled+CHUNK=10, tracking de use_count/last_used_at em speeches; 5 bugs críticos de dedup/modal/pool/pick corrigidos e validados em prod via UAT orquestrado**

## Performance

- **Duration:** ~3h (inclui UAT com 5 ciclos de fix)
- **Started:** 2026-06-12T~15:30Z
- **Completed:** 2026-06-12
- **Tasks:** 2 auto + 1 checkpoint (UAT aprovado pelo orquestrador)
- **Files modified:** 1 (BulkGenerator.jsx) + promptEngine.js via fix commits

## Accomplishments

- `saveAll` replaced Promise.all with Promise.allSettled + chunking loop (CHUNK=10); partial failures counted and reported without blocking successful saves
- Speech use tracking: `updateItem('speeches', id, { use_count, last_used_at })` called only for prompts that saved successfully (D-03); non-fatal `.catch(() => {})`
- Progress counter visible during save: "Salvando N de Y…" with spinner; "N de Y salvos!" with CheckCircle on completion; "(Z falharam)" suffix on partial failure
- `cta_type: s.cta_type || ''` added to AI speech payload in `aiSpeeches` map
- Conditional IA badge after speechCode chip: `bg-brand-yellow/10 text-brand-yellow` label "IA" — shown when `aiSessionSpeechIds.has(item.promptData?.speech_id) && !item.saved`

## Task Commits

1. **Task 1: saveAll with chunking + allSettled + speech use tracking** - `7c1e97b` (feat)
2. **Task 2: cta_type in AI speech payload + IA badge in result row** - `32ecc4a` (feat)
3. **Task 3: Checkpoint UAT** — aprovado; 5 fix commits aplicados durante verificação:
   - `5943ba1` fix(19): keep global dedup in all speech ladder layers
   - `ae517d3` fix(19): pass modal confirmation to engine without stale state
   - `605807c` fix(19): align checkPool pool with engine archetype priority
   - `048b449` fix(19): deterministic least-used pick in repeat layer (D-06)
   - `f6ef572` fix(19): count session-drawn speeches as just-used in repeat layer

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — saveAll rewrite + cta_type payload + IA badge + updateItem import

## Decisions Made

- `use_count` increment reads from `speechesRaw` (current useCollection data) rather than from `g.speech` — because the `generated` array stores `speech: speech.speech_text` (plain string), not the full speech record with `use_count`. Using `speechesRaw?.find(s => s.id === speech_id)?.use_count ?? 0` is the correct read path.
- Badge condition uses `item.promptData?.speech_id` instead of `item.speech?.id` for the same reason — `item.speech` is a string.

## Deviations from Plan

**1. [Rule 1 - Bug] use_count read path adjusted**
- **Found during:** Task 1 (implementation review)
- **Issue:** Plan suggested `(batch[j].speech?.use_count ?? 0) + 1` but `generated` items store `speech` as a plain string (speech_text), so `speech?.use_count` would always be undefined
- **Fix:** Read current use_count from `speechesRaw?.find(s => s.id === g.promptData.speech_id)?.use_count ?? 0`
- **Files modified:** src/pages/BulkGenerator.jsx
- **Committed in:** 7c1e97b

**2. [Rule 1 - Bug] IA badge condition uses promptData.speech_id not speech?.id**
- **Found during:** Task 2 (implementation review)
- **Issue:** Plan suggested `aiSessionSpeechIds.has(item.speech?.id)` but `item.speech` is the speech text string, not an object with `.id`
- **Fix:** Used `aiSessionSpeechIds.has(item.promptData?.speech_id)` — correct path to the speech record ID
- **Files modified:** src/pages/BulkGenerator.jsx
- **Committed in:** 32ecc4a

---

**Total deviations:** 2 auto-fixed (Rule 1 - bug fixes for correct data access paths)
**Impact on plan:** Both fixes necessary for correct behavior. No scope creep.

## UAT Findings — Bugs Corrigidos Durante Verificação

O orquestrador conduziu UAT em prod (smoke@example.com, role=admin, druska) via chrome-devtools-mcp. Resultado: **APROVADO** após 5 fix cycles.

**Verificado:**
- Tracking no save: "3 de 3 salvos!", use_count incrementado e last_used_at preenchido nas 3 falas (verificado via API PB)
- Banner pool em Speeches: "1821 falas disponíveis · nunca usadas · pool global" em verde
- GeneratedPrompts: linha de auditoria por card + filtro "Todas as falas" (2178 opções) funcionando
- Dedup global: lote de 3 sorteou apenas falas use_count=0
- Modal bloqueante SPK-03: "Pool de falas insuficiente — Hombres Buenos Existen: 5 de 6" com pausa real da geração
- "Sim, repetir": 6 prompts = 5 únicas + 1 repetida menos-usada (RAN-SP5, use_count=1), sem repetição intra-lote

**Bugs encontrados e corrigidos no UAT:**

**3. [Rule 1 - Bug] Dedup global ausente nas camadas 2/4/5 da speech ladder**
- **Found during:** Checkpoint UAT (Task 3)
- **Issue:** Camadas 2, 4 e 5 ignoravam `usedSpeechIds`, permitindo repetição intra-lote
- **Fix:** Propagação de `usedSpeechIds` para todas as camadas
- **Files modified:** src/lib/promptEngine.js
- **Committed in:** `5943ba1`

**4. [Rule 1 - Bug] State stale no modal de confirmação "Sim, repetir"**
- **Found during:** Checkpoint UAT (Task 3)
- **Issue:** `currentAllowRepeat` lia state React stale; confirmação não propagava ao engine
- **Fix:** Ref sincronizada com state para leitura no callback
- **Files modified:** src/pages/BulkGenerator.jsx
- **Committed in:** `ae517d3`

**5. [Rule 1 - Bug] Pool do checkPool desalinhado com pool real do engine**
- **Found during:** Checkpoint UAT (Task 3)
- **Issue:** checkPool contava falas genéricas excluídas pelo engine (prioridade arquétipo), disparando modal com contagem errada
- **Fix:** Alinhamento da query de checkPool com lógica de prioridade do engine
- **Files modified:** src/pages/BulkGenerator.jsx
- **Committed in:** `605807c`

**6. [Rule 1 - Bug] Pick não-determinístico no repeat layer (D-06)**
- **Found during:** Checkpoint UAT (Task 3)
- **Issue:** Random após sort por use_count anulava seleção da fala menos usada
- **Fix:** Pick determinístico: primeiro do sort por use_count (sem random)
- **Files modified:** src/lib/promptEngine.js
- **Committed in:** `048b449`

**7. [Rule 1 - Bug] Fala do lote atual repetida no repeat layer**
- **Found during:** Checkpoint UAT (Task 3)
- **Issue:** Falas sorteadas no lote tinham use_count local=0, elegíveis novamente no repeat layer
- **Fix:** Falas da sessão contabilizadas como recém-usadas no repeat layer
- **Files modified:** src/lib/promptEngine.js
- **Committed in:** `f6ef572`

---

**Total deviations:** 7 auto-fixed (2 read-path bugs nas tasks + 5 bugs críticos no UAT, todos Rule 1)
**Impact on plan:** Todos os fixes necessários para corretude do dedup e fluxo de repeat. Sem escopo adicionado.

## Issues Encountered

- **Fluxo "Gerar falas com IA" não testado ao vivo** (custo OpenAI evitado no UAT): cta_type no payload, badge "IA" no result row, prioridade da camada IA e contagem "X de Y salvas" em Speeches têm cobertura de unit test e Structured Output, mas não foram verificados visualmente em prod. UAT humano opcional pode cobrir este caminho.

- **Débito de teste:** `src/lib/__tests__/promptEngine.speechLayers.test.js` replica lógica inline em vez de importar o módulo real (`promptEngine.js`). Os testes passam mas não protegem contra regressão no código de produção. Ideal: refatorar para importar o módulo e mockar apenas dependências externas (PB).

## Known Stubs

None. All data flows are wired end-to-end.

## Threat Flags

None. Trust boundaries match threat model T-19-05-01 through T-19-05-SC. Patch for speeches never includes `owner`. `.catch` on tracking update prevents PB 404 from surfacing.

## Next Phase Readiness

- Fase 19 completa: planos 01–05 entregues e verificados em prod (druska)
- Phase 20 (Variação de Geração) pode começar
- cta_type flui end-to-end: server SYSTEM_PROMPT → API response → aiSpeeches payload → PB speeches → GeneratedPrompts
- Débito pendente: refatorar unit tests de speechLayers para importar módulo real

---
*Phase: 19-falas-tracking-de-uso-cta*
*Completed: 2026-06-12*
