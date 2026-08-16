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
| Custo | ~20 falas novas ORIGINAIS (anexo A), migração aditiva de 1 campo no PB (§3.4), ~40 linhas no motor, 1 script de import, testes | PATCH de 30 registros (barato) |
| Risco | Pool pequeno → repetição (mitigado por dedup + allowRepeat ordenado por use_count) | Queda de variedade e perda de alcance do formato companion |

**Nota (correção 2 do parecer PF-3 — originalidade):** o anexo A traz **20 falas novas, originais, escritas
para este plano** (voz da filha, em espanhol) — **nada é transcrito de terceiros**. Material de terceiros
(ex.: falas do Weuker citadas em `03-prompts-e-anotacoes.md:1008-1029` / `06-nosso-prompt-factory.md:1240-1243`)
**não será importado** sem autorização/licença explícita registrada antes do import (gate em §3.3).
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
   - **Declaração na UI/operação (observação do parecer PF-3):** a limitação acima (camada 0 IA ignorada no
     caminho daughter) deve ser declarada na UI/operação e **medida na validação de staging** (§7) — decisão
     v1 aceitável, desde que declarada e medida.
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

### 3.3 Import das 20 falas da filha (novas, originais)

- **Requisito de origem (correção 2 do parecer):** o anexo A contém **20 falas novas originais** escritas
  para este plano. **Nenhum material transcrito de terceiros (incluindo as falas do Weuker) será importado**
  sem autorização/licença explícita registrada antes do import — se houver reuso de material de terceiros,
  anexar ao plano o documento de autorização/licença e só então importar.
- **Campo `speech_role`:** adicionado pela **migration versionada**
  `deploy/pocketbase/pb_migrations/<timestamp>_add_speech_role.js` (up/down, aplicada no boot — ver §3.4),
  nunca manualmente.
  Select **opcional** com valores `''` | `'daughter'`, default `''`. Necessário para isolar o pool sem
  poluir eixos existentes (não usar `emotion_category` — é eixo de slot; não usar `archetype` — é eixo de
  persona).
- **Script:** `scripts/import-daughter-speeches.py` (modelo: `import-faith-speeches.py`) com as 20 falas do
  anexo A, campos:
  `speech_code: 'PF3-D-001'…'PF3-D-020'`, `speech_text`, `language: 'Spanish'`, `speech_role: 'daughter'`,
  `emotion_category: 'conexão emocional'` (casa com os slots; o sorteio do daughterPool usa só dedup),
  `intensity_level: 2`, `target_audience: 'Mujeres 40+'`, `status: 'active'`, `cta_type` conforme padrão
  (ver KW regex do import-faith), `legacy_id: 'pf3-daughter-001'…`, `owner` herdado (mesmo truque da linha 13).
  Dedup por `speech_text` (idêntico ao import-faith) e dry-run antes do `--commit`.
- **Reimportação (correção 4 do parecer):** `--force` **não** reprocessa arquivos já movidos para
  `processados/`; reprocessar exige etapa explícita que devolva a fonte para `entrada/` antes de rodar.

### 3.4 Migração aditiva de schema — `speeches.speech_role` (correção 1 do parecer — RODADA 2)

`speech_role` é um campo novo persistido: **não será criado manualmente** e **nenhuma migration já aplicada
será editada**. O contrato do repositório é que o schema é **versionado em
`deploy/pocketbase/pb_migrations/*.js` e aplicado no boot do container** (D-01,
`1700000015_v4_schema_foundation.js:21-24`; deploy via `docker cp /app/pb_migrations/` + restart, D-03).
Logo, o mecanismo obrigatório é uma **migration versionada JS**, no padrão real de
`1700000014_speaker_field.js` (up/down, idempotente, `SelectField` opcional):

- **Migration nova (obrigatória, commitada e entregue pelo processo normal):**
  `deploy/pocketbase/pb_migrations/<timestamp>_add_speech_role.js` — `<timestamp>` segue a sequência do
  diretório (última atual: `1700000016_reviewer_seed.js` → próxima `1700000017`). Estrutura no padrão real
  (`migrate((app) => {…}, (app) => {…})`):
  - **up:** idempotente (`sc.fields.getByName("speech_role")` → skip se já existir) — adiciona à coleção
    `speeches` um `SelectField` com `name: "speech_role"`, `required: false`, `maxSelect: 1`,
    `values: ["", "daughter"]` (select **opcional** `'' | 'daughter'`, default `''`); aborta com erro se
    `speeches` não existir. Não toca em nenhum outro campo/coleção.
  - **down:** `sc.fields.removeByName("speech_role")` (mesmo padrão da down de `1700000014_speaker_field.js`).
  - A migration entra no **mesmo commit** do restante do PF-3 e é aplicada automaticamente pelo boot em cada
    ambiente — nada é aplicado por fora do fluxo de migrations.
- **Helper opcional (complemento, NÃO substituto):** `scripts/migrate-add-speech-role.py` pode existir
  (modelo: `provision-image-collections.py`), mas **não substitui a migration** — seu papel fica restrito a
  conveniência operacional/verificação (ex.: conferir idempotência ou estado do campo via API); o schema é
  sempre entregue pela migration JS no boot.
- **Rollout (ordem corrigida — correção 2 do parecer, RODADA 2):**
  1. **Staging:** commit da migration → deploy → boot aplica a migration em **staging** → validar em staging
     (import dry-run → commit, geração/testes de prompts, §7);
  2. **Aprovação do Alex** (gate explícito antes de qualquer passo de produção);
  3. **Prod:** só então o mesmo commit/deploy → boot aplica a **mesma migration** em prod → mesma sequência
     de import/validação. Ambos os ambientes ficam com schema idêntico, evitando divergência em ambientes
     reconstruídos.
- **Rollback:** a própria migration tem `down` (remove `speech_role`); como o campo é aditivo e opcional,
  alternativa é **manter o campo inerte** (default `''`; nada lê `speech_role` além do daughterPool). Nenhum
  dado existente é alterado e nenhuma migration aplicada é reescrita.

---

## 4. Testes novos

**Arquivo novo:** `src/lib/__tests__/promptEngine.daughterPool.test.js` — no **padrão do módulo real via
bundle esbuild de `generateCaption.test.js`** (correção 3 do parecer): bundlar `src/lib/promptEngine.js`
com esbuild (`--bundle --format=esm --platform=node` + `--define:import.meta.env={...}`), importar o módulo
REAL e exercitar `generateSlotPrompt`/`buildPrompt` de verdade; `assert` manual + `process.exit(1)` em falha.
O teste inline (réplica da lógica) pode permanecer **apenas como complemento**, nunca como prova da
implementação.

Casos (todos no módulo real via bundle):
- (a) cena companion (`speaker='companion'`) → seleção cai no daughterPool, mesmo com pool masculino cheio.
- (b) **companion SEM pool** (daughterPool vazio desde o início) → `null` (fail-closed: 500 falas masculinas
  disponíveis não entram).
- (c) `speaker` vazio em `situational_character` → `resolveSpeaker` devolve `'companion'` → daughterPool.
- (d) `speaker` vazio em `solo`/`vehicle`/`movement` → `'main'` → pool normal (sem regressão).
- (e) **`speaker='main'` explícito + spec companion** → fail-closed `null` (conflito de dados).
- (f) daughterPool esgotado + `allowRepeat=false` → `null` (nunca fala masculina sob spec companion).
- (g) daughterPool esgotado + `allowRepeat=true` → repetidas **do daughterPool** (use_count crescente), nunca masculinas.
- (h) dedup: fala da filha já usada não volta sem allowRepeat.
- (i) fallback: daughter com archetype esgotado → daughter genérico (top-up, espelho falaPool).

Opcional (complemento inline): 1 caso em `promptEngine.speechLayers.test.js` documentando que a camada 0 IA
é ignorada quando `needsDaughterPool` (decisão §2.2).

**Como rodar (não existe `npm run test` no repo — parecer transversal):** `npm run build` (bundle `dist/`) e
loop de TODOS os `src/lib/__tests__/*.test.js` com `node` — incluindo `generateCaption.test.js` e o novo
`promptEngine.daughterPool.test.js`.

---

## 5. Ordem de execução (ordem corrigida — correção 2 do parecer, RODADA 2)

**Princípio:** a migration + import + geração/testes acontecem **primeiro em staging**; a aprovação do Alex
fecha a validação de staging; **só então** a mesma migration/import é aplicada em produção. Nada em prod
antes da validação de staging estar concluída e aprovada.

1. **Código (TDD):** `resolveSpeaker` + reordenação cenário→spec→fala + daughterPool + guard fail-closed →
   testes novos primeiro (red), depois a implementação (green) → rodar TODOS os `src/lib/__tests__/*.test.js`
   (loop com `node`) → `npm run build`. (Ainda sem deploy.)
2. **STAGING — migration + import + dados (dry-run primeiro):** commit da migration versionada
   `deploy/pocketbase/pb_migrations/<timestamp>_add_speech_role.js` (§3.4) → deploy → boot aplica a migration
   **em staging** → conferir o campo `speech_role` presente (GET do schema) → `import-daughter-speeches.py`
   `--dry-run` → revisar → `--commit` (20 falas novas) → query §3.1 em dry-run → revisão por caso com Alex →
   `patch-daughter-speaker.py` `--dry-run` → revisar diff → `--commit` (30 cenários → `speaker='companion'`).
3. **Validação em STAGING:** geração/testes em staging (§7) — prompts companion com `**fala (companion):**`,
   fail-closed sem fala masculina, rotação do pool. **Aprovação do Alex** (gate explícito) para seguir a
   produção.
4. **PROD (somente após a aprovação):** o mesmo commit/deploy → boot aplica a **mesma migration** em prod →
   mesmo import (`--dry-run` → revisar → `--commit`) → mesma query/PATCH dos 30 cenários (dry-run → diff →
   commit) → verificação controlada (§7) → handoff de volta para o Hermes registrar no MASTER_PLAN.

Restrições duras: só PATCH no PB; não tocar em outras PF; **nada em produção sem Alex aprovar plano E código
E a validação de staging concluída**.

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
| Duplicidade no import das falas | Dedup por `speech_text` (mesmo do import-faith) + `speech_code` único `PF3-D-###` |
| Regressão no build | `npm run build` + rodar TODOS os `__tests__/*.test.js` antes de qualquer commit |

---

## 7. Verificação em staging

1. **Unit:** loop de TODOS os `src/lib/__tests__/*.test.js` com `node` (inclui o novo
   `promptEngine.daughterPool.test.js`) — 0 falhas.
2. **Bundle:** `npm run build` sem erros.
3. **Dados:** campo `speech_role` (select `''|'daughter'`) presente via migration versionada aplicada no boot
   — **em staging primeiro**; conferir via GET do schema; dry-runs dos scripts com diff revisado; conferir no
   PB (staging) 20 falas `speech_role='daughter'` ativas e 30 cenários com `speaker='companion'` (query §3.1
   deve retornar 0 registros após o PATCH). Somente após a aprovação do Alex (gate §5), repetir a conferência
   em prod com a **mesma migration** aplicada no boot de prod.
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
  falas da filha → `status='inactive'` em lote, sem DELETE). **Correção do parecer (item 4):** `--force`
  NÃO reprocessa arquivos em `processados/` — reimportar exige etapa explícita que devolva a fonte para
  `entrada/` antes; rollback de schema via **`down` da própria migration versionada** (§3.4), nunca editar
  migration aplicada.

---

## Anexo A — 20 falas da filha (NOVAS e originais, escritas para este plano)

**Origem:** texto original criado para o PF-3 (voz da filha, espanhol, 3ª pessoa sobre o pai) — **não** é
transcrição do Weuker nem de qualquer terceiro. Requisito da correção 2 do parecer: só importar material de
terceiros com autorização/licença explícita registrada (§3.3). Códigos `PF3-D-###` (não `WK-D-###`).

```
PF3-D-001  A mi lado está mi papá, y no hay nadie en el mundo a quien admire más.
PF3-D-002  Mi papá me enseñó que el amor se demuestra todos los días, y hoy lo demuestra conmigo.
PF3-D-003  Este hombre que ven aquí es mi papá: mi mejor ejemplo y mi mayor orgullo.
PF3-D-004  Si buscan un hombre de valores, no busquen más. Mi papá es la prueba.
PF3-D-005  Mi papá trabaja duro para que a mí no me falte nada. Por eso lo presumo.
PF3-D-006  Dicen que el primer amor de una hija es su papá. El mío me puso el listón muy alto.
PF3-D-007  Mi papá no necesita grandes gestos: su mirada ya dice todo.
PF3-D-008  Este es mi papá, el hombre que siempre creyó en mí.
PF3-D-009  Cada vez que mi papá llega a casa, todo se siente mejor.
PF3-D-010  Mi papá es de esos que hablan poco y hacen mucho. Así es él.
PF3-D-011  Hoy quiero presentarles al hombre más noble que conozco: mi papá.
PF3-D-012  Mi papá me enseñó a soñar en grande, y hoy yo lo presumo en grande.
PF3-D-013  Hay hombres que inspiran respeto solo con estar. Mi papá es uno de ellos.
PF3-D-014  Mi papá es mi refugio, mi ejemplo y mi mejor amigo.
PF3-D-015  Si mi papá pudo con todo lo que la vida le puso, yo también puedo. Eso me enseñó.
PF3-D-016  Mi papá tiene la sonrisa más sincera que conozco.
PF3-D-017  No es actor ni modelo: es mi papá, y eso vale más que cualquier fama.
PF3-D-018  Mi papá me demostró que la familia siempre va primero.
PF3-D-019  Este señor es mi papá, y les aseguro que el mundo es mejor con él.
PF3-D-020  Mi papá nunca busca protagonismo, pero hoy el protagonismo es suyo.
```

*(Revisar o tom/registro contra a persona-alvo antes do commit — sem faixa etária fixa para não conflitar
com a persona.)*

---

## Checklist do entregável

- [ ] Recomendação (a) pool vs (b) desativar, com custo/impacto — §1
- [ ] Mudanças de código detalhadas (resolveSpeaker, reordenação, daughterPool, guard fail-closed) — §2
- [ ] Query dos 30 cenários + estratégia PATCH por caso — §3
- [ ] Migration versionada `pb_migrations/<timestamp>_add_speech_role.js` (up/down, commitada, aplicada no
  boot) + rollout staging → aprovação → prod e rollback — §3.4
- [ ] Falas novas originais (anexo A) + gate de autorização/licença — §3.3
- [ ] Testes novos via bundle esbuild do módulo real (`promptEngine.daughterPool.test.js`) — §4
- [ ] Rollback corrigido (`--force` não reprocessa `processados/`) — §8
- [ ] Ordem, riscos, verificação em staging — §5-§7
