# PF-3 — Daughter Selfie: pool de falas da filha (plano de implementação)

**Tarefa:** PF-3 do MASTER_PLAN (trilha prompt-factory) · **Data:** 2026-08-15
**Fonte da verdade:** `docs/plans/PF3-daughter-selfie.handoff.md` · **Fluxo:** este PLANO → revisão do Alex → despacho via `ag` → execução → handoff de volta.
**Status:** ⏳ aguardando aprovação do Alex. **Nesta etapa nenhum código foi alterado e nada foi commitado.**

---

## 1. Decisão: pool próprio de falas da filha (opção a) — RECOMENDADA

**Recomendação: opção (a) — criar pool próprio de ~20 falas na voz da filha** e fazer o motor sorteá-las
quando a cena é companion (spec `Daughter Selfie` + `speaker='companion'`), **com guard fail-closed** e
**default seguro para speaker vazio**. Os 30 cenários **não são desativados** — eles passam a funcionar.

### Por que (a) e não (b)

| Critério | (a) Pool próprio | (b) Desativar 30 cenários |
|---|---|---|
| Corrige o defeito (filha entrega a cantada do pai) | ✅ Sim, na origem | ⚠️ Só esconde: os 5 "que funcionam" também carregam fala masculina em 1ª pessoa atribuída à filha — o texto continua errado neles |
| Variedade de conteúdo | Mantém 35 cenários situational_character ativos | Perde 30 de 35 (85% do tipo) → repetição alta nos companion |
| Robustez futura | ✅ Fail-closed: cenário novo sem `speaker='companion'` nunca mais emite fala masculina sob spec daughter | ❌ Defeito reaparece no próximo cenário criado sem `speaker` |
| Trata speaker vazio (456/489) | ✅ Default seguro por scenario_type cobre todos | ❌ Não toca no problema estrutural |
| Custo | ~20 falas prontas (já transcritas do Weuker), 1 campo novo no PB, ~40 linhas no motor, 1 script de import, testes | PATCH de 30 registros (barato) |
| Risco | Pool pequeno → repetição (mitigado por dedup + allowRepeat ordenado por use_count) | Queda de variedade e perda de alcance do formato companion |

**Nota:** as 20 falas do Weuker já estão transcritas no estudo (`03-prompts-e-anotacoes.md:1008-1029`;
4 exemplos em `06-nosso-prompt-factory.md:1240-1243`) — o import é quase copiar-e-colar (ver §3.2).
A opção (b) fica reservada como **contenção/rollback de emergência** (PATCH `status='inactive'` nos 30),
nunca como caminho principal.

---

## 2. Mudanças de código — `src/lib/promptEngine.js`

### 2.1 Novo helper puro: `resolveSpeaker(scenario)` (default seguro para speaker vazio)

Hoje `speakerIsCompanion` (linhas 192-198) só dispara com `scenario.speaker === 'companion'` — com o campo
vazio em 456/489 cenários, o bloco `**fala:**` masculino sai sem dono. Adicionar:

```js
// Default seguro para speaker vazio: o tipo de cena decide quem fala.
// situational_character → a cena é companion (spec Daughter Selfie) → o acompanhante (a filha) fala.
// Solo/vehicle/movement → sem acompanhante → protagonista (main) fala.
export function resolveSpeaker(scenario) {
  const raw = (scenario?.speaker || '').trim()
  if (raw) return raw
  return scenario?.scenario_type === 'situational_character' ? 'companion' : 'main'
}
```

- Usado em `buildPrompt` (linha 192): `const speakerIsCompanion = isCompanion && resolveSpeaker(scenario) === 'companion'`.
- **Efeito colateral contido:** só os ~30 situational_character com speaker vazio mudam de comportamento
  (era fala sem dono → passa a ser `**fala (companion):**`). Solo/vehicle/movement com speaker vazio
  continuam `main` (nenhuma regressão). Os 5 com `speaker='companion'` inalterados.

### 2.2 Reordenar a etapa 5: cenário → spec → fala (para o pool depender da cena sorteada)

Hoje a fala é sorteada **antes** do cenário (fala: linhas 621-625; cenário: linha 626; spec: linhas 634-636),
mas a decisão "fala da filha" depende do cenário/spec. Reordenar dentro de `generateSlotPrompt`:

1. **Sortear o cenário** logo após a etapa 3 (availableScenarios já está pronto, linhas 501-519 — o sorteio
   é só mover a linha 626 para antes da etapa 4). `availableScenarios` nunca fica vazio (fallback na linha 503).
2. **Selecionar a spec** na sequência (mover linhas 634-636 para junto do sorteio do cenário) e derivar
   `specIsCompanion = (techSpec.camera_type === 'companion' || /daughter/i.test(techSpec.name || ''))`.
3. **Sortear a fala** com o pool certo:
   - `needsDaughterPool = specIsCompanion && resolveSpeaker(scenario) === 'companion'` → sorteio no
     **daughterPool** (ver §2.3), ignorando a camada 0 IA (aiSessionSpeechIds) — falas IA da sessão são do
     pool geral; quando companion, elas só entram se tiverem `speech_role='daughter'` (raro; decisão v1:
     ignorar e documentar).
   - senão → ladder atual intacta (camada 0 IA → match → fallback → repetidas), **zero mudança**.
4. **Outfit** e `buildPrompt` seguem como estão (etapa 5b, linhas 638-676).

O retorno e o contrato da função não mudam (mesmo shape `{ speech, scenario, outfit, techSpec, prompt, caption }`).

### 2.3 Pool de falas da filha (daughterPool) — onde entra

Nova constante + filtro ao lado do pool de falas atual (etapa 4, após linha 488):

```js
// Falas na voz da filha (3ª pessoa sobre o pai) — pool companion (PF-3).
// Marcadas com speech_role='daughter' na coleção speeches (campo novo, select '' | 'daughter').
const daughterPool = speeches.filter(s =>
  s.speech_role === 'daughter' &&
  s.status === 'active' &&
  (!page || s.language === page.language)   // mesma regra de language do pool normal
)
```

Quando `needsDaughterPool`:
- Rodar a **mesma ladder** (`pickLadder`, linhas 562-598) sobre o daughterPool — dedup por `usedSpeechIds`
  preservado em todas as camadas; com `allowRepeat=true` e pool esgotado, a camada de repetidas filtra
  **o daughterPool** (nunca o pool masculino).
- Específica-primeiro: se houver falas daughter com `archetype === persona.archetype`, rodar ladder nelas;
  senão/ esgotadas, cair no daughterPool genérico (sem archetype) — espelho do comportamento match/fallback.

### 2.4 Guard fail-closed: spec companion + fala sem dono → NUNCA fala masculina

Invariante: **sob spec companion, toda fala emitida pertence ao daughterPool.**

- Se `needsDaughterPool` e o daughterPool estiver vazio **ou** esgotado sem `allowRepeat` → retornar `null`
  (mesmo caminho do D-07, linha 629: "gera só o que dá e para"). Nunca cai na ladder masculina.
  Com `allowRepeat=true` (caminho do Bulk), a camada de repetidas reutiliza falas da filha — nunca as do pai.
- Em `buildPrompt`, defesa em profundidade: `speakerIsCompanion` usa `resolveSpeaker` (§2.1); se a fala
  chegou sem `speech_role='daughter'` num prompt companion (path manual), o texto sai marcado como fala do
  acompanhante — o guard real é no gerador automático; o path manual é corrigido pelos dados (§3).
- **Conflito de dados:** `speaker='main'` explícito + spec companion (criador declarou pai falando, contraria
  a spec) → fail-closed: retornar `null` + `console.warn` com o id do cenário. A correção de dado é via PATCH (§3).

---

## 3. Dados — PocketBase (PATCH in place, ids `c_<id>`, nunca wipe)

### 3.1 Query dos 30 cenários (lista para revisão por caso)

REST (mesmo padrão dos scripts `scripts/fix_colleague_prompts.py` — `auth()` + `get_all`):

```
GET /api/collections/scenarios/records
  ?filter=(scenario_type="situational_character" && status="active" && speaker!="companion")
  &fields=id,scenario_name,scenario_code,speaker,scenario_type,status,archetype,time_of_day
  &perPage=200
```

Esperado: **30 registros** (35 ativos − 5 com `speaker='companion'`; medido em prod 12/08). Rodar em
**dry-run** e revisar com Alex a `scenario_description` de cada um antes de qualquer PATCH.

### 3.2 Estratégia PATCH por caso (recomendada)

| Caso | Critério | PATCH |
|---|---|---|
| **A — normalizar (esperado: ~30)** | `speaker` vazio ou `'main'` e a descrição é cena pai+filha (spec Daughter Selfie é a única spec companion ativa → todo situational_character casa com ela) | `speaker='companion'` — deixa o dado consistente com o comportamento novo do código e cobre o path manual (PromptGenerator) |
| **B — inativar (exceções, se houver)** | descrição que claramente NÃO é pai+filha (ex.: cena em dupla genérica) | `status='inactive'` |
| **C — manter (se Alex preferir)** | nenhum | nenhum — o guard do código já resolve |

Proposta: **PATCH `speaker='companion'` nos 30 (caso A)**, um por um, com dry-run + diff antes; exceções
para o caso B somente após a revisão do Alex. Nenhum `DELETE`, nenhum wipe.

Script novo: `scripts/patch-daughter-speaker.py` (modelo: `scripts/patch-image-captions.py` /
`scripts/import-faith-speeches.py` — `argparse`, `--dry-run`/`--commit`, `auth()`/`req()`/`get_all()` do
`fix_colleague_prompts`, aborta se o primeiro PATCH for rejeitado).

### 3.3 Import das 20 falas da filha

- **Campo novo na coleção `speeches`:** `speech_role` (select, valores `''` | `'daughter'`, default `''`).
  Necessário para isolar o pool sem poluir eixos existentes (não usar `emotion_category` — é eixo de slot;
  não usar `archetype` — é eixo de persona).
- **Script:** `scripts/import-daughter-speeches.py` (modelo: `import-faith-speeches.py`) com as 20 falas do
  Weuker (anexo A), campos:
  `speech_code: 'WK-D-001'…'WK-D-020'`, `speech_text`, `language: 'Spanish'`, `speech_role: 'daughter'`,
  `emotion_category: 'conexão emocional'` (casa com os slots; o sorteio do daughterPool usa só dedup),
  `intensity_level: 2`, `target_audience: 'Mujeres 40+'`, `status: 'active'`, `cta_type` conforme padrão
  (ver KW regex do import-faith), `legacy_id: 'weuker-daughter-001'…`, `owner` herdado (mesmo truque da linha 13).
  Dedup por `speech_text` (idêntico ao import-faith) e dry-run antes do `--commit`.

---

## 4. Testes novos

**Arquivo novo:** `src/lib/__tests__/promptEngine.daughterPool.test.js` — mesmo padrão dos testes atuais
(`promptEngine.speechLayers.test.js` / `falaPool.test.js`): lógica pura replicada inline, sem import de
módulo (evita dependência de PocketBase/storage), `assert` manual + `process.exit(1)` em falha.

Casos:
- (a) cena companion (`speaker='companion'`) → seleção cai no daughterPool, mesmo com pool masculino cheio.
- (b) `speaker` vazio em `situational_character` → `resolveSpeaker` devolve `'companion'` → daughterPool.
- (c) `speaker` vazio em `solo`/`vehicle`/`movement` → `'main'` → pool normal (sem regressão).
- (d) daughterPool **vazio desde o início** → `null` (fail-closed: 500 falas masculinas disponíveis não entram).
- (e) daughterPool esgotado + `allowRepeat=false` → `null` (nunca fala masculina sob spec companion).
- (f) daughterPool esgotado + `allowRepeat=true` → repetidas **do daughterPool** (use_count crescente), nunca masculinas.
- (g) dedup: fala da filha já usada não volta sem allowRepeat.
- (h) fallback: daughter com archetype esgotado → daughter genérico (top-up, espelho falaPool).
- (i) `speaker='main'` explícito + spec companion → fail-closed `null` (conflito de dados).

Opcional: 1 caso em `promptEngine.speechLayers.test.js` documentando que a camada 0 IA é ignorada quando
`needsDaughterPool` (decisão §2.2).

**Como rodar:** os testes do repo não usam jest — `node src/lib/__tests__/promptEngine.daughterPool.test.js`
(+ os existentes `speechLayers`, `falaPool`) e `npm run build` para o bundle (`dist/`).

---

## 5. Ordem de execução

1. **Código (TDD):** `resolveSpeaker` + reordenação cenário→spec→fala + daughterPool + guard fail-closed →
   testes novos primeiro (red), depois a implementação (green) → rodar os 3 arquivos de teste → `npm run build`.
2. **Dados (dry-run primeiro):** criar campo `speech_role` na coleção speeches → `import-daughter-speeches.py`
   `--dry-run` → revisar → `--commit` (20 falas) → query §3.1 em dry-run → revisão por caso com Alex →
   `patch-daughter-speaker.py` `--dry-run` → revisar diff → `--commit` (30 cenários → `speaker='companion'`).
3. **Verificação em staging/prod controlada** (§7) → handoff de volta para o Hermes registrar no MASTER_PLAN.

Restrições duras: só PATCH no PB; não tocar em outras PF; **nada em produção sem Alex aprovar plano E código**.

---

## 6. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Pool pequeno (20 falas) → repetição nos companion | Dedup por `usedSpeechIds` + camada de repetidas ordenada por `use_count`/`last_used_at` (já existente); monitorar `generated_prompts` 2-3 dias; pool é extensível (mesmo `speech_role`) |
| Reordenar o sorteio muda a sequência de `Math.random` | Irrelevante: seleção sem seed, sem determinismo exigido neste caminho; validar que `availableScenarios` nunca fica vazio (fallback linha 503) |
| `resolveSpeaker` muda 30 cenários | Mudança é o objetivo (fala sem dono → atribuída); testes (b)/(c) garantem que solo/vehicle/movement não regridem |
| Camada 0 IA ignorada em companion | Comportamento documentado (§2.2); alternativa futura: filtrar aiPool por `speech_role='daughter'` |
| Spec companion inativada no futuro | `pickCompatibleTechSpec` cai para standard → `isCompanion=false` → pool normal (comportamento atual, sem defeito) |
| PATCH errado nos 30 cenários | Dry-run + diff por registro antes do commit; nunca wipe; rollback = PATCH reverso (guardar o valor original de `speaker` no log do dry-run) |
| Duplicidade no import das falas | Dedup por `speech_text` (mesmo do import-faith) + `speech_code` único `WK-D-###` |
| Regressão no build | `npm run build` + rodar TODOS os `__tests__/*.test.js` antes de qualquer commit |

---

## 7. Verificação em staging

1. **Unit:** `node src/lib/__tests__/promptEngine.daughterPool.test.js` (e os demais) — 0 falhas.
2. **Bundle:** `npm run build` sem erros.
3. **Dados:** dry-runs dos dois scripts com diff revisado; conferir no PB 20 falas `speech_role='daughter'`
   ativas e 30 cenários com `speaker='companion'` (query §3.1 deve retornar 0 registros após o PATCH).
4. **Funcional (staging do app se houver `VITE_PB_URL` de staging — senão, teste controlado em prod com
   aprovação do Alex):** gerar ~10 prompts com cenários situational_character e conferir em cada um:
   - bloco `**fala (companion):**` presente;
   - texto em 3ª pessoa sobre o pai (nunca cantada em 1ª pessoa masculina);
   - spec `Daughter Selfie` presente e o pai descrito como mudo;
   - nenhum prompt com `**fala:**` sem dono sob spec daughter.
5. **Janela de observação:** 2-3 dias de `generated_prompts` — conferir rotação das 20 falas e ausência de
   prompt com fala masculina em cenário companion.

---

## 8. Fora de escopo / rollback

- **Fora de escopo:** PF-1 (CTA), PF-2 (FIX 1/3 casar spec×cenário), PF-5 (fé no vídeo), higienização. O pool
  de falas da filha não interfere nos eixos de emoção/intensidade/formalidade existentes.
- **Rollback do código:** reverter o commit (mudanças isoladas em `promptEngine.js` + arquivo de teste novo).
- **Rollback dos dados:** PATCH reverso (`speaker` original dos 30 registros, salvo no log do dry-run;
  falas da filha → `status='inactive'` em lote, sem DELETE).

---

## Anexo A — 20 falas da filha (transcritas do Weuker, `03-prompts-e-anotacoes.md:1008-1029`)

```
WK-D-001  Les presento al hombre más increíble del mundo… mi papá.
WK-D-002  Mi papá no necesita filtros para ser perfecto. Mírenlo.
WK-D-003  Señoras, este hombre ya está ocupado… es mi papá.
WK-D-004  Si buscan un hombre de verdad, así se ve uno. Mi papá.
WK-D-005  ¿Quieren saber cómo es un caballero de verdad? Les presento a mi papá.
WK-D-006  Este es mi papá y sí, es tan increíble como se ve.
WK-D-007  Todas quieren un hombre así… pero este ya es mío. Es mi papá.
WK-D-008  Mi papá les quiere decir algo bonito hoy. Escuchen.
WK-D-009  El hombre más guapo del mundo tiene una hija muy orgullosa. Soy yo.
WK-D-010  Cada vez que salgo con mi papá, todas lo miran. Y yo entiendo por qué.
WK-D-011  Mi papá es la prueba de que los hombres buenos sí existen.
WK-D-012  Tengo el papá más lindo del mundo y no me canso de presumirlo.
WK-D-013  Dicen que los hombres como mi papá ya no existen. Aquí está la prueba.
WK-D-014  Si tu papá no es así de guapo… lo siento mucho.
WK-D-015  Hoy mi papá está de buen humor y quiso grabar conmigo. Disfruten.
WK-D-016  Señoras, dejen de buscar. El hombre perfecto es mi papá.
WK-D-017  Mi papá a los 47 dando cátedra de cómo envejecer con estilo.
WK-D-018  No es actor, no es modelo. Es mi papá y es así de real.
WK-D-019  Les presento al amor de mi vida… mi papá. Las enamora sin intentarlo.
WK-D-020  Admiren a este señor. Es mi papá y es el mejor del mundo.
```

*(Verificar a faixa etária "47" da WK-D-017 contra a persona antes do commit — ajustar se a persona-alvo
for de outra idade.)*

---

## Checklist do entregável

- [ ] Recomendação (a) pool vs (b) desativar, com custo/impacto — §1
- [ ] Mudanças de código detalhadas (resolveSpeaker, reordenação, daughterPool, guard fail-closed) — §2
- [ ] Query dos 30 cenários + estratégia PATCH por caso — §3
- [ ] Testes novos (arquivo `promptEngine.daughterPool.test.js`) — §4
- [ ] Ordem, riscos, verificação em staging — §5-§7
