# Phase 14: Time-of-day Coherence (scene ↔ slot) - Context

**Gathered:** 2026-06-04
**Status:** Ready for planning

<domain>
## Phase Boundary

O motor de geração passa a casar a **cena** ao **bucket de horário do slot** (manhã / tarde / fim-de-tarde / noite), usando o campo `time_of_day` da cena, com fallback em camadas — acabando com o "tudo de dia" no Veo3 (TIME-01, TIME-02, TIME-03).

A camada nova entra dentro de `generateSlotPrompt` (src/lib/promptEngine.js), **por cima** do filtro de archetype já existente (Phase 10/D-02). O slot já carrega o horário (Phase 13); a cena já carrega `time_of_day`.

**Fora de escopo (pertence a outras fases):**
- Normalizar/limpar o vocabulário `time_of_day` das cenas no banco (10 termos → vocabulário canônico) — é trabalho de catálogo (Phase 15/16). Aqui o mapeamento é **em runtime**.
- Expandir o catálogo de cenas para cobrir buckets vazios (ex.: manhã p/ magnata/musico/vinhateiro) — Phase 15 (CAT).
- Coerência de roupa/emoção (Phase 16).

</domain>

<decisions>
## Implementation Decisions

> Alex delegou: "vamos usar o recomendado mas faça uma pesquisa detalhada antes."
> As decisões abaixo são as recomendadas, **fundamentadas em pesquisa empírica** sobre os dados de produção (115 cenas ativas, 5 slots, 11 archetypes — ver Research Findings).

### Mapa time_of_day (10 termos) → bucket (4)
- **D-14-01:** Mapeamento canônico runtime dos 10 valores de `time_of_day` para os 4 buckets:
  - **manhã** ← `sunrise`, `morning`
  - **tarde** ← `midday`, `afternoon`
  - **fim-de-tarde** ← `sunset`, `dusk`, `golden hour`
  - **noite** ← `twilight`, `early evening`, `evening`, `night`
  - Validado: cobre 100% dos valores em prod (0 órfãos sobre 115 cenas ativas). Mapa vive numa constante no engine (ex.: `TIME_OF_DAY_TO_BUCKET`), case-insensitive/trim.

### De onde vem o bucket do slot
- **D-14-02:** O bucket do slot é **derivado do `horario`** (HH:MM) por função pura, com faixas:
  - manhã `05:00–11:59` · tarde `12:00–15:59` · fim-de-tarde `16:00–18:59` · noite `19:00–04:59`
  - Confere com os 5 slots atuais: 08:00→manhã, 11:30→manhã, 14:00→tarde, 16:30→fim-de-tarde, 20:00→noite.
  - O campo `posting_slots.time_bucket` (existe desde Phase 13, hoje vazio) é **override opcional**: se preenchido e válido, vence a derivação. Não exige seed nem mexer no form Slots agora (evita o problema do campo vazio e funciona para slots customizados que o Alex criar).

### Fallback em camadas (TIME-02)
- **D-14-03:** Dentro do pool já filtrado por archetype (`poolScenarios`), seleção de cena em camadas:
  1. **bucket exato** do slot
  2. **buckets adjacentes** (±1 na ordem linear manhã < tarde < fim-de-tarde < noite; **sem wrap** — noite NÃO é adjacente a manhã)
  3. **qualquer cena ativa do pool** (comportamento atual)
  - Mantém o cap de repetição (2/dia por cena) **por cima** das camadas. Nunca retorna `null` por falta de bucket (preserva a garantia de não-quebra do engine).

### Termos órfãos / vocabulário desconhecido
- **D-14-04:** O mapa D-14-01 cobre todos os 10 termos presentes (0 órfãos). Para um valor futuro **não mapeado** ou `time_of_day` vazio: tratar como **"sem bucket"** = elegível em qualquer bucket (não bloqueia a seleção, não força fallback artificial).

### Claude's Discretion
- Nome exato das constantes/funções, posição no arquivo, e se o bucket adjacente reúne os dois vizinhos num pool único ou tenta um vizinho por vez — fica a critério do planner/executor, desde que respeite D-14-03.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requisitos e roadmap
- `.planning/REQUIREMENTS.md` §Time-of-day Coherence (TIME-01/02/03) — o que a fase deve entregar
- `.planning/ROADMAP.md` §"Phase 14" — goal + success criteria

### Código do motor (repo IRMÃO — caminhos absolutos)
- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — `generateSlotPrompt` (seleção de cena: pool por archetype linhas ~241-244; seleção/cap de cena linhas ~265-289). É AQUI que a camada de bucket entra. `generateRandomPrompt` tem pool de cena análogo (~305+) — avaliar se também precisa da camada.
- `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — campo `time_of_day` (select; default `'sunset'`; valores livres) — fonte do vocabulário das cenas.

### Backend (este repo)
- `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` — schema `posting_slots` (campo `time_bucket` já existe, vazio)
- `.planning/phases/13-configurable-slots-crud/13-SUMMARY.md` (e 13-01) — como o slot/`time_bucket` foi criado

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `generateSlotPrompt` já tem **fallback em camadas para falas** (intensidade/dedup, linhas ~270-277) — usar o MESMO padrão de camadas para cenas (consistência).
- Filtro archetype + fallback (`matchScenarios`/`fallbackScenarios`, ~241-244) já estabelecido — a camada de bucket entra DEPOIS dele, sobre `poolScenarios`.
- Campo `posting_slots.time_bucket` já existe no schema (forward-looking Phase 13) — disponível como override sem migration de schema.

### Established Patterns
- Catálogo compartilhado filtrado por `archetype` com fallback para itens sem archetype (D-02 Phase 10) — NÃO quebrar.
- Engine "nunca lança / nunca retorna null por falta de dado quando há pool" — a camada de bucket deve degradar para "qualquer cena", nunca zerar o pool.

### Integration Points
- `generateSlotPrompt` é chamado por `BulkGenerator.jsx` e `PromptGenerator.jsx` (via `generateSlotPrompt`/path do gerador). A assinatura recebe `slot.intensities` hoje; vai precisar do **horário/bucket do slot** também — propagar o bucket (ou o horario) do slot para a função.

</code_context>

<specifics>
## Specific Ideas

- Faixas de horário e mapa de termos acima são os valores a usar (não "abertos a padrão") — vieram da análise dos dados reais.

</specifics>

<deferred>
## Deferred Ideas

- **Cobertura de manhã para magnata / musico / vinhateiro** (0 cenas de manhã hoje) → cairão no fallback adjacente; alimentar a Phase 15 (Catalog Expansion) para preencher.
- **Normalizar o vocabulário `time_of_day` no banco** (10 termos com singletons: midday/dusk/twilight/early evening) → catálogo/Phase 15-16, não aqui.

</deferred>

---

## Research Findings (cobertura em prod, 2026-06-04)

115 cenas **ativas** (de 275 totais), distribuição `archetype × bucket` pelo mapa D-14-01:

```
archetype       manhã  tarde  fim-de-tarde  noite
arquiteto       2      4      3             1
bombeiro        1      2      4             3
capitao         3      1      5             1
carpinteiro     2      3      3             2
chef            3      1      3             3
escritor        2      3      2             3
magnata         0      3      4             3   ← sem manhã
medico          4      2      3             1
musico          0      2      3             5   ← sem manhã
rancheiro       3      2      3             2
vinhateiro      0      4      2             4   ← sem manhã
```
Órfãos (time_of_day não mapeado): **0**. Todo bucket tem cena em quase todo archetype; único gap = manhã para 3 archetypes (coberto pelo fallback adjacente → tarde).

---

*Phase: 14-Time-of-day Coherence (scene ↔ slot)*
*Context gathered: 2026-06-04*
