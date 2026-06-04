# Phase 13: Configurable Slots (CRUD) - Context

**Gathered:** 2026-06-04
**Status:** Ready for planning

<domain>
## Phase Boundary

Os 5 slots de postagem deixam de ser **hardcoded** (`getSlotConfig()` em
`/home/alex/projects/prompt-factory/src/lib/promptEngine.js:158`) e viram a collection
**`posting_slots`** no PocketBase, com:

1. **SLOT-01** — schema da collection via migration-as-code.
2. **SLOT-02** — seed idempotente que popula os slots atuais preservando a config vigente.
3. **SLOT-03** — `getSlotConfig` lê do banco (async) em vez de hardcoded.
4. **SLOT-04** — página "Slots" com CRUD admin (criar/editar/remover/listar).

**Two-repo:** schema/migration/seed vivem em `prompt-factory-db` (este repo,
`deploy/pocketbase/pb_migrations/`); a página React + `getSlotConfig` vivem no repo IRMÃO
`/home/alex/projects/prompt-factory/` (push origin/main → Coolify).

**Fora de escopo (outras fases):** casar cena↔bucket de horário na geração (Phase 14);
expansão de catálogo (Phase 15); coerência profunda roupa↔formalidade + emoção e
normalização emotion_category 22→7 (Phase 16). Os campos forward-looking deste schema
(`time_bucket`, `environment`, `formality`) são **criados agora mas só consumidos** nas
Phases 14/16.
</domain>

<decisions>
## Implementation Decisions

### Schema (SLOT-01)
- **D-01:** **Schema completo forward-looking** — criar todos os 6 grupos de campos do
  SLOT-01 já agora, mesmo os que só serão usados em 14/16. Evita re-migration e cumpre o
  requisito à letra. Campos:
  - `horario` (text, HH:MM) — chave lógica do slot.
  - `label` (text, editável) — ex.: "20:00 — mais forte/sedutor".
  - `intensities` (JSON array de int 1-5) — ex.: `[3,4]`.
  - `emotion_categories` (JSON array de string) — mapeia o `categories` de hoje
    (ex.: `['sedução leve','romance']`).
  - `time_bucket` (Phase 14), `environment` + `formality` (Phase 16) — **criados opcionais**.
- **D-01b (Claude/planner discretion):** tipos exatos dos campos forward-looking
  (`time_bucket`/`environment`/`formality`) — usar tipo **flexível** (text ou json), NÃO
  `select` com opções fixas agora, porque os valores canônicos (buckets de horário,
  escala de formalidade) só são definidos nas Phases 14/16. Refinar para `select` lá.
- **D-01c:** preservar `status` (select 'active'/inactive) seguindo a convenção do projeto
  (soft-delete) — ver D-04.

### getSlotConfig async + fallback (SLOT-03)
- **D-02:** **Fallback para defaults hardcoded.** A collection `posting_slots` é a fonte
  primária quando disponível; se vier **vazia** ou o **fetch falhar**, `getSlotConfig` cai
  nos 5 slots atuais embutidos no código (rede de segurança) + loga um aviso. A geração
  **nunca quebra** por causa de slots.
- **D-02b (Claude/planner discretion):** estratégia de carga segue o padrão do projeto —
  `useCollection('posting_slots')` nas páginas que hoje chamam `getSlotConfig`
  (`PromptGenerator.jsx:42`, `BulkGenerator.jsx:65`). `getSlotConfig` async deve **mapear
  o registro do banco para o shape que os consumidores já esperam** (manter as chaves
  `slot`/`label`/`intensities` + expor `categories` a partir de `emotion_categories`) pra
  minimizar o diff nas páginas. Caching a critério do planner.

### Seed (SLOT-02)
- **D-03:** **Seed via pb_migration idempotente, insert-only.** Mesmo precedente de
  `1700000001_competitor_refs.js`. Chave de dedup = **`horario`**: insere só os slots que
  faltam, **NUNCA sobrescreve** um slot já existente/editado ("preserva config vigente").
  Rodar de novo não duplica. Dados iniciais = os 5 slots atuais do `getSlotConfig`,
  **incluindo 20:00 = `[3,4]`** (carry-forward D-02 da Phase 12 — não eliminar nível 4).
  Próximo arquivo de migration: `1700000006_*` (após `1700000005_active_optional.js`).

### Página Slots (SLOT-04)
- **D-04:** **Reusar o padrão das páginas existentes** (Scenarios/Speeches/Outfits):
  `useCollection` + `addItem/updateItem/deleteItem` (storage.js) + modal + Loading/Error/
  EmptyState. **Admin-only** (mesmo gating das outras páginas admin, via API rules da
  collection). **Soft-delete** via `status:'active'` (getSlotConfig filtra `active`).
  Validações no form: `horario` em HH:MM, intensidades dentro de 1-5, **impedir horário
  duplicado**.

### Claude's Discretion
- Tipos exatos dos campos forward-looking (D-01b).
- API rules da `posting_slots` (list/view para autenticado; create/update/delete admin-only)
  seguindo o padrão de `1700000004_api_rules.js`.
- Shape exato do mapeamento DB→getSlotConfig e caching (D-02b).
- Posição da página "Slots" na navegação.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requisitos & escopo
- `.planning/ROADMAP.md` — Phase 13 (~L435): goal, 4 success criteria, dep na Phase 12.
- `.planning/REQUIREMENTS.md` — SLOT-01..04 (L120-124).
- `.planning/phases/12-engine-cleanup/12-CONTEXT.md` — D-02 (slot 20:00 = `[3,4]`,
  nível 4 válido por schema mas pool vazio = gap de conteúdo); convenções carregadas.

### Schema / migrations (este repo — `prompt-factory-db`)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — padrão JSVM `migrate()`;
  L263 prova `intensity_level` min:1/max:5.
- `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` — **precedente de seed
  via migration** (modelo pro SLOT-02).
- `deploy/pocketbase/pb_migrations/1700000004_api_rules.js` — padrão de API rules por collection.
- `deploy/pocketbase/pb_migrations/1700000005_active_optional.js` — exemplo idempotente
  mais recente; próximo arquivo = `1700000006_*`.

### Código (repo IRMÃO — `/home/alex/projects/prompt-factory/`)
- `src/lib/promptEngine.js:158` — `getSlotConfig()` hardcoded (5 slots), alvo do SLOT-03.
- `src/pages/PromptGenerator.jsx:42` e `src/pages/BulkGenerator.jsx:65` — consumidores
  síncronos de `getSlotConfig`; precisam virar async/hook.
- `src/pages/Scenarios.jsx` (+ `Speeches.jsx`, `Outfits.jsx`) — **padrão de página CRUD a
  reusar** para a página "Slots".
- `src/lib/storage.js` — wrapper genérico `pb.collection` (`addItem/updateItem/deleteItem`,
  injectOwner); `src/lib/useCollection.js` — hook de carga.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Padrão CRUD completo** em `Scenarios.jsx`/`Speeches.jsx`/`Outfits.jsx`: copiar a
  estrutura (useCollection + modal + storage + Loading/Error/Empty + `status:'active'`)
  pra página "Slots" — quase zero invenção.
- **`storage.js` + `useCollection.js`** já dão CRUD genérico sobre qualquer collection PB.
- **Seed via migration**: `1700000001_competitor_refs.js` é o template direto pro SLOT-02.

### Established Patterns
- **Migrations idempotentes** com up-path que faz `findCollectionByNameOrId` e dá skip se
  já aplicado — o seed deve seguir isso (checar existência por `horario` antes de inserir).
- **Convenção `status:'active'`** como soft-delete em todas as collections de conteúdo;
  os filtros do motor já fazem `status === 'active'` (reforçado na Phase 12).
- **Two-repo deploy**: mudança de schema/seed = commit em `prompt-factory-db` + apply no PB
  (Druska); mudança da página/engine = push em `prompt-factory` → Coolify.

### Integration Points
- `getSlotConfig` é a **fonte única** consumida por 2 páginas — tornar async tem ripple nas
  duas (`PromptGenerator` dropdown+alerts, `BulkGenerator` loop de slots). Mapear DB→shape
  atual minimiza o diff.
- O `intensities` do slot alimenta o filtro de intensidade da geração (caminho único
  `generateSlotPrompt` criado na Phase 12) — manter o tipo array de int.

</code_context>

<specifics>
## Specific Ideas

- Os 5 slots iniciais do seed são exatamente os do `getSlotConfig` atual (08:00, 11:30,
  14:00, 16:30, 20:00), com o 20:00 mantendo `intensities:[3,4]` (D-02 da Phase 12).
- `emotion_categories` do schema ≈ o array `categories` de hoje; nota: a normalização
  emotion_category 22→7 é trabalho da Phase 16, não desta.

</specifics>

<deferred>
## Deferred Ideas

- **Consumo de `time_bucket`** na geração (casar cena↔horário) — Phase 14. O campo é só
  criado aqui.
- **Consumo de `environment` / `formality`** + normalização de emoção — Phase 16.
- **`select` com opções canônicas** para os campos forward-looking — definir quando os
  valores existirem (14/16); por ora ficam text/json flexíveis.

</deferred>

---

*Phase: 13-configurable-slots-crud*
*Context gathered: 2026-06-04*
