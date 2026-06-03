# Phase 12: Engine Cleanup - Context

**Gathered:** 2026-06-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Limpeza do motor de geração no repo IRMÃO `/home/alex/projects/prompt-factory/`. Três alvos travados (ENG-01/02/03), **sem mudar comportamento além desses fixes**:

1. **ENG-01** — slot 20:00 / intensidade (REINTERPRETADO nesta discussão — ver D-02).
2. **ENG-02** — remover o código morto de `scenario_match` do motor de roupas.
3. **ENG-03** — unificar a duplicação de `generateRandomPrompt` (PromptGenerator + BulkGenerator num caminho único).

Sem UI (UI hint: no). Baixo risco, ~1h. Precede a Phase 13 (slots configuráveis no banco).

**Fora de escopo (vai pra outras fases):** coerência de horário cena↔slot (Phase 14), slots configuráveis (Phase 13), coerência profunda roupa↔formalidade + emoção (Phase 16), expansão de catálogo (Phase 15).

</domain>

<decisions>
## Implementation Decisions

### ENG-03 — Unificação do caminho de geração
- **D-01:** **Normalizar para o comportamento correto** ao unificar (não refactor puro). O caminho único deve usar SEMPRE `status === 'active'` no filtro de falas. Isso **corrige um bug latente**: hoje o path de PÁGINA do BulkGenerator (`BulkGenerator.jsx:272`) NÃO filtra `status === 'active'` nas falas (o path persona-only e o `generateRandomPrompt` filtram). Após a unificação, falas inativas deixam de poder vazar no bulk-por-página.
- **Divergências entre as 3 cópias a reconciliar na unificação:**
  - **Status:** page-path do Bulk não filtra `active` → normalizar para SEMPRE `active`.
  - **Fonte de intensidade:** `generateRandomPrompt` usa intensidade por HORA (`hour>=16 → [3,4]`, linha 263); BulkGenerator usa `slot.intensities` (do `getSlotConfig`). O caminho único deve parametrizar a fonte de intensidade (cada chamador passa o conjunto de intensidades) — NÃO reconciliar hora↔slot aqui (isso é Phase 14).
  - **Dedup:** `generateRandomPrompt` lê histórico recente do banco; Bulk acumula `usedSpeechIds`/`usedScenarioCount` num Set ao longo do batch. O core compartilhado deve receber o estado de dedup por parâmetro (o chamador decide a origem).
- **D-01b (Claude's discretion):** forma/local exatos do caminho único (helper novo exportado em `promptEngine.js` vs `generateRandomPrompt` virar o canônico chamado em loop) ficam a critério do planner/executor. Restrição: D-02 (catálogo compartilhado + filtro por archetype com fallback de transição, Phase 10) deve ser **preservado** em qualquer forma.

### ENG-01 — Intensidade do slot 20:00 (REINTERPRETADO)
- **D-02:** **MANTER `[3,4]` no slot 20:00 — NÃO eliminar o nível 4.** Decisão difere da letra do requisito ENG-01 (que dizia `[3,4]→[3]`) e do success-criterion #1 do roadmap.
  - **Fatos que embasam:** `intensity_level` no schema é `min:1, max:5` (`deploy/pocketbase/pb_migrations/1700000000_initial_schema.js:263`) → nível 4 é **válido por schema**. Pool ativo hoje (auditoria): **0 falas nível 4, 130 nível 3**. O filtro é permissivo (`filter(s => [3,4].includes(level))`), então com 130 falas nível 3 ele **NÃO cai no fallback "qualquer fala"** — `[3,4]` e `[3]` produzem **output idêntico hoje**. A premissa da auditoria ("cai no fallback") estava imprecisa para esse caso.
  - **Por que manter `[3,4]`:** nível 4 vazio é um **gap de conteúdo**, não erro de config. O slot 20:00 é o "mais forte/sedutor" por design; manter `[3,4]` faz o slot **auto-incorporar** falas nível 4 assim que existirem. Eliminar o 4 apaga o único sinal de que falta criar conteúdo mais forte pra noite.
  - **O que ENG-01 vira na prática:** em vez de "mudar para `[3]`", o trabalho é **verificar/confirmar que o slot 20:00 não cai em fallback hoje** (porque nível 3 existe) e documentar o gap de conteúdo. Provavelmente **nenhuma mudança de código** em `getSlotConfig`. ⚠️ Planner: avaliar se REQUIREMENTS.md (ENG-01) e ROADMAP.md (success-criterion #1 da Phase 12) precisam de nota de reinterpretação.
  - **NÃO tocar** a lógica por-hora de `generateRandomPrompt` (linha 263) — reconciliar hora↔slot é Phase 14.

### ENG-02 — Remoção do scenario_match morto
- **D-03:** **Limpeza pura — prosseguir.** Remover o código morto de `scenario_match` nos 3 pontos (`promptEngine.js:276-278`, `BulkGenerator.jsx:215-217` e `320-322`). O campo `scenario_match` foi removido do schema na Phase 10; `o.scenario_match` é sempre `undefined` → hoje já cai no fallback = **roupa sorteada aleatoriamente do pool por archetype**. Remover o código morto **não muda comportamento e não introduz risco novo** (o guarda contra combo-estranho já sumiu na Phase 10). Após a remoção, a seleção de roupa é explicitamente "random do pool por archetype". Coerência roupa↔cena fica para a Phase 16.

### Verificação
- **D-04:** **Greps + smoke de geração.** Greps confirmam: `scenario_match` = 0 ocorrências no motor; um único caminho de `generateRandomPrompt` (sem cópia divergente no Bulk). Smoke real: rodar um **BULK** e um **aleatório** (PromptGenerator) e confirmar que os prompts saem com cena/fala/roupa atribuídas, sem esperar nível 4, sem crash. (Ver memória `testing_on_druska`: testar contra app deployado + PB prod, não dev server local.)

### Claude's Discretion
- Forma/local exatos do caminho único compartilhado (D-01b).
- Se `getSlotConfig` precisa de qualquer edit ou se ENG-01 fecha sem mudança de código (D-02) — confirmar com a verificação ao vivo do pool.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requisitos & escopo
- `.planning/ROADMAP.md` — Phase 12 (Engine Cleanup): goal, success criteria, ordering rationale (12→13→14).
- `.planning/REQUIREMENTS.md` — ENG-01, ENG-02, ENG-03 (note: ENG-01 reinterpretado por D-02 desta discussão).
- `.planning/AUDIT-GERACAO.md` — origem dos 3 fixes (Item 3 = intensidade slot 20:00; Item 4 = scenario_match morto). ⚠️ Item 3 imprecisa quanto ao fallback — ver D-02.

### Código (repo IRMÃO — `/home/alex/projects/prompt-factory/`)
- `src/lib/promptEngine.js` — `getSlotConfig()` (L158, fonte única de slot config, consumida por ambas as páginas), `generateRandomPrompt()` (L211, caminho canônico atual; intensidade por hora L263), `scenario_match` morto (L276-278).
- `src/pages/BulkGenerator.jsx` — lógica de seleção INLINE duplicada 2× (path persona-only ~L199-256; path página ~L264-358); `scenario_match` morto (L215-217, L320-322); **falta `status==='active'`** no match de falas do path página (L272); usa `getSlotConfig()` (L65).
- `src/pages/PromptGenerator.jsx` — `handleRandomGenerate()` (L113) chama `generateRandomPrompt`; usa `getSlotConfig()` (L42) pro dropdown de slot + `checkAlerts`.
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` L263 — `intensity_level: number, min:1, max:5` (prova de que nível 4-5 são válidos por schema).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `getSlotConfig()` em `promptEngine.js` é a **fonte única** do slot config — consumida por BulkGenerator (loop de slots) e PromptGenerator (dropdown + alerts). Qualquer edit de slot tem ripple nos dois.
- `buildPrompt({...})` e `generateRandomPrompt(pageId)` já exportados de `promptEngine.js` — base do caminho único.

### Established Patterns
- **D-02 / Phase 10 (catálogo compartilhado por archetype):** filtro `s.archetype === persona.archetype && s.status === 'active'` com fallback de transição (`!s.archetype && status active`). Esse padrão se repete nas 3 cópias e DEVE ser preservado na unificação.
- A lógica de seleção segue sempre a mesma sequência: montar pools (cena/fala/roupa/techspec por archetype) → filtrar por intensidade + dedup → sortear → casar roupa → `buildPrompt`. É essa sequência que será o core compartilhado.

### Integration Points
- Caminho único novo vive em `promptEngine.js`; chamadores são `PromptGenerator.jsx` (1 prompt, intensidade por hora) e `BulkGenerator.jsx` (N prompts em loop de slots, intensidade por slot, dedup acumulado no batch).
- Deploy: repo `prompt-factory` → push origin/main → Coolify (app uuid `nlcuerhphhsx5colix4qteam`). Memória `prompt_factory_app_deploy`.

</code_context>

<specifics>
## Specific Ideas

- Alex levantou (discussão #3): no modelo antigo do Weuker (tudo compartilhado, sem archetype), `scenario_match` era o único guarda contra combo estranho (ex.: cara de jaleco de médico mergulhando). A pergunta dele: o modelo compartilhado não seria melhor com "uma lista de quem pode usar o quê". → Capturado como decisão em aberto pra Phase 16 (ver Deferred).

</specifics>

<deferred>
## Deferred Ideas

- **Gap de conteúdo — falas nível 4 ("mais forte/sedutor") pra o slot noturno (20:00).** Hoje 0 falas nível 4. Trabalho de conteúdo, não de código. Relaciona-se com Phase 15 (expansão de catálogo). Manter `[3,4]` no slot já deixa o motor pronto pra incorporá-las quando existirem.
- **Modelo de compatibilidade roupa↔cena (Phase 16).** Decisão EM ABERTO (Alex pediu "deixar em aberto" — Phase 16 decide no discuss dela). Três caminhos com trade-off registrado:
  - *Archetype-only* (hoje): barato, mas grosso — deixa passar combo estranho dentro do arquétipo.
  - *Atributos estruturados* (plano atual do roadmap, `COH-04`: `dress_code`/formalidade + filtro por dimensão): médio custo; **escala** com a expansão da Phase 15. (Recomendação implícita do roadmap.)
  - *Allowlist explícita* (ideia do Alex: "lista de quem pode usar o quê"): preciso, mas **O(N×M)** de manutenção; pesa justamente quando o catálogo crescer (Phase 15).
- **Reconciliação hora↔slot da fonte de intensidade** (`generateRandomPrompt` usa hora; Bulk usa slot) → Phase 14 (Time-of-day Coherence).

</deferred>

---

*Phase: 12-engine-cleanup*
*Context gathered: 2026-06-03*
