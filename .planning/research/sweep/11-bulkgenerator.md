# BulkGenerator — Dossiê

## O que faz (linguagem de usuário)

- Gera em lote todos os prompts Veo3 do dia para uma ou mais páginas de Instagram com um único clique.
- Permite escolher data única, semana inteira (7 dias) ou intervalo livre; o conjunto de datas controla quantos prompts são criados de uma vez.
- Antes da montagem dos prompts, chama a API `/api/generate-speeches` para criar falas novas com IA (GPT-4o-mini), salva-as no banco e inclui-as na geração — garantindo pool fresco a cada rodada.
- Chama também `/api/generate-captions` para produzir legendas únicas por prompt; caso a IA falhe, cai em templates locais sem interromper o fluxo.
- Exibe os prompts gerados agrupados por data → por página; permite copiar/exportar individualmente ou em bloco e salvar todos em `generated_prompts` no PocketBase.
- Oferece modo "Enxuto" (omite `technical_specifications` e `negative_rules` de cada prompt para colar uma vez como Agent Instructions no Google Flow) e modo "Somente persona" (gera sem vínculo de página).

## Como faz (fluxo de dados)

### Collections PocketBase consultadas

| Collection | Uso |
|---|---|
| `pages` | Lista de páginas ativas; fornece `persona_id`, `language`, `daily_video_goal` |
| `personas` | Aparência, archetype, `negative_rules`, `flow_character_handle` |
| `scenarios` | Cenários filtrados por archetype |
| `speeches` | Pool de falas; filtradas por `language`, `archetype`, `status` |
| `outfits` | Roupas filtradas por archetype; `dress_code` para coerência v2 |
| `technical_specs` | Spec técnica padrão (regex `/standard/i` ou `[0]`) |
| `generated_prompts` | Histórico para dedup de falas (7 dias) e outfit/cenário (hoje) — `BulkGenerator.jsx:54` |
| `posting_slots` | Slots cronológicos com `horario`, `time_bucket`, `intensities`, `emotion_categories`, `formality` — `BulkGenerator.jsx:55` |

### Fluxo principal (`generateBulk` — `BulkGenerator.jsx:116`)

1. **Fase IA de falas** (`BulkGenerator.jsx:121-165`): calcula `totalNeeded`, chama `/api/generate-speeches`, salva cada fala nova com `addItem('speeches', ...)` via `Promise.all`, concatena ao array `currentSpeeches`.
2. **Pré-carga de histórico** (`BulkGenerator.jsx:173`): usa o estado `existingPromptsData` (hook `useCollection` já carregado) para popular `usedSpeechIds` (7 dias por página) e `usedScenarioCount`/`usedOutfitCount` (hoje por página) antes do loop — `BulkGenerator.jsx:264-279`.
3. **Loop de geração** (`BulkGenerator.jsx:178-347`): para cada `(targetDate, page)`, monta `slotsToGenerate` com `effectiveSlots` (slots do PB ordenados por minuto, ou `SLOT_DEFAULTS`); chama `generateSlotPrompt` (`promptEngine.js:328`) por slot.
4. **`generateSlotPrompt`** (`promptEngine.js:328-507`):
   - Resolve pool por archetype + fallback para cenários, falas e roupas.
   - **Seleção de fala** (`promptEngine.js:396-445`): ladder de 5 camadas quando `emotionCategories` tem itens — (1) emoção ∩ intensidade ∩ `!usedSpeechIds`; (2) emoção ∩ intensidade; (3) emoção ∩ intensidade±1 ∩ `!usedSpeechIds`; (4) emoção ∩ qualquer intensidade; (5) pool todo. `usedSpeechIds` é um `Set` passado por referência e incrementado pelo chamador (`BulkGenerator.jsx:311`).
   - Coerência de bucket (TIME-01/02), formalidade (COH-04) e anti-repetição de par consecutivo outfit+cenário (COH-05).
   - Retorna `{ speech, scenario, outfit, techSpec, prompt }` ou `null` se pool insuficiente.
5. **Fase IA de legendas** (`BulkGenerator.jsx:351-389`): em batches de 20, chama `/api/generate-captions` e substitui a legenda template no texto final do prompt.
6. **Save** (`saveAll` — `BulkGenerator.jsx:397`): `Promise.all` de `addItem('generated_prompts', promptData)` para cada item não salvo.

### Como a fala é escolhida hoje (mapa detalhado)

```
speeches (PB)
  └─ filtra: status=active, language=page.language (se há page), archetype=persona.archetype
        └─ fallback: archetype ausente
  → poolSpeeches

usedSpeechIds (Set) ← pré-carregado de generated_prompts (7 dias, página atual)
                    ← incrementado após cada slot gerado na sessão corrente

Ladder (com emotionCategories):
  1. poolSpeeches ∩ emoção ∩ intensidade ∩ !usedSpeechIds   → camada preferida
  2. poolSpeeches ∩ emoção ∩ intensidade                     → aceita repetição
  3. poolSpeeches ∩ emoção ∩ intensidade±1 ∩ !usedSpeechIds  → afrouxa intensidade
  4. poolSpeeches ∩ emoção                                   → qualquer intensidade
  5. poolSpeeches                                            → qualquer fala

speech = availableSpeeches[Math.random * length]   (promptEngine.js:448)
```

**O que "used" significa hoje:** `usedSpeechIds` é um `Set` in-memory (`BulkGenerator.jsx:184 / 264`). Para o path de páginas, é pré-populado com IDs dos prompts dos últimos 7 dias desta página (`generated_prompts.speech_id` — `BulkGenerator.jsx:264-267`). Para o path persona-only, começa vazio; nenhum histórico cross-session é consultado (`BulkGenerator.jsx:184`).

## Incompleto ou problemático

### Alta severidade

1. **Falas repetidas entre gerações (path persona-only)** — `BulkGenerator.jsx:184`: `usedSpeechIds = new Set()` sem consultar `generated_prompts`. Uma fala marcada como "usada" numa geração anterior é candidata válida num segundo `generateBulk` da mesma sessão ou de sessões futuras. Isso se contrapõe diretamente à meta v3-2. No path de páginas o dedup cross-session existe (via `existingPromptsData`), mas no path persona-only está completamente ausente.

2. **Falas AI recém-salvas não são deduplicadas contra si mesmas entre páginas** — `BulkGenerator.jsx:167-169`: `aiSpeeches` é concatenado a `speeches` (estado congelado no início da sessão). Quando se gera para múltiplas páginas, a mesma fala AI recém-criada pode ser sorteada para a página A e para a página B, pois `usedSpeechIds` é reinicializado por página (`BulkGenerator.jsx:264`). Não há `usedSpeechIds` global cross-página para falas AI.

3. **`Promise.all` sem chunking** — `BulkGenerator.jsx:159` e `402`: inserts paralelos ilimitados contra o PocketBase. O TODO em comentário (`BulkGenerator.jsx:158/402`) reconhece o risco, mas não está implementado. Num bulk de 7 dias × 5 páginas × 5 prompts (175 registros) + ~175 falas AI, pode ativar o rate-limiter do PB v0.38.

### Média severidade

4. **`copyOne` sem feedback visual** — `BulkGenerator.jsx:420-422`: copia para o clipboard mas não altera estado; o usuário não recebe confirmação de que o botão funcionou (diferente de `copyAll` que usa `setCopiedAll`).

5. **Dedup cross-página ausente para cenários** — `usedScenarioCount` é reinicializado por página (`BulkGenerator.jsx:269`). Se Alex gera para 3 páginas com a mesma persona (mesmo archetype), o mesmo cenário pode aparecer em todas as três no mesmo dia, pois o cap de 2 repetições é por página, não global.

6. **Modal "Ver prompt" exibe `item.slot` no header** — `BulkGenerator.jsx:802`: mostra o valor `#`-suffixado (ex: `08:00#1`) em vez do `slotLabel` amigável. É confuso para o usuário.

7. **Controle de range sem validação** — `BulkGenerator.jsx:567-579`: não valida `rangeEnd >= rangeStart`; um intervalo invertido produz array vazio silenciosamente — `generateBulk` completa sem gerar nada e sem mensagem de erro.

8. **`aiStatus` não é limpo ao iniciar nova geração** — `BulkGenerator.jsx:118`: `setAiStatus('')` limpa, mas se a geração anterior terminou com `✅`, o estado `✅` pisca brevemente antes de sumir, podendo confundir.

### Baixa severidade

9. **`generateRandomPrompt` em `promptEngine.js:509`** — função standalone que duplica parte da lógica de seleção de `generateSlotPrompt` (resolve archetype, dedup, ladder de intensidade), mas sem suporte a coerência v2 (bucket, formalidade, COH-04/05). É usada pelo PromptGenerator individual; se divergir da engine principal, introduz inconsistências.

10. **`buildAgentInstructions` usa só `negative_rules` da persona foco** — `BulkGenerator.jsx:80-84`: quando não há `filterPersona`, o fallback é a persona da primeira página selecionada ou `personas[0]`. Se há múltiplas personas no batch, as `negative_rules` das demais são silenciosamente omitidas.

## Sugestões de melhoria (priorizadas)

| # | Sugestão | Esforço |
|---|---|---|
| 1 | Implementar tracking de uso de falas em `generated_prompts` (campo `speech_used_at` ou flag `speech_reused`); consultar no path persona-only igual ao path de páginas | M |
| 2 | Adicionar `usedSpeechIds` global cross-página para falas AI recém-geradas, passado para o loop externo de páginas | S |
| 3 | Chunking de `Promise.all` em batches de 10–20 (remover o TODO e implementar) | S |
| 4 | Adicionar feedback visual ao `copyOne` (ex: trocar ícone por `CheckCircle` por 2s via `useState` local no item ou `copiedId` no state) | S |
| 5 | Validar `rangeEnd >= rangeStart` antes de chamar `generateBulk`; exibir erro inline se inválido | S |
| 6 | Usar `item.slotLabel` no header do modal "Ver prompt" em vez de `item.slot` | S |
| 7 | Unificar `generateRandomPrompt` com `generateSlotPrompt` (passar `usedSpeechIds` como parâmetro, remover duplicata de lógica) | M |
| 8 | Cap de cenário cross-página para mesma persona no mesmo dia | L |

## Ganchos com a v3

### Meta 1 — "Copiar próximos 5 prompts" na Production Queue
Esta tela já entrega os prompts gerados em memória antes de salvar. A v3 pode reaproveitar a lógica `copyAll` / `copyOne` existente; o botão na Production Queue precisaria consultar `generated_prompts` com filtro de data + status e chamar `generateSlotPrompt` ou usar os prompts já salvos. BulkGenerator não bloqueia, mas não serve diretamente — a queue é outra tela.

### Meta 2 — Falas não repetem (central para esta tela)

**Estado atual:**
- `usedSpeechIds` existe e funciona **dentro de uma execução** (intra-bulk, intra-sessão).
- **Cross-session para páginas**: dedup existe via `existingPromptsData` (7 dias, `BulkGenerator.jsx:264-267`).
- **Cross-session para persona-only**: dedup ausente — `new Set()` vazio sempre (`BulkGenerator.jsx:184`).
- **Falas AI recém-geradas**: entram no pool e podem ser sorteadas mas não são protegidas de uso cruzado entre páginas dentro da mesma geração.
- Não existe coluna de "usado em" ou "pool esgotado" — o sistema não avisa quando o pool real é menor que a demanda; ele silenciosamente cai para camada 5 (`poolSpeeches` completo, `promptEngine.js:435-438`) e reutiliza falas.

**Onde entraria o tracking de uso na v3:**

1. **Campo novo em `speeches`**: `last_used_at` (datetime, nullable) + `use_count` (int) no PocketBase. Atualizar via `pb.collection('speeches').update(id, {...})` após cada prompt salvo.
2. **Pré-carga no BulkGenerator**: ao montar `currentSpeeches`, ordenar por `last_used_at ASC` (falas mais antigas primeiro) e por `use_count ASC`. Priorizar falas AI recém-geradas (`speech_code` com prefixo `AI`) com `last_used_at = null`.
3. **Aviso de pool insuficiente**: antes do loop de geração, calcular `availableUniqueSpeeches.length < totalNeeded`; se verdade, exibir modal de confirmação: _"Pool tem X falas únicas para Y prompts — algumas serão repetidas. Continuar?"_
4. **Lógica de seleção em `generateSlotPrompt`**: a ladder já existe (`promptEngine.js:396-445`); basta garantir que a camada 1 priorize `last_used_at = null` e `use_count = 0` (falas virgens), e que a camada 2+ registre que houve reutilização para o aviso acima.
5. **Persistência cross-session para persona-only**: substituir `new Set()` (`BulkGenerator.jsx:184`) por consulta a `generated_prompts` filtrando por `persona_id` nos últimos 7 dias (não apenas `page_id`).

**Falas AI prioritárias**: a ordem de priorização natural é inserir as `aiSpeeches` no início de `currentSpeeches` antes de construir o pool, e garantir `last_used_at = null` nelas — a ladder camada 1 as sorteia primeiro.

### Meta 3 — Variação de cenas (personagens situacionais, veículos, movimento)
BulkGenerator passa `scenarios` integralmente para `generateSlotPrompt`; adicionar campos `scene_type` / `has_vehicle` / `movement_type` nos cenários e ampliar o filtro de bucket (`promptEngine.js:383-393`) para incluir essas dimensões é cirúrgico. Sem mudança estrutural na tela.

### Meta 4 — Falas com CTA interativo
`promptEngine.js:82-89` (`generateCaption`) e a substituição de legenda (`BulkGenerator.jsx:373-379`) já compõem o CTA. A v3 precisaria de um campo `cta_type` na fala (ex: `comentário`, `salvar`, `compartilhar`) e enriquecer o template/payload enviado para `/api/generate-captions`. Nenhuma mudança estrutural no BulkGenerator além de passar o novo campo.

### Meta 5 — `competitor_refs` ao vivo na geração
Não há nenhuma referência a `competitor_refs` no BulkGenerator hoje. A v3 precisaria: (a) buscar `competitor_refs` ativos ao montar o prompt (`buildPrompt` em `promptEngine.js:91`), e (b) opcionalmente filtrar por archetype/categoria. Impacto no BulkGenerator: adicionar `useCollection('competitor_refs')` e passar para `buildPrompt` / `generateSlotPrompt`.

### Meta 6 — Coerência v2 no PromptGenerator
O PromptGenerator usa `generateRandomPrompt` (`promptEngine.js:509`), que não implementa COH-04/05. Unificar as duas funções (sugestão #7 acima) resolve isso sem tocar o BulkGenerator.

### Meta 7 — Infra
Sem impacto direto nesta tela.

## Perguntas para o Alex

1. **Path persona-only sem página**: o dedup de falas deve consultar `generated_prompts` filtrando por `persona_id` nos últimos 7 dias, ou por um período diferente? Ou é aceitável não dedupar nesse path?

2. **Aviso de pool insuficiente**: quando o pool de falas únicas for menor que a demanda, o sistema deve bloquear a geração até o usuário confirmar, ou apenas exibir um aviso não-bloqueante após gerar?

3. **Falas AI recém-geradas como prioridade**: a preferência é sempre usar falas AI antes das manuais, ou a prioridade é "fala mais antiga sem uso" independentemente da origem?

4. **Cap de fala cross-página**: se Alex, Weuker e outras operações estiverem no mesmo PB com falas compartilhadas, o dedup de 7 dias deve ser global (qualquer uso) ou isolado por `page_id` / `persona_id`?

5. **`competitor_refs` na geração**: a ideia é injetar o texto das refs diretamente no prompt Veo3, ou usá-las só como contexto para a IA de falas/legendas?
