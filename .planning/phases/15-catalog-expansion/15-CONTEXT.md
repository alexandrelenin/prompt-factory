# Phase 15: Catalog Expansion - Context

**Gathered:** 2026-06-04
**Status:** Ready for planning

<domain>
## Phase Boundary

Fase de **investimento em dados** — ampliar e equilibrar o catálogo por archetype: **~30 cenas ativas** e **~15 roupas** por archetype (×11), distribuídas pelos buckets de horário, e adicionar o campo **`dress_code`** nas roupas (schema via pb_migrations-as-code), classificando as existentes (CAT-01…CAT-05).

O catálogo é um **pool compartilhado por archetype** (cena/roupa pertence ao archetype, não à persona/página): qualquer página daquele archetype usa o pool inteiro, filtrado por contexto (bucket, etc.). A visão é **abundância + reuso** — minerar/criar muito conteúdo bom uma vez, pra páginas futuras do mesmo archetype aproveitarem sem voltar a esta fase. Por isso "~30 / ~15" são **pisos de partida, não tetos**.

Habilita a Phase 16 (precisa de `dress_code` pra filtrar roupa por formalidade e de variedade por bucket pra anti-repetição) e potencializa a Phase 14 (preenche buckets vazios).

**Fora de escopo (pertence a outras fases):**
- Filtro de roupa por formalidade no motor / anti-repetição / normalização de `emotion_category` — Phase 16 (COH).
- Mudar a regra de seleção de cena por bucket no motor — já entregue na Phase 14.
- Importar/misturar dados do Weuker — **proibido** (CAT-05; ver decisões).

</domain>

<decisions>
## Implementation Decisions

### Variedade do catálogo (CAT-01)
- **D-15-01:** A lista de variedade (carros, aeronaves, navios, hotéis/pousadas, lagos, esqui, viagens, parques, restaurantes, cavalos, fazendas, montanhas, jardins, estádios…) é cumprida de forma **global + núcleo universal**, NÃO por-archetype-cobre-tudo:
  - O **catálogo inteiro** cobre a lista de variedade.
  - Cada archetype recebe um **subconjunto coerente com a profissão** + um **núcleo aspiracional universal** que cabe em qualquer persona (ex.: carro de luxo, hotel/pousada, viagem, restaurante, jardim).
  - Critério de corte: **coerência** — não forçar cena incoerente (ex.: carpinteiro pilotando jato). Variedade nunca acima de coerência.

### Cobertura por bucket de horário (CAT-02)
- **D-15-02:** Dentro de cada archetype, a regra é **nenhum bucket em 0** (manhã / tarde / fim-de-tarde / noite), mirando equilíbrio **sem cota rígida** que trave a abundância.
  - Prioridade explícita: eliminar os **0-manhã** de hoje (magnata, musico, vinhateiro — ver Research Findings da Phase 14). Isso fecha o gap que cai em fallback adjacente no motor da Phase 14.
  - Alguns archetypes são naturalmente mais noturnos/diurnos — aceitar folga, desde que ≥1 cena em cada bucket.

### Modelo de pool / reuso entre páginas
- **D-15-03:** Cenas (e roupas) são vinculadas ao **`archetype`, não à persona/página** — é como o motor já filtra (`s.archetype === persona.archetype`). Ampliar apenas o **volume** do pool compartilhado; **não** setar `persona_id` no conteúdo novo. Páginas futuras do mesmo archetype herdam o pool automaticamente.
- **D-15-04:** Adicionar uma tag **`categoria de variedade`** nas cenas (ex.: carro, aeronave, navio, hotel, lago, esqui, restaurante, fazenda…) — permite **auditar/garantir a cobertura** da lista CAT-01 e filtrar por tema no futuro. Tags já existentes (`environment_type`, `time_of_day`, `visual_mood`) permanecem. (Schema text vs select fica a critério do planner — ver Discretion.)

### `dress_code` nas roupas (CAT-03, CAT-04)
- **D-15-05:** Campo `dress_code` é uma **escala ordenada de 4 níveis**: `casual` < `smart-casual` < `formal` < `black-tie`.
  - **Alinhamento Phase 16 (obrigatório):** estes são os MESMOS valores que o campo `posting_slots.formality` vai usar pra filtrar roupa por formalidade. A ordenação permite o casamento por proximidade na Phase 16 (slot pede `formal` → aceita níveis vizinhos se faltar).
- **D-15-06:** As roupas **existentes** são classificadas por **IA + revisão humana**: um script/IA lê `outfit_description` + `style` e atribui um dos 4 níveis; o Alex **revisa os casos dúbios** (na UI Outfits) antes de gravar. Não é backfill cego com default.

### Base de contagem das cenas
- **D-15-07:** O alvo "~30 por archetype" conta **só cenas `status=active`** (o motor só usa ativas). Como parte do trabalho, **triar as 160 cenas inativas** (de 275 totais): **reativar as boas**, descartar/deixar as ruins — antes/junto de gerar novas. Mirar ~30 ATIVAS por archetype.

### Sourcing / Weuker (CAT-05) — gate de aprovação
- **D-15-08:** "Consultar Weuker como inspiração" = olhar o catálogo dele **só pra extrair CATEGORIAS/temas** (ex.: "ele usa cenas de iate"), **nunca descrições/dados**. Zero dado copiado ou misturado.
  - **Gate obrigatório:** produzir uma **lista de temas** → **Alex aprova a lista ANTES** de qualquer geração. Sem aprovação, não gera a partir de sourcing externo.

### Método de produção (implícito — não discutido em detalhe)
- **D-15-09:** Híbrido: **Claude gera via IA/curadoria** (reusar/ajustar os endpoints `/api/generate-scenarios` e `/api/generate-outfits` já existentes, gpt-4o-mini) com **gate da lista de temas** (D-15-08) e **revisão humana do dress_code** (D-15-06). Detalhes do pipeline (script vs UI "Gerar com IA", batelada, custo) ficam pro planner — ver Discretion.

### Claude's Discretion
- Schema do campo `categoria de variedade` e do `dress_code`: **text flexível vs select** — seguir o padrão das fases anteriores (Phase 13 usou text flexível pra campos "forward-looking"; select onde o conjunto é fechado e estável). `dress_code` é conjunto fechado (4 níveis) → candidato natural a select; decidir no plan.
- Pipeline concreto de geração (script Node que chama os endpoints + grava no PB vs rodar o "Gerar com IA" da UI archetype-por-archetype), tamanho das bateladas, e como apresentar os dúbios de `dress_code` pra revisão.
- Como steerar o prompt de `generate-scenarios` pra cobrir a lista de variedade (D-15-01) e equilibrar buckets (D-15-02) — hoje o SYSTEM_PROMPT não força nem a lista nem balanço de bucket.
- Estratégia de triagem das 160 inativas (D-15-07): reativar em massa por critério vs revisar caso a caso.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requisitos e roadmap
- `.planning/REQUIREMENTS.md` §Catalog Expansion (CAT-01…CAT-05) — o que a fase deve entregar
- `.planning/ROADMAP.md` §"Phase 15: Catalog Expansion" — goal + success criteria + constraint do Weuker

### Schema / backend (este repo)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — collections `scenarios` (campos `environment_type`, `time_of_day`, `visual_mood`, `archetype`, `status`) e `outfits` (campos `outfit_description`, `color_palette`, `style`, `archetype`, `status`) — onde entram `dress_code` (outfits) e `categoria de variedade` (scenarios) via nova migration
- `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` — como `archetype` foi adicionado (padrão de migration de campo)
- `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` — campo `formality` do slot (linha ~53, text "forward Phase 16") que o `dress_code` deve casar (D-15-05)

### Código do motor e geração IA (repo IRMÃO — caminhos absolutos)
- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — filtro de cena/roupa por archetype com fallback (`matchScenarios`/`matchOutfits`, ~295-312 e ~377-384) — confirma o modelo de pool por archetype (D-15-03)
- `/home/alex/projects/prompt-factory/api/server.js` — endpoints `/api/generate-scenarios` (~217), `/api/generate-outfits` (~257) e os system prompts `SCENARIO_SYSTEM_PROMPT` (~206), `OUTFIT_SYSTEM_PROMPT` — base da geração IA (D-15-09); NÃO produzem `dress_code` nem forçam a lista de variedade/bucket hoje
- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — modal "Gerar com IA" + form de cena (campos editáveis, `ARCHETYPES` linha ~10)
- `/home/alex/projects/prompt-factory/src/pages/Outfits.jsx` — modal "Gerar com IA" + form de roupa (onde entra o select `dress_code` na UI)

### Contexto da Phase 14 (cobertura atual em prod)
- `.planning/phases/14-time-of-day-coherence-scene-slot/14-CONTEXT.md` §Research Findings — tabela `archetype × bucket` (115 ativas), mapa `time_of_day`→bucket (D-14-01), e os gaps de manhã. **Cenas novas devem usar valores de `time_of_day` cobertos pelo mapa D-14-01** pra serem selecionáveis pelo motor.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Endpoints de geração IA já existem** (`/api/generate-scenarios`, `/api/generate-outfits`, gpt-4o-mini, temp 0.9) com modais "Gerar com IA" em Scenarios.jsx/Outfits.jsx — base do método de produção (D-15-09). Falta: steer pra lista de variedade + bucket nas cenas; campo `dress_code` no output das roupas.
- **Filtro por archetype + fallback** no motor (`matchScenarios`/`fallbackScenarios`, `matchOutfits`/`fallbackOutfits`) já estabelecido — o pool ampliado entra direto, sem mudar o motor (D-15-03).
- **Mapa `time_of_day`→bucket (D-14-01)** define o vocabulário válido pra `time_of_day` das cenas novas (manhã/tarde/fim-de-tarde/noite cobertos).

### Established Patterns
- **Schema via pb_migrations-as-code** — campos novos entram por migration versionada (padrão dos arquivos `1700000002`…`1700000006`), não por edição na admin UI.
- **Campo "forward-looking" como text flexível** (Phase 13: `time_bucket`, `formality` text antes de virar select) — referência pra decidir text vs select de `dress_code`/`categoria de variedade`.
- **Pool compartilhado filtrado por archetype** com fallback pra itens sem archetype (D-02 Phase 10) — NÃO quebrar; conteúdo novo recebe `archetype`, não `persona_id`.

### Integration Points
- Nova migration adiciona `dress_code` em `outfits` e `categoria de variedade` em `scenarios`.
- Forms de Outfits.jsx (select `dress_code`) e Scenarios.jsx (campo categoria) ganham o(s) campo(s) novo(s).
- O prompt de `generate-scenarios` precisa ser ajustado pra refletir D-15-01/D-15-02; o de `generate-outfits` pra emitir `dress_code`.
- `posting_slots.formality` (Phase 16) consumirá os mesmos valores de `dress_code` (D-15-05).

</code_context>

<specifics>
## Specific Ideas

- **Valores do `dress_code` (fixos):** `casual`, `smart-casual`, `formal`, `black-tie` — ordenados, reutilizados como `posting_slots.formality` na Phase 16.
- **Núcleo universal de cenas** (cabe em todo archetype): carro de luxo, hotel/pousada, viagem, restaurante, jardim.
- **Gate Weuker:** lista de temas → aprovação do Alex → geração. Nunca copiar descrições.
- **Triagem das inativas:** 160 cenas inativas existem; reativar as boas conta pro alvo de ~30 ativas.

</specifics>

<deferred>
## Deferred Ideas

- **Filtro de roupa por formalidade no motor** (slot.formality × outfit.dress_code) — Phase 16 (COH-04). Esta fase só PRODUZ o `dress_code`; não consome.
- **Anti-repetição cena+roupa** — Phase 16 (COH-05); a variedade ampliada aqui é a matéria-prima.
- **Normalizar vocabulário `time_of_day`/`emotion_category` no banco** — Phase 16 / catálogo; aqui só garantir que cenas novas usem `time_of_day` mapeável (D-14-01).
- **Tag "escopo universal vs profissão-específica"** nas cenas — considerada e NÃO adotada agora (escolhido só `categoria de variedade`); pode voltar se futuras páginas precisarem montar mix mais fino.

None pendente além do acima — discussão ficou dentro do escopo da fase.

</deferred>

---

*Phase: 15-Catalog Expansion*
*Context gathered: 2026-06-04*
