# PF-2 — FIX 1/3: casar spec com cenário + anti-alucinação + camera_style + disclaimer — handoff

**Tarefa:** PF-2 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de codar** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra no painel.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO.** Nada de código. Plano em
> `docs/plans/PF2-fix1-3-cenario-spec.plan.md`: mudanças exatas, riscos, ordem, teste, o que NÃO fazer.

---

## 1. Contexto verificado (código real, 15/08 — promptEngine.js/server.js NÃO mudaram desde 12/08)

O prompt Veo3 é montado por `buildPrompt()` (`src/lib/promptEngine.js:137-222`). A spec técnica
(`technical_specs`, 4 registros ativos) define `camera_type` (`standard|companion|dialogue|walk|vehicle`)
e carrega os **prompts negativos destilados de erro** do Weuker. Três defeitos de montagem:

## 2. O problema (4 pontos, com linhas)

### 2.1 🔴 FIX 1 — spec não casa com o cenário (76 cenários hoje)

`pickCompatibleTechSpec()` (`promptEngine.js:370-397`) escolhe a spec pelo `scenario_type`
(`solo|situational_character|vehicle|movement` → `SCENARIO_TYPE_TO_CAMERA_TYPE`, linha 346).
MAS: medido em prod (12/08), **76 cenários ativos** têm descrição com linguagem de selfie
("camera held at selfie angle", "films himself", "encuadre selfie") e recebem spec `Cinematic
Walk`/`vehicle` — prompt contraditório (selfie parado + spec de câmera em movimento).
E o `SCENARIOS_FACTORY` (`api/server.js:549-570`) ainda instrui pedir "encuadre selfie íntimo" em
**todo** cenário — inclusive os de movimento/veículo (linha 541).

### 2.2 🔴 FIX 3 — environment_type e time_of_day existem no banco e NUNCA entram no prompt

Os cenários têm `environment_type` (`indoor|outdoor`) e `time_of_day` (11 valores, ex:
`sunset`, `night`) — mas `buildPrompt()` não os injeta. Sem isso o Veo3 pode gerar **clima
indoor num cenário externo** (anti-alucinação). O Weuker tinha um `environmentGuard` no template
dele (`03-prompts-e-anotacoes.md:850`): injetar `**environment_guard:**` com o clima certo.

### 2.3 🔴 cameraStyle é dead code

`buildPrompt()` computa `cameraStyle` (`promptEngine.js:153-185`) mas o `sections` (linha 202-221)
**nunca emite** a linha `**camera_style:**`. 30 linhas mortas — o valor mais informativo da cena
não chega ao Veo3.

### 2.4 🟡 Falta o disclaimer "100% fictional"

O template do Weuker tem `**IMPORTANT: This is a 100% fictional character. NOT a real person.**
(03:841). O nosso não tem. Barato (1 linha), reduz risco de match com pessoa real.

## 3. Escopo do plano

1. `src/lib/promptEngine.js`:
   - emitir `**camera_style:**` no `sections` (a variável já existe)
   - injetar `environment_type`/`time_of_day` do cenário no prompt (FIX 3, com mapa de luz por
     bucket — ver `TIME_OF_DAY_TO_BUCKET`, linha 313)
   - disclaimer "100% fictional character" no cabeçalho
2. `api/server.js` — `SCENARIOS_FACTORY` (linha 541): parar de pedir "encuadre selfie" em
   cenário não-solo; instruir coerência spec↔cena
3. DADOS (PocketBase, PATCH in place): decidir o que fazer com os **76 cenários ativos**
   conflitantes — reclassificar `scenario_type` OU ajustar a descrição OU marcar inativo.
   O plano deve listar a query de identificação e a proposta por caso (amostra, não os 76 à mão).
   ⚠️ Só PATCH, nunca wipe (ids `c_<id>` compartilhados com autopost).
4. Testes: `src/lib/__tests__/promptEngine.*.test.js` (falaPool, speechLayers) + novos asserts
   para camera_style emitido e environment_guard.

## 4. Restrições duras

- Só PATCH no PB. Não tocar em outras PF (1,3,4,5...). `npm run build && npm run test`.
- Nada de produção sem Alex aprovar plano E código.
- Não reverter o `CAPTION_FROM_SPEECH_TEXT` (PF-10 decide).

## 5. Entregável do PLANO

- [ ] `docs/plans/PF2-fix1-3-cenario-spec.plan.md`: diffs propostos (promptEngine.js + server.js +
  query PB), ordem, testes afetados/novos, riscos, como verificar em staging (druska).
- [ ] Nenhuma alteração de código ainda.

## 6. Ponteiros

| O quê | Onde |
|---|---|
| buildPrompt / sections | `src/lib/promptEngine.js:137-222` |
| cameraStyle dead code | `src/lib/promptEngine.js:153-185` (computa) vs `:202-221` (não emite) |
| pickCompatibleTechSpec | `src/lib/promptEngine.js:370-397` |
| SCENARIO_TYPE_TO_CAMERA_TYPE | `src/lib/promptEngine.js:346-353` |
| TIME_OF_DAY_TO_BUCKET | `src/lib/promptEngine.js:313-335` |
| SCENARIOS_FACTORY (selfie em tudo) | `api/server.js:549-570` |
| Template do Weuker (environmentGuard + fictional) | `~/projects/weuker/yesmidia/estudo/03-prompts-e-anotacoes.md:839-855` |
| GAP FIX 1/3 documentado | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §7 (itens 3-5 da prioridade) |
| MASTER_PLAN (controle) | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
