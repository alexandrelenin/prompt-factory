# Outfits — Dossiê

## O que faz (linguagem de usuário)

- Exibe o catálogo completo de roupas (~165 itens em prod) em grade de cards com código, descrição, paleta, estilo e dress_code.
- Permite criar e editar roupas manualmente via modal (código, descrição, paleta, estilo, dress_code, status, e — opcionalmente — vínculo a uma persona).
- Permite gerar lotes de roupas com IA (GPT-4o-mini via `/api/generate-outfits`) informando arquétipo e quantidade; os itens são salvos automaticamente no catálogo compartilhado sem persona_id.
- Exibe o custo estimado da geração IA ao final da operação.
- Permite deletar roupas individualmente (com confirmação via `window.confirm`).

## Como faz (fluxo de dados)

**Collections PocketBase:**
- `outfits` — catálogo compartilhado; campos relevantes: `outfit_code`, `outfit_description`, `color_palette`, `style`, `dress_code`, `archetype`, `status`, `persona_id` (opcional, legado).
- `personas` — carregada em paralelo para exibir o nome da persona caso `persona_id` esteja preenchido.

**Leitura:**
- `useCollection('outfits')` e `useCollection('personas')` — `Outfits.jsx:21-22` — `getFullList` sem filtro/sort; todos os ~165 registros chegam ao cliente de uma só vez.

**Escrita:**
- `addItem` / `updateItem` / `deleteItem` de `src/lib/storage.js` — `Outfits.jsx:2`; `outfits` não está em `OWNED` (`storage.js:47-52`), logo nenhum `owner` é injetado automaticamente.

**Geração IA:**
- POST para `${API_URL}/api/generate-outfits` — `Outfits.jsx:87` — servidor em `api/server.js:335`.
- O servidor chama `openai.chat.completions.create` com `gpt-4o-mini` — `server.js:344`.
- Retorna array JSON; o frontend monta objetos com `outfit_code`, `outfit_description`, `color_palette`, `style`, `archetype`, `status` e salva via `Promise.all(newOutfits.map(o => addItem('outfits', o)))` — `Outfits.jsx:108`.

**Engine:**
- `generateSlotPrompt` em `src/lib/promptEngine.js:328` filtra outfits por `archetype` + `status === 'active'` (linha 366-368) e aplica `OUTFIT_DAILY_CAP = 2` (linha 326), proximidade de formalidade (`dress_code`) e anti-repetição de par consecutivo (linhas 461-498).
- `generateRandomPrompt` (`promptEngine.js:509`) **não** aplica daily-cap nem filtro de formalidade — sorteio puro do `pageOutfits` (linha 571-572).

## Incompleto ou problemático

### Alta severidade

1. **`emptyForm` não inclui `archetype` — criação manual ignora o campo** (`Outfits.jsx:15-18`). O formulário de "Nova Roupa" não tem campo `archetype`, então qualquer roupa criada manualmente vai para o `fallback` (sem arquétipo) e será servida a TODAS as personas quando o pool do arquétipo estiver vazio. Em prod com 165 roupas por arquétipo isso tem baixo impacto imediato, mas é uma armadilha silenciosa que se manifestará em novos arquétipos com pouco catálogo.

2. **`inlineError` nunca é limpo após sucesso** (`Outfits.jsx:27`, `save:48-60`). Se uma operação falhar e exibir erro, a mensagem persiste mesmo após operações bem-sucedidas posteriores — não há `setInlineError('')` no caminho de sucesso de `save` nem de `handleDelete`.

3. **`handleEdit` passa o objeto inteiro da record PB como `form`** (`Outfits.jsx:62-66`). Campos extras do PocketBase (`id`, `created`, `updated`, `collectionId`, `collectionName`) entram no payload do `updateItem`. O PB ignora campos desconhecidos em updates, mas é frágil se o schema mudar ou se um campo colide.

### Média severidade

4. **Catálogo exibido sem filtro, busca ou agrupamento por arquétipo** (`Outfits.jsx:144`). Com ~165 itens em prod e múltiplos arquétipos, o usuário não tem como encontrar roupas de um arquétipo específico ou verificar a distribuição de dress_codes — operação de curadoria é impossível sem scrolar tudo.

5. **`generateRandomPrompt` (`promptEngine.js:571-572`) não aplica daily-cap nem formalidade** — o caminho do PromptGenerator manual recebe outfit puramente aleatório, sem as garantias COH-04 e COH-05 que o BulkGenerator já tem. Isso é inconsistência de comportamento, não um bug de tela, mas a curadoria do catálogo impacta ambos os caminhos.

6. **Geração IA usa `gpt-4o-mini` em vez de Claude** (`server.js:344`). Contrária à memória do projeto ("Delegate AI to subagents — prefer Claude over paid gpt-4o-mini to avoid OpenAI spend"). O endpoint ainda não foi migrado.

7. **`outfit_code` gerado pela IA é ignorado na resposta** (`Outfits.jsx:98-99`): o código é re-gerado pelo frontend (`${aiArchetype.toUpperCase().slice(0,3)}-O${sameArch.length + i + 1}`), descartando o `outfit_code` que a IA devolveu. Pode gerar colisão de código se dois lotes forem gerados em sequência para o mesmo arquétipo sem refetch entre eles (a contagem `sameArch.length` é do estado local pré-geração).

### Baixa severidade

8. **`window.confirm` no `handleDelete`** (`Outfits.jsx:69`). Padrão nativo inconsistente com o restante da UI; sem fallback de erro visual caso o `confirm` seja bloqueado pelo browser em certos contextos (ex.: iframe, popup blockers).

9. **Cards não exibem o `archetype`** (`Outfits.jsx:144-170`). Impossível saber, olhando o card, a qual arquétipo a roupa pertence — informação crítica para curadoria.

10. **Custo estimado de geração IA arredondado a 6 casas** (`Outfits.jsx:110`, `server.js:364`). Para lotes pequenos o valor exibido é `$0.000xxx` — pouco legível; poderia ser formatado em centavos de centavo ou omitido quando < $0.001.

## Sugestões de melhoria (priorizadas)

| Pri | Sugestão | Esforço |
|-----|----------|---------|
| 1 | Adicionar campo `archetype` (select com `ARCHETYPES`) ao formulário de criação manual e ao `emptyForm` | S |
| 2 | Limpar `inlineError` no caminho feliz de `save` e `handleDelete` | S |
| 3 | Substituir `handleEdit(outfit)` por `handleEdit({outfit_code, outfit_description, ...})` copiando só os campos do `emptyForm` + `archetype` | S |
| 4 | Adicionar filtro por arquétipo e/ou busca por texto no topo da lista (dropdown + input); agrupar cards por arquétipo seria ideal mas o filtro já resolve 80% | M |
| 5 | Exibir `archetype` no card (badge pequeno junto ao `outfit_code`) | S |
| 6 | Migrar `/api/generate-outfits` de `gpt-4o-mini` para Claude (Anthropic SDK) | M |
| 7 | Corrigir colisão potencial de `outfit_code` no lote IA: usar `sameArch` re-carregado pós-`refetch` ou gerar código suficientemente único (timestamp+índice) | S |
| 8 | Aplicar daily-cap + filtro de formalidade também em `generateRandomPrompt` (PromptGenerator) para consistência com BulkGenerator | M |

## Ganchos com a v3

- **Meta 2 — falas não repetem (tracking de uso):** a lógica de dedup de falas em `generateSlotPrompt` já existe via `usedSpeechIds`. A tela Outfits não precisa mudar, mas o catálogo precisa de `archetype` bem preenchido para o pool de fallback não contaminar o tracking cross-arquétipo.
- **Meta 3 — variação de cenas:** a seleção de outfit já está acoplada ao `sceneBucket` do cenário via `prevPair` (COH-05/D-16-10). Uma eventual meta de "outfit coerente com a cena" aprofundaria essa dependência — o campo `dress_code` seria o eixo de matching; catálogo com `dress_code` bem preenchido (via IA ou curadoria manual) é pré-requisito.
- **Meta 6 — coerência v2 no PromptGenerator:** o PromptGenerator manual atualmente não aplica COH-04 (formalidade) nem COH-05 (daily-cap). Implementar coerência v2 nessa tela exigiria trazer `usedOutfitCount` para o path manual — o catálogo de outfits da tela Outfits é o dado de entrada, mas sem archetype + dress_code completos o filtro não funciona.
- **Meta 7 — infra:** a migração do endpoint IA de GPT-4o-mini para Claude (sugestão 6 acima) é trabalho de infra classificado nessa meta.

## Perguntas para o Alex (máx 5)

1. **O campo `persona_id` nos outfits ainda tem utilidade?** O código novo (geração IA, engine) ignora `persona_id` e usa `archetype`. Os ~165 itens em prod têm `persona_id` preenchido ou ficou como legado vazio?
2. **Existe algum arquétipo sem roupas no catálogo hoje?** Isso determinaria a urgência do fix do `emptyForm` sem `archetype` (itens criados manualmente caem no fallback global).
3. **A curadoria manual do catálogo (edição/criação de roupas) é feita pelo Alex diretamente ou por funcionários?** Influencia a prioridade do filtro por arquétipo na listagem.
4. **O `dress_code` está preenchido em quantos dos ~165 itens?** Se a maioria está sem `dress_code`, a coerência de formalidade (COH-04) no BulkGenerator está degradando para sorteio aleatório silenciosamente.
5. **Há intenção de ter um "preview de outfit" na engine antes de gerar o prompt, ou a curadoria é offline (catálogo → confia na IA)?** Isso define se a tela Outfits precisa de uma view de "testar outfit no prompt" ou se fica puramente de gestão de catálogo.
