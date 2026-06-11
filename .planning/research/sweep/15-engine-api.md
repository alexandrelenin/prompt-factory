# Engine + API — Dossiê

**Escopo:** `src/lib/promptEngine.js` · `api/server.js` · `src/lib/competitor-style-guide.json` · `src/lib/storage.js` · `src/lib/exportUtils.js`
**Data:** 2026-06-11

---

## O que faz (visão geral das responsabilidades)

O sistema é partido em dois planos independentes:

**Client-side — `promptEngine.js`**
É o núcleo de seleção e montagem de prompts Veo3. Não gera texto com IA; faz seleção determinística de itens do catálogo (cenários, falas, roupas, specs técnicas) com filtros em camadas, depois concatena um texto estruturado `buildPrompt()`. Responsabilidades: (1) seleção por archetype+fallback, (2) dedup de falas por janela de 7 dias (`usedSpeechIds`), (3) coerência de horário via time-bucket (TIME-01/02), (4) coerência emocional por slot (COH-03), (5) formalidade de roupa por slot (COH-04), (6) anti-repetição de par cena+roupa consecutivo (COH-05, `OUTFIT_DAILY_CAP=2`), (7) geração de legenda piso via `captionTemplates`.

**Server-side — `api/server.js`**
API Express com quatro endpoints de geração IA (gpt-4o-mini) para popular o catálogo: `/api/generate-speeches`, `/api/generate-captions`, `/api/generate-scenarios`, `/api/generate-outfits`. Sem persistência própria — entrega JSON ao frontend que salva no PocketBase via `storage.js`. O style-guide estático (`competitor-style-guide.json`) é injetado como sufixo em todos os system prompts.

**`storage.js`** é a camada de abstração PocketBase (async CRUD). O engine client-side chama `getCollection()` diretamente; a API Express não usa o storage — ela não fala com o PB em momento algum.

---

## Como faz (pipeline de geração de prompt passo a passo)

### Path principal: `generateSlotPrompt()` (BulkGenerator)

1. **Resolução de pool** (`promptEngine.js:350-369`): filtra cenários/falas/roupas por `archetype === persona.archetype && status === 'active'`; se vazio, cai no fallback sem archetype.
2. **Null-check de pool** (`linha 373`): retorna `null` se qualquer pool estiver vazio.
3. **Filtro de cenários — repetição diária** (`linha 376`): exclui cenários usados ≥ 2 vezes no dia (`usedScenarioCount`).
4. **Sub-filtro de bucket temporal** (`linhas 383-393`): bucket exato → buckets adjacentes → pool completo (fallback graceful).
5. **Ladder de seleção de falas** (`linhas 396-444`): quando `emotionCategories` tem itens, percorre 5 camadas relaxando progressivamente emoção e dedup. Sem emoção, percorre 4 camadas de intensidade.
6. **Sorteio aleatório** (`linhas 448-449`): `Math.random()` puro sobre os pools filtrados.
7. **Pipeline de outfit** (`linhas 461-501`): OUTFIT_DAILY_CAP → formalidade exata → formalidade ±1 → anti-repetição par consecutivo → sorteio.
8. **`buildPrompt()`** (`linha 504`): monta o texto final. Se `persona.flow_character_handle` existe, usa `@handle` (modo Flow); caso contrário, concatena descrição textual. `leanMode` omite `technical_specifications` + `negative_rules` (para Agent Instructions fixas do Flow).

### Path alternativo: `generateRandomPrompt()` (PromptGenerator manual)

Caminho mais simples (`linhas 509-582`): faz fetch direto via `getCollection()`, repete a lógica de dedup de 7 dias e cenário diário, mas **sem coerência v2** (sem time-bucket, sem emoção, sem formalidade de outfit). Código **paralelo** ao `generateSlotPrompt`, não o reutiliza.

### Endpoints da API Express e seus system prompts

| Endpoint | Modelo | Temperatura | Estrutura do system prompt |
|---|---|---|---|
| `POST /api/generate-speeches` | gpt-4o-mini | 0.95 | `SYSTEM_PROMPT`: copywriter 25 palavras, 7 categorias de emoção, regras de engagement + style-guide. `server.js:79-105` |
| `POST /api/generate-captions` | gpt-4o-mini | 0.90 | `CAPTION_SYSTEM_PROMPT`: hook 1 linha + CTA 1 linha + 5-8 hashtags + style-guide. `server.js:227-235` |
| `POST /api/generate-scenarios` | gpt-4o-mini | 0.90 | `SCENARIO_SYSTEM_PROMPT`: diretor de arte, vocabulário time_of_day fixo (11 valores), lista de variações temáticas + style-guide. `server.js:276-293` |
| `POST /api/generate-outfits` | gpt-4o-mini | 0.90 | `OUTFIT_SYSTEM_PROMPT`: estilista, 4 valores de dress_code, campos em inglês + style-guide. `server.js:333` |

O style-guide é injetado como string concatenada ao final de todos os system prompts (`server.js:72-77`), expondo: hook_patterns, cta_types, comment_triggers, emotional_arc[0], language_note.

**Geração de speeches** usa `response_format: json_schema` com `strict: true` e `enum` de `CANONICAL_EMOTIONS` (`server.js:138-165`) — garantia estrutural forte. Os outros endpoints usam extração regex `content.match(/\[[\s\S]*\]/)` — frágil.

---

## Incompleto ou problemático

**[ALTA] Dois caminhos de geração não compartilham lógica** — `generateRandomPrompt()` (`linha 509`) e `generateSlotPrompt()` (`linha 328`) implementam separadamente pool resolution, dedup e sorteio. As melhorias de coerência v2 (COH-03/04/05, TIME-02) foram implementadas **apenas** em `generateSlotPrompt`. O path do PromptGenerator manual ficou sem as guardas de emoção, formalidade e time-bucket. Qualquer bug ou melhoria precisa ser aplicada nos dois lugares. `promptEngine.js:509-582`

**[ALTA] Parse regex frágil em 3 endpoints** — `/api/generate-captions`, `/api/generate-scenarios` e `/api/generate-outfits` usam `content.match(/\[[\s\S]*\]/)` para extrair JSON (`server.js:256`, `317`, `355`). Se o modelo adicionar texto fora do array (ex.: markdown fence, comentário), o parse falha silenciosamente ou lança exceção não tratada. Apenas `generate-speeches` usa `json_schema` estruturado.

**[ALTA] API Express sem autenticação** — nenhum middleware de auth nos endpoints (`server.js:1-388`). Qualquer cliente que conhecer a URL pode gerar conteúdo e gerar custos OpenAI. CORS está aberto (`app.use(cors())`, `linha 15`). Em prod está atrás de Cloudflare + domínio privado, mas é risco real.

**[MÉDIA] `competitor-style-guide.json` estático de mai/2026** — destilado de 373 `competitor_refs` em uma única chamada (`"generated_at": "2026-05-31"`). A API Express lê o arquivo no boot e nunca mais (`server.js:71`). Se o catálogo de competitor_refs crescer ou mudar de perfil, o style-guide fica obsoleto sem sinal de alerta.

**[MÉDIA] Geração de legendas client-side é determinística e limitada** — `generateCaption()` (`promptEngine.js:82-89`) usa `captionTemplates` com 6-7 opções fixas por categoria e sorteio `Math.random()`. Com alta volumetria de prompts, legendas se repetem. A IA via `/api/generate-captions` é opt-in (BulkGenerator); no path manual, a legenda sempre vem deste template.

**[MÉDIA] `generateRandomPrompt()` não passa `usedSpeechIds` como `Set`** — usa `recentSpeechIds` como array e faz `!recentSpeechIds.includes(s.id)` (`linha 553`), enquanto `generateSlotPrompt` usa `Set` (`usedSpeechIds.has(s.id)`). Inconsistência de estrutura de dados; escalabilidade O(n) vs O(1) no dedup.

**[BAIXA] `exportUtils.js` não tem batching para coleções grandes** — `exportAllAsMarkdown()` (`linha 29`) concatena todos os prompts em memória. Para dias com centenas de prompts bulk, pode estrangular o browser. Sem risco atual mas sem ceiling.

**[BAIXA] `generateCaption()` é chamada dentro de `buildPrompt()`** — a legenda é gerada e embutida no texto do prompt já na montagem (`promptEngine.js:107`), antes do salvamento. Não há campo separado para a legenda no retorno de `generateSlotPrompt`; quem quiser a legenda de IA precisa sobrescrever o campo `final_prompt` inteiro. Isso complica a meta de legendas IA no path bulk.

---

## Sugestões de melhoria (priorizadas)

1. **[S] Adicionar `json_schema` nos endpoints de cenários, outfits e legendas** — elimina parse regex, garante estrutura e reduz erros de produção. Padrão já funcional em `generate-speeches`.

2. **[S] Autenticação simples na API** — header `Authorization: Bearer <INTERNAL_TOKEN>` verificado em middleware, sem dependência de PB. Bloqueia abuso de custo OpenAI.

3. **[M] Unificar `generateRandomPrompt` e `generateSlotPrompt`** — `generateRandomPrompt` pode delegar para `generateSlotPrompt` passando `emotionCategories=[]`, `formality=null`, `slotBucket=null` e os Sets/maps calculados internamente. Elimina código duplicado e garante que coerência v2 vale também no path manual.

4. **[M] Regenerar style-guide periodicamente** — cron job (ou script npm) que chama a API interna de análise de competitor_refs do PB e atualiza `competitor-style-guide.json` — ou, melhor, conecta a API Express ao PB em tempo de execução (ver Ganchos v3).

5. **[L] Separar legenda do prompt no retorno de `generateSlotPrompt`** — retornar `{ ..., caption: string }` em vez de embutir no `final_prompt`. Permite que o BulkGenerator substitua a legenda piso pela IA sem fazer replace de texto.

---

## Ganchos com a v3

### Meta 2 — Falas não repetem (tracking de uso)

O dedup hoje é **stateless entre sessões**: `usedSpeechIds` é um `Set` passado pelo BulkGenerator construído a partir de `generated_prompts` do dia (`BulkGenerator` carrega os prompts gerados anteriormente e extrai `speech_id`). No PromptGenerator manual, o equivalente é `recentSpeechIds` com janela de 7 dias buscado em `getCollection('generated_prompts')` (`promptEngine.js:543`).

**Gap:** o Set/array de IDs usados é reconstruído a cada sessão consultando `generated_prompts` — funciona enquanto o PB estiver acessível. Não há campo de "último uso" na coleção `speeches` em si, então filtrar por frequência histórica (não só booleano) exige query extra. Para v3 com tracking de uso por frequência (evitar falas super-usadas mesmo em dias distintos), seria necessário: campo `use_count` ou `last_used_at` na collection `speeches` no PB, atualizado via `updateItem` após cada geração.

### Meta 3 — Variação de cenas: personagens situacionais, veículos, cenas em movimento

**O que existe:** `buildPrompt()` deriva `tipo` e `cameraStyle` a partir do nome da `technicalSpec` (`promptEngine.js:112-125`): `daughter selfie`, `cinematic walk/action`, `mini scene/dialogue`. O catálogo de cenários tem `categoria_variedade` (gerado via `/api/generate-scenarios`), que cobre veículos ("carro", "iate", "yate"), movimento ("haras"), etc.

**O que falta — gap significativo:**
- **Personagens situacionais (filha, mãe, cachorro):** não há campo de "personagem secundário" na collection `scenarios`. A `technicalSpec` de nome `daughter` injeta o tipo no prompt, mas o catálogo de cenários não distingue "cena com filha" de "cena com cachorro" — é o spec técnico que carrega a semântica. Para v3, seria necessário: campo `secondary_character` (enum: `none | daughter | mother | dog | friend`) na collection `scenarios`; o `buildPrompt` precisa ler esse campo para compor o tipo correto.
- **Veículos/locações em movimento:** `categoria_variedade` existe no schema de geração mas não há evidência de filtro por categoria no engine — `generateSlotPrompt` não usa `categoria_variedade`. É metadado não consumido pelo engine hoje.
- **Cenas em movimento (cinematic walk):** suportado via `technicalSpec` com nome contendo "cinematic walk" ou "action" (`promptEngine.js:121`), mas o engine sempre escolhe a `technicalSpec` padrão (`pickDefaultTechSpec` prioriza `standard`) — specs de movimento só entram se o usuário escolher manualmente no PromptGenerator. O BulkGenerator nunca gera prompts de movimento.

### Meta 4 — Falas CTA interativo ("te atreves a...")

**Verificação nos system prompts da API:**
- `SYSTEM_PROMPT` (`generate-speeches`, `server.js:89`): "Incluye variedad: preguntas, afirmaciones, provocaciones, confesiones, **retos**" — a palavra "retos" cobre o padrão "te atreves", mas não está explicitada como estrutura obrigatória.
- `pegaMode` (`server.js:122`): prompt muito detalhado para "abordaje elegante em forma de pregunta de opinión", sempre terminando em `"?"` — sem mencionar "te atreves a..." especificamente.
- `CAPTION_SYSTEM_PROMPT` (`server.js:234`): menciona "retos" na variação de estilo, mas sem exemplos de estrutura de desafio.

**Gap:** nenhum system prompt instrui explicitamente o padrão "¿Te atreves a...?" / "Me reto a..." como estrutura de CTA. Se o Alex quer aumentar a frequência desse padrão, é necessário adicionar um bloco de "ESTRUCTURAS DE RETO" no `SYSTEM_PROMPT` com exemplos de abertura ("¿Te atreves a...", "Atrévete a...", "Te propongo un reto..."). Hoje acontece esporadicamente por generalização do modelo, não por instrução direta.

### Meta 5 — `competitor_refs` ao vivo em vez do style-guide estático

**Estado atual:** a API Express lê `competitor-style-guide.json` no boot (`server.js:64-77`). O PocketBase tem a collection `competitor_refs` (373 registros), mas a API Express não tem cliente PB, não tem variável `VITE_PB_URL`, não tem autenticação PB — **a API Express não fala com o PB em momento algum**.

**Esboço de como seria:**
```
api/server.js (boot) →
  GET ${PB_URL}/api/collections/competitor_refs/records?perPage=500
  Authorization: Bearer <pb-admin-token>  // ou API key via token de serviço PB
  → extrair hook_patterns, cta_types, comment_triggers dos registros
  → substituir styleGuide em memória a cada N horas (setInterval ou on-demand)
```
Alternativa mais simples: um script de build `scripts/refresh-style-guide.js` que faz fetch do PB e reescreve o JSON — roda via cron no druska ou no pipeline Coolify. Não requer mudança na arquitetura da API.

Variável necessária no container: `PB_URL=https://pb.institutosintonia.com.br` + `PB_ADMIN_TOKEN` (token de serviço criado no PB admin UI). Hoje nenhuma dessas variáveis existe no container da API.

### Meta 6 — Coerência v2 no single-prompt

Já implementada em `generateSlotPrompt` (`promptEngine.js:328`), mas **não** em `generateRandomPrompt` (path do PromptGenerator manual). A unificação descrita na sugestão de melhoria #3 resolve esse gap diretamente.

### Meta 7 — Infra

A API Express e o SPA React são o mesmo container Coolify (`smartquote`, porta 3050). O PocketBase é um container separado. Não há comunicação server-to-server entre eles hoje. Para as metas 4 e 5 que demandam consultas ao PB na geração, seria necessário abrir esse canal.

---

## Perguntas para o Alex

1. **Personagens situacionais (meta 3):** a intenção é ter cenas com filha/cachorro/mãe geradas automaticamente no BulkGenerator, ou apenas manualmente no PromptGenerator? Isso define se precisa mudar o `generateSlotPrompt` ou só o `buildPrompt`.

2. **Style-guide ao vivo (meta 5):** prefere (a) script de refresh que roda offline e faz commit do JSON atualizado, (b) a própria API Express consulta o PB no boot, ou (c) deixa o JSON estático por enquanto? A opção (b) adiciona dependência de disponibilidade do PB no startup da API.

3. **Tracking de frequência de falas (meta 2):** o dedup atual (7 dias, booleano) está causando repetição perceptível na operação diária, ou é hipotético para v3? Se estiver causando problema real agora, o fix é simples (`use_count` no PB).

4. **`competitor_refs` no PB:** os 373 registros têm campos estruturados (hook_text, cta_text, etc.) ou são texto bruto? Isso define o custo de parsear ao vivo vs resumir periodicamente.

5. **CTA interativo "te atreves a..." (meta 4):** é uma nova categoria de `engagement_goal` ou uma variante de "retos" dentro de `pergunta direta`? Definir antes de mudar o system prompt evita drift no schema.
