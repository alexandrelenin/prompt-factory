# Phase 16: Deep Coherence (outfit + emotion) - Context

**Gathered:** 2026-06-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Tornar a geração **coerente em profundidade**. Quatro frentes sobre o motor de geração
(`generateSlotPrompt`) + os dados de fala:

1. **COH-01** — normalizar `emotion_category` de **22 variantes → 7 canônicos** (migração de dados).
2. **COH-02** — travar a saída da IA nos 7 (gpt-4o-mini não inventa categoria nova).
3. **COH-03** — slot filtra fala por **emoção + intensidade** como regra efetiva (hoje só filtra intensidade).
4. **COH-04** — slot filtra roupa por **formalidade** (`dress_code` ↔ `posting_slots.formality`).
5. **COH-05** — **anti-repetição** cena+roupa em sequência numa rodada BULK.

**Two-repo:**
- Migração de dados (emotion_category) + qualquer mudança de schema/seed/API-rule vivem em
  `prompt-factory-db` (este repo, `deploy/pocketbase/`).
- Motor (`promptEngine.js`), páginas e o endpoint `/api/generate-speeches` vivem no repo IRMÃO
  `/home/alex/projects/prompt-factory/` (push origin/main → Coolify).

**Fora de escopo (outras fases / não tocar):**
- PRODUZIR o `dress_code` nas roupas + ampliar catálogo — Phase 15 (COH-04 só CONSOME).
- Mudar a seleção de cena por bucket de horário — já entregue na Phase 14.
- CRUD de slots / campos forward-looking do schema `posting_slots` — já criados na Phase 13
  (esta fase só passa `formality` de `text` flexível para uso real; refinar para `select` é opção).

**Risco de dependência (registrar):** Phase 15 (`dress_code` nas roupas) está **planejada mas
não executada**. COH-04 precisa de `dress_code` em prod. Se a 15 não rodar antes, o filtro de
roupa deve degradar para "sem restrição" (ver D-16-08), não quebrar.

</domain>

<decisions>
## Implementation Decisions

### Taxonomia 22→7 + migração de dados (COH-01)
- **D-16-01:** Os **7 canônicos são fixos** e já são a fonte de verdade existente (estão no
  `SYSTEM_PROMPT` de `/api/generate-speeches` e nos `categories` dos slots):
  `conexão emocional`, `curiosidade`, `romance`, `sedução leve`, `vulnerabilidade`,
  `nostalgia`, `pergunta direta`. **Não inventar taxonomia nova** — só colapsar drift nos 7.
- **D-16-02:** Migração **100% automática, sem revisão manual** (Alex aprovou o mapeamento
  proposto). Dados ao vivo em prod (2026-06-05): **723 falas ativas, 22 variantes distintas**.
  Mapeamento completo:
  - **Mecânico (17 variantes, 711 registros — acento/idioma/typo):**
    - → `pergunta direta`: `pregunta directa` (61), `pregunta direta` (23), `pergunta direta` (8)
    - → `conexão emocional`: `conexao emocional` (17), `conexión emocional` (9),
      `conecção emocional` (2), `conexo emocional` (1)
    - → `vulnerabilidade`: `vulnerabilidad` (8)
    - → `sedução leve`: `seducción leve` (2)
    - → `curiosidade`: `curiosidad` (2)
    - → `romance`: `remace` (1)
    - (os 7 já-corretos: nostalgia 131, vulnerabilidade 120, romance 104, conexão emocional 99,
      curiosidade 94, pregunta directa→pergunta direta acima, sedução leve 29 — passam direto)
  - **Ambíguos (5 variantes, 12 registros — julgamento do Alex, APROVADO):**
    - `provocación` (5) → `sedução leve`
    - `desafío` (2) → `pergunta direta`
    - `retos` (2) → `pergunta direta`
    - `afirmación` (2) → `conexão emocional`
    - `lecciones aprendidas` (1) → `nostalgia`
- **D-16-03:** A migração de dados roda como **migration idempotente** em `prompt-factory-db`
  (padrão dos arquivos `pb_migrations/1700000xxx_*`). Aplica o `mapping` acima a TODAS as
  falas (active + inactive) por valor exato. Re-rodar é seguro (valores já canônicos ficam
  inalterados). **Próximo arquivo de migration: verificar o último em `deploy/pocketbase/pb_migrations/`.**
- **D-16-04 (consistência da fonte de verdade):** após a migração, os 7 canônicos devem estar
  consistentes em **4 lugares**: dados das falas (migrados), `posting_slots.emotion_categories`
  (já usam subconjuntos dos 7 — conferir), o `CATEGORIES` const da UI
  (`Speeches.jsx:11` hoje tem drift: inclui `comentário`, que é engagement goal → remover) e o
  enum do `SYSTEM_PROMPT`/json_schema (COH-02). Considerar extrair os 7 para uma **constante
  compartilhada** (planner discretion — ver Discretion).

### Trava da IA (COH-02)
- **D-16-05:** Usar **OpenAI Structured Outputs** — `response_format: { type: "json_schema",
  strict: true }` no `generateBatch` (`api/server.js`), com `emotion_category` como `enum` dos
  7 canônicos e `intensity_level` como `enum: [1,2,3,4]`. Com `strict: true` o constrained
  decoding torna valores fora do enum **impossíveis de gerar** (garantia de schema, não "por
  favor"). gpt-4o-mini suporta desde `2024-07-18`.
  - **Benefício colateral:** remove o parse frágil atual (`content.match(/\[...\]/)` + `JSON.parse`,
    ~`server.js:112-116`).
  - **Rede de segurança leve:** snap server-side só contra drift de acento/encoding antes de
    gravar (NÃO contra invenção — o `strict` já cobre).
  - **Manter** geração por batch de categoria fixa (`categoryInstruction` já existe) p/ não
    enviesar a distribuição (o `strict` garante enum, não distribuição).
  - **Tratar** `refusal` e `finish_reason !== "stop"` como erro de batch (re-tentar).

### Filtro de fala por emoção + intensidade (COH-03)
- **D-16-06:** Regra **efetiva com fallback em camadas**, relaxando **intensidade ANTES de
  emoção** (emoção é o eixo identitário do slot — `categories`/`emotion_categories`; intensidade
  é só volume e já é tratada como faixa/array). Ladder (estende o existente em
  `promptEngine.js:345-348`):
  1. `emoção ∩ intensidade ∩ !usedSpeechIds`
  2. `emoção ∩ intensidade` (descarta dedup)
  3. `emoção ∩ intensidade±1 ∩ !usedSpeechIds` (afrouxa intensidade, mantém emoção+dedup)
  4. `emoção ∩ qualquer-intensidade`
  5. `(qualquer emoção do conjunto do slot) ∩ qualquer-intensidade` → e só então o pool todo
  - "emoção" = pertencer ao **conjunto `emotion_categories` do slot** (é array multi-valor).
    A emoção só sai do conjunto do slot na ÚLTIMA camada.
  - `slot.emotion_categories` vazio/ausente = sem restrição de emoção (degradação graciosa).

### Filtro de roupa por formalidade (COH-04)
- **D-16-07:** `posting_slots.formality` guarda **um único nível-alvo** (um dos 4:
  `casual < smart-casual < formal < black-tie` — mesma escala do `dress_code` da Phase 15,
  D-15-05). Match por **proximidade ordinal**, mesmo padrão de `getAdjacentBuckets` (Phase 14):
  1. `dress_code == formality` (distância 0)
  2. `|dress_code − formality| == 1` (vizinho)
  3. qualquer outfit ativo (fallback)
  - Mapear escala → int (`casual=0 … black-tie=3`) para a distância.
- **D-16-08:** `formality` ausente/vazia = **"sem restrição"** (pula direto p/ qualquer outfit),
  igual ao `slotBucket=null` em `promptEngine.js:328`. Cobre o caso de Phase 15 não ter rodado
  e dos slots ainda não terem `formality` preenchida. **Não preencher os `formality` dos slots
  é decisão de operação do Alex** (pode ser feito na página Slots depois) — não bloqueia a fase.

### Anti-repetição cena+roupa (COH-05)
- **D-16-09:** Rastrear **roupa e cena separadamente** (o usuário percebe repetição em cada
  eixo): adicionar `usedOutfitCount` espelhando o `usedScenarioCount` existente
  (`promptEngine.js:321-322`), com teto por dia (~2-3) e solto como camada de fallback.
- **D-16-10:** Adicionar uma **checagem de par consecutivo** entre prompts vizinhos (janela
  K=1): evitar repetir `(dress_code, bucket-da-cena)` dois prompts seguidos — similaridade por
  **categoria**, não só por id (dois outfits "black-tie" na mesma praia parecem o mesmo post).
  Passar o `(cena, outfit)` do prompt anterior ao `generateSlotPrompt`.
- **D-16-11 (regra dura — pools pequenos):** TODA nova restrição é **camada de fallback que se
  auto-desativa quando o pool zera** (igual `if (availableX.length === 0) availableX = poolX`).
  Pools por archetype são pequenos; nenhuma restrição "dura" sem fallback, ou o BULK retorna
  `null` em dias com poucos assets.

### Claude's Discretion
- Onde mora a constante dos 7 canônicos (shared const no engine? export do schema? const no
  server?) e como os 4 lugares (D-16-04) a referenciam — minimizar duplicação sem over-engineer.
- Mapeamento escala `dress_code`/`formality` → int (objeto literal vs índice de array ordenado).
- Número exato do teto de repetição de roupa por dia (D-16-09) e se a regra de par consecutivo
  cobre também cena+cena (além de dress_code+bucket).
- Se `posting_slots.formality` vira `select` agora (os 4 valores já existem) ou continua `text`
  flexível — recomendado virar select já que o conjunto fechou (alinhado a D-01b da Phase 13).
- Forma de testar/verificar COH-05 numa rodada BULK (smoke: rodar bulk e conferir que pares
  consecutivos não repetem (dress_code, bucket)).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requisitos & roadmap
- `.planning/REQUIREMENTS.md` §Deep Coherence (COH-01…COH-05, L139-145) — o que a fase entrega.
- `.planning/ROADMAP.md` §"Phase 16: Deep Coherence" — goal + 5 success criteria + dep em 13 e 15.

### Contexto das dependências (este repo)
- `.planning/phases/15-catalog-expansion/15-CONTEXT.md` — D-15-05 (escala `dress_code`
  `casual<smart-casual<formal<black-tie`, MESMOS valores de `slot.formality`) e D-15-06
  (classificação). **COH-04 consome o que a Phase 15 produz.**
- `.planning/phases/13-configurable-slots-crud/13-CONTEXT.md` — D-01/D-01b: schema
  `posting_slots` com `emotion_categories` (json array), `intensities` (json array),
  `formality` (text forward-looking, alvo desta fase); D-02 fallback do `getSlotConfig`.
- `.planning/phases/14-time-of-day-coherence-scene-slot/14-CONTEXT.md` — padrão de sub-filtro
  em camadas + bucket adjacente, modelo direto pra COH-03/COH-04.

### Schema / migrations (este repo — `prompt-factory-db`)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — collection `speeches`
  (`emotion_category`, `intensity_level`) e `outfits`; padrão JSVM `migrate()`.
- `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` — campos `emotion_categories`,
  `intensities`, `formality` (L~50-54) do slot.
- `deploy/pocketbase/pb_migrations/` — **conferir o último arquivo** para numerar a migration
  de normalização de `emotion_category` (D-16-03); precedente de migration de dados/seed
  idempotente: `1700000001_competitor_refs.js`.

### Código do motor + geração IA (repo IRMÃO — `/home/alex/projects/prompt-factory/`)
- `src/lib/promptEngine.js:281-359` — `generateSlotPrompt` (caminho único Phase 12). Pontos:
  ladder de falas (345-348, alvo COH-03), outfit random puro (353, alvo COH-04+COH-05),
  `usedScenarioCount` teto+fallback (321-322, modelo p/ `usedOutfitCount`), bucket adjacente
  (328-338, modelo p/ proximidade de formalidade), `emotion_category` só como label (76).
- `src/lib/promptEngine.js:158-164` — `SLOT_DEFAULTS` (fallback hardcoded; `categories` por slot).
- `api/server.js:56-119` — `SYSTEM_PROMPT` com os 7 canônicos (L66-73) + `generateBatch`
  (parse frágil L112-116, alvo do Structured Outputs D-16-05).
- `src/pages/Speeches.jsx:11` — `CATEGORIES` const com drift (`comentário`) a corrigir (D-16-04);
  select de categoria (L307).
- `src/pages/BulkGenerator.jsx` — caller do BULK; onde o loop de slots passa `usedSpeechIds`/
  `usedScenarioCount`; ponto de threading do "prompt anterior" (D-16-10).

### Best-practice (Structured Outputs — D-16-05)
- OpenAI: *Introducing Structured Outputs in the API* + *Structured model outputs* (API docs) —
  `strict:true` = constrained decoding; suporte em gpt-4o-mini; tratar `refusal`/truncamento.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Padrão de sub-filtro em camadas com auto-fallback** já existe e funciona: ladder de falas
  (345-348), bucket exato→adjacente→qualquer (328-338), teto+fallback de cena (321-322). COH-03/
  COH-04/COH-05 são **extensões diretas** desses padrões — quase nenhuma invenção.
- **`getAdjacentBuckets`/`sceneBucket`** (Phase 14) = molde pronto p/ proximidade ordinal de
  formalidade.
- **Migration idempotente de dados** — `1700000001_competitor_refs.js` é o template p/ a
  normalização de `emotion_category` (D-16-03).

### Established Patterns
- **Two-repo deploy:** migração de dados/schema = `prompt-factory-db` (apply no PB druska);
  motor/UI/endpoint = `prompt-factory` (push → Coolify).
- **Toda restrição do motor é camada de fallback que se auto-desativa com pool vazio** (D-16-11) —
  invariante do projeto; pools por archetype são pequenos.
- **Campos forward-looking viram `select` quando o conjunto fecha** (D-01b Phase 13) — agora
  vale p/ `formality` (4 valores fixos).

### Integration Points
- Migration nova normaliza `speeches.emotion_category` no PB.
- `generateSlotPrompt` ganha: filtro de emoção na fala (COH-03), filtro+proximidade de roupa
  (COH-04), `usedOutfitCount` + par consecutivo (COH-05).
- `BulkGenerator.jsx` passa o "prompt anterior" e acumula uso de roupa entre slots.
- `api/server.js generateBatch` ganha `response_format` json_schema (COH-02).
- `Speeches.jsx CATEGORIES` e `posting_slots.emotion_categories` alinhados aos 7 (D-16-04).

</code_context>

<specifics>
## Specific Ideas

- **Os 7 canônicos (fonte de verdade):** `conexão emocional`, `curiosidade`, `romance`,
  `sedução leve`, `vulnerabilidade`, `nostalgia`, `pergunta direta`.
- **Escala de formalidade/dress_code (ordenada):** `casual` < `smart-casual` < `formal` < `black-tie`.
- **Dados ao vivo (2026-06-05):** 723 falas ativas, 22 variantes; intensidade 1→229, 2→364, 3→130
  (nível 4 = 0 hoje, mas válido por schema — carry D-02 Phase 12).
- **Mapeamento dos 12 ambíguos** já aprovado (ver D-16-02).

</specifics>

<deferred>
## Deferred Ideas

- **Preencher `posting_slots.formality`** de cada slot — operação do Alex na página Slots; a fase
  entrega o motor que consome, não obriga preencher (D-16-08).
- **Nível 4 de intensidade** no pool de falas — não existe conteúdo hoje (Phase 15/futuro);
  o schema/ladder já o suportam.
- **Slot.formality como conjunto/range permitido** (em vez de nível único) — considerado e NÃO
  adotado; proximidade ±1 já cobre. Revisitar só se quiser slots que pulam um nível de propósito.
- **Anti-repetição cena+cena consecutiva** além de (dress_code,bucket) — opção do planner (D-16-10
  discretion).

None pendente além do acima — discussão ficou dentro do escopo da fase.

</deferred>

---

*Phase: 16-deep-coherence-outfit-emotion*
*Context gathered: 2026-06-05*
