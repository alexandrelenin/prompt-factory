# PF-3 — Daughter Selfie: 30 cenários com fala masculina sob spec "a filha é a única voz" — handoff

**Tarefa:** PF-3 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de codar** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO.** Plano em
> `docs/plans/PF3-daughter-selfie.plan.md`.

---

## 1. Contexto verificado (15/08 — código real; dados de prod medidos 12/08)

A spec `Daughter Selfie` (uma das 4 `technical_specs`) instrui o Veo3: *"The father does **NOT**
speak… The daughter's voice is the **ONLY** voice"* — cena com a filha falando, pai mudo.
O motor tem o mecanismo para isso: `speakerIsCompanion` (`promptEngine.js:192-198`) — quando
`scenario.speaker === 'companion'`, a fala é atribuída ao acompanhante (a filha) com o bloco
`**fala (companion):**`.

**Medido em prod (12/08):**

| | |
|---|---:|
| Cenários `situational_character` ativos | 35 |
| ↳ com `speaker = 'companion'` | **5** |
| ↳ **sem** (`main` ou vazio) → Daughter Selfie sem atribuição | **30** |
| Cenários ativos com campo `speaker` VAZIO (todos os tipos) | 456 de 489 |

## 2. O problema

Nos 30 casos quebrados, o prompt sai assim:
- a spec diz "a filha é a ÚNICA voz; o pai NÃO fala"
- mas o bloco `**fala:** "<frase romântica em 1ª pessoa masculina para a espectadora>"` vem **sem
  dono** — e o Veo3 dá a cantada na voz do pai (ou gera inconsistência).

Ou seja: **a filha entrega a cantada do pai**, exatamente o oposto do que a spec manda.
É o pior defeito de montagem do motor (GAP 6 do estudo 06).

## 3. Decisão a planejar (2 caminhos — o plano deve recomendar um)

1. **Pool próprio de falas da filha** — criar (ou importar) ~20 falas na voz da filha
   (ex.: "Papá merece alguien que…", frases de filha elogiando o pai — o Weuker tem 20 assim;
   ver exemplos em `06-nosso-prompt-factory.md:1240-1243`) e fazer `generateSlotPrompt` sortear
   delas quando `camera_type='companion'` e `speaker='companion'`.
2. **Desativar os 30 cenários** que não têm `speaker='companion'` (PATCH `status='inactive'`),
   mantendo os 5 que funcionam — barato, perde variedade.

## 4. Escopo do plano

1. Código (`promptEngine.js` + possivelmente `generateSlotPrompt` linha 444+):
   - onde entra o pool de falas da filha (filtro por `archetype`/categoria nova?)
   - guard contra o estado quebrado: spec companion + fala sem dono NUNCA deve sortear fala
     masculina romântica (fail-closed ou fallback)
   - `speaker` vazio em 456/489: decidir default seguro por `scenario_type`
2. DADOS (PocketBase, PATCH in place): query dos 30 cenários; proposta por caso
   (corrigir `speaker` vs inativar vs agrupar em pool). Nunca wipe.
3. Testes: novo caso em `promptEngine.speechLayers.test.js` (ou novo arquivo) cobrindo
   companion+sem fala de filha.

## 5. Restrições duras

- Só PATCH no PB (ids `c_<id>`). Não tocar em outras PF. `npm run build && npm run test`.
- Nada de produção sem Alex aprovar plano E código.

## 6. Entregável do PLANO

- [ ] `docs/plans/PF3-daughter-selfie.plan.md`: recomendação (pool vs desativar) com custo/impacto,
  diffs, ordem, testes, verificação em staging.

## 7. Ponteiros

| O quê | Onde |
|---|---|
| speakerIsCompanion / fala companion | `src/lib/promptEngine.js:192-198` |
| generateSlotPrompt (ladder) | `src/lib/promptEngine.js:444-677` |
| SCENARIO_TYPE_TO_CAMERA_TYPE | `src/lib/promptEngine.js:346-353` |
| Falas de filha do Weuker (exemplos) | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md:1240-1243` |
| GAP 6 (30 quebrados) | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §7.6 |
| MASTER_PLAN | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
