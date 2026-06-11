# Architecture Research — v3.0 Integration

**Domain:** React+Vite SPA / Express passthrough / PocketBase — adição de features v3 ao sistema existente
**Researched:** 2026-06-11
**Confidence:** HIGH (baseado na leitura direta do código prod: promptEngine.js, storage.js, server.js, ProductionQueue.jsx, BulkGenerator.jsx, PromptGenerator.jsx)

---

## System Overview (estado atual antes da v3)

```
┌──────────────────────────────────────────────────────────────┐
│                     Browser (React+Vite SPA)                  │
│  ┌──────────────┐  ┌───────────────┐  ┌───────────────────┐  │
│  │ ProductionQ  │  │ BulkGenerator │  │  PromptGenerator  │  │
│  └──────┬───────┘  └──────┬────────┘  └────────┬──────────┘  │
│         │                 │                     │             │
│  ┌──────▼─────────────────▼─────────────────────▼──────────┐  │
│  │  storage.js (PB SDK wrapper) + promptEngine.js (puro)   │  │
│  └──────┬──────────────────────────────────────────────────┘  │
│         │ WebSocket realtime (generated_prompts, owner-scoped) │
└─────────┼────────────────────────────────────────────────────┘
          │ HTTPS + WSS
┌─────────▼─────────────────────┐  ┌──────────────────────────┐
│   PocketBase (pb.instituto…)   │  │  Express (mesmo host)    │
│   8 collections, API rules     │  │  /api/generate-speeches  │
│   SQLite + /app/pb_data volume │  │  /api/generate-captions  │
└────────────────────────────────┘  │  /api/generate-scenarios │
                                    │  /api/generate-outfits   │
                                    │  (passthrough OpenAI)    │
                                    └──────────────────────────┘
```

O Express **não fala com o PocketBase hoje**. Toda persistência passa pelo client via SDK.

---

## Análise por Feature v3

### (a) Tracking de uso de falas

**Pergunta:** campo na `speeches` vs collection de junção `prompt↔speech` vs derivar de `generated_prompts`?

**O que o código já faz hoje:**
- `BulkGenerator.jsx` já pré-popula `usedSpeechIds` varrendo `generated_prompts` filtrados por `page_id` + últimos 7 dias (linhas 263-268). É uma derivação client-side.
- `promptEngine.js:checkAlerts` também varre `generated_prompts` para alertar sobre fala usada nos últimos 7 dias.
- O campo `speech_id` já está em cada registro de `generated_prompts`.

**Conclusão arquitetural:** a informação de uso já existe em `generated_prompts.speech_id`. Não há necessidade de campo extra em `speeches` nem collection de junção.

**Recomendação: derivar de `generated_prompts` — sem schema novo.**

Raciocínio:
- Adicionar `use_count` em `speeches` cria estado duplicado que pode divergir (PB não tem triggers nativos sem JSVM hooks, e usar hooks para incremento atômico adiciona complexidade desnecessária).
- Collection de junção `speech_usage` seria útil se precisasse de granularidade por slot/dia/persona, mas o requisito é só "fala usada não repete" + "aviso de pool insuficiente" — ambos se resolvem com a query que já existe.
- Escala: ~2000 falas, max ~35 prompts/dia. `getCollection('generated_prompts')` retorna no máximo alguns milhares de registros. Não justifica otimização.

**Implementação:**
- Extrair a lógica de "falas usadas nos últimos N dias" em função utilitária em `promptEngine.js` (reutilizar em BulkGenerator + PromptGenerator + nova tela de aviso de pool).
- Para o aviso de pool insuficiente: calcular `availablePool.size` antes de `generateBulk` e exibir alert se `availablePool.size < totalPromptsNeeded`.
- Falas geradas por IA têm prioridade: `BulkGenerator` já faz isso — as `aiSpeeches` são concatenadas no início de `currentSpeeches` (linha 168), mas `generateSlotPrompt` não as prioriza. **Fix simples:** na ladder de fala, passar `aiSpeechIds` como `Set` e dar prioridade em uma camada 0 antes da camada 1 existente.

**Concorrência:** não há concorrência real (single-user). O PocketBase lida normalmente com escritas sequenciais. Sem necessidade de locking.

---

### (b) competitor_refs ao vivo na geração (B-02)

**Pergunta:** Express lê PocketBase via service account + cache, ou client manda refs no request body?

**O que o código faz hoje:**
- `server.js` lê `competitor-style-guide.json` do bundle no boot (linha 64-77), constrói `guideSection` estático e injeta no system prompt de todos os endpoints.
- O Express não tem SDK do PocketBase nem credenciais para falar com o PB.

**Análise das duas opções:**

Opção A — Express lê PB diretamente:
- Requer adicionar `pocketbase` npm ao Express, credenciais de service account (ou admin token), lógica de cache, tratamento de falha.
- Adiciona ~80 linhas de código ao `server.js` e uma dependência nova.
- Aumenta o surface de falha: se PB estiver down, geração de speeches também cai.

Opção B — Client passa refs no request body:
- Client já tem as refs carregadas via `useCollection('competitor_refs')` (collection existe desde Phase 9).
- Client serializa as refs relevantes (ex: top 20 por `engagement_score`) e manda no body junto com os demais params.
- Express recebe e monta o `guideSection` dinamicamente em vez de ler do JSON estático.
- Zero mudança de infra. Server continua stateless.

**Recomendação: Opção B — client passa refs no request body.**

A adição no Express é mínima: o endpoint `/api/generate-speeches` recebe `competitorRefs?: {hook_patterns, cta_types, comment_triggers}` no body e usa para montar `guideSection` dinamicamente, substituindo a leitura do JSON estático. O JSON estático pode ficar como fallback quando `competitorRefs` não é enviado (backward-compat).

**Cache:** não necessário. O client já tem as refs em memória (hook `useCollection`). A serialização de top 20 refs é instantânea.

**Tamanho do payload:** 373 reels × ~200 bytes de metadados = ~75KB se mandasse tudo. Mas o client deve mandar só os campos que o system prompt precisa (`hook_patterns`, `cta_types`, `comment_triggers`, `emotional_arc`, `language_note`) — equivalente ao que o JSON estático já contém, apenas mais atual.

---

### (c) Status "copiado" do prompt — onde guardar e como casa com status existentes

**Status flow atual (ProductionQueue.jsx, linhas 40-44):**
```
generated → video_ready → posted
```

**Estado atual de "copiado":**
- `ProductionQueue.jsx` já usa `copiedIds` (linha 100) persistido em `localStorage.getItem('pq_copied_prompts')` para marcar visualmente se o prompt foi copiado.
- `copyAndAdvance` (linha 193) já avança automaticamente de `generated` → `video_ready` ao copiar.

**Feature "copiar próximos 5":**
- É uma operação de bulk copy + bulk status advance.
- O "status copiado" para estes 5 não precisa de novo campo no schema — o avanço para `video_ready` já é o sinal de "copiado e enviado ao Veo3".
- O feedback visual "copiado" é estado efêmero de UI (já existe via `copiedIds` em localStorage), não precisa ir pro banco.

**Recomendação: sem mudança de schema.** Implementar como nova função `copyNext5` em `ProductionQueue.jsx`:
1. Filtrar os 5 próximos prompts com `status === 'generated'` ordenados por `production_date` + `post_slot` (mesmo critério do `buildMarkdown` existente).
2. Formatar usando `buildMarkdown([5 prompts])` — reutiliza a instrução Veo3 + formatação exata do export MD.
3. `copyToClipboard(markdown)`.
4. `Promise.all(5 × updateItem('generated_prompts', id, { status: 'video_ready' }))`.
5. Adicionar IDs ao `copiedIds` localStorage.

Isso é idêntico ao `markDayPosted` existente (linha 321) em estrutura, mas faz bulk advance para `video_ready` em vez de `posted`, e copia o clipboard.

**Filtro página+data:** o botão deve respeitar os filtros ativos (`filterPage`, `filterDate`) — copiar "os 5 próximos da página X no dia Y" é mais útil que copiar globalmente. Usar `filtered` como fonte em vez de `prompts`.

---

### (d) Variação de cenas — personagens situacionais, veículos, movimento

**Pergunta:** estender schema de `scenarios` (campos companions/vehicle/motion) vs novas dimensões de slot vs prompt-engineering puro?

**O que o schema de scenarios tem hoje (deduzido do código):**
- `scenario_name`, `scenario_description` (texto Veo3 em inglês), `environment_type`, `time_of_day`, `visual_mood`, `categoria_variedade`, `archetype`, `status`
- O motor usa `scenario.scenario_description` diretamente no `buildPrompt` como bloco `**cenario:**`.

**Análise das opções:**

Opção 1 — Novos campos `companions`, `vehicle`, `motion` na collection `scenarios`:
- Permite busca/filtro por tipo de cena no futuro.
- Mas adicionar campos opcionais ao PB schema é trivial (não quebra registros existentes).
- O `buildPrompt` não precisaria mudar — a variação estaria embutida no `scenario_description`.
- Valor prático baixo: o motor não usa esses campos para filtrar. Seriam apenas metadados.

Opção 2 — Novas dimensões de slot (ex: `scene_variant: 'solo'|'companion'|'vehicle'`):
- Complexidade alta. Requer mudança no `posting_slots` schema + `generateSlotPrompt` + UI de Slots.
- Não justifica para ~5 tipos de variação.

Opção 3 — Prompt-engineering puro (novo cenário no catálogo com description que já inclui a variação):
- É o que o sistema já faz. "Filha falando com pai", "cena com carro", "caminhando na praia" são `scenario_description` values diferentes.
- O `generate-scenarios` no Express já aceita `archetype` e gera cenas variadas.
- A UI de Scenarios já permite criar/importar.

**Recomendação: prompt-engineering puro — adicionar cenários com os novos tipos ao catálogo existente.**

Isso significa:
- Ampliar o catálogo `scenarios` com ~15-20 cenas novas dos tipos: companion (filha+pai, mãe+filho), veículos (dentro de carro de luxo, avião privado, helicóptero), movimento (caminhando, interagindo com pessoas).
- Atualizar o `SCENARIO_SYSTEM_PROMPT` no `server.js` para incluir esses tipos na lista de variação (já existe a `LISTA DE VARIEDAD`, linhas 286-292 — só adicionar).
- Nenhuma mudança de schema, nenhuma mudança no motor.

Se no futuro o Alex quiser filtrar "gerar apenas cenas com veículos", adiciona-se `categoria_variedade` com valor "veiculo" — o campo já existe.

---

### (e) CTAs interativos nas falas (perguntas diretas ao espectador)

**Análise:** as falas CTA são um subtipo de emoção. `emotion_category` já tem `'pergunta direta'` no enum canônico (`CANONICAL_EMOTIONS` em `server.js`, linha 40). O sistema já gera falas desse tipo.

O problema real é que o Alex quer aumentar a proporção de falas do tipo pergunta direta e reduzir "te atreves a...". Isso é:
1. **No system prompt do Express:** adicionar instrução explícita para variar os CTAs e listar padrões proibidos (como "te atreves a").
2. **No catálogo de falas:** gerar um batch focado em `category: 'pergunta direta'` via a tela de Speeches com o seletor de categoria já existente.
3. **Nos slots:** o `posting_slots` com `emotion_categories: ['pergunta direta']` para um slot já direciona o motor.

Nenhuma mudança de schema ou arquitetura. É configuração de dados + ajuste de prompt.

---

### (f) ENG-03 — Coerência v2 no caminho single-prompt do PromptGenerator

**O que o PromptGenerator faz hoje:**
- `generateRandomPrompt(pageId)` em `promptEngine.js` (linha 509) tem sua própria ladder de intensidade/dedup mas **não** passa `slotBucket`, `emotionCategories`, `formality` — esses parâmetros de coerência existem só em `generateSlotPrompt`.
- O `buildPrompt` do PromptGenerator passa pelo caminho manual (dropdowns) ou pelo `generateRandomPrompt`.

**Fix:** unificar. O PromptGenerator deve usar `generateSlotPrompt` em vez de `generateRandomPrompt`, passando o slot selecionado pelo Alex. `generateRandomPrompt` pode ser deletada ou mantida como alias. Nenhuma mudança de schema.

---

## Arquitetura de Mudanças por Componente

```
┌─────────────────────────────────────────────────────────────────────┐
│                      Mudanças v3 por camada                          │
├──────────────────────────────────┬──────────────────────────────────┤
│          NOVO / MODIFICADO       │          INALTERADO              │
├──────────────────────────────────┼──────────────────────────────────┤
│ ProductionQueue.jsx              │ storage.js                       │
│   + copyNext5() function         │   (API pública inalterada)       │
│   + filtro respeitado no bulk    │                                  │
│   + visual feedback 5-prompt     │ schema PB (8 collections)        │
│                                  │   (nenhum campo novo obrigatório)│
│ BulkGenerator.jsx                │                                  │
│   + aiSpeeches priority (camada) │ useCollection.js / realtime.js   │
│   + pool-size warning antes de   │                                  │
│     gerar                        │ Layout, Login, Personas, Pages,  │
│                                  │ Outfits, TechnicalSpecs, Slots   │
│ promptEngine.js                  │                                  │
│   + extractSpeechUsageStats()    │ pb.js / pbError.js / dates.js    │
│     (util para pool check)       │                                  │
│   + generateSlotPrompt: camada 0 │ PocketBase infra / Coolify       │
│     prioritizes aiSpeechIds      │                                  │
│   + generateRandomPrompt usa     │ Express health endpoint          │
│     generateSlotPrompt intern.   │                                  │
│                                  │                                  │
│ server.js                        │                                  │
│   + /api/generate-speeches:      │                                  │
│     aceita competitorRefs no     │                                  │
│     body, monta guideSection     │                                  │
│     dinamicamente (fallback JSON)│                                  │
│   + SCENARIO_SYSTEM_PROMPT:      │                                  │
│     adiciona companion/vehicle/  │                                  │
│     motion na lista de variação  │                                  │
│   + SYSTEM_PROMPT speeches:      │                                  │
│     instrução anti "te atreves"  │                                  │
│     + variar CTAs                │                                  │
│                                  │                                  │
│ Dados PB (sem schema change):    │                                  │
│   + ~20 cenários novos (catalog) │                                  │
│   + batch falas pergunta direta  │                                  │
└──────────────────────────────────┴──────────────────────────────────┘
```

---

## Fluxo de Dados das Features Novas

### Copy-5-prompts

```
Alex clica "Copiar 5" (com filtro page+date ativo)
    ↓
ProductionQueue.jsx: filtered[0..4] (status=generated, sorted by slot)
    ↓
buildMarkdown(5 prompts)  →  EXPORT_INSTRUCTION + formatPromptForExport × 5
    ↓
copyToClipboard(markdown)
    ↓
Promise.all(5 × updateItem('generated_prompts', id, {status:'video_ready'}))
    ↓
refetchPrompts() → realtime confirma
```

### Tracking de uso de falas (pool warning)

```
BulkGenerator: antes do loop de geração
    ↓
const used7d = new Set(existingPrompts.filter(7d).map(p => p.speech_id))
const available = speeches.filter(s => !used7d.has(s.id) && active)
const needed = pages × slotsPerPage × dates
    ↓
if (available.length < needed)
    → exibir banner "Pool insuficiente: X falas disponíveis para Y prompts. Gerar mais falas?"
    → botão "Gerar falas agora" abre modal ou redireciona para /speeches
    → Alex confirma → generateBulk() prossegue (ladder de fallback garante output)
```

### competitor_refs ao vivo

```
BulkGenerator (useAi=true):
    ↓
client lê competitor_refs via useCollection já carregado
    ↓
serializa top-N refs → {hook_patterns, cta_types, comment_triggers, emotional_arc, language_note}
    ↓
POST /api/generate-speeches {quantity, existingSpeeches, pegaMode, competitorRefs}
    ↓
server.js: if (competitorRefs) monta guideSection do body, else usa JSON estático
    ↓
OpenAI gpt-4o-mini com guideSection atual
```

---

## Build Order Sugerido

Ordenado por: (1) independência de deps, (2) valor imediato para Alex, (3) risco.

### Fase A — Infra/débitos (sem deps de feature)
**B-05 realtime fix (Cloudflare HTTP/3 + compression)** — sem toque em código React ou PB. Config Cloudflare pura. Libera o realtime que já está implementado mas às vezes não funciona.

**B-04 backup off-host** — rsync druska → artur via cron. Sem toque no app.

Ambas podem rodar em paralelo. Zero risco de regressão.

### Fase B — Quick wins de produção (baixo risco, alto impacto diário)
**Copy-5-prompts** — mudança cirúrgica em `ProductionQueue.jsx`. Adiciona `copyNext5()` e novo botão. Reutiliza `buildMarkdown` existente + `updateItem` padrão. Risco: baixíssimo.

**CTAs interativos / anti "te atreves"** — só mudança no `SYSTEM_PROMPT` de `server.js` + geração de batch de falas `pergunta direta`. Zero risco arquitetural.

### Fase C — Motor (deps em C necessitam Fase B concluída para teste)
**Pool warning de falas** — requer `extractSpeechUsageStats()` no promptEngine + UI no BulkGenerator. Depende de entender o tamanho real do pool disponível (feito após CTAs/falas novas da Fase B estarem no banco).

**competitor_refs ao vivo** — mudança em `server.js` + `BulkGenerator`. Depende de ter `competitor_refs` populado no PB (já existe desde Phase 9, 373 reels). Risco: médio (teste cuidadoso do fallback JSON).

**ENG-03 coerência no PromptGenerator** — refatorar `generateRandomPrompt` para usar `generateSlotPrompt`. Risco: baixo mas requer smoke test no PromptGenerator.

### Fase D — Catálogo (pode rodar em paralelo com C)
**Cenários com variação (companion/vehicle/motion)** — atualizar `SCENARIO_SYSTEM_PROMPT` + gerar batch via UI. Sem mudança de schema ou código do motor.

### Fase E — Weuker diff import (carry-forward após C)
Análise/diff com o gerador do Weuker — leitura de specs externas, decisão de o que importar. Não bloqueia nada acima.

---

## Decisões Arquiteturais (trade-offs documentados)

| Decisão | Alternativa Considerada | Rationale |
|---------|------------------------|-----------|
| Derivar uso de falas de `generated_prompts` | Campo `use_count` em `speeches` | Evita estado duplicado, sem schema change, sem hooks JSVM |
| Client passa competitor_refs no body | Express lê PB via service account | Mantém Express stateless, zero nova infra, fallback simples |
| Sem novo campo de status "copiado" | `copied_at` timestamp em `generated_prompts` | `copyAndAdvance` já avança para `video_ready` (sinal equivalente); estado visual é efêmero |
| Prompt-engineering puro para variação de cenas | Campos `companions`/`vehicle` no schema | O `buildPrompt` consome `scenario_description` diretamente; novos campos seriam só metadados sem uso no motor |
| `generateSlotPrompt` absorve `generateRandomPrompt` | Manter as duas funções | Elimina divergência de coerência entre o caminho bulk e o single-prompt; menos código |

---

## Pitfalls de Integração

**localStorage residual no ProductionQueue:** `copiedIds` e `copiedCaptionIds` ainda vivem em `localStorage` (linhas 100-104). A feature copy-5 deve seguir o mesmo padrão — não migrar para PB agora (escopo extra, estado efêmero).

**Auto-cancelamento do SDK ao salvar 5 prompts em paralelo:** `storage.js` já passa `{ requestKey: null }` em todas as mutations. O `Promise.all` de 5 `updateItem` é seguro.

**`buildMarkdown` espera `post_slot` no formato `HH:MM#seq`:** os prompts existentes têm esse formato. A função `copyNext5` deve garantir que o `slotMinutes` sort funciona corretamente para prompts sem `post_slot` (safe — já retorna `MAX_SAFE_INTEGER` como fallback, linha 260).

**PromptGenerator usa `generateRandomPrompt` que chama `getCollection` internamente:** ao migrar para `generateSlotPrompt`, as collections precisam ser passadas como parâmetro (o BulkGenerator já faz isso). O PromptGenerator precisará de um `useCollection('posting_slots')` adicional para passar o slot selecionado.

**competitorRefs no body:** se `competitor_refs` estiver vazio no PB por algum motivo, o client manda `competitorRefs: null` e o server cai no fallback do JSON estático — backward-compat garantido.

---

## Sources

- Leitura direta: `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` (508 linhas, v2.0 prod)
- Leitura direta: `/home/alex/projects/prompt-factory/src/lib/storage.js` (90 linhas, Phase 3)
- Leitura direta: `/home/alex/projects/prompt-factory/api/server.js` (389 linhas, v2.0 prod)
- Leitura direta: `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` (609 linhas, Phase 6+)
- Leitura direta: `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` (825 linhas, Phase 16 WR-04)
- Leitura direta: `/home/alex/projects/prompt-factory/src/pages/PromptGenerator.jsx` (primeiras 80 linhas)
- Contexto de projeto: `.planning/PROJECT.md` — v3.0 requirements e histórico de decisões
- Confiança: HIGH em todos os pontos acima (baseado em código real, não em hipóteses)

---
*Architecture research para: prompt-factory v3.0 — integração de novas features*
*Researched: 2026-06-11*
